import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revisarConfiguracion } from '../src/config.js';

const DB = 'postgresql://u:p@h:5432/d';

test('sin JWT_SECRET no arranca', () => {
  assert.equal(revisarConfiguracion({ DATABASE_URL: DB }).errores.length, 1);
});

test('el secreto de ejemplo publico no arranca', () => {
  for (const s of ['dev-secret', 'cambia_este_secret_jwt', 'CAMBIAR_POR_UN_SECRETO_ALEATORIO']) {
    assert.match(revisarConfiguracion({ JWT_SECRET: s, DATABASE_URL: DB }).errores[0], /ejemplo publico/);
  }
});

test('secreto corto: arranca con aviso', () => {
  const r = revisarConfiguracion({ JWT_SECRET: 'corto-pero-propio', DATABASE_URL: DB });
  assert.deepEqual(r.errores, []);
  assert.equal(r.avisos.length, 1);
});

test('secreto largo y propio: sin errores ni avisos', () => {
  const r = revisarConfiguracion({ JWT_SECRET: 'a'.repeat(64), DATABASE_URL: DB });
  assert.deepEqual(r, { errores: [], avisos: [] });
});
