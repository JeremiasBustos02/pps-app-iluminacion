package com.dto;

import com.entity.Reclamo;
import com.repository.HojaDeReclamoRow;
import lombok.Getter;

import java.util.Comparator;
import java.util.List;

/** Un reclamo visto desde una de sus hojas de ruta. */
@Getter
public class ReclamoDeHojaDTO extends ReclamoListadoDTO {

    /** La última hoja a la que se lo reasignó después de esta (null si no se reasignó). */
    private final HojaDeReclamoDTO pasoA;

    /** @param hojas todas las del reclamo, de la más nueva a la más vieja */
    public ReclamoDeHojaDTO(Reclamo reclamo, Long hojaId, List<HojaDeReclamoRow> hojas) {
        super(reclamo, hojas);
        // Cuenta el orden en que se asignó, no la fecha de la hoja: se puede reasignar a una con fecha anterior
        this.pasoA = hojas.stream().max(Comparator.comparing(HojaDeReclamoRow::asignacionId))
                .filter(ultima -> !ultima.hojaId().equals(hojaId))
                .map(HojaDeReclamoDTO::new).orElse(null);
    }

    /** Sigue abierto y a cargo de esta hoja. Es la misma regla que cuenta HojaDeRutaReclamoRepository.contarPorHoja. */
    public boolean quedaPendiente() {
        return pasoA == null && getEstado().esActivo();
    }
}
