package com.dto;

import com.entity.Reclamo;
import com.enums.EstadoReclamo;
import lombok.Data;

import java.time.LocalDateTime;

// Aviso de reclamo ya cargado sobre una luminaria: lo ve cualquier sesión, así que no lleva
// datos del autor ni su observación
@Data
public class ReclamoActivoDTO {
    private String numeroSeguimiento;
    private EstadoReclamo estado;
    private String tipoReclamoNombre;
    private LocalDateTime fecha;

    public ReclamoActivoDTO(Reclamo reclamo) {
        this.numeroSeguimiento = reclamo.getNumeroSeguimiento();
        this.estado = reclamo.getEstado();
        this.fecha = reclamo.getFecha();
        if (reclamo.getTipoReclamo() != null) {
            this.tipoReclamoNombre = reclamo.getTipoReclamo().getNombre();
        }
    }
}
