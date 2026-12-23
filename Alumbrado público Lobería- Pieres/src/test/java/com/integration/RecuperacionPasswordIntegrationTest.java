package com.integration;

import com.dto.UsuarioDTO;
import com.entity.Usuario;
import com.jayway.jsonpath.JsonPath;
import com.notificacion.CanalNotificacion;
import com.notificacion.EnviadorNotificacion;
import com.notificacion.EstadoNotificacion;
import com.notificacion.MensajeNotificacion;
import com.notificacion.Notificacion;
import com.notificacion.NotificacionRepository;
import com.notificacion.NotificacionService;
import com.notificacion.ProcesadorNotificaciones;
import com.repository.UsuarioRepository;
import com.service.RecuperacionPasswordService;
import com.service.UsuarioService;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Recuperación de contraseña con la app real, sin el perfil dev. Igual que los otros tests de integración:
 * base propia ({@code alumbrado_recuperar_it}) y se omite si no hay Postgres.
 */
@SpringBootTest(properties = {"notificaciones.proceso.enabled=false", "app.frontend-url=https://sitio.test"})
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
@DisplayName("Integración: recuperación de contraseña")
class RecuperacionPasswordIntegrationTest {

    private static final String HOST = System.getProperty("it.db.host", "localhost:5432");
    private static final String BD = "alumbrado_recuperar_it";
    private static final String VIEJA = "Prueba123";
    private static final String NUEVA = "Nueva4567";
    private static final AtomicLong DNIS = new AtomicLong(10_000_000 + System.currentTimeMillis() / 100 % 89_000_000); // 8 dígitos, distinto en cada corrida
    private static final AtomicInteger IPS = new AtomicInteger();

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
    @Autowired private JdbcTemplate jdbc;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private UsuarioService usuarioService;
    @Autowired private NotificacionRepository notificacionRepository;
    @Autowired private NotificacionService notificacionService;
    @Autowired private RecuperacionPasswordService recuperacionPasswordService;
    @Autowired private ProcesadorNotificaciones procesadorReal;
    @Autowired private PlatformTransactionManager transactionManager;

    private final List<String> tokens = new ArrayList<>();
    private boolean smtpCaido;
    private String ip;

    @BeforeEach
    void limpiar() {
        notificacionRepository.deleteAll();
        jdbc.update("DELETE FROM recuperacion_password");
        ip = "200.0.0." + IPS.incrementAndGet();
    }

    // --- flujo ---------------------------------------------------------------------------------

    @Test
    @DisplayName("cambia la contraseña: la vieja y las sesiones abiertas dejan de valer, y el link no se reutiliza")
    void flujoCompleto(CapturedOutput salida) throws Exception {
        Usuario vecino = registrar(); // sin consentimiento de avisos: este mail sale igual
        String sesionVieja = login(vecino, VIEJA);
        sesion(sesionVieja).andExpect(status().isOk());

        String token = pedirYRecibir(vecino);
        restablecer(token, NUEVA).andExpect(status().isNoContent());

        sesion(sesionVieja).andExpect(status().isUnauthorized());
        intentarLogin(vecino, VIEJA).andExpect(status().isUnauthorized());
        sesion(login(vecino, NUEVA)).andExpect(status().isOk());

        assertThat(motivo(restablecer(token, "Otra45678").andExpect(status().isGone()))).contains("ya se usó");
        sesion(login(vecino, NUEVA)).andExpect(status().isOk());

        // El token no quedó en la base (ni en notificacion ni en recuperacion_password) ni en el log
        assertThat(token).hasSize(43);
        assertThat(filas("notificacion")).hasSize(1).noneMatch(f -> f.contains(token));
        assertThat(filas("recuperacion_password")).hasSize(1).noneMatch(f -> f.contains(token));
        assertThat(salida.getAll()).doesNotContain(token);
    }

    @Test
    @DisplayName("sin SMTP y sin el perfil dev, el log muestra el envío simulado pero no el token")
    void modoLog(CapturedOutput salida) throws Exception {
        Usuario vecino = registrar();
        pedir(vecino.getDni());
        procesadorReal.procesarPendientes();

        Notificacion n = notificaciones(vecino).get(0);
        assertThat(n.getEstado()).isEqualTo(EstadoNotificacion.ENVIADA);
        assertThat(n.getEnviadaPor()).isEqualTo("LOG");
        assertThat(salida.getAll()).contains("https://sitio.test/restablecer#token=***")
                .doesNotContainPattern("#token=[\\w-]");
    }

    // --- links que no sirven ---------------------------------------------------------------------

    @Test
    @DisplayName("un link vencido o inválido se rechaza con su motivo y no cambia nada")
    void vencidoEInvalido() throws Exception {
        Usuario vecino = registrar();
        String token = pedirYRecibir(vecino);
        jdbc.update("UPDATE recuperacion_password SET vence_at = ?", LocalDateTime.now().minusSeconds(1));

        assertThat(motivo(restablecer(token, NUEVA).andExpect(status().isGone()))).contains("venció");
        assertThat(motivo(restablecer("cualquier-cosa", NUEVA).andExpect(status().isGone()))).contains("no es válido");
        restablecer("", NUEVA).andExpect(status().isGone());
        // El hash que está en la base no sirve como token
        String hash = jdbc.queryForObject("SELECT token_hash FROM recuperacion_password", String.class);
        restablecer(hash, NUEVA).andExpect(status().isGone());

        login(vecino, VIEJA);
    }

    @Test
    @DisplayName("vence a los 30 minutos, y pedir uno nuevo invalida el anterior")
    void elNuevoInvalidaAlAnterior() throws Exception {
        Usuario vecino = registrar();
        String primero = pedirYRecibir(vecino);
        LocalDateTime vence = jdbc.queryForObject("SELECT vence_at FROM recuperacion_password", LocalDateTime.class);
        assertThat(vence).isBetween(LocalDateTime.now().plusMinutes(29), LocalDateTime.now().plusMinutes(30));

        pedir(vecino.getDni()); // alcanza con pedirlo: no hace falta que el segundo ya haya salido
        assertThat(motivo(restablecer(primero, NUEVA).andExpect(status().isGone()))).contains("ya no sirve");
        String segundo = recibir();
        restablecer(segundo, NUEVA).andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("si la contraseña no cumple la regla responde como el registro y el link sigue sirviendo")
    void reglaPassword() throws Exception {
        String token = pedirYRecibir(registrar());

        String alRestablecer = motivo(restablecer(token, "sinmayuscula1").andExpect(status().isBadRequest()));
        String alRegistrarse = motivo(registro(DNIS.incrementAndGet(), "sinmayuscula1").andExpect(status().isBadRequest()));
        assertThat(alRestablecer).isEqualTo(alRegistrarse).contains("al menos una mayúscula");

        restablecer(token, NUEVA).andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("si el administrador cambia la contraseña o el mail, los links y (con la contraseña) las sesiones caen")
    void cambioDelAdministrador() throws Exception {
        Usuario vecino = registrar();
        String sesion = login(vecino, VIEJA);
        String link = pedirYRecibir(vecino);

        UsuarioDTO dto = new UsuarioDTO();
        dto.setNombre(vecino.getNombre());
        dto.setEmail("otro." + vecino.getEmail());
        usuarioService.updateFromDTO(vecino.getId(), dto);
        restablecer(link, NUEVA).andExpect(status().isGone());
        sesion(sesion).andExpect(status().isOk());

        link = pedirYRecibir(vecino);
        dto.setPassword(NUEVA);
        usuarioService.updateFromDTO(vecino.getId(), dto);
        restablecer(link, "Otra45678").andExpect(status().isGone());
        sesion(sesion).andExpect(status().isUnauthorized());
        login(vecino, NUEVA);
    }

    // --- respuesta genérica y límites ------------------------------------------------------------

    @Test
    @DisplayName("la respuesta es idéntica con cuenta, sin cuenta, sin mail, dada de baja y con el límite superado")
    void respuestaGenerica() throws Exception {
        Usuario conMail = registrar();
        Usuario sinMail = registrar();
        Usuario baja = registrar();
        usuarioService.delete(baja.getId());
        jdbc.update("UPDATE usuario SET email = '' WHERE id = ?", sinMail.getId());
        try {
            String esperada = pedir(conMail.getDni());
            assertThat(pedir(DNIS.incrementAndGet())).isEqualTo(esperada);
            assertThat(pedir(sinMail.getDni())).isEqualTo(esperada);
            assertThat(pedir(baja.getDni())).isEqualTo(esperada);
            for (int i = 0; i < 4; i++) {
                assertThat(pedir(conMail.getDni())).isEqualTo(esperada);
            }
        } finally {
            jdbc.update("UPDATE usuario SET email = ? WHERE id = ?", sinMail.getEmail(), sinMail.getId());
        }

        assertThat(notificaciones(conMail)).hasSize(3);
        assertThat(notificacionRepository.count()).isEqualTo(3); // nada para las otras cuentas
    }

    @Test
    @DisplayName("al superar 3 pedidos por hora no salen más mails, desde ninguna IP, y el último link sirve")
    void limitePorCuenta() throws Exception {
        Usuario vecino = registrar();
        String token = null;
        for (int i = 0; i < 3; i++) {
            token = pedirYRecibir(vecino);
        }
        ip = "201.0.0.1";
        pedir(vecino.getDni());
        assertThat(notificaciones(vecino)).hasSize(3);

        restablecer(token, NUEVA).andExpect(status().isNoContent());

        // Pasada la hora se puede volver a pedir
        jdbc.update("UPDATE recuperacion_password SET created_at = created_at - INTERVAL '61 minutes'");
        pedirYRecibir(vecino);
    }

    @Test
    @DisplayName("al superar 10 pedidos por hora desde una IP responde 429, exista o no la cuenta")
    void limitePorIp() throws Exception {
        Usuario vecino = registrar();
        for (int i = 0; i < 10; i++) {
            pedir(DNIS.incrementAndGet());
        }
        String conCuenta = motivo(pedido(vecino.getDni()).andExpect(status().isTooManyRequests()));
        assertThat(motivo(pedido(DNIS.incrementAndGet()).andExpect(status().isTooManyRequests()))).isEqualTo(conCuenta);
        assertThat(notificaciones(vecino)).isEmpty();

        ip = "201.0.0.2";
        pedirYRecibir(vecino);
    }

    @Test
    @DisplayName("pedidos y usos simultáneos: se respeta el límite y el link se usa una sola vez")
    void simultaneos() throws Exception {
        Usuario vecino = registrar();
        AtomicInteger n = new AtomicInteger();
        enParalelo(() -> {
            recuperacionPasswordService.pedir(vecino.getDni(), "202.0.0." + n.incrementAndGet());
            return true;
        });
        assertThat(notificaciones(vecino)).hasSize(3);

        String token = recibir();
        assertThat(tokens).hasSize(1); // de los tres pedidos solo el último está vigente
        assertThat(enParalelo(() -> {
            recuperacionPasswordService.restablecer(token, NUEVA);
            return true;
        })).isEqualTo(1);
        assertThat(usuarioRepository.findById(vecino.getId()).orElseThrow().getVersionSesion()).isEqualTo(1);
    }

    // --- cola ------------------------------------------------------------------------------------

    @Test
    @DisplayName("si el envío falla el error no guarda el token, y el reintento manda uno nuevo")
    void falloDelEnvio() throws Exception {
        Usuario vecino = registrar();
        pedir(vecino.getDni());
        smtpCaido = true;
        recibir();
        smtpCaido = false;
        assertThat(filas("notificacion")).hasSize(1).noneMatch(f -> f.contains(tokens.get(0)))
                .allMatch(f -> f.contains("SMTP caído"));

        jdbc.update("UPDATE notificacion SET proximo_intento = ?", LocalDateTime.now().minusSeconds(1));
        String nuevo = recibir();
        assertThat(nuevo).isNotEqualTo(tokens.get(0));
        restablecer(tokens.get(0), NUEVA).andExpect(status().isGone());
        restablecer(nuevo, NUEVA).andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("la baja de los avisos no cancela el mail, y un pedido de más de 30 minutos no se envía")
    void bajaDeAvisosYPedidoViejo() throws Exception {
        Usuario vecino = registrar();
        pedir(vecino.getDni());
        notificacionService.cancelarPendientes(vecino.getId(), CanalNotificacion.EMAIL);
        assertThat(notificaciones(vecino)).allMatch(n -> n.getEstado() == EstadoNotificacion.PENDIENTE);

        jdbc.update("UPDATE recuperacion_password SET created_at = created_at - INTERVAL '31 minutes'");
        recibir();
        assertThat(tokens).isEmpty();
        assertThat(notificaciones(vecino)).allMatch(n -> n.getEstado() == EstadoNotificacion.CANCELADA);
    }

    @Test
    @DisplayName("los pedidos, que guardan DNI e IP, se borran después de 24 horas")
    void retencion() throws Exception {
        pedir(DNIS.incrementAndGet());
        jdbc.update("UPDATE recuperacion_password SET created_at = created_at - INTERVAL '25 hours'");
        pedir(DNIS.incrementAndGet());

        recuperacionPasswordService.borrarViejos();

        assertThat(filas("recuperacion_password")).hasSize(1);
    }

    // --- helpers -----------------------------------------------------------------------------------

    /** Guarda el token del mail en lugar de enviarlo. */
    private class EnviadorDePrueba implements EnviadorNotificacion {
        @Override public CanalNotificacion canal() { return CanalNotificacion.EMAIL; }
        @Override public String nombre() { return "SMTP"; }
        @Override public void enviar(String destino, MensajeNotificacion mensaje) {
            tokens.add(mensaje.secreto());
            assertThat(mensaje.texto()).contains("https://sitio.test/restablecer#token=" + mensaje.secreto());
            if (smtpCaido) {
                throw new IllegalStateException("SMTP caído: " + mensaje.texto());
            }
        }
    }

    private String recibir() {
        new ProcesadorNotificaciones(notificacionRepository, List.of(new EnviadorDePrueba()),
                recuperacionPasswordService, transactionManager).procesarPendientes();
        return tokens.isEmpty() ? null : tokens.get(tokens.size() - 1);
    }

    private String pedirYRecibir(Usuario u) throws Exception {
        int antes = tokens.size();
        pedir(u.getDni());
        String token = recibir();
        assertThat(tokens).hasSize(antes + 1);
        return token;
    }

    private ResultActions pedido(Long dni) throws Exception {
        return mockMvc.perform(post("/api/auth/recuperar").contentType(MediaType.APPLICATION_JSON)
                .content("{\"dni\":" + dni + "}")
                .with(r -> { r.setRemoteAddr(ip); return r; }));
    }

    private String pedir(Long dni) throws Exception {
        return pedido(dni).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private ResultActions restablecer(String token, String password) throws Exception {
        return mockMvc.perform(post("/api/auth/restablecer").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + token + "\",\"password\":\"" + password + "\"}"));
    }

    private ResultActions registro(long dni, String password) throws Exception {
        return mockMvc.perform(post("/api/auth/registro").contentType(MediaType.APPLICATION_JSON)
                .content("{\"nombre\":\"Vecina IT\",\"dni\":" + dni + ",\"email\":\"it." + dni + "@test.local\","
                        + "\"password\":\"" + password + "\"}"));
    }

    private Usuario registrar() throws Exception {
        long dni = DNIS.incrementAndGet();
        registro(dni, VIEJA).andExpect(status().isCreated());
        return usuarioRepository.findByDni(dni).orElseThrow();
    }

    private ResultActions intentarLogin(Usuario u, String password) throws Exception {
        return mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"dni\":" + u.getDni() + ",\"password\":\"" + password + "\"}"));
    }

    private String login(Usuario u, String password) throws Exception {
        return JsonPath.read(intentarLogin(u, password).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(), "$.token");
    }

    private ResultActions sesion(String token) throws Exception {
        return mockMvc.perform(get("/api/perfil/notificaciones").header("Authorization", "Bearer " + token));
    }

    private static String motivo(ResultActions respuesta) throws Exception {
        return JsonPath.read(respuesta.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8), "$.message");
    }

    private List<Notificacion> notificaciones(Usuario u) {
        return notificacionRepository.findByUsuarioIdOrderById(u.getId());
    }

    /** Cada fila completa como texto, para buscar el token en cualquier columna. */
    private List<String> filas(String tabla) {
        return jdbc.queryForList("SELECT t::text FROM " + tabla + " t", String.class);
    }

    /** Corre la tarea en 8 hilos y devuelve cuántas salieron bien. */
    private static int enParalelo(Callable<Boolean> tarea) throws Exception {
        ExecutorService hilos = Executors.newFixedThreadPool(8);
        try {
            int ok = 0;
            for (Future<Boolean> f : hilos.invokeAll(java.util.Collections.nCopies(8, tarea))) {
                try {
                    if (f.get()) ok++;
                } catch (java.util.concurrent.ExecutionException e) {
                    // rechazada: es lo que se espera de las que llegan tarde
                }
            }
            return ok;
        } finally {
            hilos.shutdown();
        }
    }
}