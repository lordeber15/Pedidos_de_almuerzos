-- 009_delivery_historial.sql
-- Precio del delivery configurable desde el panel (antes DELIVERY_TOTAL en
-- el .env). Se guarda como historial: cada fila rige desde `vigente_desde`
-- hasta el siguiente cambio, asi cada dia conserva el delivery que tenia
-- aunque despues se cambie el precio.
--
-- Los dias anteriores a esta migracion usaban DELIVERY_TOTAL=5.00; desde
-- hoy (hora de Lima) el valor por defecto es 7.00.

CREATE TABLE IF NOT EXISTS delivery_historial (
    vigente_desde DATE PRIMARY KEY,
    monto         NUMERIC(6,2) NOT NULL CHECK (monto >= 0),
    creado_en     TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO delivery_historial (vigente_desde, monto)
VALUES ('2000-01-01', 5.00),
       ((now() AT TIME ZONE 'America/Lima')::date, 7.00)
ON CONFLICT (vigente_desde) DO NOTHING;
