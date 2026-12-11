import { crearRouter } from '../router.js';
import { query } from '../db/pool.js';
import { requiereAdmin } from '../auth.js';
import { decodificarImagen } from '../logic/imagenPago.js';

export const routerPago = crearRouter();

// GET /api/pago  (publico)
// Si hay QR de pago configurado y su version (para refrescar la cache).
routerPago.get('/', async (req, res) => {
  const { rows } = await query(
    "SELECT to_char(actualizado_en, 'YYYYMMDDHH24MISSMS') AS version FROM config_pago WHERE id = 1"
  );
  return res.json({ disponible: Boolean(rows[0]), version: rows[0]?.version ?? null });
});

// GET /api/pago/qr  (publico)
// La imagen del QR. La URL lleva ?v=<version>, asi que se puede cachear.
routerPago.get('/qr', async (req, res) => {
  const { rows } = await query('SELECT imagen, tipo FROM config_pago WHERE id = 1');
  if (!rows[0]) {
    return res.status(404).json({ error: 'No hay QR de pago configurado.' });
  }
  res.set({
    'Content-Type': rows[0].tipo,
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    // Se muestra en un <img> de otro origen (el frontend).
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
  return res.send(rows[0].imagen);
});

// PUT /api/pago/qr  { imagen: "data:image/png;base64,..." }  (admin)
routerPago.put('/qr', requiereAdmin, async (req, res) => {
  let imagen;
  try {
    imagen = decodificarImagen((req.body || {}).imagen);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  const { rows } = await query(
    `INSERT INTO config_pago (id, imagen, tipo, actualizado_en) VALUES (1, $1, $2, now())
     ON CONFLICT (id) DO UPDATE
       SET imagen = EXCLUDED.imagen, tipo = EXCLUDED.tipo, actualizado_en = now()
     RETURNING to_char(actualizado_en, 'YYYYMMDDHH24MISSMS') AS version`,
    [imagen.datos, imagen.tipo]
  );
  return res.json({ disponible: true, version: rows[0].version });
});

// DELETE /api/pago/qr  (admin)
routerPago.delete('/qr', requiereAdmin, async (req, res) => {
  await query('DELETE FROM config_pago WHERE id = 1');
  return res.json({ disponible: false, version: null });
});
