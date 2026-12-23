package com.notificacion;

import com.entity.Reclamo;
import com.entity.Usuario;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Optional;

/** Deja las notificaciones pendientes de envío. El envío lo hace {@link ProcesadorNotificaciones}. */
@Service
public class NotificacionService {

    static final String RECUPERACION_ID = "recuperacionId";

    @Autowired
    private NotificacionRepository notificacionRepository;

    /**
     * Guarda un aviso por cada canal que el vecino haya aceptado. Exige una transacción abierta (la del
     * evento): si el cambio del reclamo se revierte, el aviso también.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void encolar(EventoNotificacion evento, Reclamo reclamo) {
        Usuario usuario = reclamo.getUsuario();
        if (usuario == null) {
            return;
        }

        // Si todavía hay un aviso sin enviar de este reclamo ya quedó viejo: sale solo el último
        notificacionRepository.cancelarDelReclamo(usuario.getId(), reclamo.getNumeroSeguimiento(),
                "Reemplazada por un aviso más nuevo");

        for (CanalNotificacion canal : CanalNotificacion.values()) {
            if (destino(usuario, canal).isEmpty()) {
                continue;
            }
            Notificacion notificacion = new Notificacion();
            notificacion.setUsuario(usuario);
            notificacion.setCanal(canal);
            notificacion.setEvento(evento);
            notificacion.setDatos(TextosNotificacion.datos(reclamo.getNumeroSeguimiento(), reclamo.getEstado()));
            notificacionRepository.save(notificacion);
        }
    }

    /**
     * Deja en la cola el mail para restablecer la contraseña. Guarda solo el id del pedido: el token se genera
     * al enviar (RecuperacionPasswordService.emitirLink).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void encolarRecuperacion(Usuario usuario, Long recuperacionId) {
        Notificacion notificacion = new Notificacion();
        notificacion.setUsuario(usuario);
        notificacion.setCanal(CanalNotificacion.EMAIL);
        notificacion.setEvento(EventoNotificacion.RECUPERAR_PASSWORD);
        notificacion.setDatos(Map.of(RECUPERACION_ID, String.valueOf(recuperacionId)));
        notificacionRepository.save(notificacion);
    }

    @Transactional
    public void cancelarPendientes(Long usuarioId, CanalNotificacion canal) {
        notificacionRepository.cancelarDelCanal(usuarioId, canal, "El vecino se dio de baja de los avisos");
    }

    /** Mail de la cuenta para lo que pidió el propio usuario: no depende del consentimiento de avisos. */
    public static Optional<String> mailTransaccional(Usuario usuario) {
        return Optional.ofNullable(usuario.getEmail())
                .filter(mail -> usuario.getDeletedAt() == null && !mail.isBlank());
    }

    /** Mail o teléfono al que se le puede avisar: vacío si no hay consentimiento, falta el dato o es una baja. */
    static Optional<String> destino(Usuario usuario, CanalNotificacion canal) {
        if (usuario.getDeletedAt() != null) {
            return Optional.empty();
        }
        return switch (canal) {
            case EMAIL -> Optional.ofNullable(usuario.getEmail())
                    .filter(mail -> usuario.isAvisosEmail() && !mail.isBlank());
            case WHATSAPP -> Optional.ofNullable(usuario.getCelular())
                    .filter(celular -> usuario.isAvisosWhatsapp() && Telefono.esNormalizado(celular));
        };
    }
}
