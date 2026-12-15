package com.service;

import com.entity.Cuadrilla;
import com.repository.CuadrillaRepository;
import com.repository.CuadrillaTecnicoRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
public class CuadrillaService {

    @Autowired
    private CuadrillaRepository cuadrillaRepository;

    @Autowired
    private CuadrillaTecnicoRepository cuadrillaTecnicoRepository;

    public List<Cuadrilla> findAll() {
        return cuadrillaRepository.findByDeletedAtIsNull();
    }

    public Optional<Cuadrilla> findById(Long id) {
        return cuadrillaRepository.findById(id).filter(c -> c.getDeletedAt() == null);
    }

    public Cuadrilla save(Cuadrilla cuadrilla) {
        String nombre = nombreNormalizado(cuadrilla.getNombre());
        if (cuadrillaRepository.existsByNombreIgnoreCaseAndDeletedAtIsNull(nombre)) {
            throw new RuntimeException("Ya existe una cuadrilla con el nombre " + nombre);
        }
        Cuadrilla nueva = new Cuadrilla();
        nueva.setNombre(nombre);
        return cuadrillaRepository.save(nueva);
    }

    @Transactional
    public void delete(Long id) {
        Cuadrilla cuadrilla = findById(id).orElseThrow(() -> new RuntimeException("Cuadrilla no encontrada: " + id));
        // Una cuadrilla dada de baja deja de tener técnicos asignados
        cuadrillaTecnicoRepository.deleteByCuadrillaId(id);
        cuadrilla.setDeletedAt(LocalDateTime.now());
        cuadrillaRepository.save(cuadrilla);
    }

    public Cuadrilla update(Long id, Cuadrilla updatedCuadrilla) {
        Cuadrilla existingCuadrilla = findById(id)
                .orElseThrow(() -> new RuntimeException("Cuadrilla no encontrada: " + id));

        String nombre = nombreNormalizado(updatedCuadrilla.getNombre());
        if (cuadrillaRepository.existsByNombreIgnoreCaseAndDeletedAtIsNullAndIdNot(nombre, id)) {
            throw new RuntimeException("Ya existe una cuadrilla con el nombre " + nombre);
        }
        existingCuadrilla.setNombre(nombre);

        return cuadrillaRepository.save(existingCuadrilla);
    }

    private String nombreNormalizado(String nombre) {
        if (nombre == null || nombre.isBlank()) {
            throw new RuntimeException("El nombre de la cuadrilla es obligatorio");
        }
        return nombre.trim();
    }
}
