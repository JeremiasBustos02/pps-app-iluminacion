package com.repository;

import com.entity.RecuperacionPassword;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface RecuperacionPasswordRepository extends JpaRepository<RecuperacionPassword, Long> {

    Optional<RecuperacionPassword> findByTokenHash(String tokenHash);

    long countByIpAndCreatedAtAfter(String ip, LocalDateTime desde);

    long countByDniAndLimitadoFalseAndCreatedAtAfter(Long dni, LocalDateTime desde);

    /** Pone en fila los pedidos simultáneos con la misma clave, hasta que termine la transacción. */
    @Query(value = "SELECT count(*) FROM pg_advisory_xact_lock(:grupo, :clave)", nativeQuery = true)
    long bloquear(@Param("grupo") int grupo, @Param("clave") int clave);

    /** Guarda el hash del token recién generado. Devuelve 0 si el pedido ya no está vigente. */
    @Modifying
    @Query("UPDATE RecuperacionPassword r SET r.tokenHash = :hash, r.venceAt = :vence WHERE r.id = :id "
            + "AND r.usuario IS NOT NULL AND r.usadaAt IS NULL AND r.anuladaAt IS NULL AND r.createdAt > :pedidaDespuesDe")
    int asignarToken(@Param("id") Long id, @Param("hash") String hash, @Param("vence") LocalDateTime vence,
                     @Param("pedidaDespuesDe") LocalDateTime pedidaDespuesDe);

    /** Gasta el token. Devuelve 0 si otro pedido lo usó antes o si dejó de estar vigente. */
    @Modifying
    @Query("UPDATE RecuperacionPassword r SET r.usadaAt = :ahora WHERE r.id = :id AND r.tokenHash = :hash "
            + "AND r.usadaAt IS NULL AND r.anuladaAt IS NULL AND r.venceAt > :ahora")
    int consumir(@Param("id") Long id, @Param("hash") String hash, @Param("ahora") LocalDateTime ahora);

    @Modifying
    @Query("UPDATE RecuperacionPassword r SET r.anuladaAt = :ahora WHERE r.usuario.id = :usuarioId "
            + "AND r.usadaAt IS NULL AND r.anuladaAt IS NULL")
    int anularVigentes(@Param("usuarioId") Long usuarioId, @Param("ahora") LocalDateTime ahora);

    @Modifying
    @Query("DELETE FROM RecuperacionPassword r WHERE r.createdAt < :limite")
    int borrarAnterioresA(@Param("limite") LocalDateTime limite);
}