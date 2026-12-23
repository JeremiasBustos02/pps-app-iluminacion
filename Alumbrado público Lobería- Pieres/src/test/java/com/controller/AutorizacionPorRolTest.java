package com.controller;

import com.entity.Usuario;
import com.enums.Rol;
import com.security.CustomUserDetailsService;
import com.security.JwtAuthenticationFilter;
import com.security.JwtService;
import com.security.SecurityConfig;
import com.security.UsuarioSesion;
import com.service.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

/**
 * RF-02: autorización por rol de todos los controllers.
 *
 * La autorización corre antes de entrar al método del controller, así que con los services
 * mockeados alcanza para verificar quién pasa y quién no:
 *  - sin token -> 401
 *  - token válido con un rol no permitido -> 403
 *  - token válido con un rol permitido -> cualquier cosa menos 401/403 (el resultado de negocio
 *    no importa acá: lo cubren los tests de cada service)
 */
@WebMvcTest
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
@DisplayName("Controllers: autorización por rol (RF-02)")
class AutorizacionPorRolTest {

    private static final String V = "VECINO", T = "TECNICO", A = "ADMINISTRADOR";
    private static final String[] ROLES = {V, T, A};

    @Autowired private MockMvc mockMvc;

    @MockBean private AuthenticationManager authenticationManager;
    @MockBean private JwtService jwtService;
    @MockBean private CustomUserDetailsService customUserDetailsService;
    @MockBean private ComponenteService componenteService;
    @MockBean private CuadrillaService cuadrillaService;
    @MockBean private CuadrillaTecnicoService cuadrillaTecnicoService;
    @MockBean private HojaDeRutaAdminService hojaDeRutaAdminService;
    @MockBean private HojaDeRutaReclamoService hojaDeRutaReclamoService;
    @MockBean private HojaDeRutaService hojaDeRutaService;
    @MockBean private LuminariaService luminariaService;
    @MockBean private MapaLuminariaService mapaLuminariaService;
    @MockBean private MaterialService materialService;
    @MockBean private MovimientoStockService movimientoStockService;
    @MockBean private PreferenciasAvisosService preferenciasAvisosService;
    @MockBean private ReclamoFotoService reclamoFotoService;
    @MockBean private ReclamoListadoService reclamoListadoService;
    @MockBean private ReclamoService reclamoService;
    @MockBean private RecuperacionPasswordService recuperacionPasswordService;
    @MockBean private ReparacionMaterialService reparacionMaterialService;
    @MockBean private ReparacionService reparacionService;
    @MockBean private ReparacionTecnicoService reparacionTecnicoService;
    @MockBean private ReporteService reporteService;
    @MockBean private TipoReclamoService tipoReclamoService;
    @MockBean private UsuarioService usuarioService;
    @MockBean private ZonaService zonaService;

    /** Un endpoint y los roles que tienen permitido usarlo. */
    private record Endpoint(HttpMethod metodo, String ruta, String... permitidos) {
        @Override public String toString() { return metodo + " " + ruta; }
    }

    private static Endpoint ep(HttpMethod m, String ruta, String... roles) {
        return new Endpoint(m, ruta, roles);
    }

    // --- Matriz de permisos (cada endpoint con los roles que pueden usarlo) -------------------------------------------

    private static List<Endpoint> restringidos() {
        List<Endpoint> l = new ArrayList<>();
        // Usuarios, cuadrillas y reportes: todo el controller es solo ADMINISTRADOR
        for (String base : new String[]{"/api/usuarios", "/api/cuadrillas"}) {
            l.add(ep(HttpMethod.GET, base, A));
            l.add(ep(HttpMethod.GET, base + "/1", A));
            l.add(ep(HttpMethod.POST, base, A));
            l.add(ep(HttpMethod.PUT, base + "/1", A));
            l.add(ep(HttpMethod.DELETE, base + "/1", A));
        }
        l.add(ep(HttpMethod.GET, "/api/cuadrilla-tecnicos/cuadrilla/1", A));
        l.add(ep(HttpMethod.GET, "/api/cuadrilla-tecnicos/tecnico/1", A));
        l.add(ep(HttpMethod.POST, "/api/cuadrilla-tecnicos", A));
        l.add(ep(HttpMethod.DELETE, "/api/cuadrilla-tecnicos/1", A));
        l.add(ep(HttpMethod.DELETE, "/api/cuadrilla-tecnicos/cuadrilla/1/tecnico/2", A));
        for (String r : new String[]{"dashboard", "reclamos-por-zona", "tiempo-resolucion", "reparaciones", "materiales"}) {
            l.add(ep(HttpMethod.GET, "/api/reportes/" + r, A));
        }

        // Componentes
        l.add(ep(HttpMethod.GET, "/api/componentes", T, A));
        l.add(ep(HttpMethod.POST, "/api/componentes", A));
        l.add(ep(HttpMethod.DELETE, "/api/componentes/1", A));

        // Luminarias (el mapa público se prueba aparte)
        l.add(ep(HttpMethod.GET, "/api/luminarias/1/detalle", T, A));
        l.add(ep(HttpMethod.GET, "/api/luminarias/1/historial", T, A));
        l.add(ep(HttpMethod.GET, "/api/luminarias/1/reclamos-activos", V, T, A));
        l.add(ep(HttpMethod.POST, "/api/luminarias", A));
        l.add(ep(HttpMethod.PUT, "/api/luminarias/1", A));
        l.add(ep(HttpMethod.DELETE, "/api/luminarias/1", A));

        // Materiales / stock
        l.add(ep(HttpMethod.GET, "/api/materiales", T, A));
        l.add(ep(HttpMethod.GET, "/api/materiales/1", T, A));
        l.add(ep(HttpMethod.POST, "/api/materiales", A));
        l.add(ep(HttpMethod.PATCH, "/api/materiales/1/stock?cantidad=1&tipo=INGRESO", A));
        l.add(ep(HttpMethod.PATCH, "/api/materiales/1/precio?precioUnitario=10", A));
        l.add(ep(HttpMethod.DELETE, "/api/materiales/1", A));

        // Reclamos
        l.add(ep(HttpMethod.GET, "/api/reclamos", A));
        l.add(ep(HttpMethod.GET, "/api/reclamos/resumen", A));
        l.add(ep(HttpMethod.GET, "/api/reclamos/1/paquete", T, A));
        l.add(ep(HttpMethod.GET, "/api/reclamos/mis-reclamos", V));
        l.add(ep(HttpMethod.POST, "/api/reclamos", V, A));
        l.add(ep(HttpMethod.PATCH, "/api/reclamos/1/estado?estado=ASIGNADO&observacion=x", T, A));
        l.add(ep(HttpMethod.PATCH, "/api/reclamos/1/estado?estado=RECHAZADO&observacion=x", A));
        l.add(ep(HttpMethod.PATCH, "/api/reclamos/1/estado?estado=CERRADO&observacion=x", A));
        l.add(ep(HttpMethod.POST, "/api/reclamos/1/respuesta-edea", T, A));
        l.add(ep(HttpMethod.DELETE, "/api/reclamos/1", A));

        // Fotos de reclamos (que un vecino solo acceda a las suyas lo verifica FotosReclamoIntegrationTest)
        l.add(ep(HttpMethod.POST, "/api/reclamos/1/fotos", V, A));
        l.add(ep(HttpMethod.GET, "/api/reclamos/1/fotos", V, T, A));
        l.add(ep(HttpMethod.GET, "/api/reclamos/1/fotos/1", V, T, A));

        // Perfil propio del vecino (RF-12)
        l.add(ep(HttpMethod.GET, "/api/perfil/notificaciones", V));
        l.add(ep(HttpMethod.PUT, "/api/perfil/notificaciones", V));

        // Reparaciones
        l.add(ep(HttpMethod.GET, "/api/reparaciones", T, A));
        l.add(ep(HttpMethod.GET, "/api/reparaciones/1", T, A));
        l.add(ep(HttpMethod.POST, "/api/reparaciones", T, A));
        l.add(ep(HttpMethod.DELETE, "/api/reparaciones/1", A));

        // Hoja de ruta del técnico (cada uno con su propio rol, aunque el resto del controller sea del administrador)
        l.add(ep(HttpMethod.GET, "/api/hojas-de-ruta/mi-hoja-del-dia", T));
        l.add(ep(HttpMethod.POST, "/api/hojas-de-ruta/mi-hoja-del-dia/reclamos/1/atender", T));

        // Armado de hojas de ruta: solo ADMINISTRADOR
        l.add(ep(HttpMethod.GET, "/api/hojas-de-ruta", A));
        l.add(ep(HttpMethod.GET, "/api/hojas-de-ruta/1", A));
        l.add(ep(HttpMethod.POST, "/api/hojas-de-ruta", A));
        l.add(ep(HttpMethod.POST, "/api/hojas-de-ruta/con-reclamos", A));
        l.add(ep(HttpMethod.DELETE, "/api/hojas-de-ruta/1", A));
        l.add(ep(HttpMethod.GET, "/api/hoja-ruta-reclamos/hoja/1", A));
        l.add(ep(HttpMethod.POST, "/api/hoja-ruta-reclamos", A));
        l.add(ep(HttpMethod.POST, "/api/hoja-ruta-reclamos/batch", A));
        l.add(ep(HttpMethod.DELETE, "/api/hoja-ruta-reclamos/1", A));

        // Stock: los movimientos (también la consulta) son solo del ADMINISTRADOR
        l.add(ep(HttpMethod.GET, "/api/movimientos-stock", A));
        l.add(ep(HttpMethod.GET, "/api/movimientos-stock/material/1", A));
        l.add(ep(HttpMethod.POST, "/api/movimientos-stock", A));

        // Trabajo de campo: TECNICO y ADMINISTRADOR
        l.add(ep(HttpMethod.GET, "/api/reparacion-materiales/reparacion/1", T, A));
        l.add(ep(HttpMethod.POST, "/api/reparacion-materiales", T, A));
        l.add(ep(HttpMethod.GET, "/api/reparacion-tecnicos/reparacion/1", T, A));
        l.add(ep(HttpMethod.POST, "/api/reparacion-tecnicos", T, A));

        // Catálogos: se leen con cualquier sesión, se modifican solo como ADMINISTRADOR
        l.add(ep(HttpMethod.GET, "/api/zonas", V, T, A));
        l.add(ep(HttpMethod.GET, "/api/zonas/1", V, T, A));
        l.add(ep(HttpMethod.POST, "/api/zonas", A));
        l.add(ep(HttpMethod.PUT, "/api/zonas/1", A));
        l.add(ep(HttpMethod.DELETE, "/api/zonas/1", A));
        l.add(ep(HttpMethod.GET, "/api/tc", V, T, A));
        l.add(ep(HttpMethod.GET, "/api/tc/1", V, T, A));
        l.add(ep(HttpMethod.POST, "/api/tc", A));
        l.add(ep(HttpMethod.DELETE, "/api/tc/1", A));
        return l;
    }

    // --- helpers -------------------------------------------------------------------------------

    private void sesionDe(String rol) {
        String dni = String.valueOf(1000 + rol.length());
        Usuario usuario = new Usuario();
        usuario.setDni(Long.valueOf(dni));
        usuario.setPasswordHash("x");
        usuario.setRol(Rol.valueOf(rol));
        when(jwtService.esValido("token-" + rol)).thenReturn(true);
        when(jwtService.extraerDni("token-" + rol)).thenReturn(dni);
        when(customUserDetailsService.loadUserByUsername(dni)).thenReturn(new UsuarioSesion(usuario));
    }

    /** Status de la respuesta; 0 si el controller falló después de autorizar (la autorización ya pasó). */
    private int llamar(Endpoint e, String rol) {
        // La carga de archivos necesita un multipart: con JSON fallaría antes de llegar a la autorización
        MockHttpServletRequestBuilder req =
                e.metodo().equals(HttpMethod.POST) && e.ruta().endsWith("/fotos")
                        ? MockMvcRequestBuilders.multipart(e.ruta()).file(new MockMultipartFile("foto", new byte[]{1}))
                        : MockMvcRequestBuilders.request(e.metodo(), e.ruta())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}");
        if (rol != null) {
            sesionDe(rol);
            req.header("Authorization", "Bearer token-" + rol);
        }
        try {
            return mockMvc.perform(req).andReturn().getResponse().getStatus();
        } catch (Exception ex) {
            return 0;
        }
    }

    private static boolean bloqueado(int status) {
        return status == 401 || status == 403;
    }

    // --- tests ---------------------------------------------------------------------------------

    @Test
    @DisplayName("sin token, todos los endpoints de la matriz responden 401")
    void sinTokenEs401() {
        List<String> fallas = new ArrayList<>();
        for (Endpoint e : restringidos()) {
            int status = llamar(e, null);
            if (status != 401) fallas.add(e + " -> " + status);
        }
        assertThat(fallas).as("endpoints que no exigen sesión").isEmpty();
    }

    @Test
    @DisplayName("un rol no permitido recibe 403 y uno permitido pasa la autorización")
    void cadaRolVeLoQueLeCorresponde() {
        List<String> fallas = new ArrayList<>();
        for (Endpoint e : restringidos()) {
            for (String rol : ROLES) {
                int status = llamar(e, rol);
                boolean permitido = List.of(e.permitidos()).contains(rol);
                if (permitido && bloqueado(status)) fallas.add(e + " con " + rol + " debería pasar, dio " + status);
                if (!permitido && status != 403) fallas.add(e + " con " + rol + " debería dar 403, dio " + status);
            }
        }
        assertThat(fallas).as("desvíos en la matriz de permisos").isEmpty();
    }

    @Test
    @DisplayName("el mapa de luminarias es el único endpoint de datos abierto sin sesión")
    void mapaPublico() throws Exception {
        assertThat(llamar(ep(HttpMethod.GET, "/api/luminarias/mapa"), null)).isEqualTo(200);
        // …y solo por GET
        assertThat(llamar(ep(HttpMethod.POST, "/api/luminarias/mapa"), null)).isEqualTo(401);
    }

    @Test
    @DisplayName("registro, login y recuperación de contraseña son públicos")
    void authPublico() {
        assertThat(bloqueado(llamar(ep(HttpMethod.POST, "/api/auth/login"), null))).isFalse();
        assertThat(bloqueado(llamar(ep(HttpMethod.POST, "/api/auth/registro"), null))).isFalse();
        assertThat(llamar(ep(HttpMethod.POST, "/api/auth/recuperar"), null)).isEqualTo(200);
        assertThat(llamar(ep(HttpMethod.POST, "/api/auth/restablecer"), null)).isEqualTo(204);
    }
}
