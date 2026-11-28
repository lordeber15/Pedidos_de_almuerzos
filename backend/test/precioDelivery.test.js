import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DELIVERY_POR_DEFECTO, deliveryVigente, diaSiguiente } from '../src/logic/precioDelivery.js';
import { calcularDeudas } from '../src/logic/deudas.js';

const HISTORIAL = [
  { vigente_desde: '2026-11-27', monto: 7 },
  { vigente_desde: '2000-01-01', monto: 5 },
  { vigente_desde: '2026-12-03', monto: 8 },
];

test('cada dia usa el delivery vigente en su fecha', () => {
  assert.equal(deliveryVigente(HISTORIAL, '2026-11-26'), 5); // antes del cambio
  assert.equal(deliveryVigente(HISTORIAL, '2026-11-27'), 7); // el dia del cambio
  assert.equal(deliveryVigente(HISTORIAL, '2026-12-02'), 7);
  assert.equal(deliveryVigente(HISTORIAL, '2026-12-03'), 8);
});

test('sin historial se usa el valor por defecto (7)', () => {
  assert.equal(DELIVERY_POR_DEFECTO, 7);
  assert.equal(deliveryVigente([], '2026-11-27'), 7);
});

test('diaSiguiente cruza meses y años', () => {
  assert.equal(diaSiguiente('2026-11-30'), '2026-12-01');
  assert.equal(diaSiguiente('2026-12-31'), '2027-01-01');
});

test('deudas de dias distintos usan su propio delivery', () => {
  const pedidos = [
    { id: 1, comensal_id: 1, comensal: 'Ana', fecha: '2026-11-26', entrada: 'Sopa', fondo: 'Lomo', precio_base: 15, estado: 'pendiente' },
    { id: 2, comensal_id: 1, comensal: 'Ana', fecha: '2026-11-27', entrada: 'Sopa', fondo: 'Lomo', precio_base: 15, estado: 'pendiente' },
  ];
  const deudas = calcularDeudas(pedidos, (f) => deliveryVigente(HISTORIAL, f), {
    hoy: '2026-11-27',
    incluirHoy: true,
  });
  assert.deepEqual(deudas.map((d) => d.monto), [20, 22]); // 15+5 y 15+7
});
