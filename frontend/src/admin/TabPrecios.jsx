import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Aviso, Cargando, Esqueleto, useToast } from '../ui.jsx';

const ETIQUETAS_PRECIO = {
  entrada_fondo: 'Entrada con fondo',
  ceviche_fondo: 'Ceviche con fondo',
  solo_entrada: 'Solo entrada',
  solo_ceviche: 'Solo ceviche',
};

const preciosAObjeto = (filas) =>
  Object.fromEntries(filas.map((f) => [f.tipo, Number(f.monto)]));

function PreciosGenerales() {
  const notificar = useToast();
  const [precios, setPrecios] = useState(null);
  // Últimos precios guardados, para detectar cambios sin guardar.
  const [guardados, setGuardados] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    // El endpoint devuelve [{ tipo, monto }, ...]; lo pasamos a objeto
    // para poder acceder precios[tipo] al renderizar.
    api
      .obtenerPrecios()
      .then((filas) => {
        const obj = preciosAObjeto(filas);
        setPrecios(obj);
        setGuardados(obj);
      })
      .catch((e) => setMensaje({ tipo: 'error', texto: e.message }));
  }, []);

  async function guardar(e) {
    e.preventDefault();
    setMensaje(null);
    setEnviando(true);
    try {
      const obj = preciosAObjeto(await api.guardarPrecios(precios));
      setPrecios(obj);
      setGuardados(obj);
      notificar('Precios guardados.');
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setEnviando(false);
    }
  }

  if (!precios) {
    return (
      <section className="tarjeta">
        <Aviso mensaje={mensaje} />
        {!mensaje && <Esqueleto lineas={4} etiqueta="Cargando precios" />}
      </section>
    );
  }

  const conCambios = Object.keys(ETIQUETAS_PRECIO).some(
    (tipo) => String(precios[tipo] ?? '') !== String(guardados?.[tipo] ?? '')
  );

  return (
    <section className="tarjeta">
      <h2>Precios generales (S/)</h2>
      <p className="nota">
        Estos precios se aplican a los pedidos que se registren a partir de
        ahora.
      </p>
      <form onSubmit={guardar}>
        <div className="grid-precios">
          {Object.entries(ETIQUETAS_PRECIO).map(([tipo, etiqueta]) => {
            const cambiado = String(precios[tipo] ?? '') !== String(guardados?.[tipo] ?? '');
            return (
              <label key={tipo} className={`campo-precio ${cambiado ? 'cambiado' : ''}`}>
                <span>{etiqueta}</span>
                <div className="input-moneda">
                  <span className="prefijo" aria-hidden="true">S/</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    aria-label={`${etiqueta} en soles`}
                    value={precios[tipo] ?? ''}
                    onChange={(e) =>
                      setPrecios({
                        ...precios,
                        [tipo]: e.target.value,
                      })
                    }
                  />
                </div>
              </label>
            );
          })}
        </div>
        <Aviso mensaje={mensaje} />
        <div className="fila-acciones">
          <button type="submit" disabled={!conCambios || enviando}>
            {enviando && <Cargando />}
            Guardar precios
          </button>
          {conCambios && (
            <span className="cambios-pendientes" role="status">
              Cambios sin guardar
            </span>
          )}
        </div>
      </form>
    </section>
  );
}

// "27/11/2026" a partir de "2026-11-27".
const fechaCorta = (f) => f.split('-').reverse().join('/');

// Precio total del delivery del día (se reparte entre todos los pedidos).
// Un cambio rige desde hoy (o desde mañana si hoy ya se cerró); los días
// anteriores conservan el delivery que tenían.
function PrecioDelivery() {
  const notificar = useToast();
  const [estado, setEstado] = useState(null);
  const [monto, setMonto] = useState('');
  const [mensaje, setMensaje] = useState(null);
  const [enviando, setEnviando] = useState(false);

  function aplicar(datos) {
    setEstado(datos);
    setMonto(String(datos.monto_proximo));
  }

  useEffect(() => {
    api
      .obtenerDelivery()
      .then(aplicar)
      .catch((e) => setMensaje({ tipo: 'error', texto: e.message }));
  }, []);

  async function guardar(e) {
    e.preventDefault();
    setMensaje(null);
    setEnviando(true);
    try {
      const datos = await api.guardarDelivery(monto);
      aplicar(datos);
      notificar(
        datos.hoy_cerrado
          ? `Delivery de S/${Number(monto).toFixed(2)} desde mañana.`
          : `Delivery de S/${Number(monto).toFixed(2)} desde hoy.`
      );
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setEnviando(false);
    }
  }

  if (!estado) {
    return (
      <section className="tarjeta">
        <Aviso mensaje={mensaje} />
        {!mensaje && <Esqueleto lineas={3} etiqueta="Cargando delivery" />}
      </section>
    );
  }

  const conCambios = monto !== '' && Number(monto) !== estado.monto_proximo;
  const historial = estado.historial.filter((h) => h.vigente_desde > '2000-01-01');

  return (
    <section className="tarjeta">
      <h2>Delivery (S/)</h2>
      <p className="nota">
        Monto total del delivery de cada día; se reparte entre todos los
        pedidos de ese día. Un cambio rige{' '}
        {estado.hoy_cerrado ? 'desde mañana, porque hoy ya se cerró' : 'desde hoy'}; los
        días anteriores conservan el delivery que tenían.
      </p>
      <form onSubmit={guardar}>
        <div className="grid-precios">
          <label className={`campo-precio ${conCambios ? 'cambiado' : ''}`}>
            <span>
              Delivery total del día
              {estado.monto_hoy !== estado.monto_proximo &&
                ` (hoy S/${estado.monto_hoy.toFixed(2)})`}
            </span>
            <div className="input-moneda">
              <span className="prefijo" aria-hidden="true">S/</span>
              <input
                type="number"
                step="0.10"
                min="0"
                inputMode="decimal"
                aria-label="Delivery total del día en soles"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
              />
            </div>
          </label>
        </div>
        <Aviso mensaje={mensaje} />
        <div className="fila-acciones">
          <button type="submit" disabled={!conCambios || enviando}>
            {enviando && <Cargando />}
            Guardar delivery
          </button>
          {conCambios && (
            <span className="cambios-pendientes" role="status">
              Rige desde {estado.hoy_cerrado ? 'mañana' : 'hoy'}
            </span>
          )}
        </div>
      </form>
      {historial.length > 0 && (
        <details className="grafico-tabla">
          <summary>Historial de cambios</summary>
          <div className="tabla-envoltura">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">Desde</th>
                  <th scope="col" className="num">Delivery</th>
                </tr>
              </thead>
              <tbody>
                {historial.map((h) => (
                  <tr key={h.vigente_desde}>
                    <td data-label="Desde">{fechaCorta(h.vigente_desde)}</td>
                    <td className="num" data-label="Delivery">S/{h.monto.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

export default function TabPrecios() {
  return (
    <>
      <PreciosGenerales />
      <PrecioDelivery />
    </>
  );
}
