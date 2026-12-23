package com.integration;

import com.entity.Cuadrilla;
import com.entity.HojaDeRuta;
import com.entity.HojaDeRutaReclamo;
import com.entity.Luminaria;
import com.entity.Reclamo;
import com.entity.ReclamoHistorial;
import com.entity.Usuario;
import com.enums.EstadoReclamo;
import com.enums.Rol;
import com.jayway.jsonpath.JsonPath;
import com.notificacion.NotificacionRepository;
import com.repository.CuadrillaRepository;
import com.repository.HojaDeRutaReclamoRepository;
import com.repository.HojaDeRutaRepository;
import com.repository.LuminariaRepository;
import com.repository.ReclamoHistorialRepository;
import com.repository.ReclamoRepository;
import com.repository.TipoReclamoRepository;
import com.repository.UsuarioRepository;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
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
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Pantalla "Reclamos" del administrador con la app real. Igual que los otros tests de integración: base propia
 * ({@code alumbrado_admin_it}) y se omite si no hay Postgres. Cada test busca por el nombre de su vecino, que es único,
 * así no lo afectan los reclamos de los demás.
 */
@SpringBootTest(properties = {"notificaciones.proceso.enabled=false", "spring.jpa.properties.hibernate.generate_statistics=true"})
@AutoConfigureMockMvc
@DisplayName("Integración: reclamos del administrador")
class ReclamosAdministradorIntegrationTest {

    private static final String HOST = System.getProperty("it.db.host", "localhost:5432");
    private static final String BD = "alumbrado_admin_it";
    private static final String PASSWORD = "clave-de-prueba-123";
    private static final AtomicLong DNIS = new AtomicLong(System.currentTimeMillis() * 100); // distinto en cada corrida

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
    @Autowired private EntityManagerFactory emf;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private ReclamoRepository reclamoRepository;
    @Autowired private ReclamoHistorialRepository historialRepository;
    @Autowired private LuminariaRepository luminariaRepository;
    @Autowired private TipoReclamoRepository tipoReclamoRepository;
    @Autowired private CuadrillaRepository cuadrillaRepository;
    @Autowired private HojaDeRutaRepository hojaDeRutaRepository;
    @Autowired private HojaDeRutaReclamoRepository hojaDeRutaReclamoRepository;
    @Autowired private NotificacionRepository notificacionRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    private final LocalDateTime ahora = LocalDateTime.now().withNano(0);
    private Usuario vecino;
    private Cuadrilla cuadrilla;
    private String clave, tokenAdmin, tokenTecnico;

    @BeforeEach
    void escenario() throws Exception {
        clave = "García" + DNIS.incrementAndGet();
        vecino = usuario(Rol.VECINO, clave);
        tokenAdmin = login(usuario(Rol.ADMINISTRADOR, "Admin IT"));
        tokenTecnico = login(usuario(Rol.TECNICO, "Técnico IT"));
        cuadrilla = cuadrilla();
    }

    // --- filtros, orden y páginas ---------------------------------------------------------------

    @Test
    @DisplayName("filtra por estado (uno o varios), zona, fechas y tipo, y se pueden combinar")
    void filtros() throws Exception {
        Reclamo pendiente = reclamo(EstadoReclamo.PENDIENTE, ahora.minusDays(1), 1);
        Reclamo asignado = reclamo(EstadoReclamo.ASIGNADO, ahora.minusDays(5), 1);
        Reclamo cerrado = reclamo(EstadoReclamo.CERRADO, ahora.minusDays(10), 2);

        assertThat(ids("")).containsExactly(cerrado.getId(), asignado.getId(), pendiente.getId());
        assertThat(ids("&estado=PENDIENTE")).containsExactly(pendiente.getId());
        assertThat(ids("&estado=PENDIENTE,ASIGNADO")).containsExactly(asignado.getId(), pendiente.getId());
        assertThat(ids("&tipoReclamoId=2")).containsExactly(cerrado.getId());

        Long zona = pendiente.getLuminaria().getZona().getId();
        assertThat(ids("&zonaId=" + zona)).hasSize(3);
        assertThat(ids("&zonaId=" + (zona + 1000))).isEmpty();

        // Los dos extremos del rango entran completos
        LocalDate hace5 = LocalDate.now().minusDays(5);
        assertThat(ids("&desde=" + hace5)).containsExactly(asignado.getId(), pendiente.getId());
        assertThat(ids("&hasta=" + hace5)).containsExactly(cerrado.getId(), asignado.getId());
        assertThat(ids("&desde=" + hace5 + "&hasta=" + hace5 + "&estado=ASIGNADO")).containsExactly(asignado.getId());
    }

    @Test
    @DisplayName("el texto busca por vecino, número, tipo y luminaria, sin distinguir tildes ni mayúsculas, y % no es comodín")
    void texto() throws Exception {
        Reclamo r = reclamo(EstadoReclamo.PENDIENTE, ahora, 1);

        for (String texto : List.of(clave, clave.toUpperCase(), clave.replace('í', 'i'), " " + clave + " ")) {
            assertThat(buscar(texto)).as(texto).containsExactly(r.getId());
        }
        assertThat(buscar(r.getNumeroSeguimiento().toLowerCase())).contains(r.getId());
        for (String texto : List.of("%", "_", "\\", "' OR 1=1 --")) {
            assertThat(buscar(texto)).as(texto).isEmpty();
        }
        String tipo = tipoReclamoRepository.findById(1L).orElseThrow().getNombre();
        listar("texto={t}&tamano=1", tipo).andExpect(jsonPath("$.items[0].tipoReclamoNombre").value(tipo));
        listar("texto={t}&tamano=1", "#1").andExpect(jsonPath("$.total").value(org.hamcrest.Matchers.greaterThan(0)));
    }

    @Test
    @DisplayName("ordena por antigüedad o por vencimiento; sin plazo corriendo van al final")
    void orden() throws Exception {
        Reclamo venceDespues = conLimite(reclamo(EstadoReclamo.PENDIENTE, ahora.minusDays(9), 1), ahora.plusDays(5));
        Reclamo venceAntes = conLimite(reclamo(EstadoReclamo.PENDIENTE, ahora.minusDays(3), 1), ahora.plusDays(1));
        Reclamo resuelto = conLimite(reclamo(EstadoReclamo.RESUELTO, ahora.minusDays(20), 1), ahora.minusDays(15));

        assertThat(ids("")).containsExactly(resuelto.getId(), venceDespues.getId(), venceAntes.getId());
        assertThat(ids("&orden=VENCIMIENTO")).containsExactly(venceAntes.getId(), venceDespues.getId(), resuelto.getId());
    }

    @Test
    @DisplayName("pagina sin repetir ni saltear, aunque los reclamos tengan la misma fecha")
    void paginas() throws Exception {
        List<Long> todos = new ArrayList<>();
        for (int i = 0; i < 7; i++) {
            todos.add(reclamo(EstadoReclamo.PENDIENTE, ahora, 1).getId());
        }
        List<Long> recorridos = new ArrayList<>();
        for (int pagina = 1; pagina <= 3; pagina++) {
            recorridos.addAll(ids("&tamano=3&pagina=" + pagina));
        }
        assertThat(recorridos).containsExactlyElementsOf(todos);
        listar("texto={t}&tamano=3&pagina=3", clave).andExpect(jsonPath("$.total").value(7))
                .andExpect(jsonPath("$.totalPaginas").value(3)).andExpect(jsonPath("$.pagina").value(3));
        assertThat(ids("&tamano=3&pagina=4")).isEmpty();
        listar("texto={t}", clave).andExpect(jsonPath("$.tamano").value(20));
    }

    @Test
    @DisplayName("los pedidos inválidos son 400")
    void pedidosInvalidos() throws Exception {
        for (String q : List.of("pagina=0", "pagina=-1", "tamano=0", "tamano=101", "pagina=2147483647&tamano=100",
                "pagina=x", "estado=OTRO", "orden=OTRO", "desde=ayer", "desde=2026-02-02&hasta=2026-02-01")) {
            assertThat(listar(q).andReturn().getResponse().getStatus()).as(q).isEqualTo(400);
        }
    }

    // --- vencidos y sin atender -----------------------------------------------------------------

    @Test
    @DisplayName("vencido: plazo pasado y corriendo. En espera de EDEA o ya resuelto no cuenta")
    void vencidos() throws Exception {
        Reclamo vencido = conLimite(reclamo(EstadoReclamo.PENDIENTE, ahora.minusDays(9), 1), ahora.minusDays(1));
        Reclamo enMaterial = conLimite(reclamo(EstadoReclamo.ESPERA_MATERIAL, ahora.minusDays(8), 1), ahora.minusHours(1));
        conLimite(reclamo(EstadoReclamo.PENDIENTE, ahora, 1), ahora.plusDays(1));
        conLimite(reclamo(EstadoReclamo.ESPERA_EDEA, ahora, 1), ahora.minusDays(1));
        conLimite(reclamo(EstadoReclamo.RESUELTO, ahora, 1), ahora.minusDays(1));

        assertThat(ids("&vencidos=true")).containsExactly(vencido.getId(), enMaterial.getId());
        // La marca de cada fila coincide con el filtro
        assertThat(marcados("vencido")).containsExactly(vencido.getId(), enMaterial.getId());
    }

    @Test
    @DisplayName("sin atender: en manos de una cuadrilla y sin ninguna hoja vigente")
    void sinAtender() throws Exception {
        Cuadrilla deBaja = cuadrilla();
        deBaja.setDeletedAt(ahora);
        cuadrillaRepository.save(deBaja);
        LocalDateTime ayer = ahora.minusDays(1), inicioDeHoy = LocalDate.now().atStartOfDay();

        Reclamo hojaVieja = enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora.minusDays(9), 1), cuadrilla, ayer);
        Reclamo sinMaterial = enHoja(reclamo(EstadoReclamo.ESPERA_MATERIAL, ahora.minusDays(8), 1), cuadrilla, ayer);
        Reclamo cuadrillaDeBaja = enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora.minusDays(7), 1), deBaja, ahora.plusDays(1));
        Reclamo nuncaEnHoja = reclamo(EstadoReclamo.ASIGNADO, ahora.minusDays(6), 1);
        // Estos no: hoja de hoy, futura, vieja pero también en una nueva, y otros estados
        enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora, 1), cuadrilla, inicioDeHoy);
        enHoja(reclamo(EstadoReclamo.ESPERA_MATERIAL, ahora, 1), cuadrilla, ahora.plusDays(3));
        enHoja(enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora, 1), cuadrilla, ayer), cuadrilla, ahora.plusDays(1));
        for (EstadoReclamo e : List.of(EstadoReclamo.PENDIENTE, EstadoReclamo.ESPERA_EDEA, EstadoReclamo.RESUELTO)) {
            enHoja(reclamo(e, ahora, 1), cuadrilla, ayer);
        }

        Long[] esperados = {hojaVieja.getId(), sinMaterial.getId(), cuadrillaDeBaja.getId(), nuncaEnHoja.getId()};
        assertThat(ids("&sinAtender=true")).containsExactly(esperados);
        assertThat(marcados("sinAtender")).containsExactly(esperados);
        paquete(hojaVieja).andExpect(jsonPath("$.sinAtender").value(true));
    }

    @Test
    @DisplayName("cada fila muestra la hoja vigente o, si no hay, la última")
    void hojaDeCadaFila() throws Exception {
        Cuadrilla deBaja = cuadrilla();
        deBaja.setDeletedAt(ahora);
        cuadrillaRepository.save(deBaja);
        enHoja(enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora.minusDays(3), 1), deBaja, ahora.plusDays(5)), cuadrilla, ahora);
        enHoja(enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora.minusDays(2), 1), deBaja, ahora.minusDays(9)), cuadrilla, ahora.minusDays(1));
        reclamo(EstadoReclamo.PENDIENTE, ahora.minusDays(1), 1);

        listar("texto={t}", clave)
                .andExpect(jsonPath("$.items[0].hoja.cuadrilla").value(cuadrilla.getNombre()))
                .andExpect(jsonPath("$.items[0].hoja.vigente").value(true))
                .andExpect(jsonPath("$.items[1].hoja.cuadrilla").value(cuadrilla.getNombre()))
                .andExpect(jsonPath("$.items[1].hoja.vigente").value(false))
                .andExpect(jsonPath("$.items[2].hoja").isEmpty());
    }

    @Test
    @DisplayName("el resumen cuenta lo mismo que devuelven los filtros")
    void resumen() throws Exception {
        String antes = resumenJson();
        conLimite(enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora, 1), cuadrilla, ahora.minusDays(1)), ahora.minusHours(1));
        reclamo(EstadoReclamo.ESPERA_EDEA, ahora, 1);
        String despues = resumenJson();

        for (String campo : List.of("sinAtender", "vencidos", "esperaEdea")) {
            int previo = JsonPath.read(antes, "$." + campo), actual = JsonPath.read(despues, "$." + campo);
            assertThat(actual - previo).as(campo).isEqualTo(1);
        }
        listar("sinAtender=true&tamano=1").andExpect(jsonPath("$.total").value((Integer) JsonPath.read(despues, "$.sinAtender")));
        listar("vencidos=true&tamano=1").andExpect(jsonPath("$.total").value((Integer) JsonPath.read(despues, "$.vencidos")));
    }

    // --- acciones -------------------------------------------------------------------------------

    @Test
    @DisplayName("rechazar: solo el administrador, con motivo y desde pendiente; un asignado se devuelve primero")
    void rechazar() throws Exception {
        Reclamo r = enHoja(reclamo(EstadoReclamo.ASIGNADO, ahora, 1), cuadrilla, ahora.minusDays(1));

        cambiar(tokenAdmin, r, "RECHAZADO", "Duplicado").andExpect(status().isBadRequest());
        cambiar(tokenAdmin, r, "PENDIENTE", "Se revisa").andExpect(status().isOk());
        cambiar(tokenTecnico, r, "RECHAZADO", "Duplicado").andExpect(status().isForbidden());
        cambiar(tokenAdmin, r, "RECHAZADO", " ").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Contá por qué se rechaza el reclamo"));
        assertThat(estado(r)).isEqualTo(EstadoReclamo.PENDIENTE);

        cambiar(tokenAdmin, r, "RECHAZADO", "Duplicado").andExpect(status().isOk());
        paquete(r).andExpect(jsonPath("$.estado").value("RECHAZADO"))
                .andExpect(jsonPath("$.historial[0].observacion").value("Duplicado"));
    }

    @Test
    @DisplayName("cerrar: solo el administrador y solo lo resuelto")
    void cerrar() throws Exception {
        Reclamo resuelto = reclamo(EstadoReclamo.RESUELTO, ahora, 1);
        Reclamo asignado = reclamo(EstadoReclamo.ASIGNADO, ahora, 1);

        cambiar(tokenTecnico, resuelto, "CERRADO", "x").andExpect(status().isForbidden());
        cambiar(tokenAdmin, asignado, "CERRADO", "x").andExpect(status().isBadRequest());
        cambiar(tokenAdmin, resuelto, "CERRADO", "x").andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("CERRADO"));
    }

    @Test
    @DisplayName("reasignar: deja de estar sin atender, conserva el estado, queda en el historial y no avisa al vecino")
    void reasignar() throws Exception {
        vecino.setAvisosEmail(true);
        usuarioRepository.save(vecino);
        for (EstadoReclamo estado : List.of(EstadoReclamo.ASIGNADO, EstadoReclamo.ESPERA_MATERIAL)) {
            Reclamo r = enHoja(reclamo(estado, ahora, 1), cuadrilla, ahora.minusDays(1));
            HojaDeRuta nueva = hoja(cuadrilla, ahora);
            enviar(post("/api/hoja-ruta-reclamos/batch"), tokenAdmin,
                    "{\"hojaDeRutaId\":" + nueva.getId() + ",\"reclamoIds\":[" + r.getId() + "]}").andExpect(status().isCreated());

            assertThat(estado(r)).isEqualTo(estado);
            assertThat(historialRepository.findByReclamoIdOrderByFechaCambioDesc(r.getId())).singleElement()
                    .extracting(ReclamoHistorial::getObservacion).isEqualTo("Reasignado a la hoja de ruta #" + nueva.getId());
            paquete(r).andExpect(jsonPath("$.sinAtender").value(false))
                    .andExpect(jsonPath("$.hojas.length()").value(2))
                    .andExpect(jsonPath("$.hojas[0].id").value(nueva.getId()))
                    .andExpect(jsonPath("$.hojas[0].vigente").value(true))
                    .andExpect(jsonPath("$.hojas[1].vigente").value(false));
        }
        assertThat(notificacionRepository.findByUsuarioIdOrderById(vecino.getId())).isEmpty();
    }

    // --- permisos y consultas -------------------------------------------------------------------

    @Test
    @DisplayName("el listado y el resumen son solo del administrador, y el listado no expone DNI ni email")
    void permisos() throws Exception {
        reclamo(EstadoReclamo.PENDIENTE, ahora, 1);
        for (String ruta : List.of("/api/reclamos", "/api/reclamos/resumen")) {
            mockMvc.perform(get(ruta)).andExpect(status().isUnauthorized());
            enviar(get(ruta), tokenTecnico, null).andExpect(status().isForbidden());
            enviar(get(ruta), login(vecino), null).andExpect(status().isForbidden());
            enviar(get(ruta), tokenAdmin, null).andExpect(status().isOk());
        }
        assertThat(listar("texto={t}", clave).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8))
                .contains(clave).doesNotContain(vecino.getDni().toString()).doesNotContain(vecino.getEmail())
                .doesNotContainIgnoringCase("password");
    }

    @Test
    @DisplayName("la cantidad de consultas no depende de cuántos reclamos haya en la página")
    void consultasFijas() throws Exception {
        reclamoConTodoDistinto(0);
        long conUno = consultasAlListar(1);
        for (int i = 1; i <= 25; i++) {
            reclamoConTodoDistinto(i);
        }
        assertThat(consultasAlListar(26)).isEqualTo(conUno);
    }

    // --- helpers -------------------------------------------------------------------------------

    // Otra luminaria, otro tipo, otro vecino y otra cuadrilla: así nada sale "gratis" de la sesión de JPA
    private void reclamoConTodoDistinto(int i) {
        Reclamo r = reclamo(EstadoReclamo.ASIGNADO, ahora, 1 + i % 7);
        r.setLuminaria(luminariaRepository.findById(100L + i).orElseThrow());
        r.setUsuario(usuario(Rol.VECINO, clave + " " + i));
        enHoja(reclamoRepository.save(r), cuadrilla(), ahora.minusDays(1));
    }

    private long consultasAlListar(int esperados) throws Exception {
        Statistics estadisticas = emf.unwrap(SessionFactory.class).getStatistics();
        estadisticas.clear();
        listar("tamano=100&texto={t}", clave).andExpect(jsonPath("$.items.length()").value(esperados));
        return estadisticas.getPrepareStatementCount();
    }

    private ResultActions listar(String consulta, Object... valores) throws Exception {
        return enviar(get("/api/reclamos?" + consulta, valores), tokenAdmin, null);
    }

    /** Ids del listado de este test, en orden. */
    private List<Long> ids(String filtros) throws Exception {
        return leerIds(listar("texto={t}" + filtros, clave), "$.items[*].id");
    }

    private List<Long> marcados(String marca) throws Exception {
        return leerIds(listar("texto={t}", clave), "$.items[?(@." + marca + " == true)].id");
    }

    private List<Long> buscar(String texto) throws Exception {
        return leerIds(listar("tamano=100&texto={t}", texto), "$.items[*].id");
    }

    private static List<Long> leerIds(ResultActions r, String ruta) throws Exception {
        List<Number> ids = JsonPath.read(r.andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), ruta);
        return ids.stream().map(Number::longValue).toList();
    }

    private String resumenJson() throws Exception {
        return enviar(get("/api/reclamos/resumen"), tokenAdmin, null).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
    }

    private ResultActions paquete(Reclamo r) throws Exception {
        return enviar(get("/api/reclamos/" + r.getId() + "/paquete"), tokenAdmin, null).andExpect(status().isOk());
    }

    private ResultActions cambiar(String token, Reclamo r, String estado, String motivo) throws Exception {
        return enviar(patch("/api/reclamos/" + r.getId() + "/estado").param("estado", estado).param("observacion", motivo), token, null);
    }

    private EstadoReclamo estado(Reclamo r) {
        return reclamoRepository.findById(r.getId()).orElseThrow().getEstado();
    }

    private Reclamo reclamo(EstadoReclamo estado, LocalDateTime fecha, long tipoId) {
        Luminaria luminaria = luminariaRepository.findById(1L).orElseThrow();
        Reclamo r = new Reclamo();
        r.setNumeroSeguimiento("REC-IT-" + DNIS.incrementAndGet());
        r.setLuminaria(luminaria);
        r.setTipoReclamo(tipoReclamoRepository.findById(tipoId).orElseThrow());
        r.setUsuario(vecino);
        r.setEstado(estado);
        r.setFecha(fecha);
        if (estado == EstadoReclamo.ESPERA_EDEA) {
            r.setSlaPausadoDesde(fecha);
        }
        return reclamoRepository.save(r);
    }

    private Reclamo conLimite(Reclamo r, LocalDateTime limite) {
        r.setFechaLimite(limite);
        return reclamoRepository.save(r);
    }

    private Reclamo enHoja(Reclamo r, Cuadrilla c, LocalDateTime fecha) {
        HojaDeRutaReclamo hr = new HojaDeRutaReclamo();
        hr.setHojaDeRuta(hoja(c, fecha));
        hr.setReclamo(r);
        hojaDeRutaReclamoRepository.save(hr);
        return r;
    }

    private HojaDeRuta hoja(Cuadrilla c, LocalDateTime fecha) {
        HojaDeRuta h = new HojaDeRuta();
        h.setCuadrilla(c);
        h.setFecha(fecha);
        return hojaDeRutaRepository.save(h);
    }

    private Cuadrilla cuadrilla() {
        Cuadrilla c = new Cuadrilla();
        c.setNombre("Cuadrilla admin " + DNIS.incrementAndGet());
        return cuadrillaRepository.save(c);
    }

    private Usuario usuario(Rol rol, String nombre) {
        long dni = DNIS.incrementAndGet();
        Usuario u = new Usuario();
        u.setNombre(nombre);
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
}
