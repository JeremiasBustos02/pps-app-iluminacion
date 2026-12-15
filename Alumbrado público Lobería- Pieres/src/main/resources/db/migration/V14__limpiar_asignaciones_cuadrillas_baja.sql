-- Las cuadrillas dadas de baja (soft delete) dejaban a sus técnicos asignados.
-- Se eliminan esas asignaciones para que los técnicos puedan reasignarse.
DELETE FROM cuadrilla_tecnico
WHERE cuadrilla_id IN (SELECT id FROM cuadrilla WHERE deleted_at IS NOT NULL);
