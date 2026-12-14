import { createHash, timingSafeEqual } from 'node:crypto';

// Pepper (secreto del servidor) para la llave de busqueda del PIN.
// Permite unicidad y busqueda rapida sin guardar el PIN en texto plano.
//
// PIN_PEPPER es independiente de JWT_SECRET: si el pepper cambia, todas las
// llaves guardadas dejan de coincidir y los comensales "desaparecen" (se les
// vuelve a pedir el nombre). Antes el pepper era JWT_SECRET, por eso se
// conserva como respaldo.
function pepper() {
  return process.env.PIN_PEPPER || process.env.JWT_SECRET || 'dev-secret';
}

// Peppers usados antes: PIN_PEPPER_ANTERIOR (separados por coma) y los
// valores por defecto/de ejemplo que pudo tener JWT_SECRET. Las llaves
// creadas con ellos se migran solas al pepper actual al identificarse.
function peppersAnteriores() {
  const lista = [
    ...(process.env.PIN_PEPPER_ANTERIOR || '').split(','),
    process.env.JWT_SECRET,
    'dev-secret',
    'cambia_este_secret_jwt',
    'CAMBIAR_POR_UN_SECRETO_ALEATORIO',
  ]
    .map((p) => (p || '').trim())
    .filter(Boolean);
  return [...new Set(lista)].filter((p) => p !== pepper());
}

const llave = (p, pin) => createHash('sha256').update(`${p}:${pin}`).digest('hex');

export function pinLookup(pin) {
  return llave(pepper(), pin);
}

// Llaves del mismo PIN con los peppers anteriores.
export function pinLookupsAnteriores(pin) {
  return peppersAnteriores().map((p) => llave(p, pin));
}

// Compara dos llaves de busqueda de forma constante en tiempo.
export function igualesLookup(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
