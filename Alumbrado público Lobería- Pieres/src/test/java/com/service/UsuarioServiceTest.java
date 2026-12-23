package com.service;

import com.dto.UsuarioDTO;
import com.dto.UsuarioResponseDTO;
import com.entity.Cuadrilla;
import com.entity.CuadrillaTecnico;
import com.entity.Usuario;
import com.enums.Rol;
import com.notificacion.CanalNotificacion;
import com.repository.CuadrillaRepository;
import com.repository.CuadrillaTecnicoRepository;
import com.repository.RecuperacionPasswordRepository;
import com.repository.UsuarioRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("UsuarioService: RF-03 (hash de contraseña) y RF-04 (alta/baja y cuadrilla del técnico)")
class UsuarioServiceTest {

    @Mock private UsuarioRepository usuarioRepository;
    @Mock private CuadrillaRepository cuadrillaRepository;
    @Mock private CuadrillaTecnicoRepository cuadrillaTecnicoRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private RecuperacionPasswordRepository recuperacionPasswordRepository;

    @InjectMocks private UsuarioService usuarioService;

    // --- helpers ---------------------------------------------------------------

    private UsuarioDTO dtoBase() {
        UsuarioDTO dto = new UsuarioDTO();
        dto.setNombre("Juan Perez");
        dto.setEmail("juan@vecino.com");
        dto.setPassword("Secreta123");
        dto.setDni(30111222L);
        return dto;
    }

    private Usuario usuarioExistente(Long id, Rol rol, Long dni) {
        Usuario u = new Usuario();
        u.setId(id);
        u.setNombre("Original");
        u.setEmail("original@mail.com");
        u.setPasswordHash("HASH_ORIGINAL");
        u.setRol(rol);
        u.setDni(dni);
        return u;
    }

    private Cuadrilla cuadrilla(Long id, String nombre) {
        Cuadrilla c = new Cuadrilla();
        c.setId(id);
        c.setNombre(nombre);
        return c;
    }

    /** Simula el save de JPA devolviendo la misma entidad y asignándole id si no tiene. */
    private void stubSaveUsuarioDevolviendoId(Long idAsignado) {
        when(usuarioRepository.save(any(Usuario.class))).thenAnswer(inv -> {
            Usuario u = inv.getArgument(0);
            if (u.getId() == null) {
                u.setId(idAsignado);
            }
            return u;
        });
    }

    // --- RF-03: la contraseña se guarda hasheada ------------------------------

    @Nested
    @DisplayName("saveFromDTO / RF-03")
    class Rf03 {

        @Test
        @DisplayName("guarda al vecino con la contraseña hasheada, nunca en texto plano")
        void guardaVecinoConPasswordHasheada() {
            UsuarioDTO dto = dtoBase();
            when(usuarioRepository.existsByEmail(dto.getEmail())).thenReturn(false);
            when(usuarioRepository.existsByDni(dto.getDni())).thenReturn(false);
            when(passwordEncoder.encode("Secreta123")).thenReturn("HASH_BCRYPT");
            stubSaveUsuarioDevolviendoId(1L);

            usuarioService.saveFromDTO(dto);

            ArgumentCaptor<Usuario> captor = ArgumentCaptor.forClass(Usuario.class);
            verify(usuarioRepository).save(captor.capture());
            Usuario guardado = captor.getValue();

            assertThat(guardado.getPasswordHash()).isEqualTo("HASH_BCRYPT");
            assertThat(guardado.getPasswordHash()).isNotEqualTo("Secreta123");
            assertThat(guardado.getRol()).isEqualTo(Rol.VECINO); // rol nulo en el DTO => VECINO
        }

        @Test
        @DisplayName("rechaza el alta si no se envía DNI (es la credencial de acceso)")
        void rechazaDniNulo() {
            UsuarioDTO dto = dtoBase();
            dto.setDni(null);

            assertThatThrownBy(() -> usuarioService.saveFromDTO(dto))
                    .isInstanceOf(RuntimeException.class)
                    .hasMessageContaining("DNI");

            verify(usuarioRepository, never()).save(any());
        }

        @Test
        @DisplayName("rechaza el alta con un DNI o un email que no son válidos")
        void rechazaDniOEmailInvalidos() {
            UsuarioDTO dniCorto = dtoBase();
            dniCorto.setDni(123L);
            assertThatThrownBy(() -> usuarioService.saveFromDTO(dniCorto)).hasMessageContaining("7 u 8 números");

            UsuarioDTO sinDominio = dtoBase();
            sinDominio.setEmail("a@b");
            assertThatThrownBy(() -> usuarioService.saveFromDTO(sinDominio)).hasMessageContaining("El email no es válido");

            verify(usuarioRepository, never()).save(any());
        }

        @Test
        @DisplayName("rechaza el alta si la contraseña no cumple la regla")
        void rechazaPasswordInvalidaEnElAlta() {
            UsuarioDTO dto = dtoBase();
            dto.setPassword("secreta123");

            assertThatThrownBy(() -> usuarioService.saveFromDTO(dto))
                    .hasMessageContaining("mayúscula");

            verify(usuarioRepository, never()).save(any());
            verify(passwordEncoder, never()).encode(any());
        }

        @Test
        @DisplayName("rechaza el alta si el email ya existe")
        void rechazaEmailDuplicado() {
            UsuarioDTO dto = dtoBase();
            when(usuarioRepository.existsByEmail(dto.getEmail())).thenReturn(true);

            assertThatThrownBy(() -> usuarioService.saveFromDTO(dto))
                    .isInstanceOf(RuntimeException.class)
                    .hasMessageContaining("email");

            verify(usuarioRepository, never()).save(any());
        }

        @Test
        @DisplayName("rechaza el alta si el DNI ya existe")
        void rechazaDniDuplicado() {
            UsuarioDTO dto = dtoBase();
            when(usuarioRepository.existsByEmail(dto.getEmail())).thenReturn(false);
            when(usuarioRepository.existsByDni(dto.getDni())).thenReturn(true);

            assertThatThrownBy(() -> usuarioService.saveFromDTO(dto))
                    .isInstanceOf(RuntimeException.class)
                    .hasMessageContaining("DNI");

            verify(usuarioRepository, never()).save(any());
        }
    }

    // --- RF-04: alta / edición / baja y asignación de cuadrilla --------------

    @Nested
    @DisplayName("RF-04 / asignación técnico–cuadrilla")
    class Rf04Cuadrilla {

        @Test
        @DisplayName("al dar de alta un TECNICO con cuadrillaId lo vincula a esa cuadrilla")
        void asignaTecnicoACuadrillaEnElAlta() {
            UsuarioDTO dto = dtoBase();
            dto.setRol(Rol.TECNICO);
            dto.setCuadrillaId(5L);

            when(usuarioRepository.existsByEmail(dto.getEmail())).thenReturn(false);
            when(usuarioRepository.existsByDni(dto.getDni())).thenReturn(false);
            when(passwordEncoder.encode(any())).thenReturn("HASH");
            stubSaveUsuarioDevolviendoId(10L);
            when(cuadrillaRepository.findById(5L)).thenReturn(Optional.of(cuadrilla(5L, "Cuadrilla Norte")));
            when(cuadrillaTecnicoRepository.findByCuadrillaIdAndUsuarioId(5L, 10L)).thenReturn(Optional.empty());
            when(cuadrillaTecnicoRepository.save(any(CuadrillaTecnico.class))).thenAnswer(inv -> inv.getArgument(0));

            usuarioService.saveFromDTO(dto);

            ArgumentCaptor<CuadrillaTecnico> captor = ArgumentCaptor.forClass(CuadrillaTecnico.class);
            verify(cuadrillaTecnicoRepository).save(captor.capture());
            assertThat(captor.getValue().getCuadrilla().getId()).isEqualTo(5L);
            assertThat(captor.getValue().getUsuario().getId()).isEqualTo(10L);
        }

        @Test
        @DisplayName("si el técnico ya pertenece a esa cuadrilla no se crea un vínculo duplicado")
        void noDuplicaAsignacion() {
            UsuarioDTO dto = dtoBase();
            dto.setRol(Rol.TECNICO);
            dto.setCuadrillaId(5L);

            when(usuarioRepository.existsByEmail(dto.getEmail())).thenReturn(false);
            when(usuarioRepository.existsByDni(dto.getDni())).thenReturn(false);
            when(passwordEncoder.encode(any())).thenReturn("HASH");
            stubSaveUsuarioDevolviendoId(10L);
            when(cuadrillaRepository.findById(5L)).thenReturn(Optional.of(cuadrilla(5L, "Cuadrilla Norte")));
            when(cuadrillaTecnicoRepository.findByCuadrillaIdAndUsuarioId(5L, 10L))
                    .thenReturn(Optional.of(new CuadrillaTecnico()));

            usuarioService.saveFromDTO(dto);

            verify(cuadrillaTecnicoRepository, never()).save(any(CuadrillaTecnico.class));
            verify(cuadrillaTecnicoRepository, never()).deleteByUsuarioId(anyLong());
        }

        @Test
        @DisplayName("asignar a una cuadrilla inexistente lanza error")
        void cuadrillaInexistente() {
            UsuarioDTO dto = dtoBase();
            dto.setRol(Rol.TECNICO);
            dto.setCuadrillaId(99L);

            when(usuarioRepository.existsByEmail(dto.getEmail())).thenReturn(false);
            when(usuarioRepository.existsByDni(dto.getDni())).thenReturn(false);
            when(passwordEncoder.encode(any())).thenReturn("HASH");
            stubSaveUsuarioDevolviendoId(10L);
            when(cuadrillaRepository.findById(99L)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> usuarioService.saveFromDTO(dto))
                    .isInstanceOf(RuntimeException.class)
                    .hasMessageContaining("Cuadrilla");
        }

        @Test
        @DisplayName("un usuario que NO es técnico queda desvinculado de toda cuadrilla")
        void noTecnicoSeDesvincula() {
            UsuarioDTO dto = dtoBase();
            dto.setRol(Rol.VECINO);

            when(usuarioRepository.existsByEmail(dto.getEmail())).thenReturn(false);
            when(usuarioRepository.existsByDni(dto.getDni())).thenReturn(false);
            when(passwordEncoder.encode(any())).thenReturn("HASH");
            stubSaveUsuarioDevolviendoId(10L);

            usuarioService.saveFromDTO(dto);

            verify(cuadrillaTecnicoRepository).deleteByUsuarioId(10L);
            verify(cuadrillaTecnicoRepository, never()).save(any(CuadrillaTecnico.class));
        }

        @Test
        @DisplayName("al cambiar el rol a TECNICO en una edición se asigna la cuadrilla indicada")
        void edicionCambiaRolAeTecnicoYAsigna() {
            Usuario existente = usuarioExistente(7L, Rol.VECINO, 30111222L);
            when(usuarioRepository.findById(7L)).thenReturn(Optional.of(existente));
            when(usuarioRepository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));
            when(cuadrillaRepository.findById(3L)).thenReturn(Optional.of(cuadrilla(3L, "Cuadrilla Sur")));
            when(cuadrillaTecnicoRepository.findByCuadrillaIdAndUsuarioId(3L, 7L)).thenReturn(Optional.empty());
            when(cuadrillaTecnicoRepository.save(any(CuadrillaTecnico.class))).thenAnswer(inv -> inv.getArgument(0));

            UsuarioDTO dto = dtoBase();
            dto.setRol(Rol.TECNICO);
            dto.setCuadrillaId(3L);

            usuarioService.updateFromDTO(7L, dto);

            ArgumentCaptor<CuadrillaTecnico> captor = ArgumentCaptor.forClass(CuadrillaTecnico.class);
            verify(cuadrillaTecnicoRepository).save(captor.capture());
            assertThat(captor.getValue().getCuadrilla().getId()).isEqualTo(3L);
            assertThat(existente.getRol()).isEqualTo(Rol.TECNICO);
        }
    }

    @Nested
    @DisplayName("RF-04 / edición y baja")
    class Rf04AltaBaja {

        @Test
        @DisplayName("rehashea la contraseña sólo si se envía una nueva")
        void rehasheaPasswordSoloSiViene() {
            Usuario existente = usuarioExistente(1L, Rol.VECINO, 30111222L);
            when(usuarioRepository.findById(1L)).thenReturn(Optional.of(existente));
            when(usuarioRepository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));
            when(passwordEncoder.encode("ClaveNueva1")).thenReturn("HASH_NUEVO");

            UsuarioDTO dto = dtoBase();
            dto.setPassword("ClaveNueva1");
            usuarioService.updateFromDTO(1L, dto);

            assertThat(existente.getPasswordHash()).isEqualTo("HASH_NUEVO");
            assertThat(existente.getVersionSesion()).isEqualTo(1); // cierra las sesiones abiertas
        }

        @Test
        @DisplayName("cambiar el mail o dar de baja anula los links de recuperación; editar otra cosa no")
        void anulaLinksDeRecuperacion() {
            Usuario existente = usuarioExistente(1L, Rol.VECINO, 30111222L);
            when(usuarioRepository.findById(1L)).thenReturn(Optional.of(existente));
            when(usuarioRepository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));
            UsuarioDTO dto = dtoBase();
            dto.setPassword(null);
            dto.setEmail("original@mail.com");

            usuarioService.updateFromDTO(1L, dto);
            verify(recuperacionPasswordRepository, never()).anularVigentes(any(), any());
            assertThat(existente.getVersionSesion()).isZero();

            dto.setEmail("nuevo@mail.com");
            usuarioService.updateFromDTO(1L, dto);
            verify(recuperacionPasswordRepository).anularVigentes(eq(1L), any());

            usuarioService.delete(1L);
            verify(recuperacionPasswordRepository, org.mockito.Mockito.times(2)).anularVigentes(eq(1L), any());
        }

        @Test
        @DisplayName("rechaza la edición si la contraseña nueva no cumple la regla")
        void rechazaPasswordInvalidaEnLaEdicion() {
            Usuario existente = usuarioExistente(1L, Rol.VECINO, 30111222L);
            when(usuarioRepository.findById(1L)).thenReturn(Optional.of(existente));

            UsuarioDTO dto = dtoBase();
            dto.setPassword("corta1");

            assertThatThrownBy(() -> usuarioService.updateFromDTO(1L, dto))
                    .hasMessageContaining("mínimo 8 caracteres");

            assertThat(existente.getPasswordHash()).isEqualTo("HASH_ORIGINAL");
            verify(usuarioRepository, never()).save(any());
        }

        @Test
        @DisplayName("no toca la contraseña si el campo viene vacío")
        void noRehasheaSiPasswordVacia() {
            Usuario existente = usuarioExistente(1L, Rol.VECINO, 30111222L);
            when(usuarioRepository.findById(1L)).thenReturn(Optional.of(existente));
            when(usuarioRepository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));

            UsuarioDTO dto = dtoBase();
            dto.setPassword("   ");
            usuarioService.updateFromDTO(1L, dto);

            assertThat(existente.getPasswordHash()).isEqualTo("HASH_ORIGINAL");
            verify(passwordEncoder, never()).encode(any());
        }

        @Test
        @DisplayName("rechaza la edición si el nuevo DNI ya pertenece a otro usuario")
        void rechazaDniDuplicadoEnEdicion() {
            Usuario existente = usuarioExistente(1L, Rol.VECINO, 30111222L);
            when(usuarioRepository.findById(1L)).thenReturn(Optional.of(existente));
            when(usuarioRepository.existsByDni(40999888L)).thenReturn(true);

            UsuarioDTO dto = dtoBase();
            dto.setDni(40999888L);

            assertThatThrownBy(() -> usuarioService.updateFromDTO(1L, dto))
                    .isInstanceOf(RuntimeException.class)
                    .hasMessageContaining("DNI");
        }

        @Test
        @DisplayName("en la edición valida el DNI y el email solo si cambian: una cuenta vieja se puede seguir editando")
        void validaDniYEmailSoloSiCambian() {
            Usuario vieja = usuarioExistente(1L, Rol.VECINO, 123L);
            vieja.setEmail("vieja@local");
            when(usuarioRepository.findById(1L)).thenReturn(Optional.of(vieja));
            when(usuarioRepository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));

            UsuarioDTO dto = dtoBase();
            dto.setPassword(null);
            dto.setDni(123L);
            dto.setEmail("vieja@local");
            usuarioService.updateFromDTO(1L, dto);
            assertThat(vieja.getNombre()).isEqualTo("Juan Perez");

            dto.setDni(1234L);
            assertThatThrownBy(() -> usuarioService.updateFromDTO(1L, dto)).hasMessageContaining("7 u 8 números");
            dto.setDni(123L);
            dto.setEmail("a@b");
            assertThatThrownBy(() -> usuarioService.updateFromDTO(1L, dto)).hasMessageContaining("El email no es válido");
        }

        @Test
        @DisplayName("la baja es lógica (soft delete): setea deletedAt y desvincula de cuadrillas")
        void bajaEsLogica() {
            Usuario existente = usuarioExistente(1L, Rol.TECNICO, 30111222L);
            when(usuarioRepository.findById(1L)).thenReturn(Optional.of(existente));
            when(usuarioRepository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));

            usuarioService.delete(1L);

            assertThat(existente.getDeletedAt()).isNotNull();
            verify(usuarioRepository).save(existente);
            verify(usuarioRepository, never()).delete(any());
            verify(cuadrillaTecnicoRepository).deleteByUsuarioId(1L);
        }

        @Test
        @DisplayName("dar de baja un usuario inexistente lanza error")
        void bajaDeInexistente() {
            when(usuarioRepository.findById(9L)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> usuarioService.delete(9L))
                    .isInstanceOf(RuntimeException.class);
        }
    }

    @Nested
    @DisplayName("RF-12 / celular y consentimiento para recibir avisos")
    class Rf12Avisos {

        private Usuario conAvisos() {
            Usuario u = usuarioExistente(1L, Rol.VECINO, 30111222L);
            u.setEmail("juan@vecino.com");
            u.setCelular("+5492262123456");
            u.consentirAvisos(CanalNotificacion.EMAIL, true);
            u.consentirAvisos(CanalNotificacion.WHATSAPP, true);
            when(usuarioRepository.findById(1L)).thenReturn(Optional.of(u));
            when(usuarioRepository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));
            return u;
        }

        private UsuarioDTO edicion(String celular) {
            UsuarioDTO dto = dtoBase();
            dto.setPassword(null);
            dto.setCelular(celular);
            return dto;
        }

        @Test
        @DisplayName("el alta guarda el celular normalizado y la fecha de cada consentimiento")
        void altaConConsentimiento() {
            when(passwordEncoder.encode(any())).thenReturn("HASH");
            stubSaveUsuarioDevolviendoId(1L);
            UsuarioDTO dto = dtoBase();
            dto.setCelular("02262 15-123456");
            dto.setAvisosWhatsapp(true);

            Usuario u = usuarioService.saveFromDTO(dto);

            assertThat(u.getCelular()).isEqualTo("+5492262123456");
            assertThat(u.isAvisosWhatsapp()).isTrue();
            assertThat(u.getAvisosWhatsappFecha()).isNotNull();
            assertThat(u.isAvisosEmail()).isFalse();
            assertThat(u.getAvisosEmailFecha()).isNull();
        }

        @Test
        @DisplayName("no acepta el consentimiento de WhatsApp sin un celular válido")
        void whatsappSinCelular() {
            UsuarioDTO dto = dtoBase();
            dto.setAvisosWhatsapp(true);

            assertThatThrownBy(() -> usuarioService.saveFromDTO(dto)).hasMessageContaining("celular");
            verify(usuarioRepository, never()).save(any());
        }

        @Test
        @DisplayName("una edición del administrador que no cambia mail ni celular conserva el consentimiento")
        void edicionSinCambios() {
            Usuario u = conAvisos();
            LocalDateTime fecha = u.getAvisosWhatsappFecha();

            usuarioService.updateFromDTO(1L, edicion("2262 123456")); // el mismo, escrito distinto

            assertThat(u.isAvisosEmail()).isTrue();
            assertThat(u.getAvisosWhatsappFecha()).isEqualTo(fecha);
        }

        @Test
        @DisplayName("si el administrador cambia el celular o el mail se borra el consentimiento de ese canal")
        void edicionQueCambiaElDato() {
            Usuario u = conAvisos();
            usuarioService.updateFromDTO(1L, edicion("2262 999999"));
            assertThat(u.isAvisosWhatsapp()).isFalse();
            assertThat(u.getAvisosWhatsappFecha()).isNull();
            assertThat(u.isAvisosEmail()).isTrue();

            UsuarioDTO otroMail = edicion("2262 999999");
            otroMail.setEmail("nuevo@vecino.com");
            usuarioService.updateFromDTO(1L, otroMail);
            assertThat(u.isAvisosEmail()).isFalse();
        }

        @Test
        @DisplayName("el administrador no puede dar el consentimiento, y al dejar de ser vecino se retira")
        void soloElVecinoConsiente() {
            Usuario u = conAvisos();
            u.consentirAvisos(CanalNotificacion.WHATSAPP, false);
            UsuarioDTO dto = edicion("+5492262123456");
            dto.setAvisosWhatsapp(true);
            usuarioService.updateFromDTO(1L, dto);
            assertThat(u.isAvisosWhatsapp()).isFalse();
            assertThat(u.isAvisosEmail()).isTrue();

            dto.setRol(Rol.TECNICO);
            usuarioService.updateFromDTO(1L, dto);
            assertThat(u.isAvisosEmail()).isFalse();
        }

        @Test
        @DisplayName("un celular viejo que no se puede interpretar no traba la edición del administrador")
        void celularViejo() {
            Usuario u = conAvisos();
            usuarioService.updateFromDTO(1L, edicion("4-1234 (vecina)"));
            assertThat(u.getCelular()).isEqualTo("4-1234 (vecina)");
        }
    }

    @Nested
    @DisplayName("toResponseDTO")
    class ToResponseDto {

        @Test
        @DisplayName("incluye la cuadrilla cuando el usuario es TECNICO")
        void incluyeCuadrillaParaTecnico() {
            Usuario tecnico = usuarioExistente(4L, Rol.TECNICO, 30111222L);
            CuadrillaTecnico ct = new CuadrillaTecnico();
            ct.setCuadrilla(cuadrilla(2L, "Cuadrilla A"));
            ct.setUsuario(tecnico);
            when(cuadrillaTecnicoRepository.findByUsuarioIdAndCuadrillaDeletedAtIsNullOrderByIdDesc(4L)).thenReturn(List.of(ct));

            UsuarioResponseDTO dto = usuarioService.toResponseDTO(tecnico);

            assertThat(dto.getCuadrillaId()).isEqualTo(2L);
            assertThat(dto.getCuadrillaNombre()).isEqualTo("Cuadrilla A");
        }

        @Test
        @DisplayName("sin asignaciones vigentes (p. ej. solo una cuadrilla dada de baja) no informa cuadrilla")
        void sinAsignacionVigente() {
            Usuario tecnico = usuarioExistente(4L, Rol.TECNICO, 30111222L);
            when(cuadrillaTecnicoRepository.findByUsuarioIdAndCuadrillaDeletedAtIsNullOrderByIdDesc(4L))
                    .thenReturn(List.of());

            UsuarioResponseDTO dto = usuarioService.toResponseDTO(tecnico);

            assertThat(dto.getCuadrillaId()).isNull();
            assertThat(dto.getCuadrillaNombre()).isNull();
        }

        @Test
        @DisplayName("no consulta ni informa cuadrilla para un vecino")
        void sinCuadrillaParaVecino() {
            Usuario vecino = usuarioExistente(4L, Rol.VECINO, 30111222L);

            UsuarioResponseDTO dto = usuarioService.toResponseDTO(vecino);

            assertThat(dto.getCuadrillaId()).isNull();
            assertThat(dto.getCuadrillaNombre()).isNull();
            verify(cuadrillaTecnicoRepository, never()).findByUsuarioIdAndCuadrillaDeletedAtIsNullOrderByIdDesc(anyLong());
        }
    }

    @Test
    @DisplayName("findByDni ignora a los usuarios dados de baja")
    void findByDniIgnoraBajas() {
        Usuario baja = usuarioExistente(1L, Rol.VECINO, 30111222L);
        baja.setDeletedAt(LocalDateTime.now());
        when(usuarioRepository.findByDni(30111222L)).thenReturn(Optional.of(baja));

        assertThat(usuarioService.findByDni(30111222L)).isEmpty();
    }
}
