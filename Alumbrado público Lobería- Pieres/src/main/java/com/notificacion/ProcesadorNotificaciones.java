package com.notificacion;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * Envía los avisos pendientes, fuera de la transacción del reclamo: un fallo de mail o de WhatsApp queda
 * registrado en la notificación y se reintenta, sin afectar al reclamo.
 *
 * El envío es "al menos una vez": si la aplicación se corta entre el envío y el registro del resultado,
 * ese aviso se puede repetir.
 */
@Component
public class ProcesadorNotificaciones {

    /** Espera después de cada intento fallido. Al agotarlas, la notificación pasa a FALLIDA. */
    static final List<Duration> ESPERAS = List.of(
            Duration.ofMinutes(1), Duration.ofMinutes(5), Duration.ofMinutes(30), Duration.ofHours(2));
    static final int MAX_INTENTOS = ESPERAS.size() + 1;

    private static final int LOTE = 50;
    // Mientras se envía nadie más la toma; si la aplicación se corta, vuelve a estar disponible después de esto
    private static final Duration RESERVA = Duration.ofMinutes(5);

    private static final Logger log = LoggerFactory.getLogger(ProcesadorNotificaciones.class);

    private record Envio(CanalNotificacion canal, String destino, MensajeNotificacion mensaje) {
    }

    private final NotificacionRepository repository;
    private final List<EnviadorNotificacion> enviadores;
    private final TransactionTemplate transaccion;

    public ProcesadorNotificaciones(NotificacionRepository repository, List<EnviadorNotificacion> enviadores,
                                    PlatformTransactionManager transactionManager) {
        this.repository = repository;
        this.enviadores = enviadores;
        this.transaccion = new TransactionTemplate(transactionManager);
    }

    public void procesarPendientes() {
        for (Long id : repository.idsParaEnviar(LocalDateTime.now(), PageRequest.of(0, LOTE))) {
            try {
                procesar(id);
            } catch (RuntimeException e) {
                // Un problema con una notificación no frena a las demás
                log.error("No se pudo procesar la notificación {}: {}", id, describir(e));
            }
        }
    }

    private void procesar(Long id) {
        Optional<Envio> reservado = transaccion.execute(tx -> reservar(id));
        if (reservado == null || reservado.isEmpty()) {
            return;
        }
        Envio envio = reservado.get();
        EnviadorNotificacion enviador = enviadores.stream()
                .filter(e -> e.canal() == envio.canal())
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Sin enviador para " + envio.canal()));
        try {
            enviador.enviar(envio.destino(), envio.mensaje());
        } catch (RuntimeException e) {
            transaccion.executeWithoutResult(tx -> registrarFallo(id, describir(e)));
            return;
        }
        transaccion.executeWithoutResult(tx -> registrarEnvio(id, enviador.nombre()));
    }

    private Optional<Envio> reservar(Long id) {
        LocalDateTime ahora = LocalDateTime.now();
        if (repository.reservar(id, ahora, ahora.plus(RESERVA)) == 0) {
            return Optional.empty();
        }
        Notificacion n = repository.findById(id).orElseThrow();
        if (n.getIntentos() > MAX_INTENTOS) {
            // Solo pasa si la aplicación se cortó durante el último intento
            n.setIntentos(MAX_INTENTOS);
            n.setEstado(EstadoNotificacion.FALLIDA);
            return Optional.empty();
        }
        // El consentimiento y el destino se vuelven a mirar: pudieron cambiar desde que se encoló
        Optional<String> destino = NotificacionService.destino(n.getUsuario(), n.getCanal());
        if (destino.isEmpty()) {
            n.setEstado(EstadoNotificacion.CANCELADA);
            n.setError("El vecino ya no recibe avisos por este canal");
            return Optional.empty();
        }
        return Optional.of(new Envio(n.getCanal(), destino.get(), TextosNotificacion.armar(n.getEvento(), n.getDatos())));
    }

    private void registrarEnvio(Long id, String enviadaPor) {
        Notificacion n = repository.findById(id).orElseThrow();
        n.setEstado(EstadoNotificacion.ENVIADA);
        n.setEnviadaPor(enviadaPor);
        n.setEnviadaAt(LocalDateTime.now());
        n.setError(null);
        repository.save(n);
    }

    private void registrarFallo(Long id, String error) {
        Notificacion n = repository.findById(id).orElseThrow();
        if (n.getEstado() != EstadoNotificacion.PENDIENTE) {
            return; // se canceló mientras se intentaba enviar
        }
        n.setError(error);
        if (n.getIntentos() >= MAX_INTENTOS) {
            n.setEstado(EstadoNotificacion.FALLIDA);
        } else {
            n.setProximoIntento(LocalDateTime.now().plus(ESPERAS.get(n.getIntentos() - 1)));
        }
        repository.save(n);
        log.warn("Falló el envío de la notificación {} (intento {} de {}): {}", id, n.getIntentos(), MAX_INTENTOS, error);
    }

    // Los errores de SMTP y de Meta pueden traer el destinatario: se enmascara y se acorta
    private static String describir(RuntimeException e) {
        String texto = Enmascarar.texto(e.getClass().getSimpleName() + ": " + e.getMessage());
        return texto.length() > 500 ? texto.substring(0, 500) : texto;
    }
}
