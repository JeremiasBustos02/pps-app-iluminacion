package com.repository;

import com.entity.HojaDeRutaReclamo;
import com.entity.Reclamo;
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

    // En qué hojas está desde esa fecha, sin importar si la cuadrilla sigue activa
    List<HojaDeRutaReclamo> findByReclamoIdAndHojaDeRutaFechaGreaterThanEqual(Long reclamoId, LocalDateTime desde);

    // Todas las hojas de esos reclamos en una sola consulta, de la más nueva a la más vieja
    @Query("SELECT new com.repository.HojaDeReclamoRow(hr.id, hr.reclamo.id, h.id, h.fecha, c.nombre, "
            + "CASE WHEN c.deletedAt IS NULL THEN true ELSE false END) "
            + "FROM HojaDeRutaReclamo hr JOIN hr.hojaDeRuta h JOIN h.cuadrilla c "
            + "WHERE hr.reclamo.id IN :reclamoIds ORDER BY h.fecha DESC NULLS LAST, h.id DESC")
    List<HojaDeReclamoRow> findHojasDe(@Param("reclamoIds") List<Long> reclamoIds);

    // Los reclamos de una hoja, de mayor a menor prioridad, con todo lo que muestra cada fila
    @Query("SELECT r FROM Reclamo r LEFT JOIN FETCH r.luminaria l LEFT JOIN FETCH l.zona "
            + "LEFT JOIN FETCH r.tipoReclamo t LEFT JOIN FETCH r.usuario "
            + "WHERE r.id IN (SELECT hr.reclamo.id FROM HojaDeRutaReclamo hr WHERE hr.hojaDeRuta.id = :hojaId) "
            + "ORDER BY COALESCE(t.prioridad, 1) DESC, r.fecha ASC NULLS LAST, r.id")
    List<Reclamo> findReclamosDeHoja(@Param("hojaId") Long hojaId);

    // Pendientes: abiertos (EstadoReclamo.esActivo) que no pasaron después a otra hoja
    @Query("SELECT new com.repository.ConteoDeHojaRow(hr.hojaDeRuta.id, COUNT(DISTINCT r.id), "
            + "COUNT(DISTINCT CASE WHEN r.estado IN (com.enums.EstadoReclamo.PENDIENTE, com.enums.EstadoReclamo.ASIGNADO, "
            + "com.enums.EstadoReclamo.ESPERA_EDEA, com.enums.EstadoReclamo.ESPERA_MATERIAL) "
            + "AND NOT EXISTS (SELECT otra.id FROM HojaDeRutaReclamo otra "
            + "WHERE otra.reclamo.id = r.id AND otra.id > hr.id AND otra.hojaDeRuta.id <> hr.hojaDeRuta.id) "
            + "THEN r.id ELSE NULL END)) "
            + "FROM HojaDeRutaReclamo hr JOIN hr.reclamo r WHERE hr.hojaDeRuta.id IN :hojaIds GROUP BY hr.hojaDeRuta.id")
    List<ConteoDeHojaRow> contarPorHoja(@Param("hojaIds") List<Long> hojaIds);
}