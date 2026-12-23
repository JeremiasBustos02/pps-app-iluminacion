package com.repository;

import com.entity.HojaDeRuta;
import com.enums.EstadoReclamo;

import java.time.LocalDateTime;
import java.util.List;

/** Una hoja de ruta en la que está (o estuvo) un reclamo. Un {@code asignacionId} mayor es una asignación posterior. */
public record HojaDeReclamoRow(Long asignacionId, Long reclamoId, Long hojaId, LocalDateTime fecha, String cuadrilla,
                               boolean cuadrillaActiva) {

    public boolean esVigente() {
        return HojaDeRuta.esVigente(fecha, cuadrillaActiva);
    }

    /**
     * El reclamo figura en manos de una cuadrilla pero ninguna lo tiene en una hoja vigente, así que nadie lo va a
     * atender. Es la misma regla que filtra ReclamoListadoRepository.SIN_ATENDER.
     */
    public static boolean sinAtender(EstadoReclamo estado, List<HojaDeReclamoRow> hojas) {
        return estado != null && estado.enManosDeCuadrilla() && hojas.stream().noneMatch(HojaDeReclamoRow::esVigente);
    }
}
