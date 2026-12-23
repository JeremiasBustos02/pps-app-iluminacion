package com.repository;

import com.dto.FiltroReclamos;
import com.entity.Reclamo;
import com.enums.OrdenReclamos;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Listado de reclamos con filtros combinables. La consulta se arma solo con los filtros que vienen: con
 * {@code :x IS NULL OR ...} PostgreSQL no puede deducir el tipo de los parámetros vacíos ni usar bien los índices.
 */
@Repository
public class ReclamoListadoRepository {

    // Los mismos estados que EstadoReclamo.plazoCorriendo y enManosDeCuadrilla
    private static final String PLAZO_CORRIENDO = "r.estado IN (com.enums.EstadoReclamo.PENDIENTE, "
            + "com.enums.EstadoReclamo.ASIGNADO, com.enums.EstadoReclamo.ESPERA_MATERIAL)";

    private static final String SIN_ATENDER = "r.estado IN (com.enums.EstadoReclamo.ASIGNADO, "
            + "com.enums.EstadoReclamo.ESPERA_MATERIAL) AND NOT EXISTS (SELECT hr.id FROM HojaDeRutaReclamo hr "
            + "JOIN hr.hojaDeRuta h JOIN h.cuadrilla c "
            + "WHERE hr.reclamo = r AND h.fecha >= :hoy AND c.deletedAt IS NULL)";

    private static final String PRIORIDAD = "COALESCE(t.prioridad, 1)";

    @PersistenceContext
    private EntityManager em;

    public List<Reclamo> buscar(FiltroReclamos filtro, OrdenReclamos orden, int saltear, int cantidad) {
        Map<String, Object> parametros = new HashMap<>();
        // Todo lo que muestra una fila viene en esta consulta: sin los FETCH habría varias más por cada reclamo
        String jpql = "SELECT r FROM Reclamo r LEFT JOIN FETCH r.luminaria l LEFT JOIN FETCH l.zona z "
                + "LEFT JOIN FETCH r.tipoReclamo t LEFT JOIN FETCH r.usuario u"
                + condiciones(filtro, parametros)
                + " ORDER BY " + switch (orden) {
                    case VENCIMIENTO -> "CASE WHEN " + PLAZO_CORRIENDO + " THEN 0 ELSE 1 END, r.fechaLimite ASC NULLS LAST";
                    case PRIORIDAD -> PRIORIDAD + " DESC, r.fecha ASC NULLS LAST";
                    case ESPERA_EDEA -> "r.slaPausadoDesde ASC NULLS LAST";
                    case ANTIGUEDAD -> "r.fecha ASC NULLS LAST";
                } + ", r.id"; // el id desempata: sin él, una fila podría repetirse entre páginas
        return conParametros(em.createQuery(jpql, Reclamo.class), parametros)
                .setFirstResult(saltear).setMaxResults(cantidad).getResultList();
    }

    public long contar(FiltroReclamos filtro) {
        Map<String, Object> parametros = new HashMap<>();
        String jpql = "SELECT COUNT(r) FROM Reclamo r LEFT JOIN r.luminaria l LEFT JOIN l.zona z "
                + "LEFT JOIN r.tipoReclamo t LEFT JOIN r.usuario u" + condiciones(filtro, parametros);
        return conParametros(em.createQuery(jpql, Long.class), parametros).getSingleResult();
    }

    private static String condiciones(FiltroReclamos f, Map<String, Object> parametros) {
        List<String> y = new ArrayList<>();
        if (f.estados() != null && !f.estados().isEmpty()) {
            y.add("r.estado IN :estados");
            parametros.put("estados", f.estados());
        }
        if (f.zonaId() != null) {
            y.add("z.id = :zonaId");
            parametros.put("zonaId", f.zonaId());
        }
        if (f.tipoReclamoId() != null) {
            y.add("t.id = :tipoReclamoId");
            parametros.put("tipoReclamoId", f.tipoReclamoId());
        }
        if (f.prioridad() != null) {
            y.add(PRIORIDAD + switch (f.prioridad()) {
                case ALTA -> " >= 3";
                case MEDIA -> " = 2";
                case BAJA -> " < 2";
            });
        }
        if (f.desde() != null) {
            y.add("r.fecha >= :desde");
            parametros.put("desde", f.desde().atStartOfDay());
        }
        if (f.hasta() != null) {
            y.add("r.fecha < :hasta");
            parametros.put("hasta", f.hasta().plusDays(1).atStartOfDay()); // el día "hasta" va completo
        }
        if (f.vencidos()) {
            y.add(PLAZO_CORRIENDO + " AND r.fechaLimite < :ahora");
            parametros.put("ahora", LocalDateTime.now());
        }
        if (f.sinAtender()) {
            y.add(SIN_ATENDER);
            parametros.put("hoy", LocalDate.now().atStartOfDay());
        }
        if (f.porAsignar()) {
            y.add("r.estado = com.enums.EstadoReclamo.PENDIENTE OR (" + SIN_ATENDER + ")");
            parametros.put("hoy", LocalDate.now().atStartOfDay());
        }
        if (f.texto() != null && !f.texto().isBlank()) {
            y.add(coincidencias(f.texto().trim(), parametros));
        }
        return y.isEmpty() ? "" : " WHERE (" + String.join(") AND (", y) + ")";
    }

    // Número de seguimiento, vecino, tipo de problema o número de luminaria ("123" o "#123")
    private static String coincidencias(String texto, Map<String, Object> parametros) {
        parametros.put("texto", "%" + sinTildes(texto).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
        String condicion = String.join(" OR ",
                contiene("r.numeroSeguimiento"), contiene("u.nombre"), contiene("t.nombre"));
        String numero = texto.startsWith("#") ? texto.substring(1) : texto;
        if (numero.matches("\\d{1,18}")) {
            condicion += " OR l.id = :luminariaId";
            parametros.put("luminariaId", Long.valueOf(numero));
        }
        return condicion;
    }

    private static String contiene(String campo) {
        return "CAST(FUNCTION('translate', LOWER(" + campo + "), 'áéíóúü', 'aeiouu') AS string) LIKE :texto ESCAPE '\\'";
    }

    private static String sinTildes(String texto) {
        return texto.toLowerCase(Locale.ROOT).replace('á', 'a').replace('é', 'e').replace('í', 'i')
                .replace('ó', 'o').replace('ú', 'u').replace('ü', 'u');
    }

    private static <T> TypedQuery<T> conParametros(TypedQuery<T> consulta, Map<String, Object> parametros) {
        parametros.forEach(consulta::setParameter);
        return consulta;
    }
}
