import { crearRouter } from '../router.js';
import { query } from '../db/pool.js';
import { requiereAdmin } from '../auth.js';
import { textoListaPedidos } from '../logic/listaPedidos.js';
import { resumir } from '../logic/totales.js';
import {
  agruparPorComensal,
  deudasPendientes,
  fechasExcepciones,
  pendientesSinExcepcion,
  permisoVigente,
  sumarMontos,
} from '../logic/deudas.js';
import { resumirPedidosPorDia, resumirTiemposPago } from '../logic/estadisticas.js';
import { deliveryDe, deliveryPorFecha } from '../logic/precioDelivery.js';
import { MENSAJE_LLEGADA, mensajeCobro, notificarComensales } from '../logic/notificaciones.js';
import { estadoCierre } from '../logic/cierre.js';
import { hoy } from './pedidos.js';

export const routerCobros = crearRouter();

// Pedidos de una fecha para cobros. `excepcion` indica que el comensal tiene
// una excepcion de esa fecha o posterior: su pedido impago no impide cerrar
// el dia y queda como deuda.
async function pedidosDeFecha(fecha) {
  const { rows } = await query(
    `SELECT p.id, p.comensal_id, p.entrada, p.fondo, p.precio_base, p.estado,
            p.con_excepcion, c.nombre AS comensal,
            EXISTS (
              SELECT 1 FROM excepciones_deuda e
              WHERE e.comensal_id = p.comensal_id AND e.fecha >= p.fecha
            ) AS excepcion
     FROM pedidos p
     JOIN comensales c ON c.id = p.comensal_id
     WHERE p.fecha = $1
     ORDER BY p.id`,
    [fecha]
  );
  return rows;
}

// GET /api/cobros/dia  (admin)
// Lista los pedidos del día con el precio de cada uno, el reparto del delivery
// y los totales, más el estado de cierre del día.
// Los montos se muestran desde el primer pedido: el cierre exige que todos
// estén pagados (o con excepción, que los deja como deuda), así que el administrador necesita saber cuánto cobra a cada
// comensal y cuál es el total antes de poder cerrar. El comensal, en cambio,
// nunca ve el precio.
routerCobros.get('/dia', requiereAdmin, async (req, res) => {
  const fecha = hoy();
  const pedidos = await pedidosDeFecha(fecha);

  const { rows: cierres } = await query(
    'SELECT id, total_dia, total_pagado, total_pendiente, cantidad_pedidos, cerrado_en FROM cierres_dia WHERE fecha = $1',
    [fecha]
  );
  const cierre = cierres[0] || null;
  // Cada dia se calcula con el delivery que tenia vigente en su fecha.
  const deliveryDelDia = await deliveryPorFecha();
  const deliveryTotal = deliveryDelDia(fecha);

  // Dias anteriores a hoy que quedaron sin cerrar: conservan sus pedidos en
  // la vista (aunque ya esten pagados) hasta que el administrador los cierre.
  const { rows: fechasPendientes } = await query(
    `SELECT DISTINCT to_char(p.fecha, 'YYYY-MM-DD') AS fecha
     FROM pedidos p
     WHERE p.fecha < $1
       AND NOT EXISTS (SELECT 1 FROM cierres_dia c WHERE c.fecha = p.fecha)
     ORDER BY 1`,
    [fecha]
  );

  const diasPendientes = [];
  for (const fila of fechasPendientes) {
    const pedidosDia = await pedidosDeFecha(fila.fecha);
    const deliveryDia = deliveryDelDia(fila.fecha);
    const resumen = resumir(pedidosDia, deliveryDia);
    diasPendientes.push({
      fecha: fila.fecha,
      pedidos: resumen.pedidos,
      por_comensal: resumen.porComensal,
      delivery_total: deliveryDia,
      totales: resumen.totales,
    });
  }

  const { pedidos: resultado, porComensal, totales } = resumir(pedidos, deliveryTotal);

  // Pedidos cerrados por cierre manual o por la hora de corte: el monto
  // de cada uno ya es definitivo (sirve para avisar que toca pagar).
  const { cerrado: pedidosCerrados } = await estadoCierre(fecha);

  return res.json({
    fecha,
    pedidos_cerrados: pedidosCerrados,
    delivery_total: pedidos.length ? deliveryTotal : 0,
    por_comensal: porComensal,
    cerrado: !!cierre,
    cierre,
    totales,
    pedidos: resultado,
    dias_pendientes: diasPendientes,
  });
});

// GET /api/cobros/lista  (admin)
// Pedidos del día agrupados por comensal en texto, listo para copiar y pegar.
routerCobros.get('/lista', requiereAdmin, async (req, res) => {
  const fecha = hoy();
  const { rows: pedidos } = await query(
    `SELECT c.nombre AS comensal, p.entrada, p.fondo, p.instrucciones
     FROM pedidos p
     JOIN comensales c ON c.id = p.comensal_id
     WHERE p.fecha = $1
     ORDER BY p.id`,
    [fecha]
  );
  return res.json({
    fecha,
    cantidad: pedidos.length,
    texto: textoListaPedidos(pedidos),
    pedidos,
  });
});

// GET /api/cobros/deudas  (admin)
// Deuda actual por comensal: lo pendiente de dias anteriores (cerrados o
// no, es lo que bloquea pedir) mas lo pendiente de hoy (`es_hoy`), con el
// total acumulado y si tiene una excepcion vigente para pedir. El monto de
// hoy es provisional mientras el dia siga abierto: el delivery se reparte
// entre todos los pedidos del dia.
routerCobros.get('/deudas', requiereAdmin, async (req, res) => {
  const fecha = hoy();
  const [deudas, excepciones, cierre] = await Promise.all([
    deudasPendientes(fecha, null, { incluirHoy: true }),
    fechasExcepciones(fecha),
    query('SELECT 1 FROM cierres_dia WHERE fecha = $1', [fecha]),
  ]);
  const comensales = agruparPorComensal(deudas).map((g) => ({
    ...g,
    excepcion_hoy: permisoVigente(excepciones.get(g.comensal_id) || [], g.pedidos, fecha),
  }));
  const anteriores = deudas.filter((d) => !d.es_hoy);
  const deHoy = deudas.filter((d) => d.es_hoy);
  return res.json({
    fecha,
    hoy_cerrado: Boolean(cierre.rows[0]),
    totales: {
      total: sumarMontos(deudas),
      anterior: sumarMontos(anteriores),
      hoy: sumarMontos(deHoy),
      pedidos_anteriores: anteriores.length,
      pedidos_hoy: deHoy.length,
    },
    comensales,
  });
});

// POST /api/cobros/notificar-cobro  (admin)
// Aviso personal "toca pagar" a cada comensal que debe (lo de hoy y lo de
// dias anteriores), con su monto, en los dispositivos ligados a su PIN.
// Devuelve a quienes no se pudo avisar para cobrarles en persona.
routerCobros.post('/notificar-cobro', requiereAdmin, async (req, res) => {
  const fecha = hoy();
  const deudores = agruparPorComensal(
    await deudasPendientes(fecha, null, { incluirHoy: true })
  ).filter((g) => g.total > 0);

  if (!deudores.length) {
    return res.status(409).json({ error: 'Nadie tiene pagos pendientes.' });
  }

  const mensajes = new Map(deudores.map((g) => [g.comensal_id, mensajeCobro(g)]));
  const envio = await notificarComensales(mensajes, 'cobro');

  return res.json({
    deudores: deudores.length,
    avisados: deudores.filter((g) => envio.con_dispositivo.has(g.comensal_id)).length,
    dispositivos: envio.dispositivos,
    entregados: envio.entregados,
    sin_avisos: deudores
      .filter((g) => !envio.con_dispositivo.has(g.comensal_id))
      .map((g) => g.comensal),
    // Tienen dispositivo pero el servicio push no lo aceptó en ninguno.
    fallidos: deudores
      .filter((g) => envio.con_dispositivo.has(g.comensal_id) && !envio.recibieron.has(g.comensal_id))
      .map((g) => g.comensal),
    recibieron: deudores
      .filter((g) => envio.recibieron.has(g.comensal_id))
      .map((g) => g.comensal),
  });
});

// POST /api/cobros/notificar-llegada  (admin)
// Aviso "llego el almuerzo, ven a recogerlo" a quienes pidieron hoy.
routerCobros.post('/notificar-llegada', requiereAdmin, async (req, res) => {
  const { rows } = await query(
    `SELECT DISTINCT p.comensal_id, c.nombre AS comensal
     FROM pedidos p JOIN comensales c ON c.id = p.comensal_id
     WHERE p.fecha = $1`,
    [hoy()]
  );
  if (!rows.length) {
    return res.status(409).json({ error: 'Nadie pidió hoy.' });
  }
  const envio = await notificarComensales(
    new Map(rows.map((r) => [r.comensal_id, MENSAJE_LLEGADA])),
    'llegada'
  );
  return res.json({
    comensales: rows.length,
    dispositivos: envio.dispositivos,
    entregados: envio.entregados,
    sin_aviso: rows.filter((r) => !envio.recibieron.has(r.comensal_id)).map((r) => r.comensal),
  });
});

// GET /api/cobros/estadisticas?dias=30  (admin)
// Quienes pidieron hoy (y quienes suelen pedir pero hoy no) y cuantos
// pedidos entran por dia en el periodo, con el promedio diario.
routerCobros.get('/estadisticas', requiereAdmin, async (req, res) => {
  const fecha = hoy();
  const dias = Math.min(90, Math.max(7, Number.parseInt(req.query.dias, 10) || 30));
  const tz = process.env.TZ || 'America/Lima';

  const [pedidosHoy, porDia, sinPedir, pagos] = await Promise.all([
    query(
      `SELECT p.id, p.comensal_id, c.nombre AS comensal, p.entrada, p.fondo, p.estado,
              to_char(p.creado_en AT TIME ZONE $2, 'HH24:MI') AS hora
       FROM pedidos p
       JOIN comensales c ON c.id = p.comensal_id
       WHERE p.fecha = $1
       ORDER BY p.creado_en, p.id`,
      [fecha, tz]
    ),
    query(
      `SELECT to_char(fecha, 'YYYY-MM-DD') AS fecha, COUNT(*)::int AS cantidad
       FROM pedidos
       WHERE fecha > $1::date - $2::int AND fecha <= $1::date
       GROUP BY fecha
       ORDER BY fecha`,
      [fecha, dias]
    ),
    query(
      `SELECT c.id AS comensal_id, c.nombre AS comensal,
              to_char(MAX(p.fecha), 'YYYY-MM-DD') AS ultimo_pedido,
              COUNT(*)::int AS pedidos_periodo
       FROM pedidos p
       JOIN comensales c ON c.id = p.comensal_id
       WHERE p.fecha > $1::date - $2::int AND p.fecha < $1::date
         AND NOT EXISTS (
           SELECT 1 FROM pedidos h WHERE h.comensal_id = c.id AND h.fecha = $1
         )
       GROUP BY c.id, c.nombre
       ORDER BY COUNT(*) DESC, c.nombre`,
      [fecha, dias]
    ),
    // Tiempo de pago: desde la hora de cierre del dia (o desde el pedido si
    // se hizo despues) hasta que el administrador lo marco pagado. Los
    // pagados sin hora (anteriores a la migracion 008) quedan fuera.
    query(
      `SELECT p.comensal_id, c.nombre AS comensal,
              p.estado = 'pendiente' AS pendiente,
              EXTRACT(EPOCH FROM p.pagado_en - GREATEST(
                p.creado_en,
                COALESCE((p.fecha + (SELECT hora_cierre FROM config_admin WHERE id = 1)) AT TIME ZONE $3, p.creado_en)
              )) / 60 AS minutos,
              (p.pagado_en AT TIME ZONE $3)::date = p.fecha AS mismo_dia
       FROM pedidos p
       JOIN comensales c ON c.id = p.comensal_id
       WHERE p.fecha > $1::date - $2::int AND p.fecha <= $1::date
         AND ((p.estado = 'pagado' AND p.pagado_en IS NOT NULL)
              OR (p.estado = 'pendiente' AND p.fecha < $1::date))`,
      [fecha, dias, tz]
    ),
  ]);

  return res.json({
    fecha,
    dias,
    hoy: {
      cantidad: pedidosHoy.rows.length,
      pedidos: pedidosHoy.rows,
      sin_pedir: sinPedir.rows,
    },
    ...resumirPedidosPorDia(porDia.rows, fecha),
    tiempos_pago: resumirTiemposPago(
      pagos.rows.map((r) => ({ ...r, minutos: r.minutos === null ? null : Number(r.minutos) }))
    ),
  });
});

// POST /api/cobros/excepciones  { comensal_id }  (admin)
// Excepcion: el comensal puede pedir aunque tenga deuda (el pedido se suma
// a lo que debe) hasta que pague todo, y sus pedidos impagos no impiden
// cerrar el dia.
routerCobros.post('/excepciones', requiereAdmin, async (req, res) => {
  const comensalId = Number((req.body || {}).comensal_id);
  if (!Number.isInteger(comensalId) || comensalId <= 0) {
    return res.status(400).json({ error: 'El comensal es obligatorio.' });
  }
  const { rows: comensal } = await query('SELECT nombre FROM comensales WHERE id = $1', [
    comensalId,
  ]);
  if (!comensal[0]) {
    return res.status(404).json({ error: 'Comensal no encontrado.' });
  }
  const fecha = hoy();
  await query(
    `INSERT INTO excepciones_deuda (comensal_id, fecha) VALUES ($1, $2)
     ON CONFLICT (comensal_id, fecha) DO NOTHING`,
    [comensalId, fecha]
  );
  return res.status(201).json({ comensal_id: comensalId, fecha, excepcion_hoy: true });
});

// DELETE /api/cobros/excepciones/:comensal_id  (admin)
// Retira las excepciones del comensal (hasta hoy), salvo que ya haya usado
// una hoy para pedir con deuda.
routerCobros.delete('/excepciones/:comensal_id', requiereAdmin, async (req, res) => {
  const comensalId = Number(req.params.comensal_id);
  const fecha = hoy();
  const { rows: usada } = await query(
    'SELECT 1 FROM pedidos WHERE comensal_id = $1 AND fecha = $2 AND con_excepcion',
    [comensalId, fecha]
  );
  if (usada[0]) {
    return res.status(409).json({
      error: 'El comensal ya pidió hoy usando la excepción; no se puede retirar.',
    });
  }
  await query('DELETE FROM excepciones_deuda WHERE comensal_id = $1 AND fecha <= $2', [
    comensalId,
    fecha,
  ]);
  return res.json({ comensal_id: comensalId, fecha, excepcion_hoy: false });
});

// PATCH /api/cobros/:id/estado  { estado: 'pagado' | 'pendiente' }  (admin)
// En un dia ya cerrado solo se permite cobrar una deuda (pendiente ->
// pagado); el resumen del cierre no cambia.
routerCobros.patch('/:id/estado', requiereAdmin, async (req, res) => {
  const { estado } = req.body || {};
  if (!['pagado', 'pendiente'].includes(estado)) {
    return res.status(400).json({ error: "El estado debe ser 'pagado' o 'pendiente'." });
  }

  const { rows: pedido } = await query(
    "SELECT to_char(fecha, 'YYYY-MM-DD') AS fecha, estado FROM pedidos WHERE id = $1",
    [req.params.id]
  );
  if (!pedido[0]) {
    return res.status(404).json({ error: 'Pedido no encontrado.' });
  }

  const { rows: cerrado } = await query('SELECT 1 FROM cierres_dia WHERE fecha = $1', [
    pedido[0].fecha,
  ]);
  if (cerrado[0] && !(pedido[0].estado === 'pendiente' && estado === 'pagado')) {
    return res.status(409).json({
      error: `El día ${pedido[0].fecha} ya fue cerrado; solo se puede marcar como pagada una deuda pendiente.`,
    });
  }

  const { rows } = await query(
    `UPDATE pedidos
     SET estado = $1, pagado_en = CASE WHEN $1 = 'pagado' THEN now() ELSE NULL END
     WHERE id = $2 RETURNING id, estado`,
    [estado, req.params.id]
  );
  return res.json(rows[0]);
});

// POST /api/cobros/cerrar  { fecha? }  (admin)
// Cierra el dia (por defecto hoy): exige que haya pedidos y que todos
// esten pagados, salvo los de comensales con excepcion, que quedan como
// deuda pendiente. Admite cerrar un dia anterior que quedo pendiente.
routerCobros.post('/cerrar', requiereAdmin, async (req, res) => {
  const { fecha } = req.body || {};
  if (fecha !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(fecha))) {
    return res.status(400).json({ error: 'La fecha debe tener formato YYYY-MM-DD.' });
  }
  const fechaCierre = fecha || hoy();

  const { rows: existente } = await query(
    'SELECT id, total_dia, cerrado_en FROM cierres_dia WHERE fecha = $1',
    [fechaCierre]
  );
  if (existente[0]) {
    return res.status(409).json({ error: 'Este día ya fue cerrado.' });
  }

  const pedidos = await pedidosDeFecha(fechaCierre);
  if (pedidos.length === 0) {
    return res.status(409).json({ error: 'No hay pedidos para cerrar el día.' });
  }

  const deliveryTotal = await deliveryDe(fechaCierre);
  const { totales } = resumir(pedidos, deliveryTotal);

  const bloqueantes = pendientesSinExcepcion(pedidos);
  if (bloqueantes.length > 0) {
    const nombres = [...new Set(bloqueantes.map((p) => p.comensal))].join(', ');
    return res.status(409).json({
      error: `Quedan ${bloqueantes.length} pedido(s) sin pagar (${nombres}). Márcalos como pagados o déjalos como deuda.`,
      pendientes: bloqueantes.length,
    });
  }

  // En la misma sentencia (atomica) se retira el menu publicado ese dia o
  // antes: al cerrar hoy la pantalla publica deja de mostrarlo. Cerrar un
  // dia anterior no toca el menu ya publicado hoy.
  const { rows } = await query(
    `WITH cierre AS (
       INSERT INTO cierres_dia (fecha, total_dia, total_pagado, total_pendiente, cantidad_pedidos)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (fecha) DO NOTHING
       RETURNING id, fecha, total_dia, total_pagado, total_pendiente, cantidad_pedidos, cerrado_en
     ), retiro AS (
       UPDATE menus SET activo = false
       WHERE activo = true
         AND (creado_en AT TIME ZONE $6)::date <= $1::date
         AND EXISTS (SELECT 1 FROM cierre)
     )
     SELECT * FROM cierre`,
    [
      fechaCierre,
      totales.total_dia.toFixed(2),
      totales.total_pagado.toFixed(2),
      totales.total_pendiente.toFixed(2),
      totales.cantidad_pedidos,
      process.env.TZ || 'America/Lima',
    ]
  );
  if (!rows[0]) {
    return res.status(409).json({ error: 'Este día ya fue cerrado.' });
  }

  return res.status(201).json({ cerrado: true, cierre: rows[0] });
});
