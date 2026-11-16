import pg from 'pg';

const { Pool } = pg;

let pool = null;

export function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      // Sin esto pg espera para siempre si la BD no responde: mejor fallar
      // a los 5 s y que la API devuelva 503.
      connectionTimeoutMillis: 5000,
    });
    // Un cliente inactivo que pierde la conexion emite 'error'; sin este
    // listener Node lo trata como excepcion no capturada y tumba el proceso.
    pool.on('error', (err) => {
      console.error('[db] error en conexion inactiva del pool:', err.message);
    });
  }
  return pool;
}

export async function query(text, params) {
  return getPool().query(text, params);
}
