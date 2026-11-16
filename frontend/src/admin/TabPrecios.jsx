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

export default function TabPrecios() {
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
