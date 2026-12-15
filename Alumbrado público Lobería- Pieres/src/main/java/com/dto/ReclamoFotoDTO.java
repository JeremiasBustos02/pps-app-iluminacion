package com.dto;

import com.entity.ReclamoFoto;

import java.time.LocalDateTime;

public record ReclamoFotoDTO(Long id, String tipoMime, Long tamanioBytes, LocalDateTime fechaCarga) {

    public ReclamoFotoDTO(ReclamoFoto foto) {
        this(foto.getId(), foto.getTipoMime(), foto.getTamanioBytes(), foto.getFechaCarga());
    }
}
