package com.notificacion;

import com.enums.EstadoReclamo;

import java.util.List;
import java.util.Map;

/**
 * Todos los textos de las notificaciones. Los avisos (RF-12) solo llevan número de seguimiento y estado: nada de nombres,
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
            case RECUPERAR_PASSWORD -> throw new IllegalArgumentException("Se arma con recuperarPassword");
        };
    }

    /**
     * El token va después del # para que el navegador no lo envíe al servidor (no queda en el log de accesos).
     * No se nombra a la persona ni su DNI: el mail de la cuenta no está verificado y podría ser de otro.
     */
    public static MensajeNotificacion recuperarPassword(String frontendUrl, String token, long minutos) {
        return new MensajeNotificacion(EventoNotificacion.RECUPERAR_PASSWORD,
                "Restablecer tu contraseña",
                "Recibimos un pedido para restablecer la contraseña de tu cuenta de alumbrado público. "
                        + "Para elegir una nueva entrá acá:\n\n"
                        + frontendUrl + "/restablecer#token=" + token + "\n\n"
                        + "El link vence en " + minutos + " minutos y se puede usar una sola vez. "
                        + "Si no lo pediste vos, ignorá este mail: tu contraseña no cambia.",
                List.of(), token);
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
