package com.controller;

import com.dto.FiltroReclamos;
import com.dto.PaginaDTO;
import com.dto.ReclamoDTO;
import com.dto.ReclamoListadoDTO;
import com.dto.ReclamoPaqueteDTO;
import com.dto.ReclamoResponseDTO;
import com.dto.RespuestaEdeaRequest;
import com.dto.ResumenReclamosDTO;
import com.entity.Reclamo;
import com.entity.Usuario;
import com.enums.EstadoReclamo;
import com.enums.NivelPrioridad;
import com.enums.OrdenReclamos;
import com.enums.Rol;
import com.service.HojaDeRutaService;
import com.service.ReclamoListadoService;
import com.service.ReclamoService;
import com.service.UsuarioService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/reclamos")
public class ReclamoController {

    @Autowired
    private ReclamoService reclamoService;

    @Autowired
    private ReclamoListadoService reclamoListadoService;

    @Autowired
    private UsuarioService usuarioService;

    @Autowired
    private HojaDeRutaService hojaDeRutaService;

    @PreAuthorize("hasRole('ADMINISTRADOR')")
    @GetMapping
    public PaginaDTO<ReclamoListadoDTO> listar(
            @RequestParam(required = false) List<EstadoReclamo> estado,
            @RequestParam(required = false) Long zonaId,
            @RequestParam(required = false) Long tipoReclamoId,
            @RequestParam(required = false) NivelPrioridad prioridad,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
            @RequestParam(defaultValue = "false") boolean vencidos,
            @RequestParam(defaultValue = "false") boolean sinAtender,
            @RequestParam(defaultValue = "false") boolean porAsignar,
            @RequestParam(required = false) String texto,
            @RequestParam(defaultValue = "ANTIGUEDAD") OrdenReclamos orden,
            @RequestParam(defaultValue = "1") int pagina,
            @RequestParam(defaultValue = "20") int tamano) {
        return reclamoListadoService.listar(new FiltroReclamos(estado, zonaId, tipoReclamoId, prioridad,
                desde, hasta, vencidos, sinAtender, porAsignar, texto), orden, pagina, tamano);
    }

    @PreAuthorize("hasRole('ADMINISTRADOR')")
    @GetMapping("/resumen")
    public ResumenReclamosDTO resumen() {
        return reclamoListadoService.resumen();
    }

    @GetMapping("/{id}")
    public ResponseEntity<ReclamoResponseDTO> getById(@PathVariable Long id) {
        return reclamoService.findById(id)
                .map(r -> ResponseEntity.ok(respuestaSegunRol(r)))
                .orElse(ResponseEntity.notFound().build());
    }

    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'TECNICO')")
    @GetMapping("/{id}/paquete")
    public ResponseEntity<ReclamoPaqueteDTO> getPaquete(@PathVariable Long id) {
        return ResponseEntity.ok(reclamoService.getPaquete(id));
    }

    @GetMapping("/seguimiento/{numeroSeguimiento}")
    public ResponseEntity<ReclamoResponseDTO> getBySeguimiento(@PathVariable String numeroSeguimiento) {
        return reclamoService.findByNumeroSeguimiento(numeroSeguimiento)
                .map(r -> ResponseEntity.ok(respuestaSegunRol(r)))
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/mis-reclamos")
    @PreAuthorize("hasRole('VECINO')")
    public ResponseEntity<List<ReclamoResponseDTO>> getMisReclamos() {
        String dni = SecurityContextHolder.getContext().getAuthentication().getName();
        Usuario usuarioAutenticado = usuarioService.findByDni(Long.valueOf(dni))
                .orElseThrow(() -> new RuntimeException("Usuario autenticado no encontrado"));

        List<ReclamoResponseDTO> list = reclamoService.findByUsuario(usuarioAutenticado.getId()).stream()
                .map(ReclamoResponseDTO::new)
                .toList();
        return ResponseEntity.ok(list);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('VECINO', 'ADMINISTRADOR')")
    public ResponseEntity<ReclamoResponseDTO> create(@RequestBody ReclamoDTO dto) {
        // El reclamo queda asociado a quien está autenticado (el "username" es el DNI, RF-03),
        // nunca al usuarioId que venga en el body: evita que un vecino genere reclamos a nombre de otro.
        String dni = SecurityContextHolder.getContext().getAuthentication().getName();
        Usuario usuarioAutenticado = usuarioService.findByDni(Long.valueOf(dni))
                .orElseThrow(() -> new RuntimeException("Usuario autenticado no encontrado"));
        dto.setUsuarioId(usuarioAutenticado.getId());

        Reclamo nuevoReclamo = reclamoService.saveFromDTO(dto);
        return ResponseEntity.status(HttpStatus.CREATED).body(new ReclamoResponseDTO(nuevoReclamo));
    }

    @PatchMapping("/{id}/estado")
    @PreAuthorize("hasAnyRole('TECNICO', 'ADMINISTRADOR')")
    public ResponseEntity<ReclamoResponseDTO> updateEstado(@PathVariable Long id, @RequestParam EstadoReclamo estado, @RequestParam String observacion,
                                                            Authentication auth) {
        // Rechazar y cerrar son decisiones del administrador; el técnico escala o reagenda
        if ((estado == EstadoReclamo.RECHAZADO || estado == EstadoReclamo.CERRADO) && !tieneRol(auth, Rol.ADMINISTRADOR)) {
            throw new AccessDeniedException("Solo un administrador puede rechazar o cerrar un reclamo");
        }
        // RF-20: la resolución siempre pasa por el diagnóstico (RF-13) y las observaciones (RF-14)
        if (estado == EstadoReclamo.RESUELTO) {
            throw new IllegalArgumentException(
                    "Para resolver un reclamo registre la reparación con el diagnóstico y las observaciones");
        }
        Reclamo actualizado = reclamoService.updateEstado(id, estado, observacion);
        return ResponseEntity.ok(new ReclamoResponseDTO(actualizado));
    }

    // RF-17: "EDEA ya lo resolvió" o "EDEA no lo resolvió". El técnico, solo sobre su hoja de hoy (como al atender)
    @PostMapping("/{id}/respuesta-edea")
    @PreAuthorize("hasAnyRole('TECNICO', 'ADMINISTRADOR')")
    public ResponseEntity<ReclamoResponseDTO> registrarRespuestaEdea(@PathVariable Long id,
                                                                     @RequestBody RespuestaEdeaRequest respuesta) {
        String dni = SecurityContextHolder.getContext().getAuthentication().getName();
        Usuario usuario = usuarioService.findByDni(Long.valueOf(dni))
                .orElseThrow(() -> new RuntimeException("Usuario autenticado no encontrado"));
        if (usuario.getRol() == Rol.TECNICO) {
            hojaDeRutaService.exigirEnMiHojaDelDia(usuario.getId(), id);
        }
        return ResponseEntity.ok(new ReclamoResponseDTO(reclamoService.registrarRespuestaEdea(id, respuesta)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        reclamoService.delete(id);
        return ResponseEntity.noContent().build();
    }

    // Un vecino puede consultar reclamos ajenos por número, pero no ver quién los cargó
    private ReclamoResponseDTO respuestaSegunRol(Reclamo reclamo) {
        ReclamoResponseDTO dto = new ReclamoResponseDTO(reclamo);
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        boolean esVecino = tieneRol(auth, Rol.VECINO);
        boolean esPropio = reclamo.getUsuario() != null
                && String.valueOf(reclamo.getUsuario().getDni()).equals(auth.getName());
        if (esVecino && !esPropio) {
            dto.setUsuarioId(null);
            dto.setUsuarioNombre(null);
        }
        return dto;
    }

    private static boolean tieneRol(Authentication auth, Rol rol) {
        return auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_" + rol));
    }
}