/* Utilidades de fecha y del countdown de la pantalla pública. */

/* Convierte una fecha YYYY-MM-DD (del endpoint, ya en la zona horaria del
   servidor) a texto largo en español sin correr el riesgo de desfases de
   zona horaria: se arma con componentes locales. */
export function fechaLarga(iso) {
  if (!iso) return '';
  const [anio, mes, dia] = iso.split('-').map(Number);
  if (!anio || !mes || !dia) return '';
  const texto = new Date(anio, mes - 1, dia).toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/* "Martes 21/10" para el detalle de una deuda. */
export function fechaCorta(iso) {
  const [anio, mes, dia] = iso.split('-').map(Number);
  const nombre = new Date(anio, mes - 1, dia).toLocaleDateString('es-PE', { weekday: 'long' });
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}`;
}

export const MENSAJE_SIN_PUBLICAR =
  'Aún no se actualizó el menú. Espera un poco y regresa en un momento para hacer tu pedido.';

/* Tiempo restante (segundos) hasta la hora de cierre, derivado del `ahora`
   del servidor: compara el cierre (fecha del servidor + HH:MM) contra el
   instante `ahora` del servidor, y luego decrece con el transcurso local
   (Date.now() - recepción), de modo que un reloj de dispositivo mal
   sincronizado no afecta el countdown. Devuelve null si no hay hora. */
export function restanteInicialMs(menu) {
  if (!menu || !menu.hora_cierre || !menu.fecha || !menu.ahora) return null;
  const cierre = new Date(`${menu.fecha}T${menu.hora_cierre}:00`);
  const ahoraServidor = new Date(menu.ahora);
  if (Number.isNaN(cierre.getTime()) || Number.isNaN(ahoraServidor.getTime())) {
    return null;
  }
  return cierre.getTime() - ahoraServidor.getTime();
}

/* 01:23:45 (o 00:05:09 cuando queda menos de una hora). */
export function formatearRestante(segundos) {
  const s = Math.max(0, segundos);
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

// Umbrales del countdown (segundos): cambian el color y lo que se anuncia
// al lector de pantalla. La barra representa la última hora antes del cierre.
export const AVISO_PRONTO = 15 * 60;
export const AVISO_URGENTE = 5 * 60;
export const VENTANA_BARRA = 60 * 60;

/* Texto para lectores de pantalla: solo cambia al cruzar un umbral, así no
   se anuncia cada segundo. */
export function anuncioCountdown(restante, hora) {
  if (restante <= 60) return 'Queda menos de 1 minuto para pedir.';
  if (restante <= AVISO_URGENTE) return 'Quedan menos de 5 minutos para pedir.';
  if (restante <= AVISO_PRONTO) return 'Quedan menos de 15 minutos para pedir.';
  return `Los pedidos se aceptan hasta las ${hora}.`;
}
