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

export async function guardarSuscripcion(suscripcion) {
  const { endpoint, p256dh, auth } = validarSuscripcion(suscripcion);
  const { rows } = await query('SELECT COUNT(*)::int AS total FROM push_suscripciones');
  if (rows[0].total >= MAX_SUSCRIPCIONES) {
    const { rowCount } = await query('SELECT 1 FROM push_suscripciones WHERE endpoint = $1', [endpoint]);
    if (!rowCount) throw new Error('No se pueden registrar más dispositivos.');
  }
  await query(
    `INSERT INTO push_suscripciones (endpoint, p256dh, auth) VALUES ($1, $2, $3)
     ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`,
    [endpoint, p256dh, auth]
  );
}

export async function borrarSuscripcion(endpoint) {
  await query('DELETE FROM push_suscripciones WHERE endpoint = $1', [String(endpoint || '')]);
}

// Envia el aviso a todos los dispositivos. Borra las suscripciones que el
// servicio push da por vencidas (404/410). Nunca lanza: solo registra.
export async function notificarATodos(mensaje) {
  try {
    await clavesVapid();
    const { rows } = await query('SELECT endpoint, p256dh, auth FROM push_suscripciones');
    const carga = JSON.stringify(mensaje);
    let enviados = 0;
    await Promise.all(
      rows.map(async (r) => {
        try {
          await webpush.sendNotification(
            { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
            carga,
            // El aviso del menu pierde sentido tras unas horas.
            { TTL: 6 * 60 * 60, urgency: 'high', topic: 'menu-del-dia', timeout: 10000 }
          );
          enviados += 1;
        } catch (err) {
          if (err instanceof webpush.WebPushError && [404, 410].includes(err.statusCode)) {
            await borrarSuscripcion(r.endpoint);
          } else {
            console.error('[push] fallo al enviar:', err.statusCode || err.message);
          }
        }
      })
    );
    console.log(`[push] aviso enviado a ${enviados} de ${rows.length} dispositivo(s)`);
  } catch (err) {
    console.error('[push] no se pudo notificar:', err);
  }
}
