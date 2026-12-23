package com.notificacion;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("Telefono: normalización de celulares argentinos")
class TelefonoTest {

    @ParameterizedTest(name = "{0} -> {1}")
    @CsvSource({
            "2262123456, +5492262123456",
            "02262 15-123456, +5492262123456",
            "2262 15 123456, +5492262123456",
            "(02262) 15-12-3456, +5492262123456",
            "+54 9 2262 12-3456, +5492262123456",
            "+5492262123456, +5492262123456",
            "5492262123456, +5492262123456",
            "0054 9 2262 123456, +5492262123456",
            "+54 2262 15 123456, +5492262123456",
            "+54 2262 123456, +5492262123456",
            "+54 9 02262 123456, +5492262123456",
            // Área de 3 dígitos (Mar del Plata) y de 2 (Buenos Aires)
            "0223 15 512-3456, +5492235123456",
            "223 512 3456, +5492235123456",
            "011 15 2345-6789, +5491123456789",
            "11 2345 6789, +5491123456789",
            // Un 15 que es parte del número no se toca
            "2262 151234, +5492262151234",
            "+54 9 11 1523 4567, +5491115234567",
    })
    void normaliza(String entrada, String esperado) {
        assertThat(Telefono.normalizar(entrada)).isEqualTo(esperado);
        assertThat(Telefono.esNormalizado(esperado)).isTrue();
        // Normalizar dos veces no lo cambia
        assertThat(Telefono.normalizar(esperado)).isEqualTo(esperado);
    }

    @ParameterizedTest(name = "rechaza \"{0}\"")
    @ValueSource(strings = {
            "123456", "15 123456", "15 1234 5678", "226212345", "22621234567", "+1 415 555 2671",
            "+34 612 345 678", "+598 99 123 456", "4262 123456", "no tengo", "2262-12345a", "2262123456 int 4", "+"
    })
    void rechaza(String entrada) {
        assertThatThrownBy(() -> Telefono.normalizar(entrada))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("código de área");
        assertThat(Telefono.normalizarSiSePuede(entrada)).isEqualTo(entrada);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "   "})
    void vacioEsNull(String entrada) {
        assertThat(Telefono.normalizar(entrada)).isNull();
    }

    @Test
    void soloElFormatoFinalCuentaComoNormalizado() {
        assertThat(Telefono.esNormalizado(null)).isFalse();
        assertThat(Telefono.esNormalizado("2262123456")).isFalse();
        assertThat(Telefono.esNormalizado("+542262123456")).isFalse();
    }
}
