package com.exception;

import jakarta.persistence.PersistenceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.transaction.TransactionException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * Traduce las excepciones a respuestas HTTP con el código correcto.
 * Sin esto, cualquier excepción de un controller/servicio se re-despacha a /error
 * (endpoint protegido) y el cliente recibe siempre 401, tapando el error real.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    // Token válido pero rol insuficiente (lo lanza @PreAuthorize) -> 403
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, Object>> handleAccessDenied(AccessDeniedException ex) {
        return build(HttpStatus.FORBIDDEN, "No tenés permisos para realizar esta operación");
    }

    // Fallos de autenticación -> 401
    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<Map<String, Object>> handleAuthentication(AuthenticationException ex) {
        return build(HttpStatus.UNAUTHORIZED, "Credenciales inválidas");
    }

    // Errores que ya traen su código (404, 413, 429 por demasiados pedidos, 410 por un link vencido o usado)
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>> handleResponseStatus(ResponseStatusException ex) {
        return build(HttpStatus.valueOf(ex.getStatusCode().value()), ex.getReason());
    }

    // Archivo que supera spring.servlet.multipart.max-file-size
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, Object>> handleMaxUpload(MaxUploadSizeExceededException ex) {
        return build(HttpStatus.PAYLOAD_TOO_LARGE, "La foto no puede superar los 5 MB");
    }

    // Pedido mal armado (JSON inválido, número fuera de rango, id que no es número) -> 400 sin el detalle técnico
    @ExceptionHandler({HttpMessageNotReadableException.class, TypeMismatchException.class})
    public ResponseEntity<Map<String, Object>> handlePedidoInvalido(RuntimeException ex) {
        return build(HttpStatus.BAD_REQUEST, "Hay un dato que no es válido. Revisalo y probá de nuevo");
    }

    // La base rechazó los datos (texto muy largo, repetido, etc.) -> 400. El detalle ya lo escribe Hibernate en el log
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, Object>> handleDatosRechazados(DataIntegrityViolationException ex) {
        return build(HttpStatus.BAD_REQUEST, "No pudimos guardar los datos. Revisalos y probá de nuevo");
    }

    // Cualquier otra falla de la base -> 500, también sin detalle
    @ExceptionHandler({DataAccessException.class, TransactionException.class, PersistenceException.class})
    public ResponseEntity<Map<String, Object>> handleFallaDeBase(RuntimeException ex) {
        log.error("Falla de la base de datos", ex);
        return build(HttpStatus.INTERNAL_SERVER_ERROR, "Tuvimos un problema. Probá de nuevo en un momento");
    }

    // Reglas de negocio (email/DNI duplicado, entidad inexistente, etc.) -> 400
    @ExceptionHandler(RuntimeException.class)
    public ResponseEntity<Map<String, Object>> handleRuntime(RuntimeException ex) {
        return build(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    private ResponseEntity<Map<String, Object>> build(HttpStatus status, String mensaje) {
        Map<String, Object> body = Map.of(
                "timestamp", LocalDateTime.now().toString(),
                "status", status.value(),
                "error", status.getReasonPhrase(),
                "message", mensaje != null ? mensaje : ""
        );
        return ResponseEntity.status(status).body(body);
    }
}
