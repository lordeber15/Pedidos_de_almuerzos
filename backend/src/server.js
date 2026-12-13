import { runMigrations } from './db/migrate.js';
import { seedAdmin } from './db/seedAdmin.js';
import { crearApp } from './app.js';
import { revisarConfiguracion } from './config.js';

const PORT = Number(process.env.PORT || 3000);

async function main() {
  // Con un JWT_SECRET ausente o publico no se arranca: permitiria fabricar
  // tokens de administrador.
  const { errores, avisos } = revisarConfiguracion(process.env);
  for (const aviso of avisos) console.warn(`[config] ${aviso}`);
  if (errores.length) {
    for (const error of errores) console.error(`[config] ${error}`);
    process.exit(1);
  }

  await runMigrations();
  await seedAdmin();

  crearApp().listen(PORT, () => {
    console.log(`[backend] escuchando en el puerto ${PORT}`);
  });
}

// Red de seguridad: registra promesas rechazadas fuera de una peticion
// en vez de que pasen desapercibidas.
process.on('unhandledRejection', (razon) => {
  console.error('[backend] promesa rechazada sin manejar:', razon);
});

main().catch((err) => {
  console.error('[backend] fallo al iniciar:', err);
  process.exit(1);
});
