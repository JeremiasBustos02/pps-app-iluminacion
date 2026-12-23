package com.controller;

import com.dto.PreferenciasAvisosDTO;
import com.service.PreferenciasAvisosService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

/** Datos propios del vecino autenticado: el usuario sale siempre del token (el "username" es el DNI, RF-03). */
@RestController
@RequestMapping("/api/perfil")
@PreAuthorize("hasRole('VECINO')")
public class PerfilController {

    @Autowired
    private PreferenciasAvisosService preferenciasAvisosService;

    @GetMapping("/notificaciones")
    public ResponseEntity<PreferenciasAvisosDTO> getNotificaciones(Authentication auth) {
        return ResponseEntity.ok(preferenciasAvisosService.obtener(Long.valueOf(auth.getName())));
    }

    @PutMapping("/notificaciones")
    public ResponseEntity<PreferenciasAvisosDTO> updateNotificaciones(Authentication auth,
                                                                      @RequestBody PreferenciasAvisosDTO dto) {
        return ResponseEntity.ok(preferenciasAvisosService.actualizar(Long.valueOf(auth.getName()), dto));
    }
}
