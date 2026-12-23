package com.controller;

import com.dto.ReclamoFotoDTO;
import com.service.ReclamoFotoService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

// Todos exigen sesión; qué reclamo puede ver o modificar cada persona lo decide el service
@RestController
@RequestMapping("/api/reclamos/{reclamoId}/fotos")
public class ReclamoFotoController {

    @Autowired
    private ReclamoFotoService fotoService;

    @PostMapping
    @PreAuthorize("hasAnyRole('VECINO', 'ADMINISTRADOR')")
    public ResponseEntity<ReclamoFotoDTO> subir(@PathVariable Long reclamoId,
                                                @RequestParam("foto") MultipartFile foto,
                                                Authentication auth) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ReclamoFotoDTO(fotoService.guardar(reclamoId, foto, auth)));
    }

    @GetMapping
    public List<ReclamoFotoDTO> listar(@PathVariable Long reclamoId, Authentication auth) {
        return fotoService.listar(reclamoId, auth).stream().map(ReclamoFotoDTO::new).toList();
    }

    @GetMapping("/{fotoId}")
    public ResponseEntity<byte[]> ver(@PathVariable Long reclamoId, @PathVariable Long fotoId, Authentication auth) {
        ReclamoFotoService.Archivo archivo = fotoService.leer(reclamoId, fotoId, auth);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(archivo.tipoMime()))
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(archivo.datos());
    }
}
