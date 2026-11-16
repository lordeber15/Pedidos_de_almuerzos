import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { restanteInicialMs } from './utilidades.js';

/* Carga el menú vigente, lo resincroniza al volver a la pestaña y lleva el
   countdown hasta la hora de cierre. `setError` es el del componente padre:
   el error de la carga inicial se muestra en el aviso general. */
export function useMenuVigente(setError) {
  const [menu, setMenu] = useState(null);
  const [cargandoMenu, setCargandoMenu] = useState(true);

  useEffect(() => {
    api
      .menuVigente()
      .then(setMenu)
      .catch((e) => setError(e.message))
      .finally(() => setCargandoMenu(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Segundos restantes hasta la hora de cierre (null = sin countdown).
  const [restante, setRestante] = useState(null);

  // Countdown: se recalcula cuando cambia el menú (carga inicial o
  // resincronización) y baja de a un segundo localmente hasta llegar a 0.
  useEffect(() => {
    const ms = restanteInicialMs(menu);
    if (ms === null) {
      setRestante(null);
      return undefined;
    }
    const base = { ms, en: Date.now() };
    const actualizar = () => {
      const restanteMs = base.ms - (Date.now() - base.en);
      setRestante(Math.max(0, Math.floor(restanteMs / 1000)));
    };
    actualizar();
    if (ms <= 0) return undefined; // la hora ya pasó: sin tick
    const id = setInterval(actualizar, 1000);
    return () => clearInterval(id);
  }, [menu]);

  // Al volver la pestaña a estar visible se resincroniza con el servidor
  // (hora actual y estado del corte, por si cambió la hora de cierre).
  useEffect(() => {
    function reanudar() {
      if (document.visibilityState !== 'visible') return;
      api
        .menuVigente()
        .then((m) => {
          // Sin platos = el menú se retiró (día cerrado) o aún no se publica.
          setMenu((actual) => (m?.entradas && actual?.entradas ? { ...actual, ...m } : m));
        })
        .catch(() => {
          // Sin conexión se conserva el último menú y su countdown.
        });
    }
    document.addEventListener('visibilitychange', reanudar);
    return () => document.removeEventListener('visibilitychange', reanudar);
  }, []);

  return { menu, setMenu, cargandoMenu, restante };
}
