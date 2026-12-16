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

test('tiempos de pago por comensal: promedio, maximo, mismo dia y pendientes', async () => {
  const { resumirTiemposPago } = await import('../src/logic/estadisticas.js');
  const r = resumirTiemposPago([
    { comensal_id: 1, comensal: 'Ana', minutos: 10, mismo_dia: true },
    { comensal_id: 1, comensal: 'Ana', minutos: 30, mismo_dia: true },
    { comensal_id: 2, comensal: 'Beto', minutos: 1500, mismo_dia: false },
    { comensal_id: 2, comensal: 'Beto', minutos: 60, mismo_dia: true },
    { comensal_id: 2, comensal: 'Beto', pendiente: true },
    { comensal_id: 3, comensal: 'Carla', pendiente: true },
    { comensal_id: 1, comensal: 'Ana', minutos: -5, mismo_dia: true }, // pago antes del cierre
  ]);
  assert.deepEqual(
    r.por_comensal.map((c) => [c.comensal, c.pagos, c.promedio_min, c.maximo_min, c.mismo_dia_pct, c.pendientes]),
    [
      ['Ana', 3, 13, 30, 100, 0],
      ['Beto', 2, 780, 1500, 50, 1],
      ['Carla', 0, null, null, null, 1],
    ]
  );
  assert.equal(r.pagos, 5);
  assert.equal(r.promedio_min, 320);
  assert.equal(r.mismo_dia_pct, 80);
  assert.equal(r.pendientes, 2);
  assert.deepEqual(resumirTiemposPago([]).promedio_min, null);
});
