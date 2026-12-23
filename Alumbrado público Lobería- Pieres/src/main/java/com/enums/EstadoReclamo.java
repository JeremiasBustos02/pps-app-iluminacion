package com.enums;

import java.util.Set;

public enum EstadoReclamo {
    PENDIENTE(Set.of("ASIGNADO", "RECHAZADO")),
    ASIGNADO(Set.of("ESPERA_EDEA", "ESPERA_MATERIAL", "RESUELTO", "PENDIENTE")),
    // RF-17: solo se sale registrando la respuesta de EDEA (ReclamoService.registrarRespuestaEdea)
    ESPERA_EDEA(Set.of("ASIGNADO", "PENDIENTE", "RESUELTO")),
    // RF-18: bloqueado por falta de repuesto en stock
    ESPERA_MATERIAL(Set.of("ASIGNADO", "RESUELTO")),
    RESUELTO(Set.of("CERRADO", "ASIGNADO")),
    CERRADO(Set.of()),
    RECHAZADO(Set.of("PENDIENTE"));

    private final Set<String> transicionesValidas;

    EstadoReclamo(Set<String> transicionesValidas) {
        this.transicionesValidas = transicionesValidas;
    }

    // Un reclamo sigue activo hasta que se resuelve, se cierra o se rechaza (RF-05)
    public boolean esActivo() {
        return this == PENDIENTE || this == ASIGNADO || this == ESPERA_EDEA || this == ESPERA_MATERIAL;
    }

    /** Una cuadrilla lo tiene a cargo: debería estar en alguna hoja de ruta vigente. */
    public boolean enManosDeCuadrilla() {
        return this == ASIGNADO || this == ESPERA_MATERIAL;
    }

    /** RF-17: el plazo corre en todos los activos menos en ESPERA_EDEA, que lo pausa. */
    public boolean plazoCorriendo() {
        return esActivo() && this != ESPERA_EDEA;
    }

    public boolean puedeTransicionarA(EstadoReclamo destino) {
        return transicionesValidas.contains(destino.name());
    }
}
