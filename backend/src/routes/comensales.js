import { crearRouter } from '../router.js';
import bcrypt from 'bcryptjs';
import { query } from '../db/pool.js';
import { pinLookup, pinLookupsAnteriores } from '../logic/pin.js';
import { pedidoConMonto } from '../logic/totales.js';
import { estadoCierre } from '../logic/cierre.js';
import { deliveryDe } from '../logic/precioDelivery.js';
import { deudasPendientes, resumenDeuda, tieneExcepcion } from '../logic/deudas.js';
import { hoy } from './pedidos.js';
import { limitarIntentos, limitadorPin, marcarFallo } from '../logic/intentos.js';
import { comensalDelToken, firmarTokenComensal } from '../auth.js';

export const routerComensales = crearRouter();

const FORMATO_PIN = /^\d{4}$/;

// POST /api/comensales/registro  { nombre, pin }
// Crea el comensal con el PIN hasheado. El PIN es unico e irrepetible:
// la llave de busqueda (pin_lookup) tiene indice unico en la base de datos.
routerComensales.post('/registro', limitarIntentos(limitadorPin), async (req, res) => {
  const { nombre, pin } = req.body || {};
  if (!nombre || !String(nombre).trim()) {
    return res.status(400).json({ error: 'El nombre es obligatorio.' });
  }
  if (!FORMATO_PIN.test(String(pin))) {
    return res.status(400).json({ error: 'El PIN debe tener exactamente 4 digitos.' });
  }

  const hash = await bcrypt.hash(String(pin), 10);
  const lookup = pinLookup(String(pin));
  // El PIN puede existir con una llave de un pepper anterior (aun sin migrar)
  const { rows: previos } = await query(
    'SELECT id FROM comensales WHERE pin_lookup = ANY($1::text[])',
    [pinLookupsAnteriores(String(pin))]
  );
  if (previos.length) {
    marcarFallo(res);
    return res.status(409).json({ error: 'Ese PIN ya esta en uso. Elige otro PIN.' });
  }
  try {
    const { rows } = await query(
      'INSERT INTO comensales (nombre, pin_hash, pin_lookup) VALUES ($1, $2, $3) RETURNING id, nombre',
      [String(nombre).trim(), hash, lookup]
    );
    return res.status(201).json({
      id: rows[0].id,
      nombre: rows[0].nombre,
      token_avisos: firmarTokenComensal(rows[0].id),
    });
  } catch (err) {
    // Unicidad de PIN garantizada por el indice unico sobre pin_lookup
    if (err.code === '23505') {
      // Cuenta como intento fallido: revela que ese PIN existe.
      marcarFallo(res);
      return res.status(409).json({ error: 'Ese PIN ya esta en uso. Elige otro PIN.' });
    }
    throw err;
  }
});

const PIN_NO_REGISTRADO = 'PIN_NO_REGISTRADO';

// POST /api/comensales/identificar  { pin }
// Reidentifica por PIN: devuelve el nombre asociado sin volver a registrarse.
// Limite: MAX_INTENTOS_PIN fallidos por cliente -> bloqueo de 15 minutos.
routerComensales.post('/identificar', limitarIntentos(limitadorPin), async (req, res) => {
  const { pin } = req.body || {};
  if (!FORMATO_PIN.test(String(pin))) {
    return res.status(400).json({ error: 'El PIN debe tener exactamente 4 digitos.' });
  }

  const lookup = pinLookup(String(pin));
  const { rows } = await query(
    'SELECT id, nombre, pin_hash FROM comensales WHERE pin_lookup = $1',
    [lookup]
  );
  let fila = rows[0];
  // Llave creada con un pepper anterior: se verifica y se migra a la actual.
  if (!fila) {
    const { rows: previas } = await query(
      'SELECT id, nombre, pin_hash FROM comensales WHERE pin_lookup = ANY($1::text[]) ORDER BY id',
      [pinLookupsAnteriores(String(pin))]
    );
    for (const previa of previas) {
      if (await bcrypt.compare(String(pin), previa.pin_hash)) {
        await query('UPDATE comensales SET pin_lookup = $1 WHERE id = $2', [lookup, previa.id]);
        fila = previa;
        break;
      }
    }
  }
  // `codigo` confirma que se consultó la base y el PIN no existe: el
  // frontend lo usa para dar la bienvenida y pedir el nombre, sin confundirlo
  // con cualquier otro 404 (por ejemplo una URL de API mal configurada).
  if (!fila) {
    marcarFallo(res);
    return res.status(404).json({ error: 'PIN no registrado.', codigo: PIN_NO_REGISTRADO });
  }
  // Verificacion extra con bcrypt por si hubiera una colision de la llave
  const ok = await bcrypt.compare(String(pin), fila.pin_hash);
  if (!ok) {
    marcarFallo(res);
    return res.status(404).json({ error: 'PIN no registrado.', codigo: PIN_NO_REGISTRADO });
  }

  // Devuelve el pedido del dia si ya existe: cada comensal solo puede pedir
  // un menu por dia, y la pantalla publica debe mostrarlo en vez del form.
  // No incluye precio_base mientras el dia esta abierto: el costo se expone
  // recien cuando el dia cerro (corte horario o cierre manual), porque el
  // delivery se reparte entre el total de pedidos y aun pueden entrar mas
  // comensales.
  return res.json(await datosComensal(fila, firmarTokenComensal(fila.id)));
});

// POST /api/comensales/sesion  { token }
// Retoma la sesion del comensal (token del PIN, valido 8 h) al recargar la
// app, sin volver a pedir el PIN. Devuelve lo mismo que /identificar, con el
// mismo token: la sesion no se alarga.
routerComensales.post('/sesion', async (req, res) => {
  const { token } = req.body || {};
  const id = comensalDelToken(token);
  if (!id) return res.status(401).json({ error: 'Tu sesión expiró. Ingresa tu PIN.' });
  const { rows } = await query('SELECT id, nombre FROM comensales WHERE id = $1', [id]);
  if (!rows[0]) return res.status(401).json({ error: 'Tu sesión expiró. Ingresa tu PIN.' });
  return res.json(await datosComensal(rows[0], String(token)));
});

// Datos del comensal para la pantalla publica: su pedido de hoy y su deuda.
async function datosComensal(fila, token) {
  const fecha = hoy();
  const { rows: pedidoHoy } = await query(
    'SELECT id, entrada, fondo, estado, fecha FROM pedidos WHERE comensal_id = $1 AND fecha = $2',
    [fila.id, fecha]
  );

  let pedido = pedidoHoy[0] || null;
  if (pedido) {
    const cierre = await estadoCierre(pedido.fecha);
    const pedidosDia = cierre.cerrado
      ? (
          await query(
            'SELECT id, precio_base, estado FROM pedidos WHERE fecha = $1',
            [pedido.fecha]
          )
        ).rows
      : [];
    const deliveryTotal = await deliveryDe(fecha);
    pedido = pedidoConMonto(pedido, pedidosDia, deliveryTotal, cierre.cerrado);
  }

  // Deuda de dias anteriores: la pantalla avisa apenas se identifica, sin
  // esperar a que intente pedir. Con excepcion vigente puede pedir igual.
  const deudas = await deudasPendientes(fecha, fila.id);
  const excepcionHoy = await tieneExcepcion(fila.id, fecha, deudas);

  return {
    id: fila.id,
    nombre: fila.nombre,
    pedido_hoy: pedido,
    deuda_pendiente: resumenDeuda(deudas),
    excepcion_hoy: excepcionHoy,
    // Sesion del comensal y vinculo de este dispositivo a sus avisos (cobro).
    token_avisos: token,
  };
}
