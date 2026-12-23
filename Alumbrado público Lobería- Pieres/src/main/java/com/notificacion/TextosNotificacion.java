package com.notificacion;

import com.enums.EstadoReclamo;

import java.util.List;
import java.util.Map;

/**
 * Todos los textos de los avisos (RF-12). Solo llevan número de seguimiento y estado: nada de nombres,
 * domicilios, datos de contacto ni observaciones.
 *
 * Las plantillas de WhatsApp se cargan en Meta con estos mismos textos (ver docs/NOTIFICACIONES.md):
 * si cambia uno acá, hay que actualizar la plantilla.
 */
public final class TextosNotificacion {

    static final String NUMERO = "numeroSeguimiento";
    static final String ESTADO = "estado";

    private static final String BAJA = "Podés dejar de recibir estos avisos desde tu perfil.";

    private TextosNotificacion() {
    }

    static Map<String, String> datos(String numeroSeguimiento, EstadoReclamo estado) {
        return Map.of(NUMERO, numeroSeguimiento, ESTADO, estado.name());
    }

    public static MensajeNotificacion armar(EventoNotificacion evento, Map<String, String> datos) {
        String numero = datos.get(NUMERO);
        String estado = nombreEstado(EstadoReclamo.valueOf(datos.get(ESTADO)));
        return switch (evento) {
            case RECLAMO_CREADO -> new MensajeNotificacion(evento,
                    "Recibimos tu reclamo " + numero,
                    "Recibimos tu reclamo de alumbrado " + numero + ". Te vamos a avisar cuando haya novedades. " + BAJA,
                    List.of(numero));
            case ESTADO_CAMBIADO -> new MensajeNotificacion(evento,
                    "Novedades de tu reclamo " + numero,
                    "Tu reclamo de alumbrado " + numero + " cambió de estado: " + estado + ". " + BAJA,
                    List.of(numero, estado));
            case REPARACION_REALIZADA -> new MensajeNotificacion(evento,
                    "Reparación realizada: reclamo " + numero,
                    "Se realizó la reparación de tu reclamo de alumbrado " + numero + ". " + BAJA,
                    List.of(numero));
        };
    }

    private static String nombreEstado(EstadoReclamo estado) {
        return switch (estado) {
            case PENDIENTE -> "Pendiente";
            case ASIGNADO -> "Asignado a una cuadrilla";
            case ESPERA_EDEA -> "En espera de EDEA";
            case ESPERA_MATERIAL -> "En espera de materiales";
            case RESUELTO -> "Resuelto";
            case CERRADO -> "Cerrado";
            case RECHAZADO -> "Rechazado";
        };
    }
}
