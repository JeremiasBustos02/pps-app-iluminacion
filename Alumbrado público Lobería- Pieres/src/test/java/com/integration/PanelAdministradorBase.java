package com.integration;

import com.entity.Cuadrilla;
import com.entity.HojaDeRuta;
import com.entity.HojaDeRutaReclamo;
import com.entity.Luminaria;
import com.entity.Reclamo;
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
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Base de los tests del panel del administrador con la app real. Igual que los otros tests de integración: base propia
 * ({@code alumbrado_admin_it}) y se omite si no hay Postgres. Cada test tiene su vecino y su cuadrilla, así no lo
 * afectan los datos de los demás.
 */
@SpringBootTest(properties = {"notificaciones.proceso.enabled=false", "spring.jpa.properties.hibernate.generate_statistics=true"})
@AutoConfigureMockMvc
abstract class PanelAdministradorBase {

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

    @Autowired protected MockMvc mockMvc;
    @Autowired protected EntityManagerFactory emf;
    @Autowired protected UsuarioRepository usuarioRepository;
    @Autowired protected ReclamoRepository reclamoRepository;
    @Autowired protected ReclamoHistorialRepository historialRepository;
    @Autowired protected LuminariaRepository luminariaRepository;
    @Autowired protected TipoReclamoRepository tipoReclamoRepository;
    @Autowired protected CuadrillaRepository cuadrillaRepository;
    @Autowired protected HojaDeRutaRepository hojaDeRutaRepository;
    @Autowired protected HojaDeRutaReclamoRepository hojaDeRutaReclamoRepository;
    @Autowired protected NotificacionRepository notificacionRepository;
    @Autowired protected PasswordEncoder passwordEncoder;

    protected final LocalDateTime ahora = LocalDateTime.now().withNano(0);
    protected Usuario vecino;
    protected Cuadrilla cuadrilla;
    protected String clave, tokenAdmin, tokenTecnico;

    @BeforeEach
    void escenario() throws Exception {
        clave = "García" + DNIS.incrementAndGet();
        vecino = usuario(Rol.VECINO, clave);
        tokenAdmin = login(usuario(Rol.ADMINISTRADOR, "Admin IT"));
        tokenTecnico = login(usuario(Rol.TECNICO, "Técnico IT"));
        cuadrilla = cuadrilla();
    }

    @FunctionalInterface
    protected interface Pedido {
        void hacer() throws Exception;
    }

    /** Cuántas consultas a la base hizo el pedido. */
    protected long consultas(Pedido pedido) throws Exception {
        Statistics estadisticas = emf.unwrap(SessionFactory.class).getStatistics();
        estadisticas.clear();
        pedido.hacer();
        return estadisticas.getPrepareStatementCount();
    }

    protected static List<Long> leerIds(ResultActions r, String ruta) throws Exception {
        List<Number> ids = JsonPath.read(r.andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), ruta);
        return ids.stream().map(Number::longValue).toList();
    }

    protected EstadoReclamo estado(Reclamo r) {
        return reclamoRepository.findById(r.getId()).orElseThrow().getEstado();
    }

    protected Reclamo reclamo(EstadoReclamo estado, LocalDateTime fecha, long tipoId) {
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

    protected Reclamo conLimite(Reclamo r, LocalDateTime limite) {
        r.setFechaLimite(limite);
        return reclamoRepository.save(r);
    }

    protected Reclamo enHoja(Reclamo r, Cuadrilla c, LocalDateTime fecha) {
        HojaDeRutaReclamo hr = new HojaDeRutaReclamo();
        hr.setHojaDeRuta(hoja(c, fecha));
        hr.setReclamo(r);
        hojaDeRutaReclamoRepository.save(hr);
        return r;
    }

    protected HojaDeRuta hoja(Cuadrilla c, LocalDateTime fecha) {
        HojaDeRuta h = new HojaDeRuta();
        h.setCuadrilla(c);
        h.setFecha(fecha);
        return hojaDeRutaRepository.save(h);
    }

    protected Cuadrilla cuadrilla() {
        Cuadrilla c = new Cuadrilla();
        c.setNombre("Cuadrilla admin " + DNIS.incrementAndGet());
        return cuadrillaRepository.save(c);
    }

    protected Usuario usuario(Rol rol, String nombre) {
        long dni = DNIS.incrementAndGet();
        Usuario u = new Usuario();
        u.setNombre(nombre);
        u.setEmail("it." + dni + "@test.local");
        u.setDni(dni);
        u.setRol(rol);
        u.setPasswordHash(passwordEncoder.encode(PASSWORD));
        return usuarioRepository.save(u);
    }

    protected String login(Usuario u) throws Exception {
        return JsonPath.read(mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dni\":" + u.getDni() + ",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.token");
    }

    protected ResultActions enviar(MockHttpServletRequestBuilder req, String token, String json) throws Exception {
        req.header("Authorization", "Bearer " + token).characterEncoding(StandardCharsets.UTF_8);
        if (json != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(json);
        }
        return mockMvc.perform(req);
    }
}
