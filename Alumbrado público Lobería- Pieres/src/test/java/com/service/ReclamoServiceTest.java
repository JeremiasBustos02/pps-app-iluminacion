package com.service;

import com.dto.ReclamoDTO;
import com.dto.RespuestaEdeaRequest;
import com.entity.Luminaria;
import com.entity.Reclamo;
import com.entity.ReclamoHistorial;
import com.entity.TipoReclamo;
import com.entity.Usuario;
import com.enums.EstadoReclamo;
import com.notificacion.EventoNotificacion;
import com.notificacion.NotificacionService;
import com.repository.HojaDeRutaReclamoRepository;
import com.repository.LuminariaRepository;
import com.repository.ReclamoHistorialRepository;
import com.repository.ReclamoRepository;
import com.repository.TipoReclamoRepository;
import com.repository.UsuarioRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("ReclamoService: RF-07 (creación de reclamo por tipificación)")
class ReclamoServiceTest {

    @Mock private ReclamoRepository reclamoRepository;
    @Mock private LuminariaRepository luminariaRepository;
    @Mock private TipoReclamoRepository tipoReclamoRepository;
    @Mock private UsuarioRepository usuarioRepository;
    @Mock private ReclamoHistorialRepository reclamoHistorialRepository;
    @Mock private HojaDeRutaReclamoRepository hojaDeRutaReclamoRepository;
    @Mock private TiempoEstimadoService tiempoEstimadoService;
    @Mock private NotificacionService notificacionService;

    @InjectMocks private ReclamoService reclamoService;

    private ReclamoDTO dtoBase() {
        ReclamoDTO dto = new ReclamoDTO();
        dto.setLuminariaId(1L);
        dto.setTipoReclamoId(2L);
        dto.setUsuarioId(3L);
        return dto;
    }

    @Test
    @DisplayName("crea el reclamo con luminaria y tipo válidos, en estado PENDIENTE")
    void creaReclamoConDatosValidos() {
        ReclamoDTO dto = dtoBase();

        Luminaria luminaria = new Luminaria();
        luminaria.setId(1L);
        TipoReclamo tipoReclamo = new TipoReclamo();
        tipoReclamo.setId(2L);
        tipoReclamo.setNombre("Luminaria apagada");
        Usuario usuario = new Usuario();
        usuario.setId(3L);

        when(luminariaRepository.findById(1L)).thenReturn(Optional.of(luminaria));
        when(tipoReclamoRepository.findById(2L)).thenReturn(Optional.of(tipoReclamo));
        when(usuarioRepository.findById(3L)).thenReturn(Optional.of(usuario));
        when(reclamoRepository.siguienteNumeroSeguimiento()).thenReturn(42L);
        when(reclamoRepository.save(org.mockito.ArgumentMatchers.any(Reclamo.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        when(tiempoEstimadoService.calcular(tipoReclamo, luminaria)).thenReturn(96);

        Reclamo resultado = reclamoService.saveFromDTO(dto);

        // RF-10: el plazo informado sale del cálculo de tiempo estimado
        assertThat(resultado.getTiempoEstimado()).isEqualTo(96);
        assertThat(resultado.getFechaLimite()).isEqualTo(resultado.getFecha().plusHours(96));

        assertThat(resultado.getLuminaria()).isEqualTo(luminaria);
        assertThat(resultado.getTipoReclamo()).isEqualTo(tipoReclamo);
        assertThat(resultado.getUsuario()).isEqualTo(usuario);
        assertThat(resultado.getEstado()).isEqualTo(EstadoReclamo.PENDIENTE);
        assertThat(resultado.getNumeroSeguimiento())
                .isEqualTo("REC-" + java.time.Year.now().getValue() + "-00042");

        ArgumentCaptor<Reclamo> captor = ArgumentCaptor.forClass(Reclamo.class);
        verify(reclamoRepository).save(captor.capture());
        assertThat(captor.getValue().getFecha()).isNotNull();
        verify(notificacionService).encolar(EventoNotificacion.RECLAMO_CREADO, resultado);
    }

    @Test
    @DisplayName("RF-08: dos reclamos consecutivos reciben números de seguimiento distintos (correlativo real, no del reloj)")
    void generaNumerosDeSeguimientoUnicosPorSecuencia() {
        Luminaria luminaria = new Luminaria();
        luminaria.setId(1L);
        TipoReclamo tipoReclamo = new TipoReclamo();
        tipoReclamo.setId(2L);

        when(luminariaRepository.findById(1L)).thenReturn(Optional.of(luminaria));
        when(tipoReclamoRepository.findById(2L)).thenReturn(Optional.of(tipoReclamo));
        when(reclamoRepository.siguienteNumeroSeguimiento()).thenReturn(1L, 2L);
        when(reclamoRepository.save(org.mockito.ArgumentMatchers.any(Reclamo.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        ReclamoDTO dto = new ReclamoDTO();
        dto.setLuminariaId(1L);
        dto.setTipoReclamoId(2L);

        Reclamo primero = reclamoService.saveFromDTO(dto);
        Reclamo segundo = reclamoService.saveFromDTO(dto);

        assertThat(primero.getNumeroSeguimiento()).isNotEqualTo(segundo.getNumeroSeguimiento());
    }

    @Test
    @DisplayName("rechaza el reclamo si no se seleccionó una luminaria en el mapa")
    void rechazaSinLuminaria() {
        ReclamoDTO dto = dtoBase();
        dto.setLuminariaId(null);

        assertThatThrownBy(() -> reclamoService.saveFromDTO(dto))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("luminaria");

        verify(reclamoRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    @DisplayName("rechaza el reclamo si no se tipificó el problema")
    void rechazaSinTipoReclamo() {
        ReclamoDTO dto = dtoBase();
        dto.setTipoReclamoId(null);

        assertThatThrownBy(() -> reclamoService.saveFromDTO(dto))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("tipo de problema");

        verify(reclamoRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    @DisplayName("rechaza el reclamo si la luminaria seleccionada no existe")
    void rechazaLuminariaInexistente() {
        ReclamoDTO dto = dtoBase();
        when(luminariaRepository.findById(1L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> reclamoService.saveFromDTO(dto))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("Luminaria no encontrada");

        verify(reclamoRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    @DisplayName("rechaza el reclamo si el tipo de reclamo elegido no existe en el catálogo")
    void rechazaTipoReclamoInexistente() {
        ReclamoDTO dto = dtoBase();
        Luminaria luminaria = new Luminaria();
        luminaria.setId(1L);
        when(luminariaRepository.findById(1L)).thenReturn(Optional.of(luminaria));
        when(tipoReclamoRepository.findById(2L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> reclamoService.saveFromDTO(dto))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("Tipo de reclamo no encontrado");

        verify(reclamoRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    // --- RF-17: pausa del SLA en espera de EDEA ---

    private Reclamo reclamoEnEstado(EstadoReclamo estado) {
        Reclamo reclamo = new Reclamo();
        reclamo.setId(10L);
        reclamo.setEstado(estado);
        reclamo.setFecha(java.time.LocalDateTime.of(2026, 9, 1, 8, 0));
        reclamo.setTiempoEstimado(72);
        reclamo.setFechaLimite(java.time.LocalDateTime.of(2026, 9, 4, 8, 0));
        return reclamo;
    }

    @Test
    @DisplayName("RF-17: pasar a ESPERA_EDEA pausa el SLA")
    void pasarAEsperaEdeaPausaSla() {
        Reclamo reclamo = reclamoEnEstado(EstadoReclamo.ASIGNADO);
        when(reclamoRepository.bloquearPorId(10L)).thenReturn(Optional.of(reclamo));
        when(reclamoRepository.save(org.mockito.ArgumentMatchers.any(Reclamo.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        Reclamo resultado = reclamoService.updateEstado(10L, EstadoReclamo.ESPERA_EDEA, "Corte de suministro");

        assertThat(resultado.getSlaPausadoDesde()).isNotNull();
        assertThat(resultado.getFechaLimite()).isEqualTo(java.time.LocalDateTime.of(2026, 9, 4, 8, 0));
        assertThat(new com.dto.ReclamoResponseDTO(resultado).getFechaEstimadaResolucion()).isNull();
    }

    @Test
    @DisplayName("RF-17: al salir de ESPERA_EDEA se corre el plazo y se actualiza el tiempo estimado")
    void salirDeEsperaEdeaReanudaSla() {
        Reclamo reclamo = reclamoEnEstado(EstadoReclamo.ESPERA_EDEA);
        java.time.LocalDateTime inicioPausa = java.time.LocalDateTime.of(2026, 9, 2, 8, 0);
        reclamo.setSlaPausadoDesde(inicioPausa);

        reclamoService.reanudarSla(reclamo, inicioPausa.plusHours(48));

        assertThat(reclamo.getSlaPausadoDesde()).isNull();
        assertThat(reclamo.getMinutosPausa()).isEqualTo(48 * 60);
        assertThat(reclamo.getFechaLimite()).isEqualTo(java.time.LocalDateTime.of(2026, 9, 6, 8, 0));
        assertThat(reclamo.getTiempoEstimado()).isEqualTo(72 + 48);
    }

    // --- RF-17: respuesta de EDEA ---

    private Reclamo esperandoAEdea(boolean enHojaVigente) {
        Reclamo reclamo = reclamoEnEstado(EstadoReclamo.ESPERA_EDEA);
        reclamo.setSlaPausadoDesde(java.time.LocalDateTime.now().minusHours(2));
        when(reclamoRepository.bloquearPorId(10L)).thenReturn(Optional.of(reclamo));
        when(reclamoRepository.save(org.mockito.ArgumentMatchers.any(Reclamo.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        org.mockito.Mockito.lenient().when(hojaDeRutaReclamoRepository
                .existsByReclamoIdAndHojaDeRutaFechaGreaterThanEqualAndHojaDeRutaCuadrillaDeletedAtIsNull(
                        10L, java.time.LocalDate.now().atStartOfDay())).thenReturn(enHojaVigente);
        return reclamo;
    }

    static Stream<Arguments> respuestasDeEdea() {
        return Stream.of(
                Arguments.of(true, true, " ", EstadoReclamo.RESUELTO, "EDEA lo resolvió"),
                Arguments.of(true, false, "Volvió la fase", EstadoReclamo.RESUELTO, "EDEA lo resolvió: Volvió la fase"),
                Arguments.of(false, true, "Es interno", EstadoReclamo.ASIGNADO, "EDEA no lo resolvió: Es interno"),
                Arguments.of(false, false, "Es interno", EstadoReclamo.PENDIENTE, "EDEA no lo resolvió: Es interno"));
    }

    @ParameterizedTest(name = "resuelto={0}, en hoja vigente={1} -> {3}")
    @MethodSource("respuestasDeEdea")
    @DisplayName("RF-17: la respuesta de EDEA cambia el estado, reanuda el plazo y deja un historial y un aviso")
    void respuestaDeEdea(boolean resuelto, boolean enHoja, String detalle, EstadoReclamo destino, String observacion) {
        Reclamo reclamo = esperandoAEdea(enHoja);

        Reclamo resultado = reclamoService.registrarRespuestaEdea(10L, new RespuestaEdeaRequest(resuelto, detalle));

        assertThat(resultado.getEstado()).isEqualTo(destino);
        assertThat(resultado.getSlaPausadoDesde()).isNull();
        assertThat(resultado.getMinutosPausa()).isBetween(119, 121);
        assertThat(resultado.getFechaLimite())
                .isEqualTo(java.time.LocalDateTime.of(2026, 9, 4, 8, 0).plusMinutes(resultado.getMinutosPausa()));

        ArgumentCaptor<ReclamoHistorial> historial = ArgumentCaptor.forClass(ReclamoHistorial.class);
        verify(reclamoHistorialRepository).save(historial.capture());
        assertThat(historial.getValue().getEstadoAnterior()).isEqualTo(EstadoReclamo.ESPERA_EDEA);
        assertThat(historial.getValue().getEstadoNuevo()).isEqualTo(destino);
        assertThat(historial.getValue().getObservacion()).isEqualTo(observacion);

        // Nunca como reparación realizada: la municipalidad no reparó nada
        verify(notificacionService).encolar(EventoNotificacion.ESTADO_CAMBIADO, reclamo);
        org.mockito.Mockito.verifyNoMoreInteractions(notificacionService);
    }

    @ParameterizedTest
    @EnumSource(value = EstadoReclamo.class, names = "ESPERA_EDEA", mode = EnumSource.Mode.EXCLUDE)
    @DisplayName("RF-17: fuera de ESPERA_EDEA la respuesta se rechaza con 409 y no deja nada")
    void respuestaDeEdeaFueraDeEspera(EstadoReclamo estado) {
        Reclamo reclamo = reclamoEnEstado(estado);
        when(reclamoRepository.bloquearPorId(10L)).thenReturn(Optional.of(reclamo));

        for (boolean resuelto : new boolean[]{true, false}) {
            assertThatThrownBy(() -> reclamoService.registrarRespuestaEdea(10L, new RespuestaEdeaRequest(resuelto, "x")))
                    .isInstanceOfSatisfying(ResponseStatusException.class,
                            e -> assertThat(e.getStatusCode().value()).isEqualTo(409));
        }

        assertThat(reclamo.getEstado()).isEqualTo(estado);
        org.mockito.Mockito.verifyNoInteractions(reclamoHistorialRepository, notificacionService);
    }

    @Test
    @DisplayName("RF-17: exige decir si se resolvió, el detalle si no se resolvió, y respeta el tope")
    void respuestaDeEdeaInvalida() {
        assertThatThrownBy(() -> reclamoService.registrarRespuestaEdea(10L, new RespuestaEdeaRequest(null, "x")))
                .hasMessageContaining("Indicá si EDEA");
        assertThatThrownBy(() -> reclamoService.registrarRespuestaEdea(10L, new RespuestaEdeaRequest(false, "  ")))
                .hasMessageContaining("Contá qué respondió EDEA");
        assertThatThrownBy(() -> reclamoService.registrarRespuestaEdea(10L,
                new RespuestaEdeaRequest(true, "x".repeat(ReclamoService.MAX_DETALLE_EDEA + 1))))
                .hasMessageContaining("no puede superar los 200");
        org.mockito.Mockito.verifyNoInteractions(reclamoRepository, reclamoHistorialRepository, notificacionService);

        // El tope más el texto fijo entra en la columna del historial
        assertThat("EDEA no lo resolvió: ".length() + ReclamoService.MAX_DETALLE_EDEA)
                .isLessThanOrEqualTo(ReclamoHistorial.MAX_OBSERVACION);
    }

    // --- Máquina de estados: las 49 combinaciones por updateEstado ---

    private static final Map<EstadoReclamo, Set<EstadoReclamo>> PERMITIDAS = Map.of(
            EstadoReclamo.PENDIENTE, Set.of(EstadoReclamo.ASIGNADO, EstadoReclamo.RECHAZADO),
            EstadoReclamo.ASIGNADO, Set.of(EstadoReclamo.ESPERA_EDEA, EstadoReclamo.ESPERA_MATERIAL,
                    EstadoReclamo.RESUELTO, EstadoReclamo.PENDIENTE),
            EstadoReclamo.ESPERA_EDEA, Set.of(), // solo con la respuesta de EDEA
            EstadoReclamo.ESPERA_MATERIAL, Set.of(EstadoReclamo.ASIGNADO, EstadoReclamo.RESUELTO),
            EstadoReclamo.RESUELTO, Set.of(EstadoReclamo.CERRADO, EstadoReclamo.ASIGNADO),
            EstadoReclamo.CERRADO, Set.of(),
            EstadoReclamo.RECHAZADO, Set.of(EstadoReclamo.PENDIENTE));

    static Stream<Arguments> combinaciones() {
        return Arrays.stream(EstadoReclamo.values())
                .flatMap(desde -> Arrays.stream(EstadoReclamo.values()).map(hasta -> Arguments.of(desde, hasta)));
    }

    @ParameterizedTest(name = "{0} -> {1}")
    @MethodSource("combinaciones")
    @DisplayName("cada transición se permite o se rechaza según la tabla, y la rechazada no deja nada")
    void transiciones(EstadoReclamo desde, EstadoReclamo hasta) {
        Reclamo reclamo = reclamoEnEstado(desde);
        when(reclamoRepository.bloquearPorId(10L)).thenReturn(Optional.of(reclamo));
        org.mockito.Mockito.lenient().when(reclamoRepository.save(org.mockito.ArgumentMatchers.any(Reclamo.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        if (PERMITIDAS.get(desde).contains(hasta)) {
            assertThat(reclamoService.updateEstado(10L, hasta, "x").getEstado()).isEqualTo(hasta);
            verify(reclamoHistorialRepository).save(org.mockito.ArgumentMatchers.any());
            return;
        }
        if (desde == hasta) {
            assertThat(reclamoService.updateEstado(10L, hasta, "x").getEstado()).isEqualTo(desde);
        } else {
            assertThatThrownBy(() -> reclamoService.updateEstado(10L, hasta, "x"))
                    .hasMessageContaining(desde == EstadoReclamo.ESPERA_EDEA ? "esperando a EDEA" : "No se puede pasar de");
        }
        assertThat(reclamo.getEstado()).isEqualTo(desde);
        org.mockito.Mockito.verifyNoInteractions(reclamoHistorialRepository, notificacionService);
    }

    @ParameterizedTest
    @org.junit.jupiter.params.provider.NullSource
    @org.junit.jupiter.params.provider.ValueSource(strings = {"", "   "})
    @DisplayName("rechazar exige contar el motivo")
    void rechazarSinMotivo(String motivo) {
        assertThatThrownBy(() -> reclamoService.updateEstado(10L, EstadoReclamo.RECHAZADO, motivo))
                .hasMessageContaining("por qué se rechaza");
        org.mockito.Mockito.verifyNoInteractions(reclamoRepository, reclamoHistorialRepository, notificacionService);
    }

    // --- RF-12: avisos al vecino ---

    @Test
    @DisplayName("RF-12: cada cambio de estado genera un solo aviso; a RESUELTO, el de reparación realizada")
    void avisaElCambioDeEstado() {
        Reclamo reclamo = reclamoEnEstado(EstadoReclamo.PENDIENTE);
        when(reclamoRepository.bloquearPorId(10L)).thenReturn(Optional.of(reclamo));
        when(reclamoRepository.save(org.mockito.ArgumentMatchers.any(Reclamo.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        reclamoService.updateEstado(10L, EstadoReclamo.ASIGNADO, "ok");
        verify(notificacionService).encolar(EventoNotificacion.ESTADO_CAMBIADO, reclamo);

        reclamoService.updateEstado(10L, EstadoReclamo.ASIGNADO, "sin cambios");
        reclamoService.updateEstado(10L, EstadoReclamo.RESUELTO, "ok");
        verify(notificacionService).encolar(EventoNotificacion.REPARACION_REALIZADA, reclamo);
        org.mockito.Mockito.verifyNoMoreInteractions(notificacionService);
    }

    // --- RF-18: bloqueo por falta de material ---

    @Test
    @DisplayName("RF-18: pasar a ESPERA_MATERIAL corre el plazo por la reposición sin pausar el SLA")
    void esperaMaterialExtiendePlazo() {
        Reclamo reclamo = reclamoEnEstado(EstadoReclamo.ASIGNADO);
        when(reclamoRepository.bloquearPorId(10L)).thenReturn(Optional.of(reclamo));
        when(reclamoRepository.save(org.mockito.ArgumentMatchers.any(Reclamo.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        Reclamo resultado = reclamoService.updateEstado(10L, EstadoReclamo.ESPERA_MATERIAL, "Falta balasto");

        assertThat(resultado.getSlaPausadoDesde()).isNull();
        assertThat(resultado.getFechaLimite()).isEqualTo(java.time.LocalDateTime.of(2026, 9, 7, 8, 0));
        assertThat(resultado.getTiempoEstimado()).isEqualTo(72 + TiempoEstimadoService.HORAS_REPOSICION_MATERIAL);
        assertThat(new com.dto.ReclamoResponseDTO(resultado).getEstado()).isEqualTo(EstadoReclamo.ESPERA_MATERIAL);
    }
}
