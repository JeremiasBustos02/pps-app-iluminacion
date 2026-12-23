package com.notificacion;

import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

/**
 * WhatsApp Cloud API de Meta. Solo se crea con notificaciones.whatsapp.enabled=true.
 *
 * Probado únicamente contra un servidor simulado: validar con la cuenta real antes de activarlo
 * (docs/NOTIFICACIONES.md). Meta exige una plantilla aprobada para los avisos que inicia el municipio,
 * por eso se envía el nombre de la plantilla del evento y sus parámetros, no el texto.
 */
public class EnviadorWhatsapp implements EnviadorNotificacion {

    private final RestClient cliente;
    private final NotificacionProperties.Whatsapp config;

    public EnviadorWhatsapp(RestClient.Builder builder, NotificacionProperties.Whatsapp config) {
        this.cliente = builder
                .baseUrl(config.apiUrl())
                .defaultHeaders(h -> h.setBearerAuth(config.token()))
                .build();
        this.config = config;
    }

    @Override
    public CanalNotificacion canal() {
        return CanalNotificacion.WHATSAPP;
    }

    @Override
    public String nombre() {
        return "WHATSAPP";
    }

    @Override
    public void enviar(String destino, MensajeNotificacion mensaje) {
        List<Map<String, String>> parametros = mensaje.parametros().stream()
                .map(p -> Map.of("type", "text", "text", p))
                .toList();
        Map<String, Object> cuerpo = Map.of(
                "messaging_product", "whatsapp",
                "recipient_type", "individual",
                "to", destino.replace("+", ""),
                "type", "template",
                "template", Map.of(
                        "name", config.plantillas().get(mensaje.evento()),
                        "language", Map.of("code", config.idioma()),
                        "components", List.of(Map.of("type", "body", "parameters", parametros))));

        cliente.post()
                .uri("/{phoneNumberId}/messages", config.phoneNumberId())
                .contentType(MediaType.APPLICATION_JSON)
                .body(cuerpo)
                .retrieve()
                .toBodilessEntity();
    }
}
