import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Cargando, IconoCheck, IconoCloche } from '../ui.jsx';

const soportado = () =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

// En iPhone los avisos solo funcionan con la app instalada en el inicio.
const esIosSinInstalar = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) &&
  !window.matchMedia('(display-mode: standalone)').matches &&
  !navigator.standalone;

// La clave VAPID llega en base64url; PushManager la pide en bytes.
function claveABytes(base64) {
  const relleno = '='.repeat((4 - (base64.length % 4)) % 4);
  const crudo = atob((base64 + relleno).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(crudo, (c) => c.charCodeAt(0));
}

/* "Avisarme cuando salga el menú": suscribe este dispositivo a las
   notificaciones push. Un toque más las desactiva. Con `tokenAvisos` (lo
   entrega el backend al verificar el PIN) el dispositivo queda ligado al
   comensal, para avisarle personalmente cuando toca pagar. */
export default function BotonAvisos({ tokenAvisos = null }) {
  // 'cargando' | 'no-soportado' | 'instalar' | 'bloqueado' | 'inactivo' | 'activo'
  const [estado, setEstado] = useState('cargando');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (esIosSinInstalar()) return setEstado('instalar');
    if (!soportado()) return setEstado('no-soportado');
    if (Notification.permission === 'denied') return setEstado('bloqueado');
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((s) => setEstado(s ? 'activo' : 'inactivo'))
      .catch(() => setEstado('inactivo'));
    return undefined;
  }, []);

  // Comensal identificado en un dispositivo ya suscrito: se liga a él.
  // Si el servidor ya no tiene la suscripción, se vuelve a registrar.
  // Si la suscripción se hizo con otra clave VAPID (el servidor la cambió),
  // los avisos ya no llegan: se rehace con la clave actual.
  useEffect(() => {
    if (estado !== 'activo') return;
    (async () => {
      const reg = await navigator.serviceWorker.ready;
      let s = await reg.pushManager.getSubscription();
      if (!s) return;
      const { clave } = await api.claveNotificaciones();
      const actual = claveABytes(clave);
      const usada = s.options?.applicationServerKey
        ? new Uint8Array(s.options.applicationServerKey)
        : null;
      const distinta = usada && (usada.length !== actual.length || usada.some((b, i) => b !== actual[i]));
      if (distinta) {
        await s.unsubscribe();
        s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: actual });
        await api.suscribirNotificaciones(s.toJSON(), tokenAvisos);
        return;
      }
      if (!tokenAvisos) return;
      try {
        await api.vincularNotificaciones(s.endpoint, tokenAvisos);
      } catch (err) {
        if (err.status === 404) await api.suscribirNotificaciones(s.toJSON(), tokenAvisos);
      }
    })().catch(() => {});
  }, [estado, tokenAvisos]);

  async function activar() {
    setOcupado(true);
    setError(null);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== 'granted') {
        setEstado(permiso === 'denied' ? 'bloqueado' : 'inactivo');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const { clave } = await api.claveNotificaciones();
      const suscripcion =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: claveABytes(clave),
        }));
      await api.suscribirNotificaciones(suscripcion.toJSON(), tokenAvisos);
      setEstado('activo');
    } catch {
      setError('No se pudieron activar los avisos. Intenta de nuevo.');
    } finally {
      setOcupado(false);
    }
  }

  async function desactivar() {
    setOcupado(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const suscripcion = await reg.pushManager.getSubscription();
      if (suscripcion) {
        await api.desuscribirNotificaciones(suscripcion.endpoint).catch(() => {});
        await suscripcion.unsubscribe();
      }
      setEstado('inactivo');
    } catch {
      setError('No se pudieron desactivar los avisos.');
    } finally {
      setOcupado(false);
    }
  }

  if (estado === 'cargando' || estado === 'no-soportado') return null;

  if (estado === 'instalar') {
    return (
      <p className="avisos-nota">
        Para recibir un aviso cuando salga el menú, instala la app: Compartir →
        «Agregar a inicio».
      </p>
    );
  }

  if (estado === 'bloqueado') {
    return (
      <p className="avisos-nota">
        Los avisos están bloqueados. Actívalos en los ajustes del navegador
        para saber cuándo sale el menú.
      </p>
    );
  }

  return (
    <div className="avisos">
      <button
        type="button"
        className={`avisos-boton ${estado === 'activo' ? 'activo' : ''}`}
        onClick={estado === 'activo' ? desactivar : activar}
        disabled={ocupado}
        aria-pressed={estado === 'activo'}
      >
        {ocupado ? <Cargando /> : estado === 'activo' ? <IconoCheck tam={16} /> : <IconoCloche tam={16} />}
        {estado === 'activo' ? 'Te avisaremos cuando salga el menú' : 'Avisarme cuando salga el menú'}
      </button>
      {error && <p className="avisos-nota" role="alert">{error}</p>}
    </div>
  );
}
