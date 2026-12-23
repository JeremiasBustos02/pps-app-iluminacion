package com.repository;

import com.enums.EstadoReclamo;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Una hoja de ruta en la que está (o estuvo) un reclamo. */
public record HojaDeReclamoRow(Long reclamoId, Long hojaId, LocalDateTime fecha, String cuadrilla,
                               boolean cuadrillaActiva) {

    /** De hoy o futura, de una cuadrilla activa: algún técnico la va a ver. */
    public boolean esVigente() {
        return cuadrillaActiva && fecha != null && !fecha.isBefore(LocalDate.now().atStartOfDay());
    }

    /**
     * El reclamo figura en manos de una cuadrilla pero ninguna lo tiene en una hoja vigente, así que nadie lo va a
     * atender. Es la misma regla que filtra ReclamoListadoRepository.SIN_ATENDER.
     */
    public static boolean sinAtender(EstadoReclamo estado, List<HojaDeReclamoRow> hojas) {
        return estado != null && estado.enManosDeCuadrilla() && hojas.stream().noneMatch(HojaDeReclamoRow::esVigente);
    }
}
