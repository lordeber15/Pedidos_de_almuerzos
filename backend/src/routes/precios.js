import { crearRouter } from '../router.js';
import { query } from '../db/pool.js';
import { requiereAdmin } from '../auth.js';
import { deliveryVigente, diaSiguiente, guardarDelivery, historialDelivery } from '../logic/precioDelivery.js';
import { hoy } from './pedidos.js';

export const routerPrecios = crearRouter();

const TIPOS = ['entrada_fondo', 'ceviche_fondo', 'solo_entrada', 'solo_ceviche'];

// GET /api/precios  (admin)
routerPrecios.get('/', requiereAdmin, async (req, res) => {
  const { rows } = await query('SELECT tipo, monto FROM precios ORDER BY id');
  return res.json(rows);
});

// PUT /api/precios  { entrada_fondo, ceviche_fondo, solo_entrada, solo_ceviche }  (admin)
routerPrecios.put('/', requiereAdmin, async (req, res) => {
  const cuerpo = req.body || {};
  const actualizaciones = TIPOS.filter((t) => cuerpo[t] !== undefined);
  if (actualizaciones.length === 0) {
    return res.status(400).json({ error: 'No se recibio ningun precio para actualizar.' });
  }
  for (const tipo of actualizaciones) {
    const monto = Number(cuerpo[tipo]);
    if (!Number.isFinite(monto) || monto < 0) {
      return res.status(400).json({ error: `Precio invalido para ${tipo}.` });
    }
  }
  const client = await (await import('../db/pool.js')).getPool().connect();
  try {
    await client.query('BEGIN');
    for (const tipo of actualizaciones) {
      await client.query('UPDATE precios SET monto = $1 WHERE tipo = $2', [
        Number(cuerpo[tipo]).toFixed(2),
        tipo,
      ]);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  const { rows } = await query('SELECT tipo, monto FROM precios ORDER BY id');
  return res.json(rows);
});

// Estado del delivery para el panel: monto vigente hoy, desde cuando rige
// un cambio guardado ahora (manana si hoy ya se cerro) e historial.
async function estadoDelivery() {
  const fecha = hoy();
  const [historial, cierre] = await Promise.all([
    historialDelivery(),
    query('SELECT 1 FROM cierres_dia WHERE fecha = $1', [fecha]),
  ]);
  const hoyCerrado = Boolean(cierre.rows[0]);
  return {
    fecha,
    monto_hoy: deliveryVigente(historial, fecha),
    // Un cambio programado para manana (hoy ya cerrado) tambien se muestra.
    monto_proximo: deliveryVigente(historial, diaSiguiente(fecha)),
    hoy_cerrado: hoyCerrado,
    aplica_desde: hoyCerrado ? diaSiguiente(fecha) : fecha,
    historial: historial.slice(0, 10),
  };
}

// GET /api/precios/delivery  (admin)
routerPrecios.get('/delivery', requiereAdmin, async (req, res) => {
  return res.json(await estadoDelivery());
});

// PUT /api/precios/delivery  { monto }  (admin)
// Rige desde hoy en adelante (desde manana si hoy ya se cerro): los dias
// anteriores conservan el delivery que tenian.
routerPrecios.put('/delivery', requiereAdmin, async (req, res) => {
  const { aplica_desde } = await estadoDelivery();
  try {
    await guardarDelivery((req.body || {}).monto, aplica_desde);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  return res.json(await estadoDelivery());
});
