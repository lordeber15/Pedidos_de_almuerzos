import { Cargando, IconoAlerta } from '../ui.jsx';
import { fechaCorta } from './utilidades.js';
import BotonPagar from './BotonPagar.jsx';

/* Deuda de días anteriores sin excepción: bloquea el pedido hasta que el
   administrador registre el pago. "Ya pagué" vuelve a verificar. */
export default function AvisoDeuda({ deuda, verificando, onVerificar }) {
  return (
    <>
      <div className="deuda" role="alert">
        <span className="deuda-titulo">
          <IconoAlerta /> Tienes una deuda pendiente
        </span>
        <span className="monto-valor">S/{deuda.total.toFixed(2)}</span>
        <ul className="deuda-lista">
          {deuda.detalle.map((d) => (
            <li key={d.id}>
              <span>
                {fechaCorta(d.fecha)} · {d.entrada}
                {d.fondo ? ` + ${d.fondo}` : ' (solo entrada)'}
              </span>
              <strong>S/{d.monto.toFixed(2)}</strong>
            </li>
          ))}
        </ul>
        <p className="deuda-texto">
          Para hacer tu pedido de hoy debes cancelarla. Después de pagar, avisa al administrador.
        </p>
      </div>
      <BotonPagar monto={deuda.total} detalle="Deuda acumulada" />
      <button className="ancho" onClick={onVerificar} disabled={verificando}>
        {verificando && <Cargando />}
        {verificando ? 'Verificando…' : 'Ya pagué, verificar de nuevo'}
      </button>
    </>
  );
}
