import { Cargando } from '../ui.jsx';
import CampoPin from './CampoPin.jsx';

/* Paso 1: el comensal se identifica con su PIN de 4 dígitos. */
export default function PasoPin({ pin, setPin, sacudirPin, onFinSacudida, enviando, onSubmit }) {
  return (
    <form onSubmit={onSubmit}>
      <h2>Identifícate con tu PIN</h2>
      <div className="campo">
        <label className="campo-label campo-label-centro" htmlFor="pin">
          PIN de 4 dígitos
        </label>
        <CampoPin
          id="pin"
          valor={pin}
          onChange={setPin}
          sacudir={sacudirPin}
          onFinSacudida={onFinSacudida}
          autoFocus
          describedBy="pin-ayuda"
        />
        <span className="campo-ayuda campo-ayuda-centro" id="pin-ayuda">
          ¿Nuevo por aquí? Ingresa tu PIN y te pediremos tu nombre.
        </span>
      </div>
      <button type="submit" className="ancho" disabled={pin.length !== 4 || enviando}>
        {enviando && <Cargando />}
        {enviando ? 'Verificando…' : 'Entrar'}
      </button>
    </form>
  );
}
