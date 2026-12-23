package com.service;

import com.dto.FiltroReclamos;
import com.dto.PaginaDTO;
import com.dto.ReclamoListadoDTO;
import com.dto.ResumenReclamosDTO;
import com.entity.Reclamo;
import com.enums.EstadoReclamo;
import com.enums.OrdenReclamos;
import com.repository.HojaDeReclamoRow;
import com.repository.HojaDeRutaReclamoRepository;
import com.repository.ReclamoListadoRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Listado de reclamos del administrador. */
@Service
public class ReclamoListadoService {

    @Autowired
    private ReclamoListadoRepository listadoRepository;

    @Autowired
    private HojaDeRutaReclamoRepository hojaDeRutaReclamoRepository;

    // Tres consultas por página, tenga los reclamos que tenga: la cuenta, los reclamos y sus hojas
    @Transactional(readOnly = true)
    public PaginaDTO<ReclamoListadoDTO> listar(FiltroReclamos filtro, OrdenReclamos orden, int pagina, int tamano) {
        int saltear = PaginaDTO.desplazamiento(pagina, tamano);
        if (filtro.desde() != null && filtro.hasta() != null && filtro.hasta().isBefore(filtro.desde())) {
            throw new IllegalArgumentException("La fecha \"hasta\" no puede ser anterior a \"desde\"");
        }

        long total = listadoRepository.contar(filtro);
        List<Reclamo> reclamos = total == 0 ? List.of() : listadoRepository.buscar(filtro, orden, saltear, tamano);
        Map<Long, List<HojaDeReclamoRow>> hojas = reclamos.isEmpty() ? Map.of()
                : hojaDeRutaReclamoRepository.findHojasDe(reclamos.stream().map(Reclamo::getId).toList()).stream()
                        .collect(Collectors.groupingBy(HojaDeReclamoRow::reclamoId));

        return PaginaDTO.de(reclamos.stream()
                .map(r -> new ReclamoListadoDTO(r, hojas.getOrDefault(r.getId(), List.of())))
                .toList(), pagina, tamano, total);
    }

    @Transactional(readOnly = true)
    public ResumenReclamosDTO resumen() {
        return new ResumenReclamosDTO(
                listadoRepository.contar(FiltroReclamos.soloSinAtender()),
                listadoRepository.contar(FiltroReclamos.soloVencidos()),
                listadoRepository.contar(FiltroReclamos.conEstado(EstadoReclamo.ESPERA_EDEA)));
    }
}
