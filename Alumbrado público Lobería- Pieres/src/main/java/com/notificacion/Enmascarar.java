package com.notificacion;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Oculta mails y teléfonos antes de escribirlos en un log o en la columna de error. */
public final class Enmascarar {

    private static final Pattern MAIL = Pattern.compile("[^\\s@<>\"']+@[^\\s@<>\"',;]+");
    private static final Pattern TELEFONO = Pattern.compile("\\+?\\d(?:[ ().-]{0,2}\\d){7,}");

    private Enmascarar() {
    }

    /** vecino@mail.com -> v***@mail.com */
    public static String mail(String mail) {
        if (mail == null || mail.isBlank()) {
            return "(sin mail)";
        }
        int arroba = mail.lastIndexOf('@');
        return arroba < 1 ? "***" : mail.charAt(0) + "***" + mail.substring(arroba);
    }

    /** +5492262123456 -> ***3456 */
    public static String telefono(String telefono) {
        if (telefono == null || telefono.isBlank()) {
            return "(sin teléfono)";
        }
        String digitos = telefono.replaceAll("\\D", "");
        return digitos.length() < 8 ? "***" : "***" + digitos.substring(digitos.length() - 4);
    }

    /** Enmascara todos los mails y teléfonos que aparezcan en un texto, como el mensaje de un error. */
    public static String texto(String texto) {
        if (texto == null) {
            return null;
        }
        String sinMails = MAIL.matcher(texto).replaceAll(m -> Matcher.quoteReplacement(mail(m.group())));
        return TELEFONO.matcher(sinMails).replaceAll(m -> Matcher.quoteReplacement(telefono(m.group())));
    }
}
