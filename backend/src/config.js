// Validacion de la configuracion al arrancar el servidor.

// Valores que nunca deben usarse como JWT_SECRET: el de desarrollo y los
// que estan (o estuvieron) en .env.example, que es publico en el repo.
const SECRETOS_PUBLICOS = new Set([
  'dev-secret',
  'cambia_este_secret_jwt',
  'CAMBIAR_POR_UN_SECRETO_ALEATORIO',
]);

export const LARGO_MINIMO_SECRETO = 32;

// Nucleo puro: { errores: [...], avisos: [...] } segun el entorno.
export function revisarConfiguracion(env) {
  const errores = [];
  const avisos = [];
  const secreto = env.JWT_SECRET || '';

  if (!secreto) {
    errores.push('Falta JWT_SECRET en el .env.');
  } else if (SECRETOS_PUBLICOS.has(secreto)) {
    errores.push(
      'JWT_SECRET es un valor de ejemplo publico: cualquiera podria entrar como administrador. ' +
        'Genera uno con: openssl rand -hex 32'
    );
  } else if (secreto.length < LARGO_MINIMO_SECRETO) {
    avisos.push(
      `JWT_SECRET tiene ${secreto.length} caracteres; se recomiendan ${LARGO_MINIMO_SECRETO} o mas (openssl rand -hex 32).`
    );
  }

  if (!env.DATABASE_URL) {
    errores.push('Falta DATABASE_URL.');
  }
  return { errores, avisos };
}
