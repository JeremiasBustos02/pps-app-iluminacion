package com.service;

import com.entity.HojaDeRuta;
import com.entity.HojaDeRutaReclamo;
import com.entity.Reclamo;
import com.enums.EstadoReclamo;
import com.repository.HojaDeRutaReclamoRepository;
import com.repository.HojaDeRutaRepository;
import com.repository.ReclamoRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
public class HojaDeRutaReclamoService {

    @Autowired
    private HojaDeRutaReclamoRepository hojaDeRutaReclamoRepository;

    @Autowired
    private HojaDeRutaRepository hojaDeRutaRepository;

    @Autowired
    private ReclamoRepository reclamoRepository;

    @Autowired
    private ReclamoService reclamoService;

    public List<HojaDeRutaReclamo> findByHojaDeRuta(Long hojaDeRutaId) {
        return hojaDeRutaReclamoRepository.findByHojaDeRutaId(hojaDeRutaId);
    }

    public HojaDeRutaReclamo addReclamoToHoja(HojaDeRutaReclamo hojaDeRutaReclamo) {
        return hojaDeRutaReclamoRepository.save(hojaDeRutaReclamo);
    }

    public void removeReclamoFromHoja(Long id) {
        hojaDeRutaReclamoRepository.deleteById(id);
    }

    @Transactional
    public List<HojaDeRutaReclamo> addReclamosBatch(Long hojaDeRutaId, List<Long> reclamoIds) {
        HojaDeRuta hoja = hojaDeRutaRepository.findById(hojaDeRutaId)
                .orElseThrow(() -> new RuntimeException("Hoja de ruta no encontrada: " + hojaDeRutaId));

        List<HojaDeRutaReclamo> creados = new ArrayList<>();

        for (Long reclamoId : reclamoIds) {
            Reclamo reclamo = reclamoRepository.findById(reclamoId)
                    .orElseThrow(() -> new RuntimeException("Reclamo no encontrado: " + reclamoId));

            if (hojaDeRutaReclamoRepository.findByHojaDeRutaIdAndReclamoId(hojaDeRutaId, reclamoId).isPresent()) {
                continue;
            }

            HojaDeRutaReclamo hdr = new HojaDeRutaReclamo();
            hdr.setHojaDeRuta(hoja);
            hdr.setReclamo(reclamo);
            creados.add(hojaDeRutaReclamoRepository.save(hdr));

            // Al quedar en una hoja de ruta el reclamo deja de estar pendiente (RF-19),
            // así no se vuelve a ofrecer para otra hoja
            if (reclamo.getEstado() == EstadoReclamo.PENDIENTE) {
                reclamoService.updateEstado(reclamoId, EstadoReclamo.ASIGNADO,
                        "Asignado a la hoja de ruta #" + hojaDeRutaId);
            } else if (reclamo.getEstado().enManosDeCuadrilla()) {
                reclamoService.registrarReasignacion(reclamo, hojaDeRutaId);
            }
        }

        return creados;
    }
}