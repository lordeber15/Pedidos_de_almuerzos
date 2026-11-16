import { runMigrations } from './db/migrate.js';
import { seedAdmin } from './db/seedAdmin.js';
import { crearApp } from './app.js';

const PORT = Number(process.env.PORT || 3000);

async function main() {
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
