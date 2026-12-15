package com.entity;

import jakarta.persistence.*;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@Entity
@Table(name = "reclamo_foto")
public class ReclamoFoto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "reclamo_id")
    private Reclamo reclamo;

    // Nombre aleatorio dentro de la carpeta de fotos; el nombre original del archivo no se guarda
    @Column(name = "nombre_archivo", nullable = false, unique = true, length = 50)
    private String nombreArchivo;

    @Column(name = "tipo_mime", nullable = false, length = 20)
    private String tipoMime;

    @Column(name = "tamanio_bytes", nullable = false)
    private Long tamanioBytes;

    @Column(name = "fecha_carga", nullable = false)
    private LocalDateTime fechaCarga = LocalDateTime.now();
}
