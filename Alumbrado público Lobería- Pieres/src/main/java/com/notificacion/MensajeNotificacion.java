package com.notificacion;

import java.util.List;

/**
 * Aviso listo para enviar. Los {@code parametros} son los valores variables del texto, en orden
 * ({{1}}, {{2}}…): los usa WhatsApp, que envía una plantilla en lugar del texto. El {@code secreto} es la
 * parte del texto que no puede quedar en un log ni en la base (null si no hay).
 */
public record MensajeNotificacion(EventoNotificacion evento, String asunto, String texto, List<String> parametros,
                                  String secreto) {

    public MensajeNotificacion(EventoNotificacion evento, String asunto, String texto, List<String> parametros) {
        this(evento, asunto, texto, parametros, null);
    }

    String ocultarSecreto(String valor) {
        return secreto == null || valor == null ? valor : valor.replace(secreto, "***");
    }

    @Override
    public String toString() {
        return "MensajeNotificacion[evento=" + evento + "]";
    }
}
