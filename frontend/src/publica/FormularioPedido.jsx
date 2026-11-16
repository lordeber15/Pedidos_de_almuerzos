import { Cargando, IconoAlerta } from '../ui.jsx';

/* Formulario del pedido del día: entrada, fondo (o solo entradas),
   instrucciones y barra fija de confirmación. El estado vive en el padre. */
export default function FormularioPedido({
  menu,
  nombreComensal,
  entrada,
  setEntrada,
  fondo,
  setFondo,
  soloEntrada,
  setSoloEntrada,
  instrucciones,
  setInstrucciones,
  errorPedido,
  enviando,
  onSubmit,
}) {
  // Pasos del pedido: el "actual" es el primero sin completar.
  const pasoEntrada = Boolean(entrada);
  const pasoFondo = soloEntrada || Boolean(fondo);
  const pasos = [
    ['Entrada', pasoEntrada],
    ['Fondo', pasoFondo],
    ['Confirmar', false],
  ];
  const indiceActual = pasos.findIndex(([, hecho]) => !hecho);
  const resumenEleccion = [entrada, soloEntrada ? 'solo entrada' : fondo]
    .filter(Boolean)
    .join(' + ');

  return (
    <form onSubmit={onSubmit}>
      <ol className="pasos" aria-label="Pasos del pedido">
        {pasos.map(([etiqueta, hecho], i) => (
          <li
            key={etiqueta}
            className={`paso ${hecho ? 'hecho' : ''} ${i === indiceActual ? 'actual' : ''}`}
            aria-current={i === indiceActual ? 'step' : undefined}
          >
            <span className="paso-num" aria-hidden="true">
              {hecho ? '✓' : i + 1}
            </span>
            <span>{etiqueta}</span>
            {hecho && <span className="solo-lectura"> (listo)</span>}
          </li>
        ))}
      </ol>

      <fieldset className="grupo-platos">
        <legend>Elige tu entrada</legend>
        <div className="lista radio">
          {menu.entradas.map((op, i) => (
            <label key={op} className="opcion" style={{ '--i': i }}>
              <input
                type="radio"
                name="entrada"
                checked={entrada === op}
                onChange={() => setEntrada(op)}
              />
              {op}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="opcion sola">
        <input
          type="checkbox"
          checked={soloEntrada}
          onChange={(e) => {
            setSoloEntrada(e.target.checked);
            if (e.target.checked) setFondo('');
          }}
        />
        Solo entradas (sin fondo)
      </label>

      {/* El bloque de fondos se pliega con animación en vez de
          desaparecer; plegado queda inerte para teclado y lectores. */}
      <div
        className={`plegable ${soloEntrada ? 'cerrado' : ''}`}
        {...(soloEntrada ? { inert: '', 'aria-hidden': true } : {})}
      >
        <div>
          <fieldset className="grupo-platos">
            <legend>Elige tu fondo</legend>
            <div className="lista radio">
              {menu.fondos.map((op, i) => (
                <label key={op} className="opcion" style={{ '--i': i }}>
                  <input
                    type="radio"
                    name="fondo"
                    checked={fondo === op}
                    onChange={() => setFondo(op)}
                  />
                  {op}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>

      <div className="campo">
        <label className="campo-label" htmlFor="instrucciones">
          Instrucciones adicionales (opcional)
        </label>
        <textarea
          id="instrucciones"
          className="texto-normal"
          rows={2}
          maxLength={300}
          placeholder="Ej. sin cebolla, poco picante…"
          value={instrucciones}
          onChange={(e) => setInstrucciones(e.target.value)}
          aria-describedby="instrucciones-ayuda"
        />
        <span className="campo-ayuda" id="instrucciones-ayuda">
          Se verá junto a tu pedido en la lista del día.
        </span>
      </div>

      <div className="cta-fija">
        {errorPedido && (
          <div className="aviso" role="alert">
            <IconoAlerta /> {errorPedido}
          </div>
        )}
        {/* Recordatorio de a nombre de quién se confirma el pedido. */}
        <p className="cta-comensal">
          Pedido a nombre de <strong>{nombreComensal}</strong>
        </p>
        <p className="cta-resumen" aria-live="polite">
          {resumenEleccion ? (
            <>Tu elección: <strong>{resumenEleccion}</strong></>
          ) : (
            'Elige tu entrada para empezar'
          )}
        </p>
        <button
          type="submit"
          className="ancho"
          disabled={!entrada || (!soloEntrada && !fondo) || enviando}
        >
          {enviando && <Cargando />}
          {enviando ? 'Enviando…' : 'Confirmar pedido'}
        </button>
      </div>
    </form>
  );
}
