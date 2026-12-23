package com.security;

import com.controller.LuminariaController;
import com.entity.Usuario;
import com.enums.Rol;
import com.service.LuminariaService;
import com.service.MapaLuminariaService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(LuminariaController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
@DisplayName("SecurityConfig: el mapa de luminarias es público, el resto de la API exige sesión")
class SecurityConfigTest {

    @Autowired private MockMvc mockMvc;

    @MockBean private LuminariaService luminariaService;
    @MockBean private MapaLuminariaService mapaLuminariaService;
    @MockBean private JwtService jwtService;
    @MockBean private CustomUserDetailsService customUserDetailsService;

    @Test
    @DisplayName("GET /api/luminarias/mapa responde 200 sin token")
    void mapaEsPublico() throws Exception {
        when(mapaLuminariaService.getMapa(null)).thenReturn(List.of());

        mockMvc.perform(get("/api/luminarias/mapa")).andExpect(status().isOk());
    }

    @Test
    @DisplayName("el mapa sigue público con un token inválido o vencido")
    void mapaEsPublicoConTokenInvalido() throws Exception {
        when(jwtService.esValido("vencido")).thenReturn(false);

        mockMvc.perform(get("/api/luminarias/mapa").header("Authorization", "Bearer vencido"))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("el resto de los endpoints de luminarias sigue pidiendo sesión (401 sin token)")
    void restoDeLuminariasExigeSesion() throws Exception {
        mockMvc.perform(get("/api/luminarias")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/luminarias/1")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/luminarias/1/detalle")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/luminarias/mapa/otro")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("un token emitido antes de cambiar la contraseña deja de valer")
    void versionDeSesion() throws Exception {
        Usuario usuario = new Usuario();
        usuario.setDni(30111222L);
        usuario.setRol(Rol.ADMINISTRADOR);
        usuario.cambiarPassword("hash"); // queda en la versión 1
        when(jwtService.esValido("token")).thenReturn(true);
        when(jwtService.extraerDni("token")).thenReturn("30111222");
        when(customUserDetailsService.loadUserByUsername("30111222")).thenReturn(new UsuarioSesion(usuario));

        when(jwtService.extraerVersion("token")).thenReturn(0);
        mockMvc.perform(get("/api/luminarias").header("Authorization", "Bearer token")).andExpect(status().isUnauthorized());

        when(jwtService.extraerVersion("token")).thenReturn(1);
        mockMvc.perform(get("/api/luminarias").header("Authorization", "Bearer token")).andExpect(status().isOk());
    }

    @Test
    @DisplayName("solo se abre el GET: otros métodos sobre /mapa piden sesión")
    void soloGet() throws Exception {
        mockMvc.perform(post("/api/luminarias/mapa")).andExpect(status().isUnauthorized());
    }
}
