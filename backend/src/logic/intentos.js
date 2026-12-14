// Limite de intentos fallidos (PIN o login de administrador).
//
// Regla: tras MAX_INTENTOS fallos desde un mismo cliente, se bloquea durante
// BLOQUEO_MS. Al terminar el bloqueo se desbloquea solo y vuelve a tener
// MAX_INTENTOS intentos. Los fallos sueltos tambien caducan a los BLOQUEO_MS.
//
// Se cuenta por cliente (IP) y no por PIN: un ataque de fuerza bruta prueba
// PINs distintos, asi que contar por PIN no lo frenaria.
//
// Cada intento se RESERVA antes de procesarse (cuenta como fallo de entrada)
// y se devuelve si al final no fue un fallo. Asi, muchas peticiones
// simultaneas no pueden colarse antes de que se registre el primer fallo.
// El estado vive en memoria: se reinicia si el backend se reinicia.

export const MAX_INTENTOS = 5;
export const BLOQUEO_MS = 15 * 60 * 1000;

export function crearLimitador({ max = MAX_INTENTOS, bloqueoMs = BLOQUEO_MS, ahora = Date.now } = {}) {
  // clave -> { usados (fallos + en curso), desde, bloqueadoHasta }
  const registros = new Map();

  function vigente(clave) {
    const r = registros.get(clave);
    if (!r) return null;
    const t = ahora();
    if (r.bloqueadoHasta && t >= r.bloqueadoHasta) {
      registros.delete(clave); // bloqueo cumplido: nuevos intentos
      return null;
    }
    if (!r.bloqueadoHasta && t - r.desde >= bloqueoMs) {
      registros.delete(clave); // fallos viejos caducados
      return null;
    }
    return r;
  }

  return {
    // Milisegundos de bloqueo restantes (0 si no esta bloqueado).
    bloqueoRestante(clave) {
      const r = vigente(clave);
      return r && r.bloqueadoHasta ? r.bloqueadoHasta - ahora() : 0;
    },

    // Reserva un intento. false si no quedan (bloqueado o todos en curso).
    reservar(clave) {
      const r = vigente(clave) || { usados: 0, desde: ahora(), bloqueadoHasta: 0 };
      if (r.bloqueadoHasta || r.usados >= max) return false;
      r.usados += 1;
      registros.set(clave, r);
      return true;
    },

    // Confirma que el intento reservado fue un fallo. Al llegar al maximo
    // empieza el bloqueo (una sola vez: fallos tardios no lo alargan).
    confirmarFallo(clave) {
      const r = vigente(clave);
      if (r && r.usados >= max && !r.bloqueadoHasta) {
        r.bloqueadoHasta = ahora() + bloqueoMs;
      }
    },

    // Devuelve un intento reservado que no fue fallo (PIN correcto, error
    // del servidor, formato invalido...).
    liberar(clave) {
      const r = vigente(clave);
      if (!r || r.bloqueadoHasta) return;
      r.usados = Math.max(0, r.usados - 1);
      if (r.usados === 0) registros.delete(clave);
    },

    // Limpia registros caducados (evita crecer sin limite).
    limpiar() {
      for (const clave of [...registros.keys()]) vigente(clave);
    },
  };
}

export function mensajeBloqueo(ms) {
  const minutos = Math.max(1, Math.ceil(ms / 60000));
  return `Demasiados intentos fallidos. Intenta de nuevo en ${minutos} minuto${minutos === 1 ? '' : 's'}.`;
}

// Marca la peticion actual como intento fallido (lo llama el handler).
export function marcarFallo(res) {
  res.locals.intentoFallido = true;
}

// Middleware: reserva un intento antes del handler y, al terminar la
// respuesta, lo confirma como fallo (si el handler llamo a marcarFallo) o
// lo devuelve. Responde 429 si el cliente esta bloqueado.
export function limitarIntentos(limitador) {
  return (req, res, next) => {
    const clave = req.ip;
    if (!limitador.reservar(clave)) {
      const restante = limitador.bloqueoRestante(clave) || BLOQUEO_MS;
      res.set('Retry-After', String(Math.ceil(restante / 1000)));
      return res.status(429).json({ error: mensajeBloqueo(restante), codigo: 'DEMASIADOS_INTENTOS' });
    }
    let resuelto = false;
    const resolver = () => {
      if (resuelto) return;
      resuelto = true;
      if (res.locals.intentoFallido) limitador.confirmarFallo(clave);
      else limitador.liberar(clave);
    };
    res.on('finish', resolver);
    res.on('close', resolver);
    return next();
  };
}

// Limitadores compartidos por la app.
// PIN: mas holgado, porque toda una oficina suele salir por la misma IP
// publica y un PIN "no registrado" tambien es el primer paso normal de un
// comensal nuevo. 20 intentos / 15 min siguen frenando la fuerza bruta.
export const MAX_INTENTOS_PIN = 20;
export const limitadorPin = crearLimitador({ max: MAX_INTENTOS_PIN });
export const limitadorAdmin = crearLimitador();

setInterval(() => {
  limitadorPin.limpiar();
  limitadorAdmin.limpiar();
}, 60 * 1000).unref();
