package com.service;

import com.dto.DisponibilidadMaterialesDTO;
import com.dto.HojaDeReclamoDTO;
import com.dto.ReclamoDTO;
import com.dto.RespuestaEdeaRequest;
import com.entity.*;
import com.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import com.enums.EstadoReclamo;
import org.springframework.transaction.annotation.Transactional;
import com.dto.ReclamoPaqueteDTO;
import com.entity.ReclamoHistorial;
import com.notificacion.EventoNotificacion;
import com.notificacion.NotificacionService;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Year;
import java.util.List;
import java.util.Optional;

@Service
public class ReclamoService {

    /** Deja lugar para "EDEA no lo resolvió: " en la observación del historial. El formulario usa el mismo. */
    static final int MAX_DETALLE_EDEA = 200;

    @Autowired
    private ReclamoRepository reclamoRepository;

    @Autowired
    private LuminariaRepository luminariaRepository;

    @Autowired
    private TipoReclamoRepository tipoReclamoRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private ReclamoHistorialRepository reclamoHistorialRepository;

    @Autowired
    private ReparacionRepository reparacionRepository;

    @Autowired
    private HojaDeRutaReclamoRepository hojaDeRutaReclamoRepository;

    @Autowired
    private ReparacionService reparacionService;

    @Autowired
    private TiempoEstimadoService tiempoEstimadoService;

    @Autowired
    private NotificacionService notificacionService;

    public List<Reclamo> findAll() {
        return reclamoRepository.findAll();
    }

    public Optional<Reclamo> findById(Long id) {
        return reclamoRepository.findById(id);
    }

    public Optional<Reclamo> findByNumeroSeguimiento(String numeroSeguimiento) {
        return reclamoRepository.findByNumeroSeguimiento(numeroSeguimiento);
    }

    public List<Reclamo> findByUsuario(Long usuarioId) {
        return reclamoRepository.findByUsuarioId(usuarioId);
    }

    @Transactional
    public Reclamo saveFromDTO(ReclamoDTO dto) {
        // RF-07: el reclamo se genera seleccionando un punto en el mapa (luminaria)
        // y tipificando el problema a partir del catálogo predefinido; ambos son obligatorios.
        if (dto.getLuminariaId() == null) {
            throw new RuntimeException("Debe seleccionar una luminaria en el mapa");
        }
        if (dto.getTipoReclamoId() == null) {
            throw new RuntimeException("Debe seleccionar un tipo de problema");
        }

        Reclamo reclamo = new Reclamo();

        // 1. Asignar Luminaria (punto seleccionado en el mapa)
        Luminaria luminaria = luminariaRepository.findById(dto.getLuminariaId())
                .orElseThrow(() -> new RuntimeException("Luminaria no encontrada: " + dto.getLuminariaId()));
        reclamo.setLuminaria(luminaria);

        // 2. Asignar TipoReclamo (tipificación del catálogo predefinido)
        TipoReclamo tipoReclamo = tipoReclamoRepository.findById(dto.getTipoReclamoId())
                .orElseThrow(() -> new RuntimeException("Tipo de reclamo no encontrado: " + dto.getTipoReclamoId()));
        reclamo.setTipoReclamo(tipoReclamo);

        // 3. Asignar Usuario
        if (dto.getUsuarioId() != null) {
            Usuario usuario = usuarioRepository.findById(dto.getUsuarioId())
                    .orElseThrow(() -> new RuntimeException("Usuario no encontrado: " + dto.getUsuarioId()));
            reclamo.setUsuario(usuario);
        }

        // RF-08: número de seguimiento único, formato REC-YYYY-NNNNN.
        // El correlativo sale de la secuencia de la base (reclamo_numero_seq), no del reloj:
        // así se garantiza unicidad real incluso con altas concurrentes.
        String anioActual = String.valueOf(Year.now().getValue());
        Long correlativo = reclamoRepository.siguienteNumeroSeguimiento();
        reclamo.setNumeroSeguimiento(String.format("REC-%s-%05d", anioActual, correlativo));

        if (dto.getObservacion() != null && !dto.getObservacion().isBlank()) {
            String observacion = dto.getObservacion().trim();
            if (observacion.length() > 500) {
                throw new RuntimeException("La observación no puede superar los 500 caracteres");
            }
            reclamo.setObservacion(observacion);
        }

        // Valores por defecto
        reclamo.setEstado(EstadoReclamo.PENDIENTE);
        reclamo.setFecha(LocalDateTime.now());

        // RF-10: tiempo estimado según prioridad, zona y carga de las cuadrillas
        Integer horas = tiempoEstimadoService.calcular(tipoReclamo, luminaria);
        reclamo.setTiempoEstimado(horas);
        if (horas != null) {
            reclamo.setFechaLimite(reclamo.getFecha().plusHours(horas));
        }

        Reclamo guardado = reclamoRepository.save(reclamo);
        notificacionService.encolar(EventoNotificacion.RECLAMO_CREADO, guardado); // RF-12
        return guardado;
    }

    @Transactional
    public Reclamo updateEstado(Long id, EstadoReclamo nuevoEstado, String observacion) {
        if (observacion != null && observacion.length() > ReclamoHistorial.MAX_OBSERVACION) {
            throw new IllegalArgumentException(
                    "El motivo no puede superar los " + ReclamoHistorial.MAX_OBSERVACION + " caracteres");
        }
        if (nuevoEstado == EstadoReclamo.RECHAZADO && (observacion == null || observacion.isBlank())) {
            throw new IllegalArgumentException("Contá por qué se rechaza el reclamo");
        }

        // Bloqueado: si a la vez lo están sumando a una hoja de ruta, se decide sobre cómo quedó y no se pisa
        Reclamo reclamo = reclamoRepository.bloquearPorId(id)
                .orElseThrow(() -> new RuntimeException("Reclamo no encontrado: " + id));

        EstadoReclamo estadoAnterior = reclamo.getEstado();

        if (estadoAnterior == nuevoEstado) {
            return reclamo;
        }

        // RF-17: ni la reparación ni un cambio de estado directo pueden saltear la respuesta de EDEA
        if (estadoAnterior == EstadoReclamo.ESPERA_EDEA) {
            throw new IllegalArgumentException(
                    "El reclamo está esperando a EDEA. Registrá primero si EDEA lo resolvió o no");
        }

        // RF-12: por acá, a RESUELTO solo se llega registrando la reparación (RF-14), así que ese cambio
        // se avisa como reparación realizada y no también como cambio de estado
        return cambiarEstado(reclamo, nuevoEstado, observacion, nuevoEstado == EstadoReclamo.RESUELTO
                ? EventoNotificacion.REPARACION_REALIZADA : EventoNotificacion.ESTADO_CAMBIADO);
    }

    /**
     * RF-17: única salida de ESPERA_EDEA. Si EDEA lo resolvió, el reclamo queda RESUELTO sin reparación ni consumo de
     * stock. Si no, vuelve a la cuadrilla que lo tenga en una hoja de hoy o futura; sin hoja vigente queda PENDIENTE
     * para que el administrador lo sume a otra (ASIGNADO en una hoja vieja no lo vería nadie).
     */
    @Transactional
    public Reclamo registrarRespuestaEdea(Long id, RespuestaEdeaRequest respuesta) {
        if (respuesta.resuelto() == null) {
            throw new IllegalArgumentException("Indicá si EDEA resolvió el reclamo o no");
        }
        String detalle = respuesta.detalle() == null ? "" : respuesta.detalle().trim();
        if (detalle.length() > MAX_DETALLE_EDEA) {
            throw new IllegalArgumentException("El detalle no puede superar los " + MAX_DETALLE_EDEA + " caracteres");
        }
        if (!respuesta.resuelto() && detalle.isEmpty()) {
            throw new IllegalArgumentException("Contá qué respondió EDEA para que la cuadrilla sepa cómo seguir");
        }

        // Con la fila bloqueada, de dos respuestas simultáneas solo entra una: un historial y un aviso
        Reclamo reclamo = reclamoRepository.bloquearPorId(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reclamo no encontrado: " + id));
        if (reclamo.getEstado() != EstadoReclamo.ESPERA_EDEA) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El reclamo ya no está esperando a EDEA");
        }

        EstadoReclamo destino;
        if (respuesta.resuelto()) {
            destino = EstadoReclamo.RESUELTO;
        } else {
            boolean enHojaVigente = hojaDeRutaReclamoRepository
                    .existsByReclamoIdAndHojaDeRutaFechaGreaterThanEqualAndHojaDeRutaCuadrillaDeletedAtIsNull(
                            id, LocalDate.now().atStartOfDay());
            destino = enHojaVigente ? EstadoReclamo.ASIGNADO : EstadoReclamo.PENDIENTE;
        }

        String observacion = (respuesta.resuelto() ? "EDEA lo resolvió" : "EDEA no lo resolvió")
                + (detalle.isEmpty() ? "" : ": " + detalle);
        // No se avisa como reparación realizada: la municipalidad no reparó nada
        return cambiarEstado(reclamo, destino, observacion, EventoNotificacion.ESTADO_CAMBIADO);
    }

    // Todo cambio de estado pasa por acá: valida la transición, ajusta el plazo, deja historial y encola un aviso
    private Reclamo cambiarEstado(Reclamo reclamo, EstadoReclamo nuevoEstado, String observacion,
                                  EventoNotificacion evento) {
        EstadoReclamo estadoAnterior = reclamo.getEstado();

        if (!estadoAnterior.puedeTransicionarA(nuevoEstado)) {
            throw new RuntimeException(
                    "No se puede pasar de " + estadoAnterior + " a " + nuevoEstado);
        }

        // RF-17: mientras el reclamo espera el alta de EDEA el SLA municipal queda pausado
        if (nuevoEstado == EstadoReclamo.ESPERA_EDEA) {
            pausarSla(reclamo, LocalDateTime.now());
        } else if (estadoAnterior == EstadoReclamo.ESPERA_EDEA) {
            reanudarSla(reclamo, LocalDateTime.now());
        }

        // RF-18: la falta de repuesto no pausa el SLA (es material municipal), pero corre el plazo
        // informado al vecino por el tiempo de reposición
        if (nuevoEstado == EstadoReclamo.ESPERA_MATERIAL) {
            extenderPlazo(reclamo, TiempoEstimadoService.HORAS_REPOSICION_MATERIAL * 60L);
        }

        // 1. Actualizar el estado en el reclamo
        reclamo.setEstado(nuevoEstado);
        Reclamo reclamoGuardado = reclamoRepository.save(reclamo);

        // 2. Crear y guardar el registro en el historial
        ReclamoHistorial historial = new ReclamoHistorial();
        historial.setReclamo(reclamoGuardado);
        historial.setEstadoAnterior(estadoAnterior);
        historial.setEstadoNuevo(nuevoEstado);
        historial.setObservacion(observacion);

        reclamoHistorialRepository.save(historial);

        // 3. Un pendiente no está a cargo de ninguna cuadrilla
        if (nuevoEstado == EstadoReclamo.PENDIENTE) {
            quitarDeHojas(reclamoGuardado);
        }

        // 4. RF-12: aviso al vecino
        notificacionService.encolar(evento, reclamoGuardado);

        return reclamoGuardado;
    }

    /**
     * RF-19: saca el reclamo de las hojas de hoy en adelante, así al asignarlo de nuevo no queda en dos. Las hojas
     * pasadas no se tocan: son el registro de lo que se trabajó.
     */
    private void quitarDeHojas(Reclamo reclamo) {
        List<HojaDeRutaReclamo> asignaciones = hojaDeRutaReclamoRepository
                .findByReclamoIdAndHojaDeRutaFechaGreaterThanEqual(reclamo.getId(), LocalDate.now().atStartOfDay());
        hojaDeRutaReclamoRepository.deleteAll(asignaciones);
        asignaciones.stream().map(a -> a.getHojaDeRuta().getId()).distinct().sorted()
                .forEach(hojaId -> registrarSinCambioDeEstado(reclamo, "Quitado de la hoja de ruta #" + hojaId));
    }

    void pausarSla(Reclamo reclamo, LocalDateTime ahora) {
        if (reclamo.getSlaPausadoDesde() == null) {
            reclamo.setSlaPausadoDesde(ahora);
        }
    }

    // RF-17 / RF-10: al registrar la respuesta de EDEA se corre el plazo por el tiempo pausado
    // y se actualiza el tiempo estimado informado al vecino
    void reanudarSla(Reclamo reclamo, LocalDateTime ahora) {
        LocalDateTime desde = reclamo.getSlaPausadoDesde();
        if (desde == null) {
            return;
        }
        long minutos = Math.max(0, Duration.between(desde, ahora).toMinutes());
        reclamo.setMinutosPausa(reclamo.getMinutosPausa() + (int) minutos);
        reclamo.setSlaPausadoDesde(null);

        extenderPlazo(reclamo, minutos);
    }

    // Corre la fecha límite y actualiza el tiempo estimado informado al vecino (RF-10)
    void extenderPlazo(Reclamo reclamo, long minutos) {
        if (reclamo.getFechaLimite() == null) {
            return;
        }
        reclamo.setFechaLimite(reclamo.getFechaLimite().plusMinutes(minutos));
        if (reclamo.getFecha() != null) {
            long totalMinutos = Duration.between(reclamo.getFecha(), reclamo.getFechaLimite()).toMinutes();
            reclamo.setTiempoEstimado((int) Math.ceil(totalMinutos / 60.0));
        }
    }

    /**
     * RF-19: deja asentado que el reclamo se sumó a una hoja de ruta. El pendiente pasa a asignado. El que ya estaba en
     * manos de una cuadrilla conserva el estado: queda en el historial y, como para el vecino no cambió nada, no se le
     * avisa.
     */
    @Transactional
    public void asignarAHoja(Reclamo reclamo, Long hojaDeRutaId) {
        if (reclamo.getEstado() == EstadoReclamo.PENDIENTE) {
            cambiarEstado(reclamo, EstadoReclamo.ASIGNADO, "Asignado a la hoja de ruta #" + hojaDeRutaId,
                    EventoNotificacion.ESTADO_CAMBIADO);
        } else if (reclamo.getEstado().enManosDeCuadrilla()) {
            registrarSinCambioDeEstado(reclamo, "Reasignado a la hoja de ruta #" + hojaDeRutaId);
        }
    }

    private void registrarSinCambioDeEstado(Reclamo reclamo, String observacion) {
        ReclamoHistorial historial = new ReclamoHistorial();
        historial.setReclamo(reclamo);
        historial.setEstadoAnterior(reclamo.getEstado());
        historial.setEstadoNuevo(reclamo.getEstado());
        historial.setObservacion(observacion);
        reclamoHistorialRepository.save(historial);
    }

    @Transactional(readOnly = true)
    public ReclamoPaqueteDTO getPaquete(Long id) {
        // 1. Buscar el reclamo
        Reclamo reclamo = reclamoRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Reclamo no encontrado: " + id));

        // 2. Buscar el historial
        List<ReclamoHistorial> historial = reclamoHistorialRepository
                .findByReclamoIdOrderByFechaCambioDesc(id);

        // 3. Crear el DTO y setear datos del reclamo
        ReclamoPaqueteDTO dto = new ReclamoPaqueteDTO();
        dto.setId(reclamo.getId());
        dto.setNumeroSeguimiento(reclamo.getNumeroSeguimiento());
        dto.setEstado(reclamo.getEstado());
        dto.setFecha(reclamo.getFecha());
        dto.setTiempoEstimado(reclamo.getTiempoEstimado());
        dto.setSlaPausado(reclamo.getSlaPausadoDesde() != null);
        dto.setFechaEstimadaResolucion(dto.isSlaPausado() ? null : reclamo.getFechaLimite());
        dto.setMinutosPausa(reclamo.getMinutosPausa());
        dto.setVencido(reclamo.estaVencido());
        dto.setObservacionVecino(reclamo.getObservacion());
        List<HojaDeReclamoRow> hojas = hojaDeRutaReclamoRepository.findHojasDe(List.of(id));
        dto.setSinAtender(HojaDeReclamoRow.sinAtender(reclamo.getEstado(), hojas));
        dto.setHojas(hojas.stream().map(HojaDeReclamoDTO::new).toList());

        // 4. Bloque tipo de reclamo
        if (reclamo.getTipoReclamo() != null) {
            ReclamoPaqueteDTO.TipoReclamoInfo tr = new ReclamoPaqueteDTO.TipoReclamoInfo();
            tr.setId(reclamo.getTipoReclamo().getId());
            tr.setNombre(reclamo.getTipoReclamo().getNombre());
            tr.setPrioridad(reclamo.getTipoReclamo().getPrioridad());
            dto.setTipoReclamo(tr);
        }

        // 5. Bloque vecino
        if (reclamo.getUsuario() != null) {
            ReclamoPaqueteDTO.VecinoInfo v = new ReclamoPaqueteDTO.VecinoInfo();
            v.setId(reclamo.getUsuario().getId());
            v.setNombre(reclamo.getUsuario().getNombre());
            v.setDni(reclamo.getUsuario().getDni());
            v.setEmail(reclamo.getUsuario().getEmail());
            dto.setVecino(v);
        }

        // 6. Bloque luminaria
        if (reclamo.getLuminaria() != null) {
            ReclamoPaqueteDTO.LuminariaInfo l = new ReclamoPaqueteDTO.LuminariaInfo();
            l.setId(reclamo.getLuminaria().getId());
            l.setTipo(reclamo.getLuminaria().getTipo());
            l.setEstado(reclamo.getLuminaria().getEstado());
            if (reclamo.getLuminaria().getZona() != null) {
                l.setZona(reclamo.getLuminaria().getZona().getNombre());
            }
            dto.setLuminaria(l);
        }

        // 7. Bloque historial
        List<ReclamoPaqueteDTO.HistorialInfo> historialDTO = historial.stream()
                .map(h -> {
                    ReclamoPaqueteDTO.HistorialInfo hi = new ReclamoPaqueteDTO.HistorialInfo();
                    hi.setEstadoAnterior(h.getEstadoAnterior());
                    hi.setEstadoNuevo(h.getEstadoNuevo());
                    hi.setObservacion(h.getObservacion());
                    hi.setFechaCambio(h.getFechaCambio());
                    return hi;
                })
                .toList();
        dto.setHistorial(historialDTO);

        // 8. Bloque observaciones de la cuadrilla (RF-14)
        List<Reparacion> reparaciones = reparacionRepository.findByReclamoIdOrderByFechaDesc(id);
        dto.setObservacionesCuadrilla(reparaciones.stream().map(reparacionService::toResumen).toList());

        // 9. RF-18: disponibilidad actual de los repuestos del último diagnóstico
        if (!reparaciones.isEmpty()) {
            DisponibilidadMaterialesDTO disponibilidad =
                    reparacionService.disponibilidadDelDiagnostico(reparaciones.get(0));
            disponibilidad.setBloqueadoPorMaterial(reclamo.getEstado() == EstadoReclamo.ESPERA_MATERIAL);
            dto.setDisponibilidadMateriales(disponibilidad);
        }

        return dto;
    }

    public void delete(Long id) {
        reclamoRepository.deleteById(id);
    }
}