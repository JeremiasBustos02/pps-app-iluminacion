package com.service;

import com.entity.RecuperacionPassword;
import com.entity.Usuario;
import com.notificacion.MensajeNotificacion;
import com.notificacion.NotificacionService;
import com.notificacion.TextosNotificacion;
import com.repository.RecuperacionPasswordRepository;
import com.repository.UsuarioRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

/**
 * Recuperación de contraseña por mail (RF-03).
 *
 * El token se genera recién al enviar el mail ({@link #emitirLink}): así no queda en la tabla de
 * notificaciones ni en ninguna otra. En la base está solo su hash.
 */
@Service
public class RecuperacionPasswordService {

    static final Duration VIGENCIA = Duration.ofMinutes(30);
    static final Duration VENTANA_LIMITE = Duration.ofHours(1);
    static final Duration RETENCION = Duration.ofHours(24);

    private static final int BYTES_TOKEN = 32; // 256 bits
    private static final int BLOQUEO_IP = 1;
    private static final int BLOQUEO_DNI = 2;

    private final RecuperacionPasswordRepository repository;
    private final UsuarioRepository usuarioRepository;
    private final NotificacionService notificacionService;
    private final PasswordEncoder passwordEncoder;
    private final String frontendUrl;
    private final int limitePorCuenta;
    private final int limitePorIp;
    private final SecureRandom random = new SecureRandom();

    public RecuperacionPasswordService(RecuperacionPasswordRepository repository, UsuarioRepository usuarioRepository,
                                       NotificacionService notificacionService, PasswordEncoder passwordEncoder,
                                       @Value("${app.frontend-url:}") String frontendUrl,
                                       @Value("${recuperacion.limite-por-cuenta:3}") int limitePorCuenta,
                                       @Value("${recuperacion.limite-por-ip:10}") int limitePorIp) {
        this.repository = repository;
        this.usuarioRepository = usuarioRepository;
        this.notificacionService = notificacionService;
        this.passwordEncoder = passwordEncoder;
        this.frontendUrl = frontendUrl.trim().replaceAll("/+$", "");
        this.limitePorCuenta = limitePorCuenta;
        this.limitePorIp = limitePorIp;
    }

    /**
     * Registra el pedido y, si corresponde, deja el mail en la cola. No informa nada sobre la cuenta: quien
     * llama responde siempre lo mismo. El límite por IP sí se informa, porque no depende de la cuenta.
     */
    @Transactional
    public void pedir(Long dni, String ip) {
        if (dni == null) {
            throw new IllegalArgumentException("Ingresá tu DNI");
        }
        LocalDateTime ahora = LocalDateTime.now();
        LocalDateTime desde = ahora.minus(VENTANA_LIMITE);

        repository.bloquear(BLOQUEO_IP, ip.hashCode());
        if (repository.countByIpAndCreatedAtAfter(ip, desde) >= limitePorIp) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Hiciste demasiados pedidos. Esperá un rato y volvé a intentar.");
        }
        repository.bloquear(BLOQUEO_DNI, dni.hashCode());
        boolean limitado = repository.countByDniAndLimitadoFalseAndCreatedAtAfter(dni, desde) >= limitePorCuenta;
        Optional<Usuario> destinatario = usuarioRepository.findByDni(dni)
                .filter(u -> !limitado && NotificacionService.mailTransaccional(u).isPresent());

        // Al superar el límite no se anula el último link: si no, un tercero podría dejar sin efecto el del vecino
        destinatario.ifPresent(u -> repository.anularVigentes(u.getId(), ahora));

        RecuperacionPassword pedido = new RecuperacionPassword();
        pedido.setDni(dni);
        pedido.setIp(ip);
        pedido.setLimitado(limitado);
        pedido.setUsuario(destinatario.orElse(null));
        pedido.setCreatedAt(ahora);
        repository.save(pedido);

        destinatario.ifPresent(u -> notificacionService.encolarRecuperacion(u, pedido.getId()));
    }

    /**
     * Genera el token de un pedido y arma el mail. Vacío si el pedido ya no está vigente. Cada reintento
     * genera un token nuevo, que reemplaza al anterior.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<MensajeNotificacion> emitirLink(Long pedidoId) {
        byte[] bytes = new byte[BYTES_TOKEN];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        LocalDateTime ahora = LocalDateTime.now();
        if (repository.asignarToken(pedidoId, hash(token), ahora.plus(VIGENCIA), ahora.minus(VIGENCIA)) == 0) {
            return Optional.empty();
        }
        return Optional.of(TextosNotificacion.recuperarPassword(frontendUrl, token, VIGENCIA.toMinutes()));
    }

    @Transactional
    public void restablecer(String token, String password) {
        String hash = hash(token == null ? "" : token);
        RecuperacionPassword pedido = repository.findByTokenHash(hash)
                .orElseThrow(() -> linkRechazado("Este link no es válido. Revisá que esté completo o pedí uno nuevo."));
        LocalDateTime ahora = LocalDateTime.now();
        if (pedido.getUsadaAt() != null) {
            throw linkUsado();
        }
        if (pedido.getAnuladaAt() != null || pedido.getUsuario().getDeletedAt() != null) {
            throw linkRechazado("Este link ya no sirve. Usá el último que te llegó o pedí uno nuevo.");
        }
        if (!pedido.getVenceAt().isAfter(ahora)) {
            throw linkRechazado("Este link venció. Pedí uno nuevo.");
        }

        // Antes de gastar el token: si la contraseña no cumple se puede volver a intentar con el mismo link
        ReglaPassword.validar(password);

        if (repository.consumir(pedido.getId(), hash, ahora) == 0) {
            throw linkUsado();
        }
        Usuario usuario = pedido.getUsuario();
        usuario.cambiarPassword(passwordEncoder.encode(password));
        usuarioRepository.save(usuario);
        repository.anularVigentes(usuario.getId(), ahora);
    }

    /** Los pedidos guardan DNI e IP: no se conservan más de lo necesario. */
    @Transactional
    @Scheduled(initialDelay = 60_000, fixedDelay = 3_600_000)
    public void borrarViejos() {
        repository.borrarAnterioresA(LocalDateTime.now().minus(RETENCION));
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static ResponseStatusException linkUsado() {
        return linkRechazado("Este link ya se usó. Si necesitás cambiar la contraseña de nuevo, pedí otro.");
    }

    private static ResponseStatusException linkRechazado(String mensaje) {
        return new ResponseStatusException(HttpStatus.GONE, mensaje);
    }
}