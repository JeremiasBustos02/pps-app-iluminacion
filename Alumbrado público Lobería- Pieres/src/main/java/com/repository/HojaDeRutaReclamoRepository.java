package com.repository;

import com.entity.HojaDeRutaReclamo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.List;

@Repository
public interface HojaDeRutaReclamoRepository extends JpaRepository<HojaDeRutaReclamo, Long> {
    List<HojaDeRutaReclamo> findByHojaDeRutaId(Long hojaDeRutaId);
    Optional<HojaDeRutaReclamo> findByHojaDeRutaIdAndReclamoId(Long hojaDeRutaId, Long reclamoId);
    boolean existsByHojaDeRutaIdAndReclamoId(Long hojaDeRutaId, Long reclamoId);

    // ¿Alguna cuadrilla vigente tiene el reclamo en una hoja desde esa fecha?
    boolean existsByReclamoIdAndHojaDeRutaFechaGreaterThanEqualAndHojaDeRutaCuadrillaDeletedAtIsNull(
            Long reclamoId, LocalDateTime desde);
}