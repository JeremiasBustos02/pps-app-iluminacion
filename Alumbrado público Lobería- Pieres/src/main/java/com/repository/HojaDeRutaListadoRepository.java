package com.repository;

import com.dto.FiltroHojas;
import com.entity.HojaDeRuta;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Listado de hojas de ruta. Como en {@link ReclamoListadoRepository}, la consulta lleva solo los filtros que vienen. */
@Repository
public class HojaDeRutaListadoRepository {

    @PersistenceContext
    private EntityManager em;

    /** De la fecha más nueva a la más vieja. */
    public List<HojaDeRuta> buscar(FiltroHojas filtro, int saltear, int cantidad) {
        return consulta("SELECT h FROM HojaDeRuta h JOIN FETCH h.cuadrilla c", filtro,
                " ORDER BY h.fecha DESC NULLS LAST, h.id DESC", HojaDeRuta.class)
                .setFirstResult(saltear).setMaxResults(cantidad).getResultList();
    }

    public long contar(FiltroHojas filtro) {
        return consulta("SELECT COUNT(h) FROM HojaDeRuta h JOIN h.cuadrilla c", filtro, "", Long.class).getSingleResult();
    }

    private <T> TypedQuery<T> consulta(String desde, FiltroHojas f, String orden, Class<T> tipo) {
        List<String> y = new ArrayList<>();
        Map<String, Object> parametros = new HashMap<>();
        if (f.desde() != null) {
            y.add("h.fecha >= :desde");
            parametros.put("desde", f.desde().atStartOfDay());
        }
        if (f.hasta() != null) {
            y.add("h.fecha < :hasta");
            parametros.put("hasta", f.hasta().plusDays(1).atStartOfDay());
        }
        if (f.cuadrillaId() != null) {
            y.add("c.id = :cuadrillaId");
            parametros.put("cuadrillaId", f.cuadrillaId());
        }
        TypedQuery<T> consulta = em.createQuery(desde + (y.isEmpty() ? "" : " WHERE " + String.join(" AND ", y)) + orden, tipo);
        parametros.forEach(consulta::setParameter);
        return consulta;
    }
}
