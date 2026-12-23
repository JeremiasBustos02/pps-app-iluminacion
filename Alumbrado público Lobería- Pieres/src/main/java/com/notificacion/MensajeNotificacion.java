package com.notificacion;

import java.util.List;

/**
 * Aviso listo para enviar. Los {@code parametros} son los valores variables del texto, en orden
 * ({{1}}, {{2}}…): los usa WhatsApp, que envía una plantilla en lugar del texto.
 */
public record MensajeNotificacion(EventoNotificacion evento, String asunto, String texto, List<String> parametros) {
}
