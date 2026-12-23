-- RF-12: avisos al vecino por mail y WhatsApp.
-- El teléfono es la columna usuario.celular que ya existía; los datos cargados no se tocan.

-- Consentimiento por canal. Los usuarios existentes quedan sin consentimiento.
ALTER TABLE usuario ADD COLUMN avisos_email BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE usuario ADD COLUMN avisos_email_fecha TIMESTAMP;
ALTER TABLE usuario ADD COLUMN avisos_whatsapp BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE usuario ADD COLUMN avisos_whatsapp_fecha TIMESTAMP;

-- Notificaciones pendientes (outbox): se guardan en la transacción del evento y las envía un proceso aparte.
-- No se copian el mail ni el teléfono: se leen del usuario al momento de enviar.
CREATE TABLE notificacion (
    id BIGSERIAL PRIMARY KEY,
    usuario_id BIGINT NOT NULL REFERENCES usuario(id),
    canal VARCHAR(20) NOT NULL,           -- EMAIL, WHATSAPP
    evento VARCHAR(50) NOT NULL,          -- RECLAMO_CREADO, ESTADO_CAMBIADO, REPARACION_REALIZADA
    datos JSONB NOT NULL,                 -- numeroSeguimiento y estado
    estado VARCHAR(20) NOT NULL,          -- PENDIENTE, ENVIADA, FALLIDA, CANCELADA
    intentos INT NOT NULL DEFAULT 0,
    proximo_intento TIMESTAMP NOT NULL,
    error VARCHAR(500),
    enviada_por VARCHAR(20),              -- LOG (simulada), SMTP, WHATSAPP
    enviada_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE INDEX idx_notificacion_pendiente ON notificacion (proximo_intento) WHERE estado = 'PENDIENTE';
CREATE INDEX idx_notificacion_usuario ON notificacion (usuario_id);
