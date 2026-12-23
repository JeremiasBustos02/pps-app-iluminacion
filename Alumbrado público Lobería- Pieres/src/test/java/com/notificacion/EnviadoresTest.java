package com.notificacion;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

@DisplayName("Enviadores de mail y WhatsApp, sin servicios reales")
class EnviadoresTest {

    private static final MensajeNotificacion MENSAJE = new MensajeNotificacion(EventoNotificacion.ESTADO_CAMBIADO,
            "Asunto", "Texto", List.of("REC-2026-00042", "Asignado a una cuadrilla"));

    private MockRestServiceServer servidor;
    private EnviadorWhatsapp whatsapp;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        servidor = MockRestServiceServer.bindTo(builder).build();
        whatsapp = new EnviadorWhatsapp(builder, new NotificacionProperties.Whatsapp(true, "https://meta.invalid/v1", "111",
                "token-de-prueba", "es_AR", Map.of(EventoNotificacion.ESTADO_CAMBIADO, "plantilla_configurada")));
    }

    @Test
    @DisplayName("WhatsApp: envía la plantilla configurada para el evento con sus parámetros en orden")
    void plantillaDeWhatsapp() {
        servidor.expect(requestTo("https://meta.invalid/v1/111/messages"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer token-de-prueba"))
                .andExpect(content().json("""
                        {"messaging_product":"whatsapp","recipient_type":"individual","to":"5492262123456","type":"template",
                         "template":{"name":"plantilla_configurada","language":{"code":"es_AR"},
                           "components":[{"type":"body","parameters":[
                             {"type":"text","text":"REC-2026-00042"},
                             {"type":"text","text":"Asignado a una cuadrilla"}]}]}}""", true))
                .andRespond(withSuccess("{\"messages\":[{\"id\":\"wamid.X\"}]}", MediaType.APPLICATION_JSON));

        whatsapp.enviar("+5492262123456", MENSAJE);

        servidor.verify();
    }

    @Test
    @DisplayName("WhatsApp: un error de la API llega como excepción para que se reintente")
    void errorDeWhatsapp() {
        servidor.expect(requestTo("https://meta.invalid/v1/111/messages"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED).body("{\"error\":{}}").contentType(MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> whatsapp.enviar("+5492262123456", MENSAJE))
                .isInstanceOf(RestClientException.class)
                .hasMessageNotContaining("token-de-prueba");
    }

    @Test
    @DisplayName("mail: remitente configurado, un solo destinatario, asunto y texto")
    void mail() {
        JavaMailSender sender = mock(JavaMailSender.class);

        new EnviadorEmail(sender, "alumbrado@municipio.test").enviar("juana@mail.com", MENSAJE);

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(sender).send(captor.capture());
        SimpleMailMessage mail = captor.getValue();
        assertThat(mail.getFrom()).isEqualTo("alumbrado@municipio.test");
        assertThat(mail.getTo()).containsExactly("juana@mail.com");
        assertThat(mail.getCc()).isNull();
        assertThat(mail.getSubject()).isEqualTo("Asunto");
        assertThat(mail.getText()).isEqualTo("Texto");
    }
}
