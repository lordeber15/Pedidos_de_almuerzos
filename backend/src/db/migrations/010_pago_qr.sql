-- 010_pago_qr.sql
-- Imagen del QR de pago (Yape, Plin, etc.) que el administrador sube desde
-- el panel y el comensal ve al tocar "Pagar". Una sola fila (id = 1).

CREATE TABLE IF NOT EXISTS config_pago (
    id             INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    imagen         BYTEA NOT NULL,
    tipo           TEXT NOT NULL CHECK (tipo IN ('image/png', 'image/jpeg', 'image/webp')),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
