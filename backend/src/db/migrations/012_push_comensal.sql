-- 012_push_comensal.sql
-- Liga cada dispositivo suscrito a avisos con el comensal que se
-- identifico con su PIN en el, para avisarle personalmente que toca pagar
-- (con su monto). NULL = dispositivo sin comensal (solo avisos generales).

ALTER TABLE push_suscripciones
    ADD COLUMN IF NOT EXISTS comensal_id INTEGER REFERENCES comensales(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_push_suscripciones_comensal
    ON push_suscripciones (comensal_id);
