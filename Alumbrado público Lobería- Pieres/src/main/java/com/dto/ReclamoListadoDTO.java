package com.dto;

import com.entity.Reclamo;
import com.enums.EstadoReclamo;
import com.repository.HojaDeReclamoRow;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

/** Un reclamo en el listado del administrador. */
@Data
public class ReclamoListadoDTO {
    private Long id;
    private String numeroSeguimiento;
    private EstadoReclamo estado;
    private LocalDateTime fecha;
    private LocalDateTime slaPausadoDesde;
    // Igual que en ReclamoResponseDTO: con el plazo en pausa no hay fecha estimada
    private LocalDateTime fechaEstimadaResolucion;
    private boolean vencido;
    private boolean sinAtender;
    private Long tipoReclamoId;
    private String tipoReclamoNombre;
    private Integer prioridad;
    private Long luminariaId;
    private String zona;
    private String usuarioNombre;
    // La hoja vigente o, si no hay, la última en la que estuvo (null si nunca estuvo en una)
    private HojaDeReclamoDTO hoja;

    /** @param hojas las del reclamo, de la más nueva a la más vieja */
    public ReclamoListadoDTO(Reclamo reclamo, List<HojaDeReclamoRow> hojas) {
        this.id = reclamo.getId();
        this.numeroSeguimiento = reclamo.getNumeroSeguimiento();
        this.estado = reclamo.getEstado();
        this.fecha = reclamo.getFecha();
        this.slaPausadoDesde = reclamo.getSlaPausadoDesde();
        this.fechaEstimadaResolucion = this.slaPausadoDesde != null ? null : reclamo.getFechaLimite();
        this.vencido = reclamo.estaVencido();
        this.sinAtender = HojaDeReclamoRow.sinAtender(reclamo.getEstado(), hojas);
        if (reclamo.getTipoReclamo() != null) {
            this.tipoReclamoId = reclamo.getTipoReclamo().getId();
            this.tipoReclamoNombre = reclamo.getTipoReclamo().getNombre();
            this.prioridad = reclamo.getTipoReclamo().getPrioridad();
        }
        if (reclamo.getLuminaria() != null) {
            this.luminariaId = reclamo.getLuminaria().getId();
            if (reclamo.getLuminaria().getZona() != null) {
                this.zona = reclamo.getLuminaria().getZona().getNombre();
            }
        }
        if (reclamo.getUsuario() != null) {
            this.usuarioNombre = reclamo.getUsuario().getNombre();
        }
        this.hoja = hojas.stream().filter(HojaDeReclamoRow::esVigente).findFirst()
                .or(() -> hojas.stream().findFirst())
                .map(HojaDeReclamoDTO::new).orElse(null);
    }
}
