package com.dto;

import java.time.LocalDate;
import java.util.List;

/** Hoja de ruta nueva con los reclamos que va a llevar. */
public record NuevaHojaRequest(Long cuadrillaId, LocalDate fecha, List<Long> reclamoIds) {
}
