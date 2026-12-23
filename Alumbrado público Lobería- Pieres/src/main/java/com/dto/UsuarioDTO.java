package com.dto;

import com.enums.Rol;
import lombok.Data;

@Data
public class UsuarioDTO {
    private String nombre;
    private Rol rol;
    private String email;
    private String password;
    private Long dni;
    private String celular;
    private String calle;
    private Integer numeroCalle;
    private String referenciaDomicilio;

    // Consentimiento para recibir avisos (RF-12). Solo se toma en el autoregistro del vecino
    private boolean avisosEmail;
    private boolean avisosWhatsapp;

    // Solo se usa cuando el rol es TECNICO: cuadrilla a la que se lo asigna (RF-04)
    private Long cuadrillaId;
}
