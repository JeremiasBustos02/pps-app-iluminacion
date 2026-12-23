package com.service;

import com.entity.RecuperacionPassword;
import com.entity.Usuario;
import com.notificacion.MensajeNotificacion;
import com.notificacion.NotificacionService;
import com.repository.RecuperacionPasswordRepository;
import com.repository.UsuarioRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Base64;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("RecuperacionPasswordService: pedido, token y cambio de contraseña")
class RecuperacionPasswordServiceTest {

    private static final long DNI = 30111222L;
    private static final String IP = "200.1.2.3";
    private static final String TOKEN = "token-de-prueba";

    @Mock private RecuperacionPasswordRepository repository;
    @Mock private UsuarioRepository usuarioRepository;
    @Mock private NotificacionService notificacionService;
    @Mock private PasswordEncoder passwordEncoder;

    private RecuperacionPasswordService service;
    private Usuario usuario;

    @BeforeEach
    void setUp() {
        service = new RecuperacionPasswordService(repository, usuarioRepository, notificacionService, passwordEncoder,
                "https://sitio.test/", 3, 10);
        usuario = new Usuario();
        usuario.setId(7L);
        usuario.setDni(DNI);
        usuario.setEmail("juana@mail.com");
        usuario.setPasswordHash("VIEJO");
        when(usuarioRepository.findByDni(DNI)).thenReturn(Optional.of(usuario));
        when(passwordEncoder.encode(any())).thenReturn("NUEVO");
        when(repository.save(any())).thenAnswer(inv -> {
            inv.<RecuperacionPassword>getArgument(0).setId(42L);
            return inv.getArgument(0);
        });
    }

    private RecuperacionPassword registrado() {
        ArgumentCaptor<RecuperacionPassword> captor = ArgumentCaptor.forClass(RecuperacionPassword.class);
        verify(repository).save(captor.capture());
        return captor.getValue();
    }

    private RecuperacionPassword conLink() {
        RecuperacionPassword r = new RecuperacionPassword();
        r.setId(42L);
        r.setUsuario(usuario);
        r.setVenceAt(LocalDateTime.now().plusMinutes(5));
        when(repository.findByTokenHash(RecuperacionPasswordService.hash(TOKEN))).thenReturn(Optional.of(r));
        when(repository.consumir(eq(42L), any(), any())).thenReturn(1);
        return r;
    }

    private void assertRechazado(String motivo) {
        assertThatThrownBy(() -> service.restablecer(TOKEN, "Nueva1234"))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> {
                    assertThat(e.getStatusCode()).isEqualTo(HttpStatus.GONE);
                    assertThat(e.getReason()).contains(motivo);
                });
        assertThat(usuario.getPasswordHash()).isEqualTo("VIEJO");
    }

    @Test
    @DisplayName("un pedido válido anula los anteriores y encola el mail, sin generar todavía el token")
    void pedidoValido() {
        service.pedir(DNI, IP);

        verify(repository).anularVigentes(eq(7L), any());
        verify(notificacionService).encolarRecuperacion(usuario, 42L);
        assertThat(registrado().getTokenHash()).isNull();
    }

    @Test
    @DisplayName("sin cuenta, sin mail o dada de baja: se registra el pedido igual y no se encola nada")
    void sinDestinatario() {
        service.pedir(999L, IP);
        usuario.setEmail(" ");
        service.pedir(DNI, IP);
        usuario.setEmail("juana@mail.com");
        usuario.setDeletedAt(LocalDateTime.now());
        service.pedir(DNI, IP);

        verify(repository, times(3)).save(any());
        verifyNoInteractions(notificacionService);
    }

    @Test
    @DisplayName("al superar el límite de la cuenta no falla, no envía y no anula el último link")
    void limitePorCuenta() {
        when(repository.countByDniAndLimitadoFalseAndCreatedAtAfter(eq(DNI), any())).thenReturn(3L);

        service.pedir(DNI, IP);

        assertThat(registrado().isLimitado()).isTrue();
        verify(repository, never()).anularVigentes(any(), any());
        verifyNoInteractions(notificacionService);
    }

    @Test
    @DisplayName("el límite por IP responde 429 sin mirar la cuenta")
    void limitePorIp() {
        when(repository.countByIpAndCreatedAtAfter(eq(IP), any())).thenReturn(10L);

        assertThatThrownBy(() -> service.pedir(DNI, IP)).isInstanceOfSatisfying(ResponseStatusException.class,
                e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
        verifyNoInteractions(usuarioRepository, notificacionService);
    }

    @Test
    @DisplayName("cada token tiene 256 bits, es distinto y se guarda solo su hash")
    void token() {
        when(repository.asignarToken(eq(42L), any(), any(), any())).thenReturn(1);

        MensajeNotificacion primero = service.emitirLink(42L).orElseThrow();
        MensajeNotificacion segundo = service.emitirLink(42L).orElseThrow();

        assertThat(Base64.getUrlDecoder().decode(primero.secreto())).hasSize(32);
        assertThat(primero.secreto()).isNotEqualTo(segundo.secreto());
        assertThat(primero.texto()).contains("https://sitio.test/restablecer#token=" + primero.secreto());
        verify(repository).asignarToken(eq(42L), eq(RecuperacionPasswordService.hash(primero.secreto())), any(), any());
    }

    @Test
    @DisplayName("cambia la contraseña, sube la versión de sesión y anula los demás links")
    void restablecer() {
        conLink();

        service.restablecer(TOKEN, "Nueva1234");

        assertThat(usuario.getPasswordHash()).isEqualTo("NUEVO");
        assertThat(usuario.getVersionSesion()).isEqualTo(1);
        verify(repository).anularVigentes(eq(7L), any());
    }

    @Test
    @DisplayName("cada link rechazado dice por qué: inválido, vencido, usado o reemplazado")
    void rechazos() {
        assertRechazado("no es válido");
        assertThatThrownBy(() -> service.restablecer(null, "Nueva1234")).isInstanceOf(ResponseStatusException.class);

        conLink().setVenceAt(LocalDateTime.now().minusSeconds(1));
        assertRechazado("venció");
        conLink().setUsadaAt(LocalDateTime.now());
        assertRechazado("ya se usó");
        conLink().setAnuladaAt(LocalDateTime.now());
        assertRechazado("ya no sirve");

        conLink();
        when(repository.consumir(eq(42L), any(), any())).thenReturn(0); // otro lo usó en el medio
        assertRechazado("ya se usó");
    }

    @Test
    @DisplayName("una contraseña que no cumple la regla da el mensaje del registro y no gasta el link")
    void reglaPassword() {
        conLink();

        assertThatThrownBy(() -> service.restablecer(TOKEN, "corta")).isInstanceOf(IllegalArgumentException.class)
                .hasMessageStartingWith("La contraseña no cumple: mínimo 8 caracteres, al menos una mayúscula.");
        verify(repository, never()).consumir(any(), any(), any());
    }
}