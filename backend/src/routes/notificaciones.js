import { crearRouter } from '../router.js';
import { borrarSuscripcion, clavesVapid, guardarSuscripcion } from '../logic/notificaciones.js';

export const routerNotificaciones = crearRouter();

// GET /api/notificaciones/clave  (publico)
// Clave publica VAPID que el navegador necesita para suscribirse.
routerNotificaciones.get('/clave', async (req, res) => {
  const { publicKey } = await clavesVapid();
  return res.json({ clave: publicKey });
});

// POST /api/notificaciones/suscribir  { endpoint, keys: { p256dh, auth } }  (publico)
routerNotificaciones.post('/suscribir', async (req, res) => {
  try {
    await guardarSuscripcion(req.body);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  return res.status(201).json({ suscrito: true });
});

// POST /api/notificaciones/desuscribir  { endpoint }  (publico)
// Solo quien tiene el endpoint (el propio dispositivo) puede borrarlo.
routerNotificaciones.post('/desuscribir', async (req, res) => {
  await borrarSuscripcion((req.body || {}).endpoint);
  return res.json({ suscrito: false });
});
