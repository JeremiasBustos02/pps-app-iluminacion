package com.repository;

import com.entity.HojaDeRutaReclamo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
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

    // Todas las hojas de esos reclamos en una sola consulta, de la más nueva a la más vieja
    @Query("SELECT new com.repository.HojaDeReclamoRow(hr.reclamo.id, h.id, h.fecha, c.nombre, "
            + "CASE WHEN c.deletedAt IS NULL THEN true ELSE false END) "
            + "FROM HojaDeRutaReclamo hr JOIN hr.hojaDeRuta h JOIN h.cuadrilla c "
            + "WHERE hr.reclamo.id IN :reclamoIds ORDER BY h.fecha DESC NULLS LAST, h.id DESC")
    List<HojaDeReclamoRow> findHojasDe(@Param("reclamoIds") List<Long> reclamoIds);
}