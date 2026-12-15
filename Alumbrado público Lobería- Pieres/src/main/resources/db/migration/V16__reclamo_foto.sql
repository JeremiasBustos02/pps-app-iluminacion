-- Fotos que el vecino adjunta a su reclamo. El archivo vive en la carpeta fotos.directorio (FOTOS_DIR);
-- acá solo sus datos. No hay borrado en cascada: la política de retención está por definir.
CREATE TABLE reclamo_foto (
    id BIGSERIAL PRIMARY KEY,
    reclamo_id BIGINT NOT NULL REFERENCES reclamo(id),
    nombre_archivo VARCHAR(50) NOT NULL UNIQUE,
    tipo_mime VARCHAR(20) NOT NULL,
    tamanio_bytes BIGINT NOT NULL,
    fecha_carga TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_reclamo_foto_reclamo ON reclamo_foto(reclamo_id);
