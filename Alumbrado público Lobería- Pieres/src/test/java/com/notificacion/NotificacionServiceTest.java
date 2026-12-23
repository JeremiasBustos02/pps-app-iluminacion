package com.notificacion;

import com.entity.Reclamo;
import com.entity.Usuario;
import com.enums.EstadoReclamo;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
@DisplayName("NotificacionService (RF-12): encolado según consentimiento")
class NotificacionServiceTest {

    @Mock private NotificacionRepository repository;
    @InjectMocks private NotificacionService service;

    static Usuario vecino(boolean mail, boolean whatsapp) {
        Usuario u = new Usuario();
        u.setId(7L);
        u.setNombre("Juana Pérez");
        u.setEmail("juana@mail.com");
        u.setCelular("+5492262123456");
        u.consentirAvisos(CanalNotificacion.EMAIL, mail);
        u.consentirAvisos(CanalNotificacion.WHATSAPP, whatsapp);
        return u;
    }

    private static Reclamo reclamo(Usuario u) {
        Reclamo r = new Reclamo();
        r.setNumeroSeguimiento("REC-2026-00042");
        r.setEstado(EstadoReclamo.ASIGNADO);
        r.setObservacion("Vivo en la casa de al lado");
        r.setUsuario(u);
        return r;
    }

    private List<Notificacion> encoladas(Usuario u) {
        service.encolar(EventoNotificacion.ESTADO_CAMBIADO, reclamo(u));
        ArgumentCaptor<Notificacion> captor = ArgumentCaptor.forClass(Notificacion.class);
        verify(repository, atLeast(0)).save(captor.capture());
        return captor.getAllValues();
    }

    @Test
    @DisplayName("sin consentimiento no se encola nada")
    void sinConsentimiento() {
        assertThat(encoladas(vecino(false, false))).isEmpty();
    }

    @Test
    @DisplayName("se encola solo por el canal aceptado")
    void soloElCanalAceptado() {
        assertThat(encoladas(vecino(true, false))).extracting(Notificacion::getCanal)
                .containsExactly(CanalNotificacion.EMAIL);
    }

    @Test
    @DisplayName("con los dos canales aceptados se encolan dos, pendientes y sin datos personales")
    void losDosCanales() {
        List<Notificacion> lista = encoladas(vecino(true, true));

        assertThat(lista).extracting(Notificacion::getCanal)
                .containsExactlyInAnyOrder(CanalNotificacion.EMAIL, CanalNotificacion.WHATSAPP);
        assertThat(lista).allSatisfy(n -> {
            assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.PENDIENTE);
            assertThat(n.getIntentos()).isZero();
            assertThat(n.getDatos()).containsOnlyKeys("numeroSeguimiento", "estado")
                    .containsEntry("numeroSeguimiento", "REC-2026-00042").containsEntry("estado", "ASIGNADO");
        });
    }

    @Test
    @DisplayName("con consentimiento pero sin un celular utilizable no se encola WhatsApp")
    void sinTelefonoUtilizable() {
        Usuario u = vecino(false, true);
        u.setCelular(null);
        assertThat(encoladas(u)).isEmpty();
        u.setCelular("15-123456"); // cargado antes de que existiera la normalización
        assertThat(encoladas(u)).isEmpty();
    }

    @Test
    @DisplayName("no se encola para un usuario dado de baja ni para un reclamo sin usuario")
    void sinUsuarioVigente() {
        Usuario baja = vecino(true, true);
        baja.setDeletedAt(LocalDateTime.now());
        assertThat(encoladas(baja)).isEmpty();
    }

    @Test
    void reclamoSinUsuario() {
        service.encolar(EventoNotificacion.RECLAMO_CREADO, reclamo(null));
        verifyNoInteractions(repository);
    }

    @Test
    @DisplayName("un aviso nuevo reemplaza a los pendientes anteriores del mismo reclamo")
    void reemplazaAlAnterior() {
        encoladas(vecino(true, false));

        var orden = inOrder(repository);
        orden.verify(repository).cancelarDelReclamo(eq(7L), eq("REC-2026-00042"), any());
        orden.verify(repository).save(any(Notificacion.class));
    }
}
