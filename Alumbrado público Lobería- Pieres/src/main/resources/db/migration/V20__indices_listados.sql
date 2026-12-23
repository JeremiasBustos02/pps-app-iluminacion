-- Índices para los listados del administrador (reclamos y hojas de ruta). No cambia datos ni columnas.
CREATE INDEX idx_reclamo_estado_fecha ON reclamo (estado, fecha);
CREATE INDEX idx_reclamo_estado_fecha_limite ON reclamo (estado, fecha_limite);
CREATE INDEX idx_reclamo_historial_reclamo ON reclamo_historial (reclamo_id);
CREATE INDEX idx_hoja_de_ruta_fecha ON hoja_de_ruta (fecha);
CREATE INDEX idx_hoja_de_ruta_cuadrilla_fecha ON hoja_de_ruta (cuadrilla_id, fecha);
CREATE INDEX idx_hoja_de_ruta_reclamo_reclamo ON hoja_de_ruta_reclamo (reclamo_id);
CREATE INDEX idx_hoja_de_ruta_reclamo_hoja ON hoja_de_ruta_reclamo (hoja_de_ruta_id);
