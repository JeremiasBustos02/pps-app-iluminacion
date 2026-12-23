package com.integration;

import com.dto.ReclamoDTO;
import com.entity.Usuario;
import com.enums.EstadoReclamo;
import com.jayway.jsonpath.JsonPath;
import com.notificacion.CanalNotificacion;
import com.notificacion.EnviadorNotificacion;
import com.notificacion.EstadoNotificacion;
import com.notificacion.EventoNotificacion;
import com.notificacion.MensajeNotificacion;
import com.notificacion.Notificacion;
import com.notificacion.NotificacionRepository;
import com.notificacion.ProcesadorNotificaciones;
import com.repository.ReclamoRepository;
import com.repository.UsuarioRepository;
import com.service.ReclamoService;
import com.service.RecuperacionPasswordService;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * RF-12 con la app real (migración V17, JSONB y transacciones de verdad). Igual que el test del flujo de
 * reclamos: base propia ({@code alumbrado_notif_it}) y se omite si no hay Postgres.
 */
@SpringBootTest(properties = "notificaciones.proceso.enabled=false") // el envío lo dispara cada test
@AutoConfigureMockMvc
@DisplayName("Integración: notificaciones al vecino")
class NotificacionesIntegrationTest {

    private static final String HOST = System.getProperty("it.db.host", "localhost:5432");
    private static final String BD = "alumbrado_notif_it";
    private static final String PASSWORD = "Prueba123";
    private static final AtomicLong DNIS = new AtomicLong(10_000_000 + System.currentTimeMillis() / 100 % 89_000_000); // 8 dígitos, distinto en cada corrida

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
    @Autowired private ReclamoService reclamoService;
    @Autowired private RecuperacionPasswordService recuperacionPasswordService;
    @Autowired private ReclamoRepository reclamoRepository;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private NotificacionRepository notificacionRepository;
    @Autowired private ProcesadorNotificaciones procesador;
    @Autowired private PlatformTransactionManager transactionManager;

    @BeforeEach
    void vaciarCola() {
        notificacionRepository.deleteAll();
    }

    // --- encolado ------------------------------------------------------------------------------

    @Test
    @DisplayName("crear y avanzar un reclamo encola un aviso por canal aceptado, y el nuevo reemplaza al pendiente")
    void encolaSegunConsentimiento() throws Exception {
        Usuario vecino = registrar("\"celular\":\"02262 15-123456\",\"avisosEmail\":true,\"avisosWhatsapp\":true");
        assertThat(vecino.getCelular()).isEqualTo("+5492262123456");
        assertThat(vecino.getAvisosEmailFecha()).isNotNull();

        Long reclamoId = crearReclamo(login(vecino.getDni()));
        assertThat(avisos(vecino)).hasSize(2).allMatch(n -> n.getEvento() == EventoNotificacion.RECLAMO_CREADO
                && n.getEstado() == EstadoNotificacion.PENDIENTE);

        reclamoService.updateEstado(reclamoId, EstadoReclamo.ASIGNADO, "ok");
        reclamoService.updateEstado(reclamoId, EstadoReclamo.RESUELTO, "ok");

        List<Notificacion> pendientes = avisos(vecino).stream()
                .filter(n -> n.getEstado() == EstadoNotificacion.PENDIENTE).toList();
        assertThat(avisos(vecino)).hasSize(6);
        assertThat(pendientes).hasSize(2).allMatch(n -> n.getEvento() == EventoNotificacion.REPARACION_REALIZADA);
    }

    @Test
    @DisplayName("sin consentimiento el reclamo se crea igual y no se encola nada")
    void sinConsentimiento() throws Exception {
        Usuario vecino = registrar("\"celular\":\"2262123456\"");
        crearReclamo(login(vecino.getDni()));
        assertThat(avisos(vecino)).isEmpty();
    }

    @Test
    @DisplayName("si la transacción del reclamo se revierte, el aviso también")
    void mismaTransaccion() throws Exception {
        Usuario vecino = registrar("\"avisosEmail\":true");
        ReclamoDTO dto = new ReclamoDTO();
        dto.setLuminariaId(1L);
        dto.setTipoReclamoId(1L);
        dto.setUsuarioId(vecino.getId());

        new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
            reclamoService.saveFromDTO(dto);
            assertThat(avisos(vecino)).hasSize(1);
            tx.setRollbackOnly();
        });

        assertThat(avisos(vecino)).isEmpty();
        assertThat(reclamoRepository.findByUsuarioId(vecino.getId())).isEmpty();
    }

    // --- envío ---------------------------------------------------------------------------------

    @Test
    @DisplayName("con todo apagado el envío es simulado: queda registrado como LOG")
    void apagadoSoloLog() throws Exception {
        Usuario vecino = registrar("\"celular\":\"2262123456\",\"avisosEmail\":true,\"avisosWhatsapp\":true");
        crearReclamo(login(vecino.getDni()));

        procesador.procesarPendientes();

        assertThat(avisos(vecino)).hasSize(2).allMatch(n -> n.getEstado() == EstadoNotificacion.ENVIADA
                && "LOG".equals(n.getEnviadaPor()) && n.getIntentos() == 1);
    }

    @Test
    @DisplayName("si el envío falla el reclamo no se entera; al quinto intento la notificación queda FALLIDA")
    void falloDelEnvio() throws Exception {
        Usuario vecino = registrar("\"avisosEmail\":true");
        Long reclamoId = crearReclamo(login(vecino.getDni()));
        var conFallas = new ProcesadorNotificaciones(notificacionRepository, List.of(new EnviadorCaido()),
                recuperacionPasswordService, transactionManager);

        for (int intento = 1; intento <= 5; intento++) {
            conFallas.procesarPendientes();
            conFallas.procesarPendientes(); // antes de la hora del próximo intento no se vuelve a probar
            Notificacion n = avisos(vecino).get(0);
            assertThat(n.getIntentos()).isEqualTo(intento);
            assertThat(n.getEstado()).isEqualTo(intento < 5 ? EstadoNotificacion.PENDIENTE : EstadoNotificacion.FALLIDA);
            assertThat(n.getError()).contains("SMTP caído").doesNotContain(vecino.getEmail());
            n.setProximoIntento(LocalDateTime.now().minusSeconds(1));
            notificacionRepository.save(n);
        }

        assertThat(reclamoRepository.findById(reclamoId).orElseThrow().getEstado()).isEqualTo(EstadoReclamo.PENDIENTE);
        assertThat(reclamoService.updateEstado(reclamoId, EstadoReclamo.ASIGNADO, "ok").getEstado())
                .isEqualTo(EstadoReclamo.ASIGNADO);
    }

    // --- perfil: consentimiento y baja -----------------------------------------------------------

    @Test
    @DisplayName("el vecino se da de baja desde el perfil: se cancela lo pendiente y no se encola más")
    void bajaDesdeElPerfil() throws Exception {
        Usuario vecino = registrar("\"celular\":\"2262123456\",\"avisosEmail\":true,\"avisosWhatsapp\":true");
        String token = login(vecino.getDni());
        Long reclamoId = crearReclamo(token);

        String perfil = enviar(put("/api/perfil/notificaciones"), token,
                "{\"celular\":\"2262123456\",\"avisosEmail\":true,\"avisosWhatsapp\":false,\"email\":\"otro@mail.com\"}")
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        // El mail no se cambia por acá
        assertThat(JsonPath.<String>read(perfil, "$.email")).isEqualTo(vecino.getEmail());
        assertThat(JsonPath.<Boolean>read(perfil, "$.avisosWhatsapp")).isFalse();
        assertThat(JsonPath.<Object>read(perfil, "$.avisosWhatsappFecha")).isNull();
        assertThat(estadoDe(vecino, CanalNotificacion.WHATSAPP)).containsExactly(EstadoNotificacion.CANCELADA);
        assertThat(estadoDe(vecino, CanalNotificacion.EMAIL)).containsExactly(EstadoNotificacion.PENDIENTE);

        reclamoService.updateEstado(reclamoId, EstadoReclamo.ASIGNADO, "ok");
        assertThat(estadoDe(vecino, CanalNotificacion.WHATSAPP)).hasSize(1);
        assertThat(estadoDe(vecino, CanalNotificacion.EMAIL)).hasSize(2);
    }

    @Test
    @DisplayName("el perfil y el registro rechazan un celular inválido y WhatsApp sin celular")
    void validaciones() throws Exception {
        String token = login(registrar("\"celular\":\"\"").getDni());
        enviar(put("/api/perfil/notificaciones"), token, "{\"celular\":\"123\"}").andExpect(status().isBadRequest());
        enviar(put("/api/perfil/notificaciones"), token, "{\"avisosWhatsapp\":true}").andExpect(status().isBadRequest());
        registro(DNIS.incrementAndGet(), "\"celular\":\"15-123456\"").andExpect(status().isBadRequest());
        registro(DNIS.incrementAndGet(), "\"avisosWhatsapp\":true").andExpect(status().isBadRequest());

        String perfil = enviar(get("/api/perfil/notificaciones"), token, null).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<Object>read(perfil, "$.celular")).isNull();
        assertThat(JsonPath.<Boolean>read(perfil, "$.avisosEmail")).isFalse();
    }

    // --- helpers -------------------------------------------------------------------------------

    private static class EnviadorCaido implements EnviadorNotificacion {
        @Override public CanalNotificacion canal() { return CanalNotificacion.EMAIL; }
        @Override public String nombre() { return "SMTP"; }
        @Override public void enviar(String destino, MensajeNotificacion mensaje) {
            throw new IllegalStateException("SMTP caído para " + destino);
        }
    }

    private List<Notificacion> avisos(Usuario u) {
        return notificacionRepository.findByUsuarioIdOrderById(u.getId());
    }

    private List<EstadoNotificacion> estadoDe(Usuario u, CanalNotificacion canal) {
        return avisos(u).stream().filter(n -> n.getCanal() == canal).map(Notificacion::getEstado).toList();
    }

    private ResultActions registro(long dni, String extra) throws Exception {
        return mockMvc.perform(post("/api/auth/registro").contentType(MediaType.APPLICATION_JSON)
                .content("{\"nombre\":\"Vecina IT\",\"dni\":" + dni + ",\"email\":\"it." + dni + "@test.local\","
                        + "\"password\":\"" + PASSWORD + "\"," + extra + "}"));
    }

    private Usuario registrar(String extra) throws Exception {
        long dni = DNIS.incrementAndGet();
        registro(dni, extra).andExpect(status().isCreated());
        return usuarioRepository.findByDni(dni).orElseThrow();
    }

    private String login(Long dni) throws Exception {
        return JsonPath.read(mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dni\":" + dni + ",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.token");
    }

    private Long crearReclamo(String token) throws Exception {
        String cuerpo = enviar(post("/api/reclamos"), token, "{\"luminariaId\":1,\"tipoReclamoId\":1}")
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(cuerpo, "$.id")).longValue();
    }

    private ResultActions enviar(MockHttpServletRequestBuilder req, String token, String json) throws Exception {
        req.header("Authorization", "Bearer " + token);
        if (json != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(json);
        }
        return mockMvc.perform(req);
    }
}
