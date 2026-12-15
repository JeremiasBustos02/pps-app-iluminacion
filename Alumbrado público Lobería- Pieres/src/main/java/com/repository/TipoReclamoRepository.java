package com.repository;

import com.entity.TipoReclamo;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import org.springframework.stereotype.Repository;

@Repository
public interface TipoReclamoRepository extends JpaRepository<TipoReclamo, Long> {
    // En PostgreSQL el orden ascendente deja los nulos al final
    List<TipoReclamo> findAllByOrderByOrdenAscIdAsc();
}