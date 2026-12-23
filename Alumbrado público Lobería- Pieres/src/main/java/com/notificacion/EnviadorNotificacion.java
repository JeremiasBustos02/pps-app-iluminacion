package com.notificacion;

/** Envío por un canal. Si no puede enviar, lanza una excepción y el proceso reintenta más tarde. */
public interface EnviadorNotificacion {

    CanalNotificacion canal();

    /** Queda guardado en notificacion.enviada_por. */
    String nombre();

    void enviar(String destino, MensajeNotificacion mensaje);
}
