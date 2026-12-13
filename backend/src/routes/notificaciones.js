import { crearRouter } from '../router.js';
import {
  borrarSuscripcion,
  clavesVapid,
  guardarSuscripcion,
  vincularSuscripcion,
} from '../logic/notificaciones.js';
import { comensalDelToken } from '../auth.js';

export const routerNotificaciones = crearRouter();

// GET /api/notificaciones/clave  (publico)
// Clave publica VAPID que el navegador necesita para suscribirse.
routerNotificaciones.get('/clave', async (req, res) => {
  const { publicKey } = await clavesVapid();
  return res.json({ clave: publicKey });
});

// POST /api/notificaciones/suscribir
//   { suscripcion: { endpoint, keys: { p256dh, auth } }, token? }  (publico)
// Con `token` (el token_avisos que entrega el PIN) el dispositivo queda
// ligado a ese comensal para sus avisos de cobro.
routerNotificaciones.post('/suscribir', async (req, res) => {
  const { suscripcion, token } = req.body || {};
  const comensalId = token ? comensalDelToken(token) : null;
  if (token && !comensalId) {
    return res.status(401).json({ error: 'Vuelve a ingresar tu PIN.' });
  }
  try {
    await guardarSuscripcion(suscripcion, comensalId);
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

// POST /api/notificaciones/vincular  { endpoint, token }  (publico)
// Liga un dispositivo ya suscrito al comensal que acaba de ingresar su PIN.
routerNotificaciones.post('/vincular', async (req, res) => {
  const { endpoint, token } = req.body || {};
  const comensalId = comensalDelToken(token);
  if (!comensalId) {
    return res.status(401).json({ error: 'Vuelve a ingresar tu PIN.' });
  }
  const vinculado = await vincularSuscripcion(endpoint, comensalId);
  return res.status(vinculado ? 200 : 404).json({ vinculado });
});
