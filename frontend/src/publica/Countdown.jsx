import { IconoReloj } from '../ui.jsx';
import {
  AVISO_PRONTO,
  AVISO_URGENTE,
  VENTANA_BARRA,
  anuncioCountdown,
  formatearRestante,
} from './utilidades.js';

/* Tiempo restante para pedir, con barra de la última hora y anuncio
   accesible al cruzar cada umbral. */
export default function Countdown({ restante, horaCierre }) {
  const nivelCountdown =
    restante !== null && restante <= AVISO_URGENTE
      ? 'urgente'
      : restante !== null && restante <= AVISO_PRONTO
        ? 'pronto'
        : '';
  const fraccionBarra =
    restante !== null ? Math.min(1, restante / VENTANA_BARRA) : 0;

  return (
    <div className={`countdown ${nivelCountdown}`}>
      <span className="countdown-texto">
        <IconoReloj /> Tiempo restante para pedir · cierre a {horaCierre}
      </span>
      <span className="countdown-tiempo" aria-hidden="true">
        {formatearRestante(restante)}
      </span>
      <span className="countdown-barra" aria-hidden="true">
        <span style={{ transform: `scaleX(${fraccionBarra})` }} />
      </span>
      <span className="solo-lectura" role="status" aria-live="polite">
        {anuncioCountdown(restante, horaCierre)}
      </span>
    </div>
  );
}
