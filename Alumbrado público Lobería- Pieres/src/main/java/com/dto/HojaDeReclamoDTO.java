package com.dto;

import com.repository.HojaDeReclamoRow;

import java.time.LocalDateTime;

/** Hoja de ruta por la que pasó un reclamo. {@code vigente}: de hoy o futura, de una cuadrilla activa. */
public record HojaDeReclamoDTO(Long id, LocalDateTime fecha, String cuadrilla, boolean vigente) {

    public HojaDeReclamoDTO(HojaDeReclamoRow fila) {
        this(fila.hojaId(), fila.fecha(), fila.cuadrilla(), fila.esVigente());
    }
}
