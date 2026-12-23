package com.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** Pedido de recuperación de contraseña. Guarda solo el hash del token, nunca el token. */
@Getter
@Setter
@Entity
@Table(name = "recuperacion_password")
public class RecuperacionPassword {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long dni;

    @Column(nullable = false)
    private String ip;

    @Column(nullable = false)
    private boolean limitado;

    // Null si el DNI no tiene cuenta, si la cuenta no tiene mail o si se superó el límite
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id")
    private Usuario usuario;

    @Column(name = "token_hash")
    private String tokenHash;

    @Column(name = "vence_at")
    private LocalDateTime venceAt;

    @Column(name = "usada_at")
    private LocalDateTime usadaAt;

    @Column(name = "anulada_at")
    private LocalDateTime anuladaAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
}