package com.notificacion;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Implementación por defecto de cualquier canal: no envía nada, solo lo escribe en el log. Los secretos (el
 * token para restablecer la contraseña) se ocultan salvo en el perfil de desarrollo.
 */
public class EnviadorLog implements EnviadorNotificacion {

    public static final String NOMBRE = "LOG";

    private static final Logger log = LoggerFactory.getLogger(EnviadorLog.class);

    private final CanalNotificacion canal;
    private final boolean mostrarSecretos;

    public EnviadorLog(CanalNotificacion canal, boolean mostrarSecretos) {
        this.canal = canal;
        this.mostrarSecretos = mostrarSecretos;
    }

    @Override
    public CanalNotificacion canal() {
        return canal;
    }

    @Override
    public String nombre() {
        return NOMBRE;
    }

    @Override
    public void enviar(String destino, MensajeNotificacion mensaje) {
        log.info("[SIMULADO] {} a {}: {}", canal, Enmascarar.texto(destino),
                mostrarSecretos ? mensaje.texto() : mensaje.ocultarSecreto(mensaje.texto()));
    }
}
