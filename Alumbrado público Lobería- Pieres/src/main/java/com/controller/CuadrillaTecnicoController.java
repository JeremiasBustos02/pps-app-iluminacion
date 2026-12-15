package com.controller;

import com.dto.CuadrillaTecnicoRequest;
import com.entity.CuadrillaTecnico;
import com.service.CuadrillaTecnicoService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/cuadrilla-tecnicos")
@PreAuthorize("hasRole('ADMINISTRADOR')")
public class CuadrillaTecnicoController {

    @Autowired
    private CuadrillaTecnicoService cuadrillaTecnicoService;

    @GetMapping("/cuadrilla/{cuadrillaId}")
    public ResponseEntity<List<CuadrillaTecnico>> getByCuadrilla(@PathVariable Long cuadrillaId) {
        return ResponseEntity.ok(cuadrillaTecnicoService.findByCuadrilla(cuadrillaId));
    }

    @PostMapping
    public ResponseEntity<CuadrillaTecnico> assign(@RequestBody CuadrillaTecnicoRequest cuadrillaTecnico) {
        return ResponseEntity.status(HttpStatus.CREATED).body(cuadrillaTecnicoService.assignTecnico(cuadrillaTecnico));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> remove(@PathVariable Long id) {
        cuadrillaTecnicoService.removeTecnico(id);
        return ResponseEntity.noContent().build();
    }

    // Desasigna al técnico de la cuadrilla sin dar de baja al usuario
    @DeleteMapping("/cuadrilla/{cuadrillaId}/tecnico/{tecnicoId}")
    public ResponseEntity<Void> removeFromCuadrilla(@PathVariable Long cuadrillaId, @PathVariable Long tecnicoId) {
        cuadrillaTecnicoService.quitarTecnico(cuadrillaId, tecnicoId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/tecnico/{tecnicoId}")
    public ResponseEntity<List<CuadrillaTecnico>> getByTecnico(
            @PathVariable Long tecnicoId) {

        return ResponseEntity.ok(
                cuadrillaTecnicoService.findByUsuario(tecnicoId)
        );
    }
}