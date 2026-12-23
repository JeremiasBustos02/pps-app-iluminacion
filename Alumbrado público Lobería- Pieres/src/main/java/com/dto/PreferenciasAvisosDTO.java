package com.dto;

import com.entity.Usuario;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/** Avisos del vecino autenticado (RF-12). El mail y las fechas son de solo lectura. */
@Data
@NoArgsConstructor
public class PreferenciasAvisosDTO {

    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    private String email;
    private String celular;

    private boolean avisosEmail;
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    private LocalDateTime avisosEmailFecha;

    private boolean avisosWhatsapp;
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    private LocalDateTime avisosWhatsappFecha;

    public PreferenciasAvisosDTO(Usuario usuario) {
        this.email = usuario.getEmail();
        this.celular = usuario.getCelular();
        this.avisosEmail = usuario.isAvisosEmail();
        this.avisosEmailFecha = usuario.getAvisosEmailFecha();
        this.avisosWhatsapp = usuario.isAvisosWhatsapp();
        this.avisosWhatsappFecha = usuario.getAvisosWhatsappFecha();
    }
}
