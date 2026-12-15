package com.service;

import com.dto.CuadrillaTecnicoRequest;
import com.entity.Cuadrilla;
import com.entity.CuadrillaTecnico;
import com.entity.Usuario;
import com.enums.Rol;
import com.repository.CuadrillaRepository;
import com.repository.CuadrillaTecnicoRepository;
import com.repository.UsuarioRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.enums.Rol;

import java.util.List;

@Service
public class CuadrillaTecnicoService {

    @Autowired
    private CuadrillaTecnicoRepository cuadrillaTecnicoRepository;
    @Autowired
    private CuadrillaRepository cuadrillaRepository;
    @Autowired
    private UsuarioRepository usuarioRepository;

    public List<CuadrillaTecnico> findByCuadrilla(Long cuadrillaId) {
        return cuadrillaTecnicoRepository.findByCuadrillaId(cuadrillaId);
    }

    // Un técnico pertenece a una sola cuadrilla: si ya estaba en otra, se lo mueve
    @Transactional
    public CuadrillaTecnico assignTecnico(CuadrillaTecnicoRequest cuadrillaTecnico) {
        Cuadrilla cuadrilla = cuadrillaRepository.findById(cuadrillaTecnico.getCuadrillaId())
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new RuntimeException(
                        "Cuadrilla no encontrada: " + cuadrillaTecnico.getCuadrillaId()));
        Usuario tecnico = usuarioRepository.findById(cuadrillaTecnico.getTecnicoId())
                .orElseThrow(() -> new RuntimeException(
                        "Tecnico no encontrado: " + cuadrillaTecnico.getTecnicoId()));
        if (tecnico.getRol() != Rol.TECNICO){
            throw new RuntimeException("Debe asignarse un técnico para la reparación");
        }
        // Las asignaciones a cuadrillas dadas de baja no cuentan: solo se compara con las vigentes
        List<CuadrillaTecnico> vigentes = cuadrillaTecnicoRepository
                .findByUsuarioIdAndCuadrillaDeletedAtIsNullOrderByIdDesc(tecnico.getId());
        if (vigentes.stream().anyMatch(a -> a.getCuadrilla().getId().equals(cuadrilla.getId()))) {
            throw new RuntimeException("El técnico ya pertenece a esta cuadrilla");
        }

        cuadrillaTecnicoRepository.deleteByUsuarioId(tecnico.getId());

        CuadrillaTecnico asignacion = new CuadrillaTecnico();
        asignacion.setCuadrilla(cuadrilla);
        asignacion.setUsuario(tecnico);

        return cuadrillaTecnicoRepository.save(asignacion);
    }

    public List<CuadrillaTecnico> findByUsuario(Long usuarioId) {
        return cuadrillaTecnicoRepository.findByUsuarioIdAndCuadrillaDeletedAtIsNullOrderByIdDesc(usuarioId);
    }

    @Transactional
    public void quitarTecnico(Long cuadrillaId, Long tecnicoId) {
        CuadrillaTecnico asignacion = cuadrillaTecnicoRepository
                .findByCuadrillaIdAndUsuarioId(cuadrillaId, tecnicoId)
                .orElseThrow(() -> new RuntimeException("El técnico no pertenece a esta cuadrilla"));
        cuadrillaTecnicoRepository.delete(asignacion);
    }

    public void removeTecnico(Long id) {
        cuadrillaTecnicoRepository.deleteById(id);
    }
}