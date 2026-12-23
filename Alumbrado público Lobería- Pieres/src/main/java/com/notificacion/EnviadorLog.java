package com.notificacion;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Implementación por defecto de cualquier canal: no envía nada, solo lo escribe en el log. */
public class EnviadorLog implements EnviadorNotificacion {

    public static final String NOMBRE = "LOG";

    private static final Logger log = LoggerFactory.getLogger(EnviadorLog.class);

    private final CanalNotificacion canal;

    public EnviadorLog(CanalNotificacion canal) {
        this.canal = canal;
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
        log.info("[SIMULADO] {} a {}: {}", canal, Enmascarar.texto(destino), mensaje.texto());
    }
}
