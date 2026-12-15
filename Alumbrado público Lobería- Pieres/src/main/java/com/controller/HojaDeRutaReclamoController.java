package com.controller;

import org.springframework.security.access.prepost.PreAuthorize;
import com.entity.HojaDeRutaReclamo;
import com.service.HojaDeRutaReclamoService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import com.dto.HojaDeRutaReclamoBatchDTO;

import java.util.List;

@RestController
@RequestMapping("/api/hoja-ruta-reclamos")
@PreAuthorize("hasRole('ADMINISTRADOR')") // armar hojas de ruta es tarea del Administrador
public class HojaDeRutaReclamoController {

    @Autowired
    private HojaDeRutaReclamoService hojaDeRutaReclamoService;

    @GetMapping("/hoja/{hojaDeRutaId}")
    public ResponseEntity<List<HojaDeRutaReclamo>> getByHoja(@PathVariable Long hojaDeRutaId) {
        return ResponseEntity.ok(hojaDeRutaReclamoService.findByHojaDeRuta(hojaDeRutaId));
    }

    @PostMapping
    public ResponseEntity<HojaDeRutaReclamo> addReclamo(@RequestBody HojaDeRutaReclamo hojaDeRutaReclamo) {
        return ResponseEntity.status(HttpStatus.CREATED).body(hojaDeRutaReclamoService.addReclamoToHoja(hojaDeRutaReclamo));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> removeReclamo(@PathVariable Long id) {
        hojaDeRutaReclamoService.removeReclamoFromHoja(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/batch")
    public ResponseEntity<List<HojaDeRutaReclamo>> addReclamosBatch(@RequestBody HojaDeRutaReclamoBatchDTO dto) {
        List<HojaDeRutaReclamo> creados = hojaDeRutaReclamoService.addReclamosBatch(dto.getHojaDeRutaId(), dto.getReclamoIds());
        return ResponseEntity.status(HttpStatus.CREATED).body(creados);
    }

}