package com.notificacion;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.mail.MailSenderAutoConfiguration;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@ExtendWith(OutputCaptureExtension.class)
@DisplayName("NotificacionConfig: todo apagado por defecto y activación por propiedades")
class NotificacionConfigTest {

    // Lee el application.properties real: prueba los valores que se van a usar
    private final ApplicationContextRunner contexto = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withConfiguration(AutoConfigurations.of(MailSenderAutoConfiguration.class))
            .withUserConfiguration(NotificacionConfig.class);

    private static final String[] WHATSAPP_COMPLETO = {
            "NOTIFICACIONES_WHATSAPP_ENABLED=true",
            "NOTIFICACIONES_WHATSAPP_PHONE_NUMBER_ID=111",
            "NOTIFICACIONES_WHATSAPP_TOKEN=token-de-prueba",
            "NOTIFICACIONES_WHATSAPP_PLANTILLA_RECLAMO_CREADO=creado_v2",
            "NOTIFICACIONES_WHATSAPP_PLANTILLA_ESTADO_CAMBIADO=estado_v2",
            "NOTIFICACIONES_WHATSAPP_PLANTILLA_REPARACION_REALIZADA=reparado_v2",
    };

    @Test
    @DisplayName("con todo apagado los dos canales solo escriben en el log, con el destino enmascarado")
    void apagadoPorDefecto(CapturedOutput salida) {
        contexto.run(ctx -> {
            assertThat(ctx).hasNotFailed();
            var enviadores = ctx.getBeansOfType(EnviadorNotificacion.class).values();
            assertThat(enviadores).hasSize(2).allMatch(e -> e instanceof EnviadorLog);
            assertThat(enviadores).extracting(EnviadorNotificacion::canal)
                    .containsExactlyInAnyOrder(CanalNotificacion.values());

            MensajeNotificacion m = new MensajeNotificacion(EventoNotificacion.RECLAMO_CREADO, "a", "texto del aviso", List.of());
            enviadores.forEach(e -> e.enviar(
                    e.canal() == CanalNotificacion.EMAIL ? "juana@mail.com" : "+5492262123456", m));
        });
        assertThat(salida).contains("[SIMULADO] EMAIL a j***@mail.com", "[SIMULADO] WHATSAPP a ***3456", "texto del aviso")
                .doesNotContain("juana@mail.com", "5492262123456");
    }

    @Test
    @DisplayName("activar un canal sin su configuración no deja arrancar y dice qué falta")
    void activadoSinConfigurar() {
        contexto.withPropertyValues("NOTIFICACIONES_WHATSAPP_ENABLED=true")
                .run(ctx -> assertThat(ctx).getFailure().rootCause()
                        .hasMessageContaining("NOTIFICACIONES_WHATSAPP_PHONE_NUMBER_ID"));
        contexto.withPropertyValues(WHATSAPP_COMPLETO)
                .withPropertyValues("NOTIFICACIONES_WHATSAPP_PLANTILLA_ESTADO_CAMBIADO=")
                .run(ctx -> assertThat(ctx).getFailure().rootCause()
                        .hasMessageContaining("NOTIFICACIONES_WHATSAPP_PLANTILLA_ESTADO_CAMBIADO"));
        contexto.withPropertyValues("NOTIFICACIONES_EMAIL_ENABLED=true", "NOTIFICACIONES_EMAIL_REMITENTE=a@b.test")
                .run(ctx -> assertThat(ctx).getFailure().rootCause().hasMessageContaining("SPRING_MAIL_HOST"));
    }

    @Test
    @DisplayName("con la configuración completa se crea el enviador real de cada canal")
    void activado() {
        contexto.withPropertyValues(WHATSAPP_COMPLETO)
                .withPropertyValues("NOTIFICACIONES_EMAIL_ENABLED=true", "NOTIFICACIONES_EMAIL_REMITENTE=a@b.test",
                        "spring.mail.host=smtp.invalid")
                .run(ctx -> {
                    assertThat(ctx.getBean("enviadorEmail")).isInstanceOf(EnviadorEmail.class);
                    assertThat(ctx.getBean("enviadorWhatsapp")).isInstanceOf(EnviadorWhatsapp.class);
                    var whatsapp = ctx.getBean(NotificacionProperties.class).whatsapp();
                    assertThat(whatsapp.plantillas()).containsEntry(EventoNotificacion.REPARACION_REALIZADA, "reparado_v2");
                    assertThat(whatsapp.toString()).doesNotContain("token-de-prueba");
                });
    }
}
