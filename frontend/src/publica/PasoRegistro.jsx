import { Cargando } from '../ui.jsx';
import CampoPin from './CampoPin.jsx';

/* Paso de registro: PIN aún no registrado, se pide el nombre. */
export default function PasoRegistro({
  nombre,
  setNombre,
  pin,
  setPin,
  sacudirPin,
  onFinSacudida,
  enviando,
  onSubmit,
  onVolver,
}) {
  return (
    <form onSubmit={onSubmit}>
      <h2>Regístrate</h2>
      <div className="campo">
        <label className="campo-label" htmlFor="nombre">Tu nombre</label>
        <input
          id="nombre"
          type="text"
          autoComplete="name"
          placeholder="Ej. María"
          autoFocus
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
      </div>
      <div className="campo">
        <label className="campo-label campo-label-centro" htmlFor="pin-registro">
          PIN de 4 dígitos
        </label>
        <CampoPin
          id="pin-registro"
          valor={pin}
          onChange={setPin}
          sacudir={sacudirPin}
          onFinSacudida={onFinSacudida}
          describedBy="pin-registro-ayuda"
        />
        <span className="campo-ayuda campo-ayuda-centro" id="pin-registro-ayuda">
          Lo usarás para identificarte la próxima vez. Debe ser único.
        </span>
      </div>
      <button
        type="submit"
        className="ancho"
        disabled={!nombre.trim() || pin.length !== 4 || enviando}
      >
        {enviando && <Cargando />}
        Registrarme
      </button>
      <button type="button" className="secundario ancho espacio-arriba" onClick={onVolver}>
        Volver
      </button>
    </form>
  );
}
