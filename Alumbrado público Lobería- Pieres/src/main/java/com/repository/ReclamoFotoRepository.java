package com.repository;

import com.entity.ReclamoFoto;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ReclamoFotoRepository extends JpaRepository<ReclamoFoto, Long> {

    List<ReclamoFoto> findByReclamoIdOrderById(Long reclamoId);

    Optional<ReclamoFoto> findByIdAndReclamoId(Long id, Long reclamoId);

    long countByReclamoId(Long reclamoId);
}
