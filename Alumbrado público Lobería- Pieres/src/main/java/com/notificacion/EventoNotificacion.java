package com.notificacion;

public enum EventoNotificacion {
    RECLAMO_CREADO(true),
    ESTADO_CAMBIADO(true),
    REPARACION_REALIZADA(true),
    RECUPERAR_PASSWORD(false);

    private final boolean aviso;

    EventoNotificacion(boolean aviso) {
        this.aviso = aviso;
    }

    /**
     * Los avisos de reclamos (RF-12) dependen del consentimiento y pueden salir por WhatsApp. Los que no son
     * avisos responden a un pedido del usuario: no dependen del consentimiento y salen solo por mail.
     */
    public boolean esAviso() {
        return aviso;
    }
}
