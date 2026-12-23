package com.integration;

import com.entity.Cuadrilla;
import com.entity.HojaDeRuta;
import com.entity.HojaDeRutaReclamo;
import com.entity.Reclamo;
import com.entity.ReclamoHistorial;
import com.enums.EstadoReclamo;
import com.enums.Rol;
import com.jayway.jsonpath.JsonPath;
import com.repository.HojaDeReclamoRow;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** RF-19: hojas de ruta del administrador (listado, detalle y alta con reclamos). Cada test filtra por su cuadrilla. */
@DisplayName("Integración: hojas de ruta del administrador")
class HojasDeRutaAdministradorIntegrationTest extends PanelAdministradorBase {

    private final LocalDate hoy = LocalDate.now();

    // --- listado --------------------------------------------------------------------------------

    @Test
    @DisplayName("lista de la más nueva a la más vieja, filtra por cuadrilla y fechas, y pagina")
    void listado() throws Exception {
        HojaDeRuta vieja = hoja(cuadrilla, hoy.minusDays(3).atTime(23, 30));
        HojaDeRuta deHoy = hoja(cuadrilla, hoy.atStartOfDay());
        HojaDeRuta futura = hoja(cuadrilla, hoy.plusDays(2).atTime(8, 0));
        HojaDeRuta sinFecha = hoja(cuadrilla, null);
        HojaDeRuta ajena = hoja(cuadrilla(), hoy.atTime(9, 0));

        assertThat(ids("")).containsExactly(futura.getId(), deHoy.getId(), vieja.getId(), sinFecha.getId());
        // Los dos días del rango entran completos
        assertThat(ids("&desde=" + hoy)).containsExactly(futura.getId(), deHoy.getId());
        assertThat(ids("&hasta=" + hoy.minusDays(3))).containsExactly(vieja.getId());
        assertThat(ids("&desde=" + hoy + "&hasta=" + hoy)).containsExactly(deHoy.getId());
        assertThat(leerIds(listar("tamano=100&desde=" + hoy + "&hasta=" + hoy), "$.items[*].id"))
                .contains(deHoy.getId(), ajena.getId());

        assertThat(ids("&tamano=3&pagina=2")).containsExactly(sinFecha.getId());
        listar("tamano=3&cuadrillaId=" + cuadrilla.getId()).andExpect(jsonPath("$.total").value(4))
                .andExpect(jsonPath("$.totalPaginas").value(2))
                .andExpect(jsonPath("$.items[0].cuadrilla").value(cuadrilla.getNombre()))
                .andExpect(jsonPath("$.items[0].vigente").value(true))
                .andExpect(jsonPath("$.items[2].vigente").value(false));

        for (String q : List.of("pagina=0", "tamano=101", "desde=ayer", "cuadrillaId=x", "desde=2026-02-02&hasta=2026-02-01")) {
            assertThat(listar(q).andReturn().getResponse().getStatus()).as(q).isEqualTo(400);
        }
    }

    @Test
    @DisplayName("cuenta los reclamos y los pendientes; lo que pasó a otra hoja ya no está pendiente en la vieja")
    void conteosYReasignados() throws Exception {
        HojaDeRuta vieja = hoja(cuadrilla, ahora.minusDays(2));
        Reclamo reasignado = sumar(vieja, reclamo(EstadoReclamo.ASIGNADO, ahora.minusDays(9), 1));
        Reclamo olvidado = sumar(vieja, reclamo(EstadoReclamo.ESPERA_MATERIAL, ahora.minusDays(8), 1));
        sumar(vieja, reclamo(EstadoReclamo.RESUELTO, ahora.minusDays(7), 1));
        sumar(vieja, reclamo(EstadoReclamo.ESPERA_EDEA, ahora.minusDays(6), 1));
        HojaDeRuta vacia = hoja(cuadrilla, ahora.minusDays(5));

        crear(hoy, reasignado).andExpect(status().isCreated());

        listar("cuadrillaId=" + cuadrilla.getId())
                .andExpect(jsonPath("$.items[0].reclamos").value(1)).andExpect(jsonPath("$.items[0].pendientes").value(1))
                .andExpect(jsonPath("$.items[1].id").value(vieja.getId()))
                .andExpect(jsonPath("$.items[1].reclamos").value(4)).andExpect(jsonPath("$.items[1].pendientes").value(2))
                .andExpect(jsonPath("$.items[2].id").value(vacia.getId()))
                .andExpect(jsonPath("$.items[2].reclamos").value(0)).andExpect(jsonPath("$.items[2].pendientes").value(0));

        Long nueva = ids("").get(0);
        detalle(vieja.getId()).andExpect(jsonPath("$.hoja.reclamos").value(4)).andExpect(jsonPath("$.hoja.pendientes").value(2))
                .andExpect(jsonPath("$.reclamos[0].id").value(reasignado.getId()))
                .andExpect(jsonPath("$.reclamos[0].pasoA.id").value(nueva))
                .andExpect(jsonPath("$.reclamos[0].sinAtender").value(false))
                .andExpect(jsonPath("$.reclamos[1].id").value(olvidado.getId()))
                .andExpect(jsonPath("$.reclamos[1].pasoA").isEmpty())
                .andExpect(jsonPath("$.reclamos[1].sinAtender").value(true));
        detalle(nueva).andExpect(jsonPath("$.reclamos.length()").value(1)).andExpect(jsonPath("$.reclamos[0].pasoA").isEmpty());
        detalle(vacia.getId()).andExpect(jsonPath("$.reclamos.length()").value(0));
    }

    @Test
    @DisplayName("para saber a qué hoja pasó cuenta el orden de asignación, no la fecha de las hojas")
    void pasoAUnaHojaConFechaAnterior() throws Exception {
        HojaDeRuta creadaAntes = hoja(cuadrilla, ahora.plusDays(1));
        HojaDeRuta primera = hoja(cuadrilla, ahora.plusDays(5));
        Reclamo r = sumar(primera, reclamo(EstadoReclamo.ASIGNADO, ahora, 1));
        sumar(creadaAntes, r);

        detalle(primera.getId()).andExpect(jsonPath("$.reclamos[0].pasoA.id").value(creadaAntes.getId()))
                .andExpect(jsonPath("$.hoja.pendientes").value(0));
        detalle(creadaAntes.getId()).andExpect(jsonPath("$.reclamos[0].pasoA").isEmpty())
                .andExpect(jsonPath("$.hoja.pendientes").value(1));
        // Ordenadas por fecha: primero la del día 5
        listar("cuadrillaId=" + cuadrilla.getId()).andExpect(jsonPath("$.items[0].pendientes").value(0))
                .andExpect(jsonPath("$.items[1].pendientes").value(1));
    }

    @Test
    @DisplayName("el detalle ordena por prioridad, no expone DNI ni email, y una hoja inexistente es 404")
    void detalleDeHoja() throws Exception {
        HojaDeRuta h = hoja(cuadrilla, ahora);
        List<Reclamo> todos = IntStream.rangeClosed(1, 7)
                .mapToObj(tipo -> sumar(h, reclamo(EstadoReclamo.ASIGNADO, ahora.minusDays(tipo), tipo))).toList();

        String json = detalle(h.getId()).andExpect(jsonPath("$.hoja.cuadrilla").value(cuadrilla.getNombre()))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        List<Integer> prioridades = JsonPath.read(json, "$.reclamos[*].prioridad");
        assertThat(prioridades).hasSameSizeAs(todos).isSortedAccordingTo(Collections.reverseOrder());
        assertThat(json).contains(clave).doesNotContain(vecino.getDni().toString()).doesNotContain(vecino.getEmail())
                .doesNotContainIgnoringCase("password");

        enviar(get("/api/hojas-de-ruta/999999999"), tokenAdmin, null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("No encontramos esa hoja de ruta"));
    }

    // --- alta con reclamos ----------------------------------------------------------------------

    @Test
    @DisplayName("crea la hoja con sus reclamos: el pendiente queda asignado, el sin atender conserva el estado, y el técnico los ve")
    void crearConReclamos() throws Exception {
        Reclamo pendiente = reclamo(EstadoReclamo.PENDIENTE, ahora, 1);
        Reclamo sinAtender = enHoja(reclamo(EstadoReclamo.ESPERA_MATERIAL, ahora, 1), cuadrilla, ahora.minusDays(1));

        String json = crear(hoy, pendiente, sinAtender, pendiente).andExpect(status().isCreated())
                .andExpect(jsonPath("$.cuadrilla").value(cuadrilla.getNombre()))
                .andExpect(jsonPath("$.vigente").value(true))
                .andExpect(jsonPath("$.reclamos").value(2)).andExpect(jsonPath("$.pendientes").value(2))
                .andReturn().getResponse().getContentAsString();
        Integer id = JsonPath.read(json, "$.id");

        assertThat(estado(pendiente)).isEqualTo(EstadoReclamo.ASIGNADO);
        assertThat(estado(sinAtender)).isEqualTo(EstadoReclamo.ESPERA_MATERIAL);
        assertThat(observaciones(pendiente)).containsExactly("Asignado a la hoja de ruta #" + id);
        assertThat(observaciones(sinAtender)).containsExactly("Reasignado a la hoja de ruta #" + id);
        detalle(id.longValue()).andExpect(jsonPath("$.reclamos.length()").value(2));

        var tecnico = usuario(Rol.TECNICO, "Técnico de la hoja");
        enviar(post("/api/cuadrilla-tecnicos"), tokenAdmin,
                "{\"cuadrillaId\":" + cuadrilla.getId() + ",\"tecnicoId\":" + tecnico.getId() + "}").andExpect(status().isCreated());
        assertThat(leerIds(enviar(get("/api/hojas-de-ruta/mi-hoja-del-dia"), login(tecnico), null), "$[*].reclamos[*].id"))
                .containsExactlyInAnyOrder(pendiente.getId(), sinAtender.getId());
    }

    @Test
    @DisplayName("todo o nada: si un reclamo no se puede asignar es 409, dice cuál y no queda ni la hoja ni los demás")
    void todoONada() throws Exception {
        Reclamo libre = reclamo(EstadoReclamo.PENDIENTE, ahora, 1);
        Reclamo vigente = enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora, 1), cuadrilla(), ahora.plusDays(1));

        crear(hoy, libre, vigente).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(containsString(vigente.getNumeroSeguimiento() + " ya está en otra hoja vigente")));
        for (EstadoReclamo e : List.of(EstadoReclamo.ESPERA_EDEA, EstadoReclamo.RESUELTO, EstadoReclamo.CERRADO, EstadoReclamo.RECHAZADO)) {
            crear(hoy, libre, reclamo(e, ahora, 1)).andExpect(status().isConflict());
        }

        assertThat(ids("")).isEmpty();
        assertThat(estado(libre)).isEqualTo(EstadoReclamo.PENDIENTE);
        assertThat(observaciones(libre)).isEmpty();
    }

    @Test
    @DisplayName("al devolverlo a pendientes sale de las hojas de hoy y futuras, no de las pasadas, y queda en el historial")
    void devueltoAPendientes() throws Exception {
        vecino.setAvisosEmail(true);
        usuarioRepository.save(vecino);
        Cuadrilla otra = cuadrilla();
        HojaDeRuta pasada = hoja(otra, hoy.minusDays(1).atTime(23, 59));
        HojaDeRuta deHoy = hoja(otra, hoy.atStartOfDay());
        HojaDeRuta futura = hoja(otra, hoy.plusDays(3).atTime(8, 0));
        Reclamo r = reclamo(EstadoReclamo.ASIGNADO, ahora, 1);
        Reclamo companero = sumar(deHoy, reclamo(EstadoReclamo.ASIGNADO, ahora, 1));
        for (HojaDeRuta h : List.of(pasada, deHoy, futura)) {
            sumar(h, r);
        }

        assertThat(estadoHttp(cambiar(r, "PENDIENTE", "Lo toma otra"))).isEqualTo(200);

        assertThat(hojasDe(r)).containsExactly(pasada.getId());
        assertThat(hojasDe(companero)).containsExactly(deHoy.getId());
        // El motivo que se escribió no se pierde, y cada hoja deja su registro
        assertThat(observaciones(r)).containsExactlyInAnyOrder("Lo toma otra",
                "Quitado de la hoja de ruta #" + deHoy.getId(), "Quitado de la hoja de ruta #" + futura.getId());
        // Para el vecino fue un solo cambio
        assertThat(notificacionRepository.findByUsuarioIdOrderById(vecino.getId())).hasSize(1);

        String json = crear(hoy, r).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        Integer nueva = JsonPath.read(json, "$.id");
        assertThat(hojasDe(r)).containsExactly(nueva.longValue(), pasada.getId());
        detalle(deHoy.getId()).andExpect(jsonPath("$.reclamos.length()").value(1))
                .andExpect(jsonPath("$.reclamos[0].id").value(companero.getId()));
    }

    @Test
    @DisplayName("devolverlo a pendientes conserva lo que la cuadrilla ya trabajó en una hoja pasada")
    void devolverConservaElTrabajo() throws Exception {
        var tecnico = usuario(Rol.TECNICO, "Técnico de ayer");
        enviar(post("/api/cuadrilla-tecnicos"), tokenAdmin,
                "{\"cuadrillaId\":" + cuadrilla.getId() + ",\"tecnicoId\":" + tecnico.getId() + "}").andExpect(status().isCreated());
        HojaDeRuta trabajada = hoja(cuadrilla, ahora);
        Reclamo r = sumar(trabajada, reclamo(EstadoReclamo.ASIGNADO, ahora, 1));
        enviar(post("/api/hojas-de-ruta/mi-hoja-del-dia/reclamos/" + r.getId() + "/atender"), login(tecnico),
                "{\"observacion\":\"Se cambió la lámpara\"}").andExpect(status().isCreated());
        trabajada.setFecha(ahora.minusDays(1));
        hojaDeRutaRepository.save(trabajada);

        // Volvió a fallar: se reabre, entra en la hoja de hoy y se devuelve
        assertThat(estadoHttp(cambiar(r, "ASIGNADO", "Volvió a fallar"))).isEqualTo(200);
        sumar(hoja(cuadrilla, ahora), r);
        assertThat(estadoHttp(cambiar(r, "PENDIENTE", "Lo toma otra"))).isEqualTo(200);

        assertThat(hojasDe(r)).containsExactly(trabajada.getId());
        detalle(trabajada.getId()).andExpect(jsonPath("$.reclamos[0].id").value(r.getId()));
        enviar(get("/api/reclamos/" + r.getId() + "/paquete"), tokenAdmin, null)
                .andExpect(jsonPath("$.observacionesCuadrilla.length()").value(1))
                .andExpect(jsonPath("$.observacionesCuadrilla[0].observacion").value("Se cambió la lámpara"))
                .andExpect(jsonPath("$.observacionesCuadrilla[0].tecnicos[0]").value("Técnico de ayer"));
    }

    @Test
    @DisplayName("devolver y asignar a la vez: nunca queda en dos hojas vigentes")
    void devolverYAsignarALaVez() throws Exception {
        for (int vuelta = 0; vuelta < 5; vuelta++) {
            Reclamo r = enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora, 1), cuadrilla(), ahora);
            List<Integer> respuestas = aLaVez(() -> estadoHttp(cambiar(r, "PENDIENTE", "Lo toma otra")),
                    () -> estadoHttp(crear(hoy, r)));

            boolean asignado = estado(r) == EstadoReclamo.ASIGNADO;
            assertThat(respuestas).isEqualTo(List.of(200, asignado ? 201 : 409));
            assertThat(hojasDe(r)).hasSize(asignado ? 1 : 0);
        }
    }

    @Test
    @DisplayName("los datos inválidos son 400 y no crean nada")
    void pedidosInvalidos() throws Exception {
        Reclamo r = reclamo(EstadoReclamo.PENDIENTE, ahora, 1);
        Cuadrilla deBaja = cuadrilla();
        deBaja.setDeletedAt(ahora);
        cuadrillaRepository.save(deBaja);
        long antes = hojaDeRutaRepository.count();

        String ids = "[" + r.getId() + "]";
        for (String json : List.of("{}", pedido(null, hoy, ids), pedido(cuadrilla.getId(), null, ids),
                pedido(cuadrilla.getId(), hoy.minusDays(1), ids), pedido(cuadrilla.getId(), hoy, "[]"),
                pedido(cuadrilla.getId(), hoy, "null"), pedido(cuadrilla.getId(), hoy, "[null]"),
                pedido(cuadrilla.getId(), hoy, "[" + r.getId() + ",999999999]"),
                pedido(deBaja.getId(), hoy, ids), pedido(999999999L, hoy, ids))) {
            assertThat(enviar(post("/api/hojas-de-ruta/con-reclamos"), tokenAdmin, json).andReturn().getResponse().getStatus())
                    .as(json).isEqualTo(400);
        }
        assertThat(hojaDeRutaRepository.count()).isEqualTo(antes);
        assertThat(estado(r)).isEqualTo(EstadoReclamo.PENDIENTE);
    }

    @Test
    @DisplayName("dos hojas armadas a la vez con los mismos reclamos: entra una sola")
    void alMismoTiempo() throws Exception {
        for (int vuelta = 0; vuelta < 5; vuelta++) {
            Reclamo a = reclamo(EstadoReclamo.PENDIENTE, ahora, 1), b = reclamo(EstadoReclamo.PENDIENTE, ahora, 1);
            int antes = ids("").size();
            assertThat(aLaVez(() -> estadoHttp(crear(hoy, a, b)), () -> estadoHttp(crear(hoy, b, a))))
                    .containsExactlyInAnyOrder(201, 409);
            assertThat(ids("")).hasSize(antes + 1);
            assertThat(observaciones(a)).hasSize(1);
        }
    }

    @Test
    @DisplayName("asignar y rechazar a la vez: gana uno y el otro se entera, nunca queda rechazado dentro de una hoja nueva")
    void asignarYRechazarALaVez() throws Exception {
        for (int vuelta = 0; vuelta < 5; vuelta++) {
            Reclamo r = reclamo(EstadoReclamo.PENDIENTE, ahora, 1);
            int antes = ids("").size();
            List<Integer> respuestas = aLaVez(() -> estadoHttp(crear(hoy, r)), () -> estadoHttp(enviar(
                    patch("/api/reclamos/" + r.getId() + "/estado").param("estado", "RECHAZADO").param("observacion", "Duplicado"),
                    tokenAdmin, null)));

            boolean asignado = estado(r) == EstadoReclamo.ASIGNADO;
            assertThat(respuestas).isEqualTo(asignado ? List.of(201, 400) : List.of(409, 200));
            assertThat(ids("")).hasSize(antes + (asignado ? 1 : 0));
            assertThat(observaciones(r)).hasSize(1);
        }
    }

    // --- elegir reclamos para una hoja ------------------------------------------------------------

    @Test
    @DisplayName("porAsignar trae los pendientes y los sin atender, por prioridad y antigüedad, y filtra por nivel")
    void porAsignar() throws Exception {
        List<Reclamo> pendientes = new ArrayList<>();
        for (int tipo = 1; tipo <= 7; tipo++) {
            pendientes.add(reclamo(EstadoReclamo.PENDIENTE, ahora.minusDays(tipo), tipo));
        }
        Reclamo sinAtender = enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora.minusDays(30), 1), cuadrilla, ahora.minusDays(1));
        enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora, 1), cuadrilla, ahora);
        reclamo(EstadoReclamo.ESPERA_EDEA, ahora, 1);
        reclamo(EstadoReclamo.RECHAZADO, ahora, 1);

        String json = reclamos("porAsignar=true&orden=PRIORIDAD").andReturn().getResponse().getContentAsString();
        List<Integer> ids = JsonPath.read(json, "$.items[*].id"), prioridades = JsonPath.read(json, "$.items[*].prioridad");
        assertThat(ids).hasSize(8).contains(sinAtender.getId().intValue());
        assertThat(prioridades).isSortedAccordingTo(Collections.reverseOrder());
        // Comparte la prioridad con el pendiente del mismo tipo y va antes por ser más viejo
        assertThat(ids.indexOf(sinAtender.getId().intValue())).isLessThan(ids.indexOf(pendientes.get(0).getId().intValue()));

        List<Integer> porNivel = new ArrayList<>();
        for (String nivel : List.of("ALTA", "MEDIA", "BAJA")) {
            List<Integer> deEse = JsonPath.read(reclamos("porAsignar=true&prioridad=" + nivel).andReturn().getResponse()
                    .getContentAsString(), "$.items[*].prioridad");
            assertThat(deEse).as(nivel).allMatch(p -> nivel.equals(p >= 3 ? "ALTA" : p == 2 ? "MEDIA" : "BAJA"));
            porNivel.addAll(deEse);
        }
        assertThat(porNivel).containsExactlyElementsOf(prioridades);
        reclamos("prioridad=OTRA").andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("los que esperan a EDEA se pueden ordenar por cuánto hace que esperan")
    void ordenPorEspera() throws Exception {
        Reclamo reciente = reclamo(EstadoReclamo.ESPERA_EDEA, ahora.minusDays(9), 1);
        reciente.setSlaPausadoDesde(ahora.minusDays(1));
        reclamoRepository.save(reciente);
        Reclamo antiguo = reclamo(EstadoReclamo.ESPERA_EDEA, ahora.minusDays(4), 1);

        assertThat(leerIds(reclamos("estado=ESPERA_EDEA&orden=ESPERA_EDEA"), "$.items[*].id"))
                .containsExactly(antiguo.getId(), reciente.getId());
    }

    // --- permisos y consultas -------------------------------------------------------------------

    @Test
    @DisplayName("listado, detalle y alta son solo del administrador")
    void permisos() throws Exception {
        Reclamo r = reclamo(EstadoReclamo.PENDIENTE, ahora, 1);
        HojaDeRuta h = hoja(cuadrilla, ahora);
        String json = pedido(cuadrilla.getId(), hoy, "[" + r.getId() + "]");
        for (String token : List.of(tokenTecnico, login(vecino))) {
            enviar(get("/api/hojas-de-ruta"), token, null).andExpect(status().isForbidden());
            enviar(get("/api/hojas-de-ruta/" + h.getId()), token, null).andExpect(status().isForbidden());
            enviar(post("/api/hojas-de-ruta/con-reclamos"), token, json).andExpect(status().isForbidden());
        }
        mockMvc.perform(get("/api/hojas-de-ruta")).andExpect(status().isUnauthorized());
        assertThat(estado(r)).isEqualTo(EstadoReclamo.PENDIENTE);
    }

    @Test
    @DisplayName("la cantidad de consultas no depende de cuántas hojas ni cuántos reclamos haya")
    void consultasFijas() throws Exception {
        String dia = "tamano=100&desde=2001-01-01&hasta=2001-01-01";
        hojaDeRutaReclamoRepository.deleteAll(hojaDeRutaReclamoRepository.findAll().stream()
                .filter(hr -> dia2001(hr.getHojaDeRuta())).toList());
        hojaDeRutaRepository.deleteAll(hojaDeRutaRepository.findAll().stream().filter(this::dia2001).toList());

        HojaDeRuta h = hoja(cuadrilla, LocalDateTime.of(2001, 1, 1, 8, 0));
        sumar(h, conTodoDistinto(0));
        long listadoConUna = consultas(() -> listar(dia).andExpect(jsonPath("$.items.length()").value(1)));
        long detalleConUno = consultas(() -> detalle(h.getId()).andExpect(jsonPath("$.reclamos.length()").value(1)));
        for (int i = 1; i <= 15; i++) {
            Reclamo r = conTodoDistinto(i);
            sumar(h, r);
            sumar(hoja(cuadrilla(), LocalDateTime.of(2001, 1, 1, 8, 0)), r);
        }
        assertThat(consultas(() -> listar(dia).andExpect(jsonPath("$.items.length()").value(16)))).isEqualTo(listadoConUna);
        assertThat(consultas(() -> detalle(h.getId()).andExpect(jsonPath("$.reclamos.length()").value(16)))).isEqualTo(detalleConUno);
    }

    // --- helpers -------------------------------------------------------------------------------

    private boolean dia2001(HojaDeRuta h) {
        return h.getFecha() != null && h.getFecha().getYear() == 2001;
    }

    private Reclamo conTodoDistinto(int i) {
        Reclamo r = reclamo(EstadoReclamo.ASIGNADO, ahora, 1 + i % 7);
        r.setLuminaria(luminariaRepository.findById(100L + i).orElseThrow());
        r.setUsuario(usuario(Rol.VECINO, clave + " " + i));
        return reclamoRepository.save(r);
    }

    private Reclamo sumar(HojaDeRuta h, Reclamo r) {
        HojaDeRutaReclamo hr = new HojaDeRutaReclamo();
        hr.setHojaDeRuta(h);
        hr.setReclamo(r);
        hojaDeRutaReclamoRepository.save(hr);
        return r;
    }

    private ResultActions listar(String consulta) throws Exception {
        return enviar(get("/api/hojas-de-ruta?" + consulta), tokenAdmin, null);
    }

    /** Ids de las hojas de la cuadrilla de este test, en orden. */
    private List<Long> ids(String filtros) throws Exception {
        return leerIds(listar("cuadrillaId=" + cuadrilla.getId() + filtros), "$.items[*].id");
    }

    private ResultActions detalle(Long id) throws Exception {
        return enviar(get("/api/hojas-de-ruta/" + id), tokenAdmin, null).andExpect(status().isOk());
    }

    private ResultActions reclamos(String filtros) throws Exception {
        return enviar(get("/api/reclamos?texto={t}&" + filtros, clave), tokenAdmin, null);
    }

    private ResultActions crear(LocalDate fecha, Reclamo... reclamos) throws Exception {
        List<Long> ids = java.util.Arrays.stream(reclamos).map(Reclamo::getId).toList();
        return enviar(post("/api/hojas-de-ruta/con-reclamos"), tokenAdmin, pedido(cuadrilla.getId(), fecha, ids.toString()));
    }

    private static String pedido(Long cuadrillaId, LocalDate fecha, String ids) {
        return "{\"cuadrillaId\":" + cuadrillaId + ",\"fecha\":" + (fecha == null ? null : "\"" + fecha + "\"")
                + ",\"reclamoIds\":" + ids + "}";
    }

    private ResultActions cambiar(Reclamo r, String estado, String motivo) throws Exception {
        return enviar(patch("/api/reclamos/" + r.getId() + "/estado").param("estado", estado).param("observacion", motivo),
                tokenAdmin, null);
    }

    /** Ids de las hojas en las que está, de la más nueva a la más vieja. */
    private List<Long> hojasDe(Reclamo r) {
        return hojaDeRutaReclamoRepository.findHojasDe(List.of(r.getId())).stream().map(HojaDeReclamoRow::hojaId).toList();
    }

    private List<String> observaciones(Reclamo r) {
        return historialRepository.findByReclamoIdOrderByFechaCambioDesc(r.getId()).stream()
                .map(ReclamoHistorial::getObservacion).toList();
    }

    private static int estadoHttp(ResultActions r) {
        return r.andReturn().getResponse().getStatus();
    }

    @FunctionalInterface
    private interface Llamada {
        int hacer() throws Exception;
    }

    /** Las dos salen al mismo tiempo; devuelve los códigos en el orden de los argumentos. */
    private static List<Integer> aLaVez(Llamada una, Llamada otra) throws Exception {
        CyclicBarrier largada = new CyclicBarrier(2);
        try (ExecutorService hilos = Executors.newFixedThreadPool(2)) {
            List<Future<Integer>> futuros = new ArrayList<>();
            for (Llamada llamada : List.of(una, otra)) {
                futuros.add(hilos.submit(() -> {
                    largada.await();
                    return llamada.hacer();
                }));
            }
            return List.of(futuros.get(0).get(), futuros.get(1).get());
        }
    }
}
