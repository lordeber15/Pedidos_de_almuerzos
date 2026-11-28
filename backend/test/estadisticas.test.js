import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diaSemana, resumirPedidosPorDia } from '../src/logic/estadisticas.js';

const HOY = '2026-11-27'; // viernes

test('diaSemana sin depender de la zona horaria', () => {
  assert.equal(diaSemana('2026-11-27'), 5);
  assert.equal(diaSemana('2026-11-23'), 1);
});

test('promedio solo de dias con pedidos y sin contar hoy', () => {
  const r = resumirPedidosPorDia(
    [
      { fecha: '2026-11-23', cantidad: 8 }, // lunes
      { fecha: '2026-11-24', cantidad: 10 }, // martes
      { fecha: '2026-11-26', cantidad: 6 }, // jueves
      { fecha: HOY, cantidad: 2 }, // hoy: incompleto
    ],
    HOY
  );
  assert.equal(r.serie.length, 4);
  assert.equal(r.dias_con_pedidos, 3);
  assert.equal(r.total_pedidos, 24);
  assert.equal(r.promedio, 8);
  assert.deepEqual(r.maximo, { fecha: '2026-11-24', cantidad: 10 });
  assert.deepEqual(r.por_dia_semana.map((d) => d.dia), ['Lun', 'Mar', 'Jue']);
});

test('sin historial', () => {
  const r = resumirPedidosPorDia([], HOY);
  assert.equal(r.promedio, 0);
  assert.equal(r.maximo, null);
  assert.deepEqual(r.por_dia_semana, []);
});
