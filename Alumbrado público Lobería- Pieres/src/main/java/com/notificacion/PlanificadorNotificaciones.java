package com.notificacion;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "notificaciones.proceso.enabled", matchIfMissing = true)
public class PlanificadorNotificaciones {

    private final ProcesadorNotificaciones procesador;

    public PlanificadorNotificaciones(ProcesadorNotificaciones procesador) {
        this.procesador = procesador;
    }

    @Scheduled(initialDelayString = "${notificaciones.proceso.intervalo-ms:30000}",
            fixedDelayString = "${notificaciones.proceso.intervalo-ms:30000}")
    public void enviarPendientes() {
        procesador.procesarPendientes();
    }
}
