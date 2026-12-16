import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarSuscripcion } from '../src/logic/notificaciones.js';

const VALIDA = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
  keys: { p256dh: 'BL7ELU24fJTAlH5Kyl8N6BDCac8u8li_U5PIwG963MO', auth: 'juarI8x__VnHvsOgfeAPHg' },
};

test('acepta una suscripcion valida', () => {
  assert.deepEqual(validarSuscripcion(VALIDA), {
    endpoint: VALIDA.endpoint,
    p256dh: VALIDA.keys.p256dh,
    auth: VALIDA.keys.auth,
  });
});

test('rechaza endpoints que no son https', () => {
  for (const endpoint of ['http://fcm.googleapis.com/x', 'javascript:alert(1)', 'nada', undefined]) {
    assert.throws(() => validarSuscripcion({ ...VALIDA, endpoint }), /inválida/);
  }
});

test('rechaza claves ausentes o con caracteres raros', () => {
  assert.throws(() => validarSuscripcion({ endpoint: VALIDA.endpoint }), /inválida/);
  assert.throws(
    () => validarSuscripcion({ ...VALIDA, keys: { ...VALIDA.keys, auth: '<script>' } }),
    /inválida/
  );
});

import { mensajeCobro } from '../src/logic/notificaciones.js';
import { comensalDelToken, firmarToken, firmarTokenComensal, requiereAdmin } from '../src/auth.js';

test('mensaje de cobro: hoy, deuda anterior o ambos', () => {
  assert.match(mensajeCobro({ total: 17.5, total_hoy: 17.5, total_anterior: 0 }).cuerpo, /^Tu almuerzo de hoy: S\/17\.50\./);
  assert.match(mensajeCobro({ total: 9.67, total_hoy: 0, total_anterior: 9.67 }).cuerpo, /^Tienes una deuda de S\/9\.67\./);
  assert.match(
    mensajeCobro({ total: 27.17, total_hoy: 17.5, total_anterior: 9.67 }).cuerpo,
    /^Debes S\/27\.17: hoy S\/17\.50 \+ S\/9\.67 de días anteriores\./
  );
});

test('token de comensal: identifica al comensal y no sirve como admin', () => {
  const token = firmarTokenComensal(7);
  assert.equal(comensalDelToken(token), 7);
  assert.equal(comensalDelToken('basura'), null);
  assert.equal(comensalDelToken(firmarToken({ rol: 'admin', usuario: 'admin' })), null);

  let estado = null;
  const res = { status: (s) => ((estado = s), { json: () => {} }) };
  let paso = false;
  requiereAdmin({ headers: { authorization: `Bearer ${token}` } }, res, () => (paso = true));
  assert.equal(paso, false);
  assert.equal(estado, 401);

  requiereAdmin(
    { headers: { authorization: `Bearer ${firmarToken({ rol: 'admin', usuario: 'admin' })}` } },
    res,
    () => (paso = true)
  );
  assert.equal(paso, true);
});

test('token de comensal: la sesion dura 8 horas', () => {
  const [, cuerpo] = firmarTokenComensal(7).split('.');
  const { iat, exp } = JSON.parse(Buffer.from(cuerpo, 'base64url').toString());
  assert.equal(exp - iat, 8 * 60 * 60);
});
