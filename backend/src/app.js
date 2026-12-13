import express from 'express';
import cors from 'cors';
import { callbackCors } from './cors.js';
import { routerComensales } from './routes/comensales.js';
import { routerMenu } from './routes/menu.js';
import { routerPrecios } from './routes/precios.js';
import { routerPedidos } from './routes/pedidos.js';
import { routerCobros } from './routes/cobros.js';
import { routerAdmin } from './routes/admin.js';
import { routerPago } from './routes/pago.js';
import { routerNotificaciones } from './routes/notificaciones.js';

// Codigos de error que indican que la base de datos no esta disponible
// (conexion rechazada/cortada, DNS, timeout, Postgres reiniciando).
const ERRORES_SIN_BD = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', '57P01', '57P03',
]);
// Timeout de conexion del pool de pg (no trae `code`)
const esTimeoutPool = (err) => /timeout exceeded when trying to connect/i.test(err?.message || '');

// Construye la app de Express sin arrancarla (permite probarla sin puerto).
export function crearApp() {
  const app = express();

  // Detras del proxy HTTPS (Caddy, Nginx, Cloudflare...) todas las
  // peticiones llegan desde la IP del proxy. Confiar en los proxies de red
  // privada hace que req.ip sea la IP real del usuario (X-Forwarded-For):
  // sin esto, el limite de intentos de PIN bloquearia a toda la oficina.
  // TRUST_PROXY permite ajustarlo (ver .env.example).
  app.set('trust proxy', process.env.TRUST_PROXY || 'loopback, linklocal, uniquelocal');

  // CORS: el frontend corre en otro puerto, asi que el navegador hace
  // peticiones cross-origin. Origenes permitidos via CORS_ORIGINS (.env).
  app.use(cors({ origin: callbackCors }));

  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  app.use('/api/comensales', routerComensales);
  app.use('/api/menu', routerMenu);
  app.use('/api/precios', routerPrecios);
  app.use('/api/pedidos', routerPedidos);
  app.use('/api/cobros', routerCobros);
  app.use('/api/admin', routerAdmin);
  app.use('/api/pago', routerPago);
  app.use('/api/notificaciones', routerNotificaciones);

  // Ruta inexistente: JSON en vez del HTML por defecto de Express
  app.use((req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada.' });
  });

  // Manejador de errores: nunca filtra stack trace al cliente.
  // Los handlers async llegan aqui gracias a crearRouter (src/router.js).
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    // Errores del parser de JSON: son culpa del cliente, no del servidor
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido.' });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'La petición es demasiado grande.' });
    }

    console.error(`[backend] ${req.method} ${req.originalUrl}:`, err);

    // Base de datos inaccesible: mensaje claro en vez de un 500 generico
    const codigos = [err.code, ...(err.errors || []).map((e) => e.code)];
    if (codigos.some((c) => ERRORES_SIN_BD.has(c)) || esTimeoutPool(err)) {
      return res
        .status(503)
        .json({ error: 'Servicio no disponible momentáneamente. Intenta en unos segundos.' });
    }
    return res.status(500).json({ error: 'Error interno del servidor.' });
  });

  return app;
}
