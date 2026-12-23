package com.repository;

/** Cuántos reclamos tiene una hoja de ruta y cuántos siguen pendientes en ella. */
public record ConteoDeHojaRow(Long hojaId, Long total, Long pendientes) {
}
