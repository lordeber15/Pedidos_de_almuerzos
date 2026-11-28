// Deudas pendientes de los comensales.
// Una deuda es un pedido `pendiente` de un dia anterior a hoy, este o no
// cerrado ese dia. Quien tiene deuda no puede pedir, salvo que el
// administrador le haya dado una excepcion ("dejar como deuda") desde su
// deuda mas antigua: vale los dias siguientes (fines de semana incluidos)
// hasta que pague todo. Si despues vuelve a deber, hace falta otra.
// El monto de cada deuda sale del mismo `resumir()` de cobros, asi coincide
// con lo que ve el administrador (precio base + parte del delivery).

import { query } from '../db/pool.js';
import { resumir } from './totales.js';
import { deliveryPorFecha } from './precioDelivery.js';


// Nucleo puro: a partir de TODOS los pedidos de los dias involucrados (el
// reparto del delivery depende del dia completo) devuelve las deudas de
// fechas anteriores a `hoy`, opcionalmente de un solo comensal. `delivery`
// es un monto fijo o una funcion fecha -> monto (cada dia con su precio). Con
// `incluirHoy` tambien devuelve lo pendiente de hoy (marcado `es_hoy`): no
// bloquea al comensal, pero el administrador lo ve como deuda actual.
export function calcularDeudas(pedidos, delivery, { hoy, comensalId = null, incluirHoy = false } = {}) {
  const porFecha = new Map();
  for (const p of pedidos) {
    if (!porFecha.has(p.fecha)) porFecha.set(p.fecha, []);
    porFecha.get(p.fecha).push(p);
  }

  const deudas = [];
  for (const [fecha, lista] of [...porFecha].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (hoy && (incluirHoy ? fecha > hoy : fecha >= hoy)) continue;
    const montoDelivery = typeof delivery === 'function' ? delivery(fecha) : delivery;
    for (const p of resumir(lista, montoDelivery).pedidos) {
      if (p.estado !== 'pendiente') continue;
      if (comensalId !== null && Number(p.comensal_id) !== Number(comensalId)) continue;
      deudas.push({
        id: p.id,
        comensal_id: p.comensal_id,
        comensal: p.comensal,
        fecha,
        entrada: p.entrada,
        fondo: p.fondo,
        monto: p.total,
        es_hoy: Boolean(hoy) && fecha === hoy,
      });
    }
  }
  return deudas;
}

// Suma en centavos enteros para no arrastrar errores de punto flotante.
export function sumarMontos(deudas) {
  return deudas.reduce((acc, d) => acc + Math.round(d.monto * 100), 0) / 100;
}

// { total, detalle } o null si no hay deuda.
export function resumenDeuda(deudas) {
  if (!deudas.length) return null;
  return {
    total: sumarMontos(deudas),
    detalle: deudas.map(({ id, fecha, entrada, fondo, monto }) => ({
      id,
      fecha,
      entrada,
      fondo,
      monto,
    })),
  };
}

// Agrupa las deudas por comensal para la vista del administrador.
// `total_anterior` es la deuda que bloquea; `total_hoy`, lo pendiente de hoy.
export function agruparPorComensal(deudas) {
  const grupos = new Map();
  for (const d of deudas) {
    if (!grupos.has(d.comensal_id)) {
      grupos.set(d.comensal_id, { comensal_id: d.comensal_id, comensal: d.comensal, pedidos: [] });
    }
    grupos.get(d.comensal_id).pedidos.push(d);
  }
  return [...grupos.values()]
    .map((g) => ({
      ...g,
      total: sumarMontos(g.pedidos),
      total_anterior: sumarMontos(g.pedidos.filter((d) => !d.es_hoy)),
      total_hoy: sumarMontos(g.pedidos.filter((d) => d.es_hoy)),
    }))
    .sort((a, b) => a.comensal.localeCompare(b.comensal, 'es'));
}

// "21/10" a partir de "2026-10-21".
function diaMes(fecha) {
  const [, mes, dia] = fecha.split('-');
  return `${dia}/${mes}`;
}

// Mensaje para el comensal bloqueado por deuda.
export function mensajeDeuda(resumen) {
  const fechas = [...new Set(resumen.detalle.map((d) => diaMes(d.fecha)))];
  const dias =
    fechas.length === 1
      ? `pedido del ${fechas[0]}`
      : `pedidos del ${fechas.slice(0, -1).join(', ')} y ${fechas[fechas.length - 1]}`;
  return `Tienes una deuda pendiente de S/ ${resumen.total.toFixed(2)} (${dias}). Para hacer tu pedido debes cancelarla.`;
}

// Nucleo puro: pedidos pendientes que impiden cerrar un dia. Un pedido
// pendiente no bloquea si su comensal tiene una excepcion (`excepcion`
// true): queda como deuda acumulada.
export function pendientesSinExcepcion(pedidos) {
  return pedidos.filter((p) => p.estado !== 'pagado' && !p.excepcion);
}

// Deudas (fecha < hoy, o <= hoy con `incluirHoy`) desde la base; con
// `comensalId` solo las suyas.
export async function deudasPendientes(hoy, comensalId = null, { incluirHoy = false } = {}) {
  const { rows } = await query(
    `SELECT p.id, p.comensal_id, c.nombre AS comensal,
            to_char(p.fecha, 'YYYY-MM-DD') AS fecha,
            p.entrada, p.fondo, p.precio_base, p.estado
     FROM pedidos p
     JOIN comensales c ON c.id = p.comensal_id
     WHERE p.fecha IN (
       SELECT DISTINCT fecha FROM pedidos
       WHERE estado = 'pendiente'
         AND (fecha < $1 OR ($3::boolean AND fecha = $1))
         AND ($2::int IS NULL OR comensal_id = $2)
     )
     ORDER BY p.fecha, p.id`,
    [hoy, comensalId, incluirHoy]
  );
  return calcularDeudas(rows, await deliveryPorFecha(), { hoy, comensalId, incluirHoy });
}

// Nucleo puro: hay una excepcion vigente? Vale la otorgada entre la deuda
// mas antigua (o hoy, si no debe nada) y hoy.
export function permisoVigente(fechasExcepcion, deudas, hoy) {
  const desde = deudas.reduce((min, d) => (d.fecha < min ? d.fecha : min), hoy);
  return fechasExcepcion.some((f) => f >= desde && f <= hoy);
}

// Fechas de las excepciones (hasta `hoy`) por comensal.
export async function fechasExcepciones(hoy, comensalId = null) {
  const { rows } = await query(
    `SELECT comensal_id, to_char(fecha, 'YYYY-MM-DD') AS fecha
     FROM excepciones_deuda
     WHERE fecha <= $1 AND ($2::int IS NULL OR comensal_id = $2)`,
    [hoy, comensalId]
  );
  const porComensal = new Map();
  for (const r of rows) {
    if (!porComensal.has(r.comensal_id)) porComensal.set(r.comensal_id, []);
    porComensal.get(r.comensal_id).push(r.fecha);
  }
  return porComensal;
}

// El comensal puede pedir hoy pese a sus `deudas`?
export async function tieneExcepcion(comensalId, hoy, deudas = []) {
  const fechas = (await fechasExcepciones(hoy, Number(comensalId))).get(Number(comensalId)) || [];
  return permisoVigente(fechas, deudas, hoy);
}
