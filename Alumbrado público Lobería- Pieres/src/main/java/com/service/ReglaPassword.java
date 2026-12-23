package com.service;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Regla única de las contraseñas nuevas (registro, alta y cambio).
 * No se aplica al login: las cuentas anteriores conservan su contraseña.
 * El frontend repite la regla y los textos en frontend/src/utils/password.ts.
 */
public final class ReglaPassword {

    public static final int LARGO_MINIMO = 8;

    private static final String NOTA = "Usá solo letras y números: no se aceptan símbolos ni espacios.";

    private static final Pattern MAYUSCULA = Pattern.compile("\\p{Lu}");
    private static final Pattern SOLO_LETRAS_Y_NUMEROS = Pattern.compile("[\\p{L}0-9]*");

    private ReglaPassword() {
    }

    /** Lanza IllegalArgumentException, indicando qué falta, si la contraseña no cumple la regla. */
    public static void validar(String password) {
        String valor = password == null ? "" : password;
        List<String> faltantes = new ArrayList<>();
        if (valor.codePointCount(0, valor.length()) < LARGO_MINIMO) {
            faltantes.add("mínimo " + LARGO_MINIMO + " caracteres");
        }
        if (!MAYUSCULA.matcher(valor).find()) {
            faltantes.add("al menos una mayúscula");
        }
        if (!SOLO_LETRAS_Y_NUMEROS.matcher(valor).matches()) {
            faltantes.add("solo letras y números");
        }
        if (!faltantes.isEmpty()) {
            throw new IllegalArgumentException(
                    "La contraseña no cumple: " + String.join(", ", faltantes) + ". " + NOTA);
        }
    }
}
