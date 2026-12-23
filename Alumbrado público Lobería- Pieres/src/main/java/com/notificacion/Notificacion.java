package com.notificacion;

import com.entity.Usuario;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.Map;

/** Aviso pendiente o ya procesado (outbox, RF-12). */
@Getter
@Setter
@Entity
public class Notificacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private CanalNotificacion canal;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EventoNotificacion evento;

    // Datos para armar el texto (ver TextosNotificacion); nunca datos personales
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    private Map<String, String> datos;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EstadoNotificacion estado = EstadoNotificacion.PENDIENTE;

    @Column(nullable = false)
    private int intentos = 0;

    @Column(name = "proximo_intento", nullable = false)
    private LocalDateTime proximoIntento = LocalDateTime.now();

    @Column(length = 500)
    private String error;

    // Con qué se envió: LOG significa que fue simulada
    @Column(name = "enviada_por")
    private String enviadaPor;

    @Column(name = "enviada_at")
    private LocalDateTime enviadaAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PreUpdate
    public void preUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
