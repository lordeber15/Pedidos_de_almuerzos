// Precio del delivery por dia, configurable por el administrador.
// Se guarda un historial (delivery_historial): cada cambio rige desde su
// fecha en adelante, asi los dias anteriores conservan el delivery que
// tenian. Un dia ya cerrado tampoco cambia: si hoy ya se cerro, el nuevo
// precio rige desde manana.

import { query } from '../db/pool.js';

export const DELIVERY_POR_DEFECTO = 7;

// "YYYY-MM-DD" del dia siguiente, sin depender de la zona horaria.
export function diaSiguiente(fecha) {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

// Nucleo puro: monto vigente en `fecha` segun el historial
// [{ vigente_desde: 'YYYY-MM-DD', monto }] (en cualquier orden).
export function deliveryVigente(historial, fecha) {
  let elegido = null;
  for (const h of historial) {
    if (h.vigente_desde <= fecha && (!elegido || h.vigente_desde > elegido.vigente_desde)) {
      elegido = h;
    }
  }
  return elegido ? Number(elegido.monto) : DELIVERY_POR_DEFECTO;
}

// Historial completo, del cambio mas reciente al mas antiguo.
export async function historialDelivery() {
  const { rows } = await query(
    `SELECT to_char(vigente_desde, 'YYYY-MM-DD') AS vigente_desde, monto
     FROM delivery_historial
     ORDER BY vigente_desde DESC`
  );
  return rows.map((r) => ({ vigente_desde: r.vigente_desde, monto: Number(r.monto) }));
}

// Delivery de una fecha.
export async function deliveryDe(fecha) {
  return deliveryVigente(await historialDelivery(), fecha);
}

// Funcion fecha -> delivery para calcular varios dias con una sola consulta.
export async function deliveryPorFecha() {
  const historial = await historialDelivery();
  return (fecha) => deliveryVigente(historial, fecha);
}

// Guarda el nuevo precio desde `desde` en adelante (lo reemplaza si ese dia
// ya tenia un cambio). Lanza si el monto no es valido.
export async function guardarDelivery(valor, desde) {
  const monto = Number(valor);
  if (valor === '' || valor === null || !Number.isFinite(monto) || monto < 0 || monto > 1000) {
    throw new Error('El delivery debe ser un monto entre 0 y 1000 soles.');
  }
  await query(
    `INSERT INTO delivery_historial (vigente_desde, monto) VALUES ($1, $2)
     ON CONFLICT (vigente_desde) DO UPDATE SET monto = EXCLUDED.monto, creado_en = now()`,
    [desde, monto.toFixed(2)]
  );
  return { vigente_desde: desde, monto: Math.round(monto * 100) / 100 };
}
