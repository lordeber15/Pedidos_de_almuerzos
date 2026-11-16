import { Router } from 'express';

// Express 4 no captura los errores de handlers `async`: una promesa rechazada
// (p. ej. la base de datos caida) deja la peticion colgada sin respuesta.
// Este envoltorio pasa esos errores a `next(err)` para que lleguen al
// manejador de errores de server.js.
export function capturar(handler) {
  if (typeof handler !== 'function' || handler.length === 4) return handler;
  return function envuelto(req, res, next) {
    try {
      const resultado = handler(req, res, next);
      if (resultado && typeof resultado.catch === 'function') {
        resultado.catch(next);
      }
    } catch (err) {
      next(err);
    }
  };
}

const METODOS = ['get', 'post', 'put', 'patch', 'delete', 'all', 'use'];

// Router de Express cuyos handlers (incluidos los middlewares por ruta)
// envian automaticamente sus errores async a next(err).
export function crearRouter(opciones) {
  const router = Router(opciones);
  for (const metodo of METODOS) {
    const original = router[metodo].bind(router);
    router[metodo] = (...args) => original(...args.map((a) => (Array.isArray(a) ? a.map(capturar) : capturar(a))));
  }
  return router;
}
