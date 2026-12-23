package com.notificacion;

import java.util.regex.Pattern;

/**
 * Celulares argentinos en formato internacional: +549 + código de área + número (10 dígitos en total).
 * El frontend repite esta regla en utils/telefono.ts: si cambia una, cambiar la otra.
 */
public final class Telefono {

    public static final String MENSAJE_INVALIDO =
            "El celular no es válido. Escribilo con código de área, por ejemplo 2262 15-123456";

    private static final Pattern CARACTERES = Pattern.compile("[+]?[\\d\\s().-]+");
    private static final Pattern NACIONAL = Pattern.compile("(11|[23]\\d)\\d{8}");
    private static final Pattern NORMALIZADO = Pattern.compile("\\+549(11|[23]\\d)\\d{8}");

    private Telefono() {
    }

    public static boolean esNormalizado(String telefono) {
        return telefono != null && NORMALIZADO.matcher(telefono).matches();
    }

    /** Devuelve el celular como +549XXXXXXXXXX, o null si viene vacío. Rechaza lo que no pueda interpretar. */
    public static String normalizar(String telefono) {
        if (telefono == null || telefono.isBlank()) {
            return null;
        }
        String texto = telefono.trim();
        if (!CARACTERES.matcher(texto).matches()) {
            throw new IllegalArgumentException(MENSAJE_INVALIDO);
        }
        String d = texto.replaceAll("\\D", "");
        boolean internacional = texto.startsWith("+") || d.startsWith("00");
        if (d.startsWith("00")) {
            d = d.substring(2);
        }
        if (d.startsWith("54") && d.length() >= 12) {
            d = d.substring(2);
        } else if (internacional) {
            throw new IllegalArgumentException(MENSAJE_INVALIDO); // otro país
        }
        // Prefijos que no son parte del número: 9 (celular desde el exterior) y 0 (larga distancia).
        // Ningún código de área empieza con 9 ni con 0.
        if (d.startsWith("9")) {
            d = d.substring(1);
        }
        if (d.startsWith("0")) {
            d = d.substring(1);
        }
        d = sinQuince(d);
        if (!NACIONAL.matcher(d).matches()) {
            throw new IllegalArgumentException(MENSAJE_INVALIDO);
        }
        return "+549" + d;
    }

    /** Como {@link #normalizar}, pero si no lo puede interpretar deja el texto como vino. */
    public static String normalizarSiSePuede(String telefono) {
        try {
            return normalizar(telefono);
        } catch (IllegalArgumentException e) {
            return telefono;
        }
    }

    // El 15 va después del código de área (2, 3 o 4 dígitos) y suma dos dígitos a los 10 del número
    private static String sinQuince(String d) {
        if (d.length() != 12) {
            return d;
        }
        int desde = d.startsWith("11") ? 2 : 3;
        int hasta = d.startsWith("11") ? 2 : 4;
        for (int i = desde; i <= hasta; i++) {
            if (d.startsWith("15", i)) {
                return d.substring(0, i) + d.substring(i + 2);
            }
        }
        return d;
    }
}
