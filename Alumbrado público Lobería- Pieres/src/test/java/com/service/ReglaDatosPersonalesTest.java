package com.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("ReglaDatosPersonales: DNI de 7 u 8 dígitos y email con formato válido")
class ReglaDatosPersonalesTest {

    @ParameterizedTest
    @ValueSource(longs = {1_000_000L, 5_123_456L, 30_111_222L, 99_999_999L})
    void aceptaDni(long dni) {
        assertThatCode(() -> ReglaDatosPersonales.validarDni(dni)).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @ValueSource(longs = {-30_111_222L, 0L, 1L, 999_999L, 100_000_000L, 20_301_112_223L})
    void rechazaDni(long dni) {
        assertThatThrownBy(() -> ReglaDatosPersonales.validarDni(dni))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("El DNI no es válido. Tiene que tener 7 u 8 números");
    }

    @Test
    void dniObligatorio() {
        assertThatThrownBy(() -> ReglaDatosPersonales.validarDni(null)).hasMessage("El DNI es obligatorio");
    }

    @ParameterizedTest
    @ValueSource(strings = {"juana@gmail.com", "Juana.Perez+luz@loberia.gob.ar", "o'brien_1@sub.mi-dominio.com.ar", "a@b.co"})
    void aceptaEmail(String email) {
        assertThatCode(() -> ReglaDatosPersonales.validarEmail(email)).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @ValueSource(strings = {"a@b", "juana", "juana@", "@gmail.com", "juana@gmail", "juana@gmail.", "juana@gmail.c",
            "juana@gmail,com", "juana@@gmail.com", "juana@gmail..com", "juana..perez@gmail.com", ".juana@gmail.com",
            "juana.@gmail.com", "juana perez@gmail.com", " juana@gmail.com", "juana@gmail.com\n", "juana@-gmail.com",
            "juana@gmail.com, otra@gmail.com"})
    void rechazaEmail(String email) {
        assertThatThrownBy(() -> ReglaDatosPersonales.validarEmail(email))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageStartingWith("El email no es válido");
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "  "})
    void emailObligatorio(String email) {
        assertThatThrownBy(() -> ReglaDatosPersonales.validarEmail(email)).hasMessage("El email es obligatorio");
    }

    @Test
    @DisplayName("el email no puede superar el largo de la columna")
    void emailLargo() {
        String dominio = "@gmail.com";
        String justo = "a".repeat(ReglaDatosPersonales.EMAIL_LARGO_MAXIMO - dominio.length()) + dominio;
        assertThatCode(() -> ReglaDatosPersonales.validarEmail(justo)).doesNotThrowAnyException();
        assertThatThrownBy(() -> ReglaDatosPersonales.validarEmail("a" + justo)).hasMessageContaining("no es válido");
    }
}
