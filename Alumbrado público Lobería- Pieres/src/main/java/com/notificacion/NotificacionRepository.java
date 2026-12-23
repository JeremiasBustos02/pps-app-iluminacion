package com.notificacion;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface NotificacionRepository extends JpaRepository<Notificacion, Long> {

    List<Notificacion> findByUsuarioIdOrderById(Long usuarioId);

    @Query("SELECT n.id FROM Notificacion n WHERE n.estado = com.notificacion.EstadoNotificacion.PENDIENTE "
            + "AND n.proximoIntento <= :ahora ORDER BY n.proximoIntento, n.id")
    List<Long> idsParaEnviar(@Param("ahora") LocalDateTime ahora, Pageable limite);

    /**
     * Reserva la notificación para un intento: suma el intento y la oculta hasta {@code hasta}.
     * Devuelve 0 si otro proceso la tomó antes o si dejó de estar pendiente.
     */
    @Modifying(clearAutomatically = true)
    @Query("UPDATE Notificacion n SET n.intentos = n.intentos + 1, n.proximoIntento = :hasta "
            + "WHERE n.id = :id AND n.estado = com.notificacion.EstadoNotificacion.PENDIENTE AND n.proximoIntento <= :ahora")
    int reservar(@Param("id") Long id, @Param("ahora") LocalDateTime ahora, @Param("hasta") LocalDateTime hasta);

    // Sin clearAutomatically: corre dentro de la transacción del reclamo y no debe desprender sus entidades
    @Modifying(flushAutomatically = true)
    @Query(value = "UPDATE notificacion SET estado = 'CANCELADA', error = :motivo, updated_at = CURRENT_TIMESTAMP "
            + "WHERE usuario_id = :usuarioId AND estado = 'PENDIENTE' AND datos->>'numeroSeguimiento' = :numero",
            nativeQuery = true)
    int cancelarDelReclamo(@Param("usuarioId") Long usuarioId, @Param("numero") String numero, @Param("motivo") String motivo);

    // La baja es de los avisos: no cancela el mail para restablecer la contraseña
    @Modifying(flushAutomatically = true)
    @Query("UPDATE Notificacion n SET n.estado = com.notificacion.EstadoNotificacion.CANCELADA, n.error = :motivo "
            + "WHERE n.usuario.id = :usuarioId AND n.canal = :canal "
            + "AND n.evento <> com.notificacion.EventoNotificacion.RECUPERAR_PASSWORD "
            + "AND n.estado = com.notificacion.EstadoNotificacion.PENDIENTE")
    int cancelarDelCanal(@Param("usuarioId") Long usuarioId, @Param("canal") CanalNotificacion canal, @Param("motivo") String motivo);
}
