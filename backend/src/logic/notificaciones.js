// Notificaciones push (Web Push) a los comensales.
// Las claves VAPID se toman de VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY si estan
// en el .env; si no, se generan una sola vez y se guardan en config_push.

import * as webpush from 'web-push';
import { query } from '../db/pool.js';
import { origenesPermitidos } from '../cors.js';

export const MAX_SUSCRIPCIONES = 1000;
const MAX_LARGO_ENDPOINT = 1000;

let claves = null;

// Contacto que exigen los servicios push (https: o mailto:).
function sujetoVapid() {
  if (process.env.VAPID_SUBJECT) return process.env.VAPID_SUBJECT;
  const https = origenesPermitidos().find((o) => o.startsWith('https://'));
  return https || 'mailto:admin@example.com';
}

// Claves VAPID (cacheadas en memoria).
export async function clavesVapid() {
  if (claves) return claves;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    claves = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  } else {
    const nuevas = await webpush.generateVAPIDKeys();
    // ON CONFLICT: si dos procesos arrancan a la vez, gana la primera fila.
    await query(
      `INSERT INTO config_push (id, public_key, private_key) VALUES (1, $1, $2)
       ON CONFLICT (id) DO NOTHING`,
      [nuevas.publicKey, nuevas.privateKey]
    );
    const { rows } = await query('SELECT public_key, private_key FROM config_push WHERE id = 1');
    claves = { publicKey: rows[0].public_key, privateKey: rows[0].private_key };
  }
  webpush.setVapidDetails(sujetoVapid(), claves.publicKey, claves.privateKey);
  return claves;
}

// Nucleo puro: valida la suscripcion que envia el navegador
// ({ endpoint, keys: { p256dh, auth } }). Lanza con un mensaje si no sirve.
export function validarSuscripcion(s) {
  const endpoint = s?.endpoint;
  const p256dh = s?.keys?.p256dh;
  const auth = s?.keys?.auth;
  let url;
  try {
    url = new URL(String(endpoint));
  } catch {
    throw new Error('Suscripción inválida.');
  }
  const base64url = /^[A-Za-z0-9_-]+={0,2}$/;
  if (
    url.protocol !== 'https:' ||
    String(endpoint).length > MAX_LARGO_ENDPOINT ||
    typeof p256dh !== 'string' || p256dh.length > 200 || !base64url.test(p256dh) ||
    typeof auth !== 'string' || auth.length > 100 || !base64url.test(auth)
  ) {
    throw new Error('Suscripción inválida.');
  }
  return { endpoint: String(endpoint), p256dh, auth };
}

// `comensalId` (opcional) liga el dispositivo al comensal; null lo deja
// como estaba.
export async function guardarSuscripcion(suscripcion, comensalId = null) {
  const { endpoint, p256dh, auth } = validarSuscripcion(suscripcion);
  const { rows } = await query('SELECT COUNT(*)::int AS total FROM push_suscripciones');
  if (rows[0].total >= MAX_SUSCRIPCIONES) {
    const { rowCount } = await query('SELECT 1 FROM push_suscripciones WHERE endpoint = $1', [endpoint]);
    if (!rowCount) throw new Error('No se pueden registrar más dispositivos.');
  }
  await query(
    `INSERT INTO push_suscripciones (endpoint, p256dh, auth, comensal_id) VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE
       SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
           comensal_id = COALESCE(EXCLUDED.comensal_id, push_suscripciones.comensal_id)`,
    [endpoint, p256dh, auth, comensalId]
  );
}

// Liga un dispositivo ya suscrito al comensal (el ultimo que se
// identifico en el). Devuelve false si el dispositivo no esta suscrito.
export async function vincularSuscripcion(endpoint, comensalId) {
  const { rowCount } = await query(
    'UPDATE push_suscripciones SET comensal_id = $2 WHERE endpoint = $1',
    [String(endpoint || ''), comensalId]
  );
  return rowCount > 0;
}

export async function borrarSuscripcion(endpoint) {
  await query('DELETE FROM push_suscripciones WHERE endpoint = $1', [String(endpoint || '')]);
}

// Envia a cada fila { endpoint, p256dh, auth, mensaje }. Borra las
// suscripciones que el servicio push da por vencidas (404/410) y devuelve
// las filas entregadas.
async function enviar(filas, topic) {
  await clavesVapid();
  const entregadas = [];
  await Promise.all(
    filas.map(async (r) => {
      try {
        await webpush.sendNotification(
          { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
          JSON.stringify(r.mensaje),
          // Un aviso del dia pierde sentido tras unas horas.
          { TTL: 6 * 60 * 60, urgency: 'high', topic, timeout: 10000 }
        );
        entregadas.push(r);
      } catch (err) {
        if (err instanceof webpush.WebPushError && [404, 410].includes(err.statusCode)) {
          await borrarSuscripcion(r.endpoint);
        } else {
          console.error(
            '[push] fallo al enviar:',
            err.statusCode || err.message,
            String(err.body || '').slice(0, 200),
            new URL(r.endpoint).host
          );
        }
      }
    })
  );
  console.log(`[push] ${topic}: ${entregadas.length} de ${filas.length} dispositivo(s)`);
  return entregadas;
}

// Aviso a todos los dispositivos. Nunca lanza: solo registra.
export async function notificarATodos(mensaje) {
  try {
    const { rows } = await query('SELECT endpoint, p256dh, auth FROM push_suscripciones');
    await enviar(rows.map((r) => ({ ...r, mensaje })), 'menu-del-dia');
  } catch (err) {
    console.error('[push] no se pudo notificar:', err);
  }
}

// Aviso personal: `mensajes` es un Map comensal_id -> mensaje. Devuelve
// { dispositivos, entregados, con_dispositivo: Set, recibieron: Set } con
// los comensal_id que tienen dispositivo y los que lo recibieron en alguno.
export async function notificarComensales(mensajes, topic) {
  const ids = [...mensajes.keys()];
  if (!ids.length) {
    return { dispositivos: 0, entregados: 0, con_dispositivo: new Set(), recibieron: new Set() };
  }
  const { rows } = await query(
    `SELECT endpoint, p256dh, auth, comensal_id FROM push_suscripciones
     WHERE comensal_id = ANY($1::int[])`,
    [ids]
  );
  const entregadas = await enviar(
    rows.map((r) => ({ ...r, mensaje: mensajes.get(r.comensal_id) })),
    topic
  );
  return {
    dispositivos: rows.length,
    entregados: entregadas.length,
    con_dispositivo: new Set(rows.map((r) => r.comensal_id)),
    recibieron: new Set(entregadas.map((r) => r.comensal_id)),
  };
}

// Nucleo puro: texto del aviso de cobro para un comensal.
export function mensajeCobro({ total, total_hoy: hoy, total_anterior: anterior }) {
  const soles = (n) => `S/${n.toFixed(2)}`;
  let cuerpo;
  if (hoy > 0 && anterior > 0) {
    cuerpo = `Debes ${soles(total)}: hoy ${soles(hoy)} + ${soles(anterior)} de días anteriores.`;
  } else if (hoy > 0) {
    cuerpo = `Tu almuerzo de hoy: ${soles(hoy)}.`;
  } else {
    cuerpo = `Tienes una deuda de ${soles(anterior)}.`;
  }
  return {
    titulo: 'Toca pagar tu almuerzo',
    cuerpo: `${cuerpo} Toca aquí para pagar con Yape.`,
    url: '/',
    tag: 'cobro',
  };
}

// Aviso de que el almuerzo ya llego.
export const MENSAJE_LLEGADA = {
  titulo: '¡Llegó el almuerzo!',
  cuerpo: 'Ya está aquí, ven a recogerlo.',
  url: '/',
  tag: 'llegada',
};
