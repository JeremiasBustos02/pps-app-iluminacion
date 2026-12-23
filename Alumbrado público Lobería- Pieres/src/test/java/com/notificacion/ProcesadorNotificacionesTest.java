package com.notificacion;

import com.entity.Usuario;
import com.enums.EstadoReclamo;
import com.service.RecuperacionPasswordService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("ProcesadorNotificaciones (RF-12): envío, reintentos y cancelación")
class ProcesadorNotificacionesTest {

    @Mock private NotificacionRepository repository;
    @Mock private EnviadorNotificacion enviador;
    @Mock private RecuperacionPasswordService recuperacion;
    @Mock private PlatformTransactionManager transactionManager;

    private ProcesadorNotificaciones procesador;

    @BeforeEach
    void setUp() {
        when(enviador.canal()).thenReturn(CanalNotificacion.EMAIL);
        when(enviador.nombre()).thenReturn("SMTP");
        procesador = new ProcesadorNotificaciones(repository, List.of(enviador), recuperacion, transactionManager);
    }

    private Notificacion pendiente(Long id, Usuario usuario) {
        Notificacion n = new Notificacion();
        n.setId(id);
        n.setUsuario(usuario);
        n.setCanal(CanalNotificacion.EMAIL);
        n.setEvento(EventoNotificacion.RECLAMO_CREADO);
        n.setDatos(TextosNotificacion.datos("REC-2026-0000" + id, EstadoReclamo.PENDIENTE));
        when(repository.findById(id)).thenReturn(Optional.of(n));
        // La reserva real es un UPDATE que suma el intento
        when(repository.reservar(eq(id), any(), any())).thenAnswer(inv -> {
            n.setIntentos(n.getIntentos() + 1);
            return 1;
        });
        return n;
    }

    private void listas(Long... ids) {
        when(repository.idsParaEnviar(any(), any())).thenReturn(List.of(ids));
    }

    @Test
    @DisplayName("un envío correcto queda ENVIADA con el medio usado")
    void envioCorrecto() {
        Notificacion n = pendiente(1L, NotificacionServiceTest.vecino(true, false));
        listas(1L);

        procesador.procesarPendientes();

        verify(enviador).enviar(eq("juana@mail.com"), any());
        assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.ENVIADA);
        assertThat(n.getEnviadaPor()).isEqualTo("SMTP");
        assertThat(n.getEnviadaAt()).isNotNull();
    }

    @Test
    @DisplayName("reintenta con espera creciente y después del último intento pasa a FALLIDA")
    void reintentosHastaFallida() {
        Notificacion n = pendiente(1L, NotificacionServiceTest.vecino(true, false));
        listas(1L);
        doThrow(new IllegalStateException("rechazado juana@mail.com")).when(enviador).enviar(any(), any());

        Duration anterior = Duration.ZERO;
        for (int intento = 1; intento < ProcesadorNotificaciones.MAX_INTENTOS; intento++) {
            procesador.procesarPendientes();

            Duration espera = ProcesadorNotificaciones.ESPERAS.get(intento - 1);
            assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.PENDIENTE);
            assertThat(n.getIntentos()).isEqualTo(intento);
            assertThat(n.getProximoIntento()).isCloseTo(LocalDateTime.now().plus(espera), within(10, java.time.temporal.ChronoUnit.SECONDS));
            assertThat(espera).isGreaterThan(anterior);
            anterior = espera;
        }

        procesador.procesarPendientes();
        assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.FALLIDA);
        assertThat(n.getIntentos()).isEqualTo(5);
        // El error guardado no expone el mail
        assertThat(n.getError()).contains("rechazado j***@mail.com").doesNotContain("juana@");
    }

    @Test
    @DisplayName("si un intento falla y el siguiente sale bien queda ENVIADA y sin error")
    void seRecupera() {
        Notificacion n = pendiente(1L, NotificacionServiceTest.vecino(true, false));
        listas(1L);
        doThrow(new IllegalStateException("caído")).doNothing().when(enviador).enviar(any(), any());

        procesador.procesarPendientes();
        procesador.procesarPendientes();

        assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.ENVIADA);
        assertThat(n.getIntentos()).isEqualTo(2);
        assertThat(n.getError()).isNull();
    }

    @Test
    @DisplayName("si el vecino retiró el consentimiento después de encolar, se cancela sin enviar")
    void consentimientoRetirado() {
        Usuario u = NotificacionServiceTest.vecino(true, false);
        Notificacion n = pendiente(1L, u);
        listas(1L);
        u.consentirAvisos(CanalNotificacion.EMAIL, false);

        procesador.procesarPendientes();

        verify(enviador, never()).enviar(any(), any());
        assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.CANCELADA);
    }

    private Notificacion recuperacionPendiente(Usuario usuario) {
        Notificacion n = pendiente(1L, usuario);
        n.setEvento(EventoNotificacion.RECUPERAR_PASSWORD);
        n.setDatos(Map.of(NotificacionService.RECUPERACION_ID, "42"));
        listas(1L);
        return n;
    }

    @Test
    @DisplayName("la recuperación de contraseña sale sin consentimiento, y un fallo no guarda el token en el error")
    void recuperacionSinConsentimiento() {
        Notificacion n = recuperacionPendiente(NotificacionServiceTest.vecino(false, false));
        when(recuperacion.emitirLink(42L)).thenReturn(
                Optional.of(TextosNotificacion.recuperarPassword("https://sitio.test", "TOKEN-SECRETO", 30)));
        doThrow(new IllegalStateException("rechazado: #token=TOKEN-SECRETO")).doNothing().when(enviador).enviar(any(), any());

        procesador.procesarPendientes();
        assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.PENDIENTE);
        assertThat(n.getError()).contains("rechazado").doesNotContain("TOKEN-SECRETO");

        procesador.procesarPendientes();
        verify(enviador, org.mockito.Mockito.times(2)).enviar(eq("juana@mail.com"), any());
        assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.ENVIADA);
        assertThat(n.getDatos()).containsOnlyKeys("recuperacionId");
    }

    @Test
    @DisplayName("un pedido de recuperación que ya no está vigente se cancela sin enviar")
    void recuperacionNoVigente() {
        Notificacion n = recuperacionPendiente(NotificacionServiceTest.vecino(true, true));
        when(recuperacion.emitirLink(42L)).thenReturn(Optional.empty());

        procesador.procesarPendientes();

        verify(enviador, never()).enviar(any(), any());
        assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.CANCELADA);
    }

    @Test
    @DisplayName("si otro proceso ya la tomó no se envía dos veces")
    void yaReservada() {
        pendiente(1L, NotificacionServiceTest.vecino(true, false));
        when(repository.reservar(eq(1L), any(), any())).thenReturn(0);
        listas(1L);

        procesador.procesarPendientes();

        verify(enviador, never()).enviar(any(), any());
    }

    @Test
    @DisplayName("una notificación con problemas no frena a las siguientes")
    void unaRotaNoFrenaAlResto() {
        Usuario u = NotificacionServiceTest.vecino(true, false);
        pendiente(1L, u);
        when(repository.reservar(eq(1L), any(), any())).thenThrow(new IllegalStateException("base"));
        Notificacion segunda = pendiente(2L, u);
        listas(1L, 2L);

        procesador.procesarPendientes();

        assertThat(segunda.getEstado()).isEqualTo(EstadoNotificacion.ENVIADA);
    }
}
