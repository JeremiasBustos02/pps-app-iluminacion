package com.dto;

import java.util.List;

/** Una hoja de ruta con sus reclamos, de mayor a menor prioridad. */
public record HojaDetalleDTO(HojaListadoDTO hoja, List<ReclamoDeHojaDTO> reclamos) {
}
