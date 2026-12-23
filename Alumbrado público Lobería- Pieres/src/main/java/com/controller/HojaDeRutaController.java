package com.controller;

import com.dto.FiltroHojas;
import com.dto.HojaDelDiaDTO;
import com.dto.HojaDetalleDTO;
import com.dto.HojaListadoDTO;
import com.dto.NuevaHojaRequest;
import com.dto.PaginaDTO;
import com.dto.ReparacionDTO;
import com.dto.ReparacionResponseDTO;
import com.entity.HojaDeRuta;
import com.entity.Usuario;
import com.service.HojaDeRutaAdminService;
import com.service.HojaDeRutaService;
import com.service.UsuarioService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/hojas-de-ruta")
@PreAuthorize("hasRole('ADMINISTRADOR')") // armar hojas de ruta es del Administrador; mi-hoja-del-dia y atender tienen su propio rol (TECNICO)
public class HojaDeRutaController {

    @Autowired
    private HojaDeRutaService hojaDeRutaService;
    @Autowired
    private HojaDeRutaAdminService hojaDeRutaAdminService;
    @Autowired
    private UsuarioService usuarioService;

    @GetMapping
    public PaginaDTO<HojaListadoDTO> listar(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
            @RequestParam(required = false) Long cuadrillaId,
            @RequestParam(defaultValue = "1") int pagina,
            @RequestParam(defaultValue = "20") int tamano) {
        return hojaDeRutaAdminService.listar(new FiltroHojas(desde, hasta, cuadrillaId), pagina, tamano);
    }

    @GetMapping("/{id}")
    public HojaDetalleDTO getById(@PathVariable Long id) {
        return hojaDeRutaAdminService.detalle(id);
    }

    // RF-19: la hoja y sus reclamos en una sola operación
    @PostMapping("/con-reclamos")
    @ResponseStatus(HttpStatus.CREATED)
    public HojaListadoDTO crearConReclamos(@RequestBody NuevaHojaRequest pedido) {
        return hojaDeRutaAdminService.crearConReclamos(pedido);
    }

    @PostMapping
    public ResponseEntity<HojaDeRuta> create(@RequestBody HojaDeRuta hojaDeRuta) {
        return ResponseEntity.status(HttpStatus.CREATED).body(hojaDeRutaService.save(hojaDeRuta));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        hojaDeRutaService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/mi-hoja-del-dia")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<List<HojaDelDiaDTO>> getMiHojaDelDia() {
        return ResponseEntity.ok(hojaDeRutaService.getMiHojaDelDia(usuarioAutenticado().getId()));
    }

    // RF-20: el técnico marca como atendido un reclamo de su hoja del día cargando el diagnóstico
    // (componentes rotos, RF-13), observaciones (RF-14) y materiales usados (RF-15)
    @PostMapping("/mi-hoja-del-dia/reclamos/{reclamoId}/atender")
    @PreAuthorize("hasRole('TECNICO')")
    public ResponseEntity<ReparacionResponseDTO> atenderReclamo(@PathVariable Long reclamoId,
                                                                @RequestBody ReparacionDTO diagnostico) {
        ReparacionResponseDTO resultado =
                hojaDeRutaService.atenderReclamo(usuarioAutenticado().getId(), reclamoId, diagnostico);
        return ResponseEntity.status(HttpStatus.CREATED).body(resultado);
    }

    private Usuario usuarioAutenticado() {
        String dni = SecurityContextHolder.getContext().getAuthentication().getName();
        return usuarioService.findByDni(Long.valueOf(dni))
                .orElseThrow(() -> new RuntimeException("Usuario autenticado no encontrado"));
    }
}
