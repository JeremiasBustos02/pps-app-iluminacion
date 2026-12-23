package com.notificacion;

import com.enums.EstadoReclamo;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("TextosNotificacion: número de seguimiento y estado, y cómo darse de baja")
class TextosNotificacionTest {

    @Test
    void todosLosEventosYEstadosTienenTexto() {
        for (EventoNotificacion evento : EventoNotificacion.values()) {
            if (!evento.esAviso()) continue;
            for (EstadoReclamo estado : EstadoReclamo.values()) {
                MensajeNotificacion m = TextosNotificacion.armar(evento, TextosNotificacion.datos("REC-2026-00042", estado));

                assertThat(m.asunto()).contains("REC-2026-00042");
                assertThat(m.texto()).contains("REC-2026-00042", "desde tu perfil").hasSizeLessThan(200);
                // Todo lo variable del texto viaja como parámetro de la plantilla de WhatsApp
                assertThat(m.parametros()).allSatisfy(p -> assertThat(m.texto()).contains(p));
            }
        }
    }

    @Test
    void elMailDeRecuperacionLlevaElTokenEnElFragmento() {
        MensajeNotificacion m = TextosNotificacion.recuperarPassword("https://sitio.test/app", "TOKEN", 30);

        assertThat(m.texto()).contains("https://sitio.test/app/restablecer#token=TOKEN", "30 minutos", "una sola vez")
                .doesNotContain("?token");
        assertThat(m.ocultarSecreto(m.texto())).doesNotContain("TOKEN").contains("#token=***");
        assertThat(m.toString()).doesNotContain("TOKEN");
    }

    @Test
    void elCambioDeEstadoDiceElEstado() {
        MensajeNotificacion m = TextosNotificacion.armar(EventoNotificacion.ESTADO_CAMBIADO,
                TextosNotificacion.datos("REC-2026-00042", EstadoReclamo.ESPERA_MATERIAL));

        assertThat(m.texto()).contains("En espera de materiales").doesNotContain("ESPERA_MATERIAL");
        assertThat(m.parametros()).containsExactly("REC-2026-00042", "En espera de materiales");
    }
}
