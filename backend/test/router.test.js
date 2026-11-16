import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capturar } from '../src/router.js';

test('un handler async que falla pasa el error a next', async () => {
  const fallo = new Error('db caida');
  let recibido;
  await new Promise((resolve) => {
    capturar(async () => { throw fallo; })({}, {}, (err) => { recibido = err; resolve(); });
  });
  assert.equal(recibido, fallo);
});

test('un handler sincrono que lanza pasa el error a next', () => {
  let recibido;
  capturar(() => { throw new Error('x'); })({}, {}, (err) => { recibido = err; });
  assert.equal(recibido.message, 'x');
});

test('un handler exitoso no llama a next', async () => {
  let llamado = false;
  await capturar(async () => 'ok')({}, {}, () => { llamado = true; });
  assert.equal(llamado, false);
});

test('los manejadores de error (4 argumentos) no se envuelven', () => {
  const h = (err, req, res, next) => {};
  assert.equal(capturar(h), h);
});
