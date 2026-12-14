// Pruebas de la app HTTP sin base de datos: apunta a un puerto cerrado para
// verificar que los errores async llegan al manejador y no cuelgan la peticion.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = 'postgresql://x:x@127.0.0.1:1/x';
process.env.JWT_SECRET = 'test-secret';

const { crearApp } = await import('../src/app.js');
const { getPool } = await import('../src/db/pool.js');

let servidor;
let base;

before(async () => {
  servidor = crearApp().listen(0);
  await new Promise((r) => servidor.once('listening', r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  servidor.close();
  await getPool().end();
});

function post(ruta, cuerpo, crudo = false) {
  return fetch(`${base}${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: crudo ? cuerpo : JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(5000),
  });
}

test('base de datos caida: responde 503 en JSON en vez de colgarse', async () => {
  const res = await post('/api/admin/login', { usuario: 'a', password: 'b' });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /no disponible/);
});

test('JSON invalido: responde 400', async () => {
  const res = await post('/api/comensales/identificar', '{malo', true);
  assert.equal(res.status, 400);
});

test('ruta inexistente: responde 404 en JSON', async () => {
  const res = await fetch(`${base}/api/no-existe`);
  assert.equal(res.status, 404);
  assert.ok((await res.json()).error);
});

test('errores del servidor no gastan intentos de PIN', async () => {
  for (let i = 0; i < 7; i++) {
    const res = await post('/api/comensales/identificar', { pin: '1234' });
    assert.equal(res.status, 503);
  }
});

test('cliente bloqueado tras agotar los intentos de PIN recibe 429', async () => {
  const { limitadorPin, MAX_INTENTOS_PIN } = await import('../src/logic/intentos.js');
  // Simula 5 fallos para la IP local (IPv4 o IPv4 mapeada en IPv6)
  for (const ip of ['127.0.0.1', '::ffff:127.0.0.1']) {
    for (let i = 0; i < MAX_INTENTOS_PIN; i++) {
      limitadorPin.reservar(ip);
      limitadorPin.confirmarFallo(ip);
    }
  }
  const res = await post('/api/comensales/identificar', { pin: '1234' });
  assert.equal(res.status, 429);
  assert.ok(res.headers.get('retry-after'));
  assert.match((await res.json()).error, /15 minutos/);
});
