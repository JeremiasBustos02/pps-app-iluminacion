package com.integration;

import com.entity.Usuario;
import com.enums.Rol;
import com.jayway.jsonpath.JsonPath;
import com.repository.UsuarioRepository;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Fotos de reclamos con la app real. Usa la base {@code alumbrado_it}; sin Postgres se omite. */
@SpringBootTest
@AutoConfigureMockMvc
@DisplayName("Integración: fotos de reclamos")
class FotosReclamoIntegrationTest {

    private static final String HOST = System.getProperty("it.db.host", "localhost:5432");
    private static final String BD = "alumbrado_it";
    private static final String PASSWORD = "clave-de-prueba-123";
    private static final AtomicLong DNIS = new AtomicLong(System.currentTimeMillis() * 100 + 50);
    private static Path carpeta;

    @DynamicPropertySource
    static void propiedades(DynamicPropertyRegistry registry) throws IOException {
        carpeta = Files.createTempDirectory("fotos-it");
        registry.add("spring.datasource.url", () -> "jdbc:postgresql://" + HOST + "/" + BD);
        registry.add("fotos.directorio", () -> carpeta.toString());
    }

    @BeforeAll
    static void crearBaseDeIntegracion() {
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
    @Autowired private PasswordEncoder passwordEncoder;

    private String autor, otroVecino, tecnico, admin;
    private long reclamoId;

    @BeforeEach
    void escenario() throws Exception {
        autor = sesion(Rol.VECINO);
        otroVecino = sesion(Rol.VECINO);
        tecnico = sesion(Rol.TECNICO);
        admin = sesion(Rol.ADMINISTRADOR);
        reclamoId = crearReclamo(autor);
    }

    // --- tipo y contenido ----------------------------------------------------------------------

    @Test
    @DisplayName("guarda JPG y PNG con nombre aleatorio y sirve el mismo formato")
    void aceptaJpgYPng() throws Exception {
        for (String formato : List.of("jpg", "png")) {
            long fotoId = idDe(subir(autor, reclamoId, "IMG_0001." + formato, imagen(formato, 40, 30))
                    .andExpect(status().isCreated()));

            var respuesta = ver(autor, reclamoId, fotoId).andExpect(status().isOk()).andReturn().getResponse();
            assertThat(respuesta.getContentType()).isEqualTo(formato.equals("jpg") ? "image/jpeg" : "image/png");
            BufferedImage servida = ImageIO.read(new ByteArrayInputStream(respuesta.getContentAsByteArray()));
            assertThat(servida.getWidth()).isEqualTo(40);
            assertThat(servida.getHeight()).isEqualTo(30);
        }
        try (Stream<Path> archivos = Files.list(carpeta)) {
            assertThat(archivos.map(p -> p.getFileName().toString()))
                    .allMatch(n -> n.matches("[0-9a-f-]{36}\\.(jpg|png)"));
        }
    }

    @Test
    @DisplayName("valida por contenido: rechaza GIF, WebP, texto y archivos dañados aunque se llamen .jpg")
    void rechazaOtrosContenidos() throws Exception {
        byte[] jpg = imagen("jpg", 40, 30);
        byte[] cortado = java.util.Arrays.copyOf(jpg, 20);
        for (byte[] datos : List.of(imagen("gif", 10, 10),
                "RIFF\0\0\0\0WEBPVP8 ".getBytes(StandardCharsets.ISO_8859_1),
                "<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8),
                cortado, new byte[0])) {
            subir(autor, reclamoId, "foto.jpg", datos).andExpect(status().isBadRequest());
        }
        assertThat(listado(autor, reclamoId)).isEmpty();
    }

    @Test
    @DisplayName("vuelve a generar la imagen: el EXIF y lo que venga pegado al archivo no se guardan")
    void quitaMetadatos() throws Exception {
        byte[] original = conExif(imagen("jpg", 40, 30), "GPS-SECRETO-38.16S");
        assertThat(comoTexto(original)).contains("Exif", "GPS-SECRETO");

        long fotoId = idDe(subir(autor, reclamoId, "foto.jpg", original).andExpect(status().isCreated()));

        byte[] guardada = ver(autor, reclamoId, fotoId).andReturn().getResponse().getContentAsByteArray();
        assertThat(comoTexto(guardada)).doesNotContain("Exif", "GPS-SECRETO");
    }

    // --- tamaño y cantidad ---------------------------------------------------------------------

    @Test
    @DisplayName("rechaza con 413 una foto de más de 5 MB")
    void rechazaArchivoGrande() throws Exception {
        byte[] grande = java.util.Arrays.copyOf(imagen("jpg", 40, 30), 5 * 1024 * 1024 + 1);
        subir(autor, reclamoId, "foto.jpg", grande).andExpect(status().isPayloadTooLarge());
    }

    @Test
    @DisplayName("rechaza una imagen chica en bytes pero enorme en resolución")
    void rechazaResolucionExcesiva() throws Exception {
        ByteArrayOutputStream salida = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(6000, 5001, BufferedImage.TYPE_BYTE_BINARY), "png", salida);
        subir(autor, reclamoId, "foto.png", salida.toByteArray()).andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("admite hasta 3 fotos por reclamo")
    void topeDeTres() throws Exception {
        for (int i = 0; i < 3; i++) {
            subir(autor, reclamoId, "foto.jpg", imagen("jpg", 40, 30)).andExpect(status().isCreated());
        }
        subir(autor, reclamoId, "foto.jpg", imagen("jpg", 40, 30)).andExpect(status().isBadRequest());
        assertThat(listado(autor, reclamoId)).hasSize(3);
    }

    // --- permisos ------------------------------------------------------------------------------

    @Test
    @DisplayName("las ven el autor, el técnico y el administrador; otro vecino no, y sin sesión tampoco")
    void quienLasVe() throws Exception {
        long fotoId = idDe(subir(autor, reclamoId, "foto.jpg", imagen("jpg", 40, 30)).andExpect(status().isCreated()));

        for (String token : List.of(autor, tecnico, admin)) {
            assertThat(listado(token, reclamoId)).containsExactly((int) fotoId);
            ver(token, reclamoId, fotoId).andExpect(status().isOk());
        }
        mockMvc.perform(get(ruta(reclamoId)).header("Authorization", "Bearer " + otroVecino))
                .andExpect(status().isForbidden());
        ver(otroVecino, reclamoId, fotoId).andExpect(status().isForbidden());
        mockMvc.perform(get(ruta(reclamoId))).andExpect(status().isUnauthorized());
        mockMvc.perform(get(ruta(reclamoId) + "/" + fotoId)).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("solo las sube quien cargó el reclamo")
    void quienLasSube() throws Exception {
        byte[] jpg = imagen("jpg", 40, 30);
        for (String token : List.of(otroVecino, tecnico, admin)) {
            subir(token, reclamoId, "foto.jpg", jpg).andExpect(status().isForbidden());
        }
        mockMvc.perform(multipart(ruta(reclamoId)).file(new MockMultipartFile("foto", jpg)))
                .andExpect(status().isUnauthorized());
        assertThat(listado(autor, reclamoId)).isEmpty();
    }

    @Test
    @DisplayName("una foto no se puede pedir a través de otro reclamo, y un reclamo inexistente da 404")
    void noSeCruzanReclamos() throws Exception {
        long fotoId = idDe(subir(autor, reclamoId, "foto.jpg", imagen("jpg", 40, 30)).andExpect(status().isCreated()));
        long ajeno = crearReclamo(otroVecino);

        ver(otroVecino, ajeno, fotoId).andExpect(status().isNotFound());
        mockMvc.perform(get(ruta(999_999_999L)).header("Authorization", "Bearer " + tecnico))
                .andExpect(status().isNotFound());
    }

    // --- helpers -------------------------------------------------------------------------------

    private static String ruta(long reclamo) {
        return "/api/reclamos/" + reclamo + "/fotos";
    }

    private static String comoTexto(byte[] datos) {
        return new String(datos, StandardCharsets.ISO_8859_1);
    }

    private static byte[] imagen(String formato, int ancho, int alto) throws IOException {
        ByteArrayOutputStream salida = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(ancho, alto, BufferedImage.TYPE_INT_RGB), formato, salida);
        return salida.toByteArray();
    }

    /** Inserta un segmento APP1 "Exif" justo después del inicio del JPEG. */
    private static byte[] conExif(byte[] jpg, String contenido) throws IOException {
        byte[] cuerpo = ("Exif\0\0" + contenido).getBytes(StandardCharsets.ISO_8859_1);
        ByteArrayOutputStream salida = new ByteArrayOutputStream();
        salida.write(jpg, 0, 2);
        salida.write(new byte[]{(byte) 0xFF, (byte) 0xE1, 0, (byte) (cuerpo.length + 2)});
        salida.write(cuerpo);
        salida.write(jpg, 2, jpg.length - 2);
        return salida.toByteArray();
    }

    private ResultActions subir(String token, long reclamo, String nombre, byte[] datos) throws Exception {
        return mockMvc.perform(multipart(ruta(reclamo))
                .file(new MockMultipartFile("foto", nombre, "image/jpeg", datos))
                .header("Authorization", "Bearer " + token));
    }

    private ResultActions ver(String token, long reclamo, long foto) throws Exception {
        return mockMvc.perform(get(ruta(reclamo) + "/" + foto).header("Authorization", "Bearer " + token));
    }

    private List<Integer> listado(String token, long reclamo) throws Exception {
        String cuerpo = mockMvc.perform(get(ruta(reclamo)).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(cuerpo, "$[*].id");
    }

    private long crearReclamo(String token) throws Exception {
        return idDe(mockMvc.perform(post("/api/reclamos").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"luminariaId\":1,\"tipoReclamoId\":1}"))
                .andExpect(status().isCreated()));
    }

    private String sesion(Rol rol) throws Exception {
        long dni = DNIS.incrementAndGet();
        Usuario u = new Usuario();
        u.setNombre(rol + " fotos " + dni);
        u.setEmail("fotos." + dni + "@test.local");
        u.setDni(dni);
        u.setRol(rol);
        u.setPasswordHash(passwordEncoder.encode(PASSWORD));
        usuarioRepository.save(u);
        String cuerpo = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dni\":" + dni + ",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(cuerpo, "$.token");
    }

    private static long idDe(ResultActions r) throws Exception {
        return ((Number) JsonPath.read(r.andReturn().getResponse().getContentAsString(), "$.id")).longValue();
    }
}
