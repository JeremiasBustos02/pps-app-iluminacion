package com.service;

import java.util.regex.Pattern;

/**
 * Regla única del DNI y el email de las cuentas (registro, alta y cambio por el administrador).
 * No se aplica al login ni a los datos ya guardados: las cuentas anteriores siguen funcionando.
 * El frontend repite la regla y los textos en frontend/src/utils/datosPersonales.ts.
 */
public final class ReglaDatosPersonales {

    // 7 u 8 dígitos
    private static final long DNI_MINIMO = 1_000_000L;
    private static final long DNI_MAXIMO = 99_999_999L;

    /** El largo de la columna usuario.email. */
    static final int EMAIL_LARGO_MAXIMO = 150;

    // nombre@dominio.algo: sin espacios, sin puntos seguidos y con una terminación de dos letras o más
    private static final Pattern EMAIL = Pattern.compile(
            "[A-Za-z0-9_%+&'-]+(\\.[A-Za-z0-9_%+&'-]+)*@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\\.)+[A-Za-z]{2,}");

    private ReglaDatosPersonales() {
    }

    /** Lanza IllegalArgumentException si falta el DNI o no tiene 7 u 8 dígitos. */
    public static void validarDni(Long dni) {
        if (dni == null) {
            throw new IllegalArgumentException("El DNI es obligatorio");
        }
        if (dni < DNI_MINIMO || dni > DNI_MAXIMO) {
            throw new IllegalArgumentException("El DNI no es válido. Tiene que tener 7 u 8 números");
        }
    }

    /** Lanza IllegalArgumentException si falta el email o no tiene un formato razonable. */
    public static void validarEmail(String email) {
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("El email es obligatorio");
        }
        if (email.length() > EMAIL_LARGO_MAXIMO || !EMAIL.matcher(email).matches()) {
            throw new IllegalArgumentException(
                    "El email no es válido. Escribilo completo, por ejemplo nombre@gmail.com");
        }
    }
}
