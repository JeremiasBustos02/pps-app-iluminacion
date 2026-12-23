package com.notificacion;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

import java.net.URI;
import java.time.Duration;

/**
 * Elige cómo se envía cada canal. Apagado (por defecto) solo se escribe en el log. Si se activa sin la
 * configuración necesaria la aplicación no arranca, en lugar de acumular avisos fallidos en silencio.
 */
@Configuration
@EnableScheduling
@EnableConfigurationProperties(NotificacionProperties.class)
public class NotificacionConfig {

    private static final String PERFIL_DESARROLLO = "dev";

    @Bean
    EnviadorNotificacion enviadorEmail(NotificacionProperties properties, ObjectProvider<JavaMailSender> mailSender,
                                       Environment env) {
        boolean desarrollo = env.acceptsProfiles(Profiles.of(PERFIL_DESARROLLO));
        NotificacionProperties.Email email = properties.email();
        if (!email.enabled()) {
            return new EnviadorLog(CanalNotificacion.EMAIL, desarrollo);
        }
        exigir(email.remitente(), "NOTIFICACIONES_EMAIL_REMITENTE");
        validarFrontendUrl(env.getProperty("app.frontend-url"), desarrollo);
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null) {
            throw falta("SPRING_MAIL_HOST");
        }
        return new EnviadorEmail(sender, email.remitente());
    }

    @Bean
    EnviadorNotificacion enviadorWhatsapp(NotificacionProperties properties) {
        NotificacionProperties.Whatsapp whatsapp = properties.whatsapp();
        if (!whatsapp.enabled()) {
            return new EnviadorLog(CanalNotificacion.WHATSAPP, false);
        }
        exigir(whatsapp.apiUrl(), "NOTIFICACIONES_WHATSAPP_API_URL");
        exigir(whatsapp.phoneNumberId(), "NOTIFICACIONES_WHATSAPP_PHONE_NUMBER_ID");
        exigir(whatsapp.token(), "NOTIFICACIONES_WHATSAPP_TOKEN");
        exigir(whatsapp.idioma(), "NOTIFICACIONES_WHATSAPP_IDIOMA");
        for (EventoNotificacion evento : EventoNotificacion.values()) {
            if (evento.esAviso()) {
                exigir(whatsapp.plantillas().get(evento), "NOTIFICACIONES_WHATSAPP_PLANTILLA_" + evento);
            }
        }

        SimpleClientHttpRequestFactory http = new SimpleClientHttpRequestFactory();
        http.setConnectTimeout(Duration.ofSeconds(10));
        http.setReadTimeout(Duration.ofSeconds(10));
        return new EnviadorWhatsapp(RestClient.builder().requestFactory(http), whatsapp);
    }

    // Con esta URL se arma el link para restablecer la contraseña: por http el token viajaría sin cifrar
    private static void validarFrontendUrl(String url, boolean desarrollo) {
        exigir(url, "APP_FRONTEND_URL");
        URI uri = URI.create(url.trim());
        boolean esquemaValido = "https".equals(uri.getScheme()) || desarrollo && "http".equals(uri.getScheme());
        if (!esquemaValido || uri.getHost() == null || uri.getRawQuery() != null || uri.getRawFragment() != null) {
            throw new IllegalStateException("APP_FRONTEND_URL tiene que ser la dirección https del frontend, "
                    + "por ejemplo https://alumbrado.municipio.gob.ar (ver docs/NOTIFICACIONES.md)");
        }
    }

    private static void exigir(String valor, String variable) {
        if (!StringUtils.hasText(valor)) {
            throw falta(variable);
        }
    }

    private static IllegalStateException falta(String variable) {
        return new IllegalStateException(
                "El canal de notificaciones está activado pero falta configurar " + variable + " (ver docs/NOTIFICACIONES.md)");
    }
}
