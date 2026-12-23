package com.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("ReglaPassword: mínimo 8, una mayúscula, solo letras y números")
class ReglaPasswordTest {

    private static final String NOTA = " Usá solo letras y números: no se aceptan símbolos ni espacios.";

    private void rechaza(String password, String faltantes) {
        assertThatThrownBy(() -> ReglaPassword.validar(password))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("La contraseña no cumple: " + faltantes + "." + NOTA);
    }

    @ParameterizedTest
    @ValueSource(strings = {"Abcdefgh", "Abcdefg1", "ABCDEFGH", "1234567A", "Ñandú2025"})
    @DisplayName("acepta 8 o más letras y números con al menos una mayúscula")
    void acepta(String password) {
        assertThatCode(() -> ReglaPassword.validar(password)).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("rechaza 7 caracteres")
    void sieteCaracteres() {
        rechaza("Abcdef1", "mínimo 8 caracteres");
    }

    @Test
    @DisplayName("rechaza 8 caracteres sin mayúscula")
    void sinMayuscula() {
        rechaza("abcdefg1", "al menos una mayúscula");
    }

    @Test
    @DisplayName("rechaza solo números")
    void soloNumeros() {
        rechaza("12345678", "al menos una mayúscula");
    }

    @ParameterizedTest
    @ValueSource(strings = {"Abcdefg!", "Abcd efg1", "Abcdef-12"})
    @DisplayName("rechaza símbolos y espacios")
    void simbolos(String password) {
        rechaza(password, "solo letras y números");
    }

    @ParameterizedTest
    @NullAndEmptySource
    @DisplayName("rechaza vacía o nula indicando lo que falta")
    void vacia(String password) {
        rechaza(password, "mínimo 8 caracteres, al menos una mayúscula");
    }
}
