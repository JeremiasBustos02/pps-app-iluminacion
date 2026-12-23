package com.integration;

import com.entity.HojaDeRuta;
import com.entity.Material;
import com.entity.Reclamo;
import com.entity.ReclamoHistorial;
import com.entity.Usuario;
import com.enums.EstadoReclamo;
import com.enums.Rol;
import com.jayway.jsonpath.JsonPath;
import com.notificacion.CanalNotificacion;
import com.notificacion.EstadoNotificacion;
import com.notificacion.EventoNotificacion;
import com.notificacion.Notificacion;
import com.notificacion.NotificacionRepository;
import com.repository.HojaDeRutaRepository;
import com.repository.MaterialRepository;
import com.repository.MovimientoStockRepository;
import com.repository.ReclamoHistorialRepository;
import com.repository.ReclamoRepository;
import com.repository.ReparacionRepository;
import com.repository.UsuarioRepository;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * RF-17 con la app real: qué pasa mientras un reclamo espera a EDEA y cuando EDEA contesta. Igual que los otros
 * tests de integración: base propia ({@code alumbrado_edea_it}) y se omite si no hay Postgres.
 */
@SpringBootTest(properties = "notificaciones.proceso.enabled=false") // los avisos quedan en la cola para poder contarlos
@AutoConfigureMockMvc
@DisplayName("Integración: espera y respuesta de EDEA")
class EsperaEdeaIntegrationTest {

    private static final String HOST = System.getProperty("it.db.host", "localhost:5432");
    private static final String BD = "alumbrado_edea_it";
    private static final String PASSWORD = "clave-de-prueba-123";
    private static final AtomicLong DNIS = new AtomicLong(System.currentTimeMillis() * 100); // distinto en cada corrida
    private static final String NO_RESUELTO = "{\"resuelto\":false,\"detalle\":\"La falla es del artefacto\"}";

    @DynamicPropertySource
    static void baseDeDatos(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> "jdbc:postgresql://" + HOST + "/" + BD);
    }

    @BeforeAll
    static void crearBase() {
        try (Connection c = DriverManager.getConnection("jdbc:postgresql://" + HOST + "/postgres", "postgres", "postgres");
             Statement st = c.createStatement()) {
            ResultSet rs = st.executeQuery("SELECT 1 FROM pg_database WHERE datname = '" + BD + "'");
            if (!rs.next()) {
                st.execute("CREATE DATABASE " + BD);
            }
        } catch (Exception e) {
            org.junit.jupiter.api.Assumptions.assumeTrue(false, "Sin Postgres en " + HOST + ": " + e.getMessage());
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private MaterialRepository materialRepository;
    @Autowired private MovimientoStockRepository movimientoRepository;
    @Autowired private ReclamoRepository reclamoRepository;
    @Autowired private ReclamoHistorialRepository historialRepository;
    @Autowired private ReparacionRepository reparacionRepository;
    @Autowired private HojaDeRutaRepository hojaDeRutaRepository;
    @Autowired private NotificacionRepository notificacionRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    // Cada test arranca con un reclamo en la hoja de hoy, escalado a EDEA hace 48 horas, y la cola de avisos vacía
    private Usuario vecino;
    private String tokenAdmin, tokenTecnico, tokenVecino;
    private Long cuadrillaId, hojaId, reclamoId;
    private LocalDateTime limiteOriginal;

    @BeforeEach
    void escenario() throws Exception {
        Usuario tecnico = usuario(Rol.TECNICO);
        vecino = usuario(Rol.VECINO);
        vecino.setAvisosEmail(true);
        vecino.setCelular("+5492262123456");
        vecino.setAvisosWhatsapp(true);
        usuarioRepository.save(vecino);
        tokenAdmin = login(usuario(Rol.ADMINISTRADOR));
        tokenTecnico = login(tecnico);
        tokenVecino = login(vecino);

        cuadrillaId = cuadrillaCon(tecnico);
        reclamoId = idDe(enviar(post("/api/reclamos"), tokenVecino, "{\"luminariaId\":1,\"tipoReclamoId\":1}"));
        hojaId = hojaDeHoyCon(reclamoId);
        enviar(patch("/api/reclamos/" + reclamoId + "/estado?estado=ESPERA_EDEA&observacion=Sin tension"), tokenTecnico, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slaPausado").value(true))
                .andExpect(jsonPath("$.slaPausadoDesde").isNotEmpty());

        Reclamo r = reclamo();
        limiteOriginal = r.getFechaLimite();
        r.setSlaPausadoDesde(LocalDateTime.now().minusHours(48));
        reclamoRepository.save(r);
        notificacionRepository.deleteAll();
    }

    // --- mientras espera ------------------------------------------------------------------------

    @Test
    @DisplayName("mientras espera a EDEA no se puede cerrar, reagendar ni mover por ningún otro endpoint")
    void soloSeSaleConLaRespuesta() throws Exception {
        Material cable = new Material();
        cable.setNombre("Cable EDEA " + DNIS.incrementAndGet());
        cable.setCantidad(5);
        cable = materialRepository.save(cable);
        String mensaje = "El reclamo está esperando a EDEA. Registrá primero si EDEA lo resolvió o no";
        // Con stock pasaría a RESUELTO; con 9 unidades, a ESPERA_MATERIAL
        for (int cantidad : new int[]{1, 9}) {
            String uso = "\"observacion\":\"x\",\"materialesUsados\":[{\"materialId\":" + cable.getId() + ",\"cantidad\":" + cantidad + "}]";
            enviar(post("/api/hojas-de-ruta/mi-hoja-del-dia/reclamos/" + reclamoId + "/atender"), tokenTecnico, "{" + uso + "}")
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(mensaje));
            enviar(post("/api/reparaciones"), tokenAdmin, "{\"reclamoId\":" + reclamoId + "," + uso + "}")
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(mensaje));
        }
        for (String destino : List.of("PENDIENTE", "ASIGNADO", "ESPERA_MATERIAL", "CERRADO", "RECHAZADO")) {
            String ruta = "/api/reclamos/" + reclamoId + "/estado?observacion=x&estado=" + destino;
            enviar(patch(ruta), tokenAdmin, null)
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(mensaje));
            // Rechazar y cerrar ni siquiera están permitidos para el técnico
            boolean soloAdmin = List.of("CERRADO", "RECHAZADO").contains(destino);
            enviar(patch(ruta), tokenTecnico, null).andExpect(status().is(soloAdmin ? 403 : 400));
        }

        assertThat(reclamo().getEstado()).isEqualTo(EstadoReclamo.ESPERA_EDEA);
        assertThat(materialRepository.findById(cable.getId()).orElseThrow().getCantidad()).isEqualTo(5);
        assertThat(reparacionRepository.findByReclamoIdOrderByFechaDesc(reclamoId)).isEmpty();
        assertThat(avisos()).isEmpty();
    }

    // --- EDEA contesta --------------------------------------------------------------------------

    @Test
    @DisplayName("EDEA lo resolvió: queda RESUELTO con el plazo corrido, un historial, un aviso por canal y sin reparación")
    void edeaLoResolvio() throws Exception {
        long movimientos = movimientoRepository.count();

        responder(tokenTecnico, "{\"resuelto\":true}").andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("RESUELTO"))
                .andExpect(jsonPath("$.slaPausado").value(false))
                .andExpect(jsonPath("$.slaPausadoDesde").isEmpty());

        Reclamo r = reclamo();
        assertThat(r.getMinutosPausa()).isBetween(48 * 60, 48 * 60 + 2);
        assertThat(r.getFechaLimite()).isEqualTo(limiteOriginal.plusMinutes(r.getMinutosPausa()));
        verificarHistorial(EstadoReclamo.RESUELTO, "EDEA lo resolvió");
        verificarUnAvisoPorCanal(EstadoReclamo.RESUELTO);
        assertThat(reparacionRepository.findByReclamoIdOrderByFechaDesc(reclamoId)).isEmpty();
        assertThat(movimientoRepository.count()).isEqualTo(movimientos);

        // Lo que consulta el vecino
        enviar(get("/api/reclamos/" + reclamoId), tokenVecino, null)
                .andExpect(jsonPath("$.estado").value("RESUELTO")).andExpect(jsonPath("$.slaPausado").value(false));
    }

    @Test
    @DisplayName("no lo resolvió y sigue en la hoja de hoy: vuelve a ASIGNADO con fecha estimada y el técnico lo puede cerrar")
    void vuelveALaCuadrilla() throws Exception {
        responder(tokenTecnico, NO_RESUELTO).andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ASIGNADO"))
                .andExpect(jsonPath("$.fechaEstimadaResolucion").isNotEmpty());

        verificarHistorial(EstadoReclamo.ASIGNADO, "EDEA no lo resolvió: La falla es del artefacto");
        verificarUnAvisoPorCanal(EstadoReclamo.ASIGNADO);

        enviar(post("/api/hojas-de-ruta/mi-hoja-del-dia/reclamos/" + reclamoId + "/atender"), tokenTecnico,
                "{\"observacion\":\"Se cambió el artefacto\"}")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.estadoReclamo").value("RESUELTO"));
    }

    @Test
    @DisplayName("no lo resolvió y la hoja ya pasó: queda PENDIENTE y el administrador lo puede sumar a otra hoja")
    void hojaVieja() throws Exception {
        moverHoja(LocalDateTime.now().minusDays(3));

        responder(tokenAdmin, NO_RESUELTO).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("PENDIENTE"));
        verificarHistorial(EstadoReclamo.PENDIENTE, "EDEA no lo resolvió: La falla es del artefacto");
        verificarUnAvisoPorCanal(EstadoReclamo.PENDIENTE);
        assertThat(observaciones()).noneMatch(o -> o.startsWith("Quitado")); // la hoja pasada lo conserva

        hojaDeHoyCon(reclamoId);
        assertThat(reclamo().getEstado()).isEqualTo(EstadoReclamo.ASIGNADO);
    }

    @Test
    @DisplayName("una hoja futura cuenta como vigente; la de una cuadrilla dada de baja, no")
    void queHojaEsVigente() throws Exception {
        moverHoja(LocalDateTime.now().plusDays(2));
        responder(tokenAdmin, NO_RESUELTO).andExpect(jsonPath("$.estado").value("ASIGNADO"));

        enviar(patch("/api/reclamos/" + reclamoId + "/estado?estado=ESPERA_EDEA&observacion=x"), tokenAdmin, null)
                .andExpect(status().isOk());
        enviar(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/cuadrillas/" + cuadrillaId),
                tokenAdmin, null).andExpect(status().is2xxSuccessful());
        assertThat(observaciones()).noneMatch(o -> o.startsWith("Quitado"));
        responder(tokenAdmin, NO_RESUELTO).andExpect(jsonPath("$.estado").value("PENDIENTE"));
        assertThat(observaciones()).containsOnlyOnce("Quitado de la hoja de ruta #" + hojaId);
    }

    // --- quién y cómo ---------------------------------------------------------------------------

    @Test
    @DisplayName("el técnico responde solo por su hoja de hoy; el vecino nunca; el administrador siempre")
    void permisos() throws Exception {
        String si = "{\"resuelto\":true}";
        Usuario otro = usuario(Rol.TECNICO);
        cuadrillaCon(otro);

        responder(tokenVecino, si).andExpect(status().isForbidden());
        responder(login(otro), si).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("El reclamo no está en la hoja de ruta del día de su cuadrilla"));
        responder(login(usuario(Rol.TECNICO)), si).andExpect(status().isConflict()); // sin cuadrilla
        moverHoja(LocalDateTime.now().minusDays(1));
        responder(tokenTecnico, si).andExpect(status().isBadRequest());
        assertThat(reclamo().getEstado()).isEqualTo(EstadoReclamo.ESPERA_EDEA);
        assertThat(avisos()).isEmpty();

        responder(tokenAdmin, si).andExpect(status().isOk());
    }

    @Test
    @DisplayName("valida el pedido y no deja efectos; un reclamo que no existe es 404")
    void pedidosInvalidos() throws Exception {
        for (String json : List.of("{}", "{\"resuelto\":false}", "{\"resuelto\":false,\"detalle\":\"  \"}",
                "{\"resuelto\":true,\"detalle\":\"" + "ñ".repeat(201) + "\"}")) {
            responder(tokenAdmin, json).andExpect(status().isBadRequest());
        }
        enviar(post("/api/reclamos/999999999/respuesta-edea"), tokenAdmin, NO_RESUELTO).andExpect(status().isNotFound());
        assertThat(reclamo().getEstado()).isEqualTo(EstadoReclamo.ESPERA_EDEA);

        // Justo en el tope entra en la columna del historial
        responder(tokenAdmin, "{\"resuelto\":false,\"detalle\":\"" + "ñ".repeat(200) + "\"}").andExpect(status().isOk());
    }

    @RepeatedTest(3)
    @DisplayName("dos respuestas a la vez: entra una sola, la otra recibe 409, y no se duplican historial ni avisos")
    void respuestasSimultaneas() throws Exception {
        int pedidos = 4;
        ExecutorService hilos = Executors.newFixedThreadPool(pedidos);
        CountDownLatch largada = new CountDownLatch(1);
        List<Future<Integer>> respuestas = new ArrayList<>();
        for (int i = 0; i < pedidos; i++) {
            String token = i % 2 == 0 ? tokenTecnico : tokenAdmin;
            String json = i < 2 ? "{\"resuelto\":true}" : NO_RESUELTO;
            respuestas.add(hilos.submit(() -> {
                largada.await();
                return responder(token, json).andReturn().getResponse().getStatus();
            }));
        }
        largada.countDown();
        List<Integer> codigos = new ArrayList<>();
        for (Future<Integer> f : respuestas) {
            codigos.add(f.get());
        }
        hilos.shutdown();

        assertThat(codigos).containsExactlyInAnyOrder(200, 409, 409, 409);
        assertThat(salidasDeEdea()).hasSize(1);
        verificarUnAvisoPorCanal(reclamo().getEstado());
    }

    // --- helpers -------------------------------------------------------------------------------

    private ResultActions responder(String token, String json) throws Exception {
        return enviar(post("/api/reclamos/" + reclamoId + "/respuesta-edea"), token, json);
    }

    private Reclamo reclamo() {
        return reclamoRepository.findById(reclamoId).orElseThrow();
    }

    private List<String> observaciones() {
        return historialRepository.findByReclamoIdOrderByFechaCambioDesc(reclamoId).stream()
                .map(ReclamoHistorial::getObservacion).toList();
    }

    private List<ReclamoHistorial> salidasDeEdea() {
        return historialRepository.findByReclamoIdOrderByFechaCambioDesc(reclamoId).stream()
                .filter(h -> h.getEstadoAnterior() == EstadoReclamo.ESPERA_EDEA).toList();
    }

    private void verificarHistorial(EstadoReclamo destino, String observacion) {
        assertThat(reclamo().getEstado()).isEqualTo(destino);
        assertThat(salidasDeEdea()).singleElement().satisfies(h -> {
            assertThat(h.getEstadoNuevo()).isEqualTo(destino);
            assertThat(h.getObservacion()).isEqualTo(observacion);
        });
    }

    private List<Notificacion> avisos() {
        return notificacionRepository.findByUsuarioIdOrderById(vecino.getId());
    }

    private void verificarUnAvisoPorCanal(EstadoReclamo estado) {
        assertThat(avisos()).extracting(Notificacion::getCanal)
                .containsExactlyInAnyOrder(CanalNotificacion.EMAIL, CanalNotificacion.WHATSAPP);
        assertThat(avisos()).allSatisfy(n -> {
            assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.PENDIENTE);
            assertThat(n.getEvento()).isEqualTo(EventoNotificacion.ESTADO_CAMBIADO);
            assertThat(n.getDatos()).containsEntry("estado", estado.name());
        });
    }

    private void moverHoja(LocalDateTime fecha) {
        HojaDeRuta hoja = hojaDeRutaRepository.findById(hojaId).orElseThrow();
        hoja.setFecha(fecha);
        hojaDeRutaRepository.save(hoja);
    }

    private Long hojaDeHoyCon(Long reclamo) throws Exception {
        Long hoja = idDe(enviar(post("/api/hojas-de-ruta"), tokenAdmin,
                "{\"cuadrilla\":{\"id\":" + cuadrillaId + "},\"fecha\":\"" + LocalDateTime.now().withNano(0) + "\"}"));
        enviar(post("/api/hoja-ruta-reclamos/batch"), tokenAdmin,
                "{\"hojaDeRutaId\":" + hoja + ",\"reclamoIds\":[" + reclamo + "]}").andExpect(status().isCreated());
        return hoja;
    }

    private Long cuadrillaCon(Usuario tecnico) throws Exception {
        Long id = idDe(enviar(post("/api/cuadrillas"), tokenAdmin, "{\"nombre\":\"Cuadrilla EDEA " + tecnico.getDni() + "\"}"));
        enviar(post("/api/cuadrilla-tecnicos"), tokenAdmin,
                "{\"cuadrillaId\":" + id + ",\"tecnicoId\":" + tecnico.getId() + "}").andExpect(status().isCreated());
        return id;
    }

    private Usuario usuario(Rol rol) {
        long dni = DNIS.incrementAndGet();
        Usuario u = new Usuario();
        u.setNombre(rol + " IT " + dni);
        u.setEmail("it." + dni + "@test.local");
        u.setDni(dni);
        u.setRol(rol);
        u.setPasswordHash(passwordEncoder.encode(PASSWORD));
        return usuarioRepository.save(u);
    }

    private String login(Usuario u) throws Exception {
        return JsonPath.read(mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dni\":" + u.getDni() + ",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.token");
    }

    private ResultActions enviar(MockHttpServletRequestBuilder req, String token, String json) throws Exception {
        req.header("Authorization", "Bearer " + token).characterEncoding(StandardCharsets.UTF_8);
        if (json != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(json);
        }
        return mockMvc.perform(req);
    }

    private Long idDe(ResultActions r) throws Exception {
        return ((Number) JsonPath.read(r.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"))
                .longValue();
    }
}
