package com.notificacion;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("Enmascarar: sin mails ni teléfonos completos en los logs")
class EnmascararTest {

    @Test
    void mailYTelefono() {
        assertThat(Enmascarar.mail("juana@mail.com")).isEqualTo("j***@mail.com");
        assertThat(Enmascarar.telefono("+5492262123456")).isEqualTo("***3456");
        assertThat(Enmascarar.mail(null)).isEqualTo("(sin mail)");
        assertThat(Enmascarar.telefono(" ")).isEqualTo("(sin teléfono)");
        assertThat(Enmascarar.telefono("1234")).isEqualTo("***");
    }

    @Test
    void dentroDeUnMensajeDeError() {
        String error = "550 <juana.perez@mail.com> rejected; to=5492262123456, alt +54 9 2262 12-3456 $1";

        assertThat(Enmascarar.texto(error))
                .isEqualTo("550 <j***@mail.com> rejected; to=***3456, alt ***3456 $1");
        assertThat(Enmascarar.texto(null)).isNull();
    }
}
