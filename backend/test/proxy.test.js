import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearApp } from '../src/app.js';

// Detras del proxy HTTPS req.ip debe ser la IP real del usuario, y un
// cliente externo no debe poder falsearla con X-Forwarded-For.
async function ipVista(remota, xff) {
  const app = crearApp();
  const req = { headers: xff ? { 'x-forwarded-for': xff } : {}, connection: { remoteAddress: remota }, socket: { remoteAddress: remota } };
  Object.setPrototypeOf(req, app.request);
  req.app = app;
  return req.ip;
}

test('desde el proxy (red privada) se usa la IP real del usuario', async () => {
  assert.equal(await ipVista('172.18.0.1', '200.48.10.7'), '200.48.10.7');
  assert.equal(await ipVista('127.0.0.1', '200.48.10.7'), '200.48.10.7');
});

test('un cliente publico no puede falsear su IP', async () => {
  assert.equal(await ipVista('190.12.0.9', '1.2.3.4'), '190.12.0.9');
});

test('X-Forwarded-For falseado antes del proxy no se usa', async () => {
  // El proxy agrega la IP real al final de lo que mando el cliente.
  assert.equal(await ipVista('172.18.0.1', '1.2.3.4, 200.48.10.7'), '200.48.10.7');
});
