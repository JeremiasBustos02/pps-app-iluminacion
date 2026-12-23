package com.notificacion;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.util.Map;

@ConfigurationProperties("notificaciones")
public record NotificacionProperties(@DefaultValue Email email, @DefaultValue Whatsapp whatsapp) {

    public record Email(@DefaultValue("false") boolean enabled, String remitente) {
    }

    /** {@code plantillas}: nombre de la plantilla aprobada en Meta para cada evento. */
    public record Whatsapp(
            @DefaultValue("false") boolean enabled,
            String apiUrl,
            String phoneNumberId,
            String token,
            String idioma,
            @DefaultValue Map<EventoNotificacion, String> plantillas) {

        // El toString de un record incluye todos los campos: se deja afuera el token
        @Override
        public String toString() {
            return "Whatsapp[enabled=" + enabled + ", apiUrl=" + apiUrl + ", plantillas=" + plantillas + "]";
        }
    }
}
