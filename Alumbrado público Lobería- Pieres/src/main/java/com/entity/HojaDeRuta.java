package com.entity;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Entity
public class HojaDeRuta {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "cuadrilla_id", nullable = false)
    private Cuadrilla cuadrilla;

    private LocalDateTime fecha;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    /** De hoy o futura, de una cuadrilla activa: algún técnico la va a ver. */
    public static boolean esVigente(LocalDateTime fecha, boolean cuadrillaActiva) {
        return cuadrillaActiva && fecha != null && !fecha.isBefore(LocalDate.now().atStartOfDay());
    }

    public boolean esVigente() {
        return esVigente(fecha, cuadrilla.getDeletedAt() == null);
    }

    @PreUpdate
    public void preUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}