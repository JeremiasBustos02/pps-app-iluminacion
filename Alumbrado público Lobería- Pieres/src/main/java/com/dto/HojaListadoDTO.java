package com.dto;

import com.entity.HojaDeRuta;

import java.time.LocalDateTime;

/**
 * Una hoja de ruta en el listado del administrador.
 *
 * @param vigente    de hoy o futura, de una cuadrilla activa
 * @param reclamos   cuántos se le asignaron
 * @param pendientes cuántos siguen abiertos sin haber pasado a otra hoja
 */
public record HojaListadoDTO(Long id, LocalDateTime fecha, Long cuadrillaId, String cuadrilla, boolean vigente,
                             long reclamos, long pendientes) {

    public HojaListadoDTO(HojaDeRuta hoja, long reclamos, long pendientes) {
        this(hoja.getId(), hoja.getFecha(), hoja.getCuadrilla().getId(), hoja.getCuadrilla().getNombre(),
                hoja.esVigente(), reclamos, pendientes);
    }
}
