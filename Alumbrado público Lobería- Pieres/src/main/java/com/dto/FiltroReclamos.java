package com.dto;

import com.enums.EstadoReclamo;
import com.enums.NivelPrioridad;

import java.time.LocalDate;
import java.util.List;

/**
 * Filtros del listado de reclamos. Los que vienen en null, vacíos o en false no filtran.
 *
 * @param porAsignar los que necesitan una hoja de ruta: pendientes y sin atender
 */
public record FiltroReclamos(List<EstadoReclamo> estados, Long zonaId, Long tipoReclamoId, NivelPrioridad prioridad,
                             LocalDate desde, LocalDate hasta,
                             boolean vencidos, boolean sinAtender, boolean porAsignar, String texto) {

    public static FiltroReclamos conEstado(EstadoReclamo estado) {
        return new FiltroReclamos(List.of(estado), null, null, null, null, null, false, false, false, null);
    }

    public static FiltroReclamos soloVencidos() {
        return new FiltroReclamos(null, null, null, null, null, null, true, false, false, null);
    }

    public static FiltroReclamos soloSinAtender() {
        return new FiltroReclamos(null, null, null, null, null, null, false, true, false, null);
    }
}
