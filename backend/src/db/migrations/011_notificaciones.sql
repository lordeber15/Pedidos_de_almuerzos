-- 011_notificaciones.sql
-- Notificaciones push: aviso a los comensales cuando se publica el menu
-- del dia. Cada dispositivo que acepta avisos guarda su suscripcion.

CREATE TABLE IF NOT EXISTS push_suscripciones (
    id         SERIAL PRIMARY KEY,
    endpoint   TEXT NOT NULL UNIQUE,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    creado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Claves VAPID del servidor: se generan solas la primera vez (una fila).
-- Si cambian, todas las suscripciones dejan de servir.
CREATE TABLE IF NOT EXISTS config_push (
    id          INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    public_key  TEXT NOT NULL,
    private_key TEXT NOT NULL,
    creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
