package com.service;

import com.dto.FiltroHojas;
import com.dto.HojaDetalleDTO;
import com.dto.HojaListadoDTO;
import com.dto.NuevaHojaRequest;
import com.dto.PaginaDTO;
import com.dto.ReclamoDeHojaDTO;
import com.entity.Cuadrilla;
import com.entity.HojaDeRuta;
import com.entity.HojaDeRutaReclamo;
import com.entity.Reclamo;
import com.enums.EstadoReclamo;
import com.repository.ConteoDeHojaRow;
import com.repository.CuadrillaRepository;
import com.repository.HojaDeReclamoRow;
import com.repository.HojaDeRutaListadoRepository;
import com.repository.HojaDeRutaReclamoRepository;
import com.repository.HojaDeRutaRepository;
import com.repository.ReclamoRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/** RF-19: hojas de ruta desde el panel del administrador. Lo que hace el técnico está en {@link HojaDeRutaService}. */
@Service
public class HojaDeRutaAdminService {

    @Autowired
    private HojaDeRutaListadoRepository listadoRepository;
    @Autowired
    private HojaDeRutaRepository hojaDeRutaRepository;
    @Autowired
    private HojaDeRutaReclamoRepository hojaDeRutaReclamoRepository;
    @Autowired
    private CuadrillaRepository cuadrillaRepository;
    @Autowired
    private ReclamoRepository reclamoRepository;
    @Autowired
    private ReclamoService reclamoService;

    // Tres consultas por página: la cuenta, las hojas con su cuadrilla y cuántos reclamos tiene cada una
    @Transactional(readOnly = true)
    public PaginaDTO<HojaListadoDTO> listar(FiltroHojas filtro, int pagina, int tamano) {
        int saltear = PaginaDTO.desplazamiento(pagina, tamano);
        if (filtro.desde() != null && filtro.hasta() != null && filtro.hasta().isBefore(filtro.desde())) {
            throw new IllegalArgumentException("La fecha \"hasta\" no puede ser anterior a \"desde\"");
        }

        long total = listadoRepository.contar(filtro);
        List<HojaDeRuta> hojas = total == 0 ? List.of() : listadoRepository.buscar(filtro, saltear, tamano);
        Map<Long, ConteoDeHojaRow> conteos = hojas.isEmpty() ? Map.of()
                : hojaDeRutaReclamoRepository.contarPorHoja(hojas.stream().map(HojaDeRuta::getId).toList()).stream()
                        .collect(Collectors.toMap(ConteoDeHojaRow::hojaId, Function.identity()));

        return PaginaDTO.de(hojas.stream().map(h -> {
            ConteoDeHojaRow conteo = conteos.get(h.getId()); // una hoja sin reclamos no tiene fila
            return conteo == null ? new HojaListadoDTO(h, 0, 0) : new HojaListadoDTO(h, conteo.total(), conteo.pendientes());
        }).toList(), pagina, tamano, total);
    }

    @Transactional(readOnly = true)
    public HojaDetalleDTO detalle(Long id) {
        HojaDeRuta hoja = hojaDeRutaRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No encontramos esa hoja de ruta"));

        List<Reclamo> reclamos = hojaDeRutaReclamoRepository.findReclamosDeHoja(id);
        Map<Long, List<HojaDeReclamoRow>> hojas = hojasDe(reclamos);
        List<ReclamoDeHojaDTO> items = reclamos.stream()
                .map(r -> new ReclamoDeHojaDTO(r, id, hojas.get(r.getId())))
                .toList();
        long pendientes = items.stream().filter(ReclamoDeHojaDTO::quedaPendiente).count();
        return new HojaDetalleDTO(new HojaListadoDTO(hoja, items.size(), pendientes), items);
    }

    /**
     * Crea la hoja y le asigna los reclamos: o queda todo hecho o no queda nada. Los reclamos se bloquean antes de
     * revisarlos, así de dos hojas armadas a la vez con el mismo reclamo entra una sola.
     */
    @Transactional
    public HojaListadoDTO crearConReclamos(NuevaHojaRequest pedido) {
        if (pedido.cuadrillaId() == null) {
            throw new IllegalArgumentException("Elegí una cuadrilla");
        }
        if (pedido.fecha() == null || pedido.fecha().isBefore(LocalDate.now())) {
            throw new IllegalArgumentException("La fecha de la hoja de ruta tiene que ser de hoy en adelante");
        }
        if (pedido.reclamoIds() == null || pedido.reclamoIds().isEmpty()
                || pedido.reclamoIds().stream().anyMatch(Objects::isNull)) {
            throw new IllegalArgumentException("Elegí al menos un reclamo");
        }
        Cuadrilla cuadrilla = cuadrillaRepository.findById(pedido.cuadrillaId())
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new IllegalArgumentException("Esa cuadrilla no existe o está dada de baja"));

        Set<Long> ids = Set.copyOf(pedido.reclamoIds());
        List<Reclamo> reclamos = reclamoRepository.bloquearTodos(ids);
        if (reclamos.size() < ids.size()) {
            throw new IllegalArgumentException("Alguno de los reclamos ya no existe. Actualizá la lista y probá de nuevo");
        }
        exigirParaAsignar(reclamos);

        HojaDeRuta hoja = new HojaDeRuta();
        hoja.setCuadrilla(cuadrilla);
        hoja.setFecha(pedido.fecha().atTime(8, 0));
        hoja = hojaDeRutaRepository.save(hoja);
        for (Reclamo reclamo : reclamos) {
            HojaDeRutaReclamo asignacion = new HojaDeRutaReclamo();
            asignacion.setHojaDeRuta(hoja);
            asignacion.setReclamo(reclamo);
            hojaDeRutaReclamoRepository.save(asignacion);
            reclamoService.asignarAHoja(reclamo, hoja.getId());
        }
        return new HojaListadoDTO(hoja, reclamos.size(), reclamos.size());
    }

    // Lo mismo que ofrece el filtro porAsignar del listado: los pendientes y los que quedaron sin atender
    private void exigirParaAsignar(List<Reclamo> reclamos) {
        Map<Long, List<HojaDeReclamoRow>> hojas = hojasDe(reclamos);
        List<String> ocupados = reclamos.stream()
                .filter(r -> r.getEstado() != EstadoReclamo.PENDIENTE
                        && !HojaDeReclamoRow.sinAtender(r.getEstado(), hojas.getOrDefault(r.getId(), List.of())))
                .map(Reclamo::getNumeroSeguimiento)
                .toList();
        if (!ocupados.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No se creó la hoja: "
                    + String.join(", ", ocupados)
                    + (ocupados.size() == 1 ? " ya está en otra hoja vigente o cambió de estado. Quitalo"
                                            : " ya están en otra hoja vigente o cambiaron de estado. Quitalos")
                    + " y probá de nuevo");
        }
    }

    private Map<Long, List<HojaDeReclamoRow>> hojasDe(List<Reclamo> reclamos) {
        return reclamos.isEmpty() ? Map.of()
                : hojaDeRutaReclamoRepository.findHojasDe(reclamos.stream().map(Reclamo::getId).toList()).stream()
                        .collect(Collectors.groupingBy(HojaDeReclamoRow::reclamoId));
    }
}
