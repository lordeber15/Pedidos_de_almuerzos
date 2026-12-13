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
