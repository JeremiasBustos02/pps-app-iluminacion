-- RF-03: recuperación de contraseña por mail.

-- Va dentro del JWT: al cambiar la contraseña aumenta y las sesiones anteriores dejan de valer.
-- Los tokens emitidos antes de esta migración no lo traen y se toman como versión 0.
ALTER TABLE usuario ADD COLUMN version_sesion INT NOT NULL DEFAULT 0;

-- Un registro por pedido, exista o no la cuenta (sirve también para limitar los pedidos).
-- Se borran a las 24 horas.
CREATE TABLE recuperacion_password (
    id BIGSERIAL PRIMARY KEY,
    dni BIGINT NOT NULL,                       -- el que se escribió, puede no existir
    ip VARCHAR(45) NOT NULL,
    limitado BOOLEAN NOT NULL,                 -- superó el límite de la cuenta: no genera link
    usuario_id BIGINT REFERENCES usuario(id),  -- null si no corresponde enviar un link
    token_hash VARCHAR(64) UNIQUE,             -- SHA-256; el token nunca se guarda. Null hasta que se envía
    vence_at TIMESTAMP,
    usada_at TIMESTAMP,
    anulada_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL
);

CREATE INDEX idx_recuperacion_password_dni ON recuperacion_password (dni, created_at);
CREATE INDEX idx_recuperacion_password_ip ON recuperacion_password (ip, created_at);
CREATE INDEX idx_recuperacion_password_usuario ON recuperacion_password (usuario_id);