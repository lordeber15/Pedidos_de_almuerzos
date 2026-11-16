import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { crearLimitador, limitarIntentos, marcarFallo, mensajeBloqueo } from '../src/logic/intentos.js';

const MIN = 60 * 1000;

function reloj() {
  let t = 1_000_000;
  return { ahora: () => t, avanzar: (ms) => { t += ms; } };
}

// Un intento completo que termina en fallo
function fallar(lim, clave) {
  assert.equal(lim.reservar(clave), true);
  lim.confirmarFallo(clave);
}

test('permite 5 intentos fallidos y bloquea al quinto', () => {
  const r = reloj();
  const lim = crearLimitador({ ahora: r.ahora });
  for (let i = 0; i < 4; i++) {
    fallar(lim, 'ip');
    assert.equal(lim.bloqueoRestante('ip'), 0);
  }
  fallar(lim, 'ip');
  assert.equal(lim.bloqueoRestante('ip'), 15 * MIN);
  assert.equal(lim.reservar('ip'), false);
});

test('se desbloquea solo a los 15 minutos con 5 intentos nuevos', () => {
  const r = reloj();
  const lim = crearLimitador({ ahora: r.ahora });
  for (let i = 0; i < 5; i++) fallar(lim, 'ip');
  r.avanzar(15 * MIN - 1);
  assert.equal(lim.reservar('ip'), false);
  r.avanzar(1);
  for (let i = 0; i < 5; i++) fallar(lim, 'ip');
  assert.equal(lim.reservar('ip'), false);
});

test('un intento correcto no gasta intentos', () => {
  const lim = crearLimitador({ ahora: reloj().ahora });
  for (let i = 0; i < 4; i++) fallar(lim, 'ip');
  for (let i = 0; i < 10; i++) {
    assert.equal(lim.reservar('ip'), true);
    lim.liberar('ip');
  }
  assert.equal(lim.bloqueoRestante('ip'), 0);
});

test('peticiones simultaneas: solo 5 pasan aunque aun no haya fallos', () => {
  const lim = crearLimitador({ ahora: reloj().ahora });
  const pasan = Array.from({ length: 200 }, () => lim.reservar('ip')).filter(Boolean);
  assert.equal(pasan.length, 5);
});

test('fallos tardios no alargan el bloqueo', () => {
  const r = reloj();
  const lim = crearLimitador({ ahora: r.ahora });
  for (let i = 0; i < 5; i++) lim.reservar('ip');
  lim.confirmarFallo('ip');
  r.avanzar(MIN);
  lim.confirmarFallo('ip');
  assert.equal(lim.bloqueoRestante('ip'), 14 * MIN);
});

test('los clientes se cuentan por separado', () => {
  const lim = crearLimitador({ ahora: reloj().ahora });
  for (let i = 0; i < 5; i++) fallar(lim, 'a');
  assert.ok(lim.bloqueoRestante('a') > 0);
  assert.equal(lim.reservar('b'), true);
});

test('fallos sueltos caducan a los 15 minutos', () => {
  const r = reloj();
  const lim = crearLimitador({ ahora: r.ahora });
  for (let i = 0; i < 4; i++) fallar(lim, 'ip');
  r.avanzar(15 * MIN);
  for (let i = 0; i < 4; i++) fallar(lim, 'ip');
  assert.equal(lim.bloqueoRestante('ip'), 0);
});

test('middleware: confirma fallo o libera segun marcarFallo', () => {
  const lim = crearLimitador({ ahora: reloj().ahora });
  const mw = limitarIntentos(lim);
  const peticion = (falla) => {
    const res = Object.assign(new EventEmitter(), { locals: {}, set() {}, status() { return this; }, json() {} });
    let siguio = false;
    mw({ ip: 'ip' }, res, () => { siguio = true; });
    if (siguio) {
      if (falla) marcarFallo(res);
      res.emit('finish');
      res.emit('close');
    }
    return siguio;
  };
  for (let i = 0; i < 20; i++) assert.equal(peticion(false), true); // aciertos: no gastan
  for (let i = 0; i < 5; i++) assert.equal(peticion(true), true);
  assert.equal(peticion(false), false); // bloqueado
});

test('mensaje de bloqueo en minutos', () => {
  assert.match(mensajeBloqueo(15 * MIN), /15 minutos/);
  assert.match(mensajeBloqueo(30 * 1000), /1 minuto\./);
});
