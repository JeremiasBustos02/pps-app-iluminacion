package com.entity;

import com.enums.Rol;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.notificacion.CanalNotificacion;
import jakarta.persistence.*;
import lombok.Data;
import org.hibernate.annotations.DynamicUpdate;
import java.time.LocalDateTime;

@Data
@Entity
@DynamicUpdate // guarda solo lo que cambió: una edición simultánea no puede restaurar una contraseña anterior
public class Usuario {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String nombre;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Rol rol = Rol.VECINO; // Rol por defecto si se registra un usuario nuevo

    @Column(nullable = false, unique = true)
    private String email;

    @JsonIgnore
    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    // Tiene que coincidir con la del JWT: al cambiar la contraseña aumenta y cierra las sesiones abiertas
    @JsonIgnore
    @Column(name = "version_sesion", nullable = false)
    private int versionSesion = 0;

    @Column(nullable = false, unique = true)
    private Long dni; // Credencial de acceso (RF-03)

    // Normalizado como +549XXXXXXXXXX cuando se pudo interpretar (com.notificacion.Telefono)
    private String celular;
    private String calle;

    @Column(name = "numero_calle")
    private Integer numeroCalle;

    @Column(name = "referencia_domicilio")
    private String referenciaDomicilio;

    // RF-12: consentimiento para recibir avisos, por canal, con la fecha en que se dio (null si no lo hay)
    @Column(name = "avisos_email", nullable = false)
    private boolean avisosEmail = false;

    @Column(name = "avisos_email_fecha")
    private LocalDateTime avisosEmailFecha;

    @Column(name = "avisos_whatsapp", nullable = false)
    private boolean avisosWhatsapp = false;

    @Column(name = "avisos_whatsapp_fecha")
    private LocalDateTime avisosWhatsappFecha;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    /** Cambia la contraseña e invalida las sesiones emitidas hasta ahora. */
    public void cambiarPassword(String nuevoHash) {
        passwordHash = nuevoHash;
        versionSesion++;
    }

    /** Da o retira el consentimiento de un canal. Si ya estaba dado conserva la fecha original. */
    public void consentirAvisos(CanalNotificacion canal, boolean acepta) {
        boolean yaAceptaba = canal == CanalNotificacion.EMAIL ? avisosEmail : avisosWhatsapp;
        if (acepta && yaAceptaba) {
            return;
        }
        LocalDateTime fecha = acepta ? LocalDateTime.now() : null;
        if (canal == CanalNotificacion.EMAIL) {
            avisosEmail = acepta;
            avisosEmailFecha = fecha;
        } else {
            avisosWhatsapp = acepta;
            avisosWhatsappFecha = fecha;
        }
    }

    @PreUpdate
    public void preUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}