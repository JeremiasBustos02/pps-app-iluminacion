-- Descripción (línea de ejemplo que ve el vecino) y orden de presentación de los tipos de reclamo.
-- Los tipos sin orden (creados después) quedan al final.
ALTER TABLE tipo_reclamo ADD COLUMN descripcion VARCHAR(200);
ALTER TABLE tipo_reclamo ADD COLUMN orden INT;

UPDATE tipo_reclamo SET orden = 1, descripcion = 'La luz no enciende de noche.'
    WHERE nombre = 'Luminaria apagada';
UPDATE tipo_reclamo SET orden = 2, descripcion = 'La luz se prende y se apaga sola.'
    WHERE nombre = 'Parpadeo intermitente';
UPDATE tipo_reclamo SET orden = 3, descripcion = 'Una rama golpea, tapa o cuelga sobre la luminaria.'
    WHERE nombre = 'Caída de rama';
UPDATE tipo_reclamo SET orden = 4, descripcion = 'Un poste inclinado, roto o tirado en el suelo.'
    WHERE nombre = 'Poste dañado o caído';
UPDATE tipo_reclamo SET orden = 5, descripcion = 'Cables sueltos, pelados o colgando.'
    WHERE nombre = 'Cableado expuesto';
UPDATE tipo_reclamo SET orden = 6, descripcion = 'Varias luces de la cuadra o del barrio apagadas.'
    WHERE nombre = 'Corte de luz general';
UPDATE tipo_reclamo SET orden = 7, descripcion = 'Cualquier otro problema con la luminaria.'
    WHERE nombre = 'Otro';
