package com.dto;

import java.time.LocalDate;

/** Filtros del listado de hojas de ruta. Los que vienen en null no filtran; los dos días del rango entran. */
public record FiltroHojas(LocalDate desde, LocalDate hasta, Long cuadrillaId) {
}
