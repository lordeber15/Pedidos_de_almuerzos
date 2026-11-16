import { useMemo, useState } from 'react';
import { api } from '../api.js';
import { parseMenu } from '../menuParser.js';
import { Aviso, Cargando, useToast } from '../ui.jsx';

/* Resultado de la vista previa: platos detectados o el motivo del error. */
function previsualizar(texto) {
  if (!texto.trim()) return null;
  try {
    return { ok: true, ...parseMenu(texto) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export default function TabMenu() {
  const notificar = useToast();
  const [texto, setTexto] = useState('');
  const [mensaje, setMensaje] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const vista = useMemo(() => previsualizar(texto), [texto]);

  async function publicar(e) {
    e.preventDefault();
    setMensaje(null);
    setEnviando(true);
    try {
      const menu = await api.publicarMenu(texto);
      notificar(
        `Menú publicado: ${menu.entradas.length} entradas y ${menu.fondos.length} fondos.`
      );
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="tarjeta">
      <h2>Publicar menú del día</h2>
      <p className="nota">
        Pega el texto del día. El sistema toma las entradas entre las marcas
        ENTRADAS y FONDOS, y los fondos entre FONDOS y REFRESCO.
      </p>
      <form onSubmit={publicar}>
        <div className="campo">
          <label className="campo-label" htmlFor="texto-menu">Texto del menú</label>
          <textarea
            id="texto-menu"
            rows={14}
            placeholder="Pega aquí el texto del menú…"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-describedby="texto-menu-ayuda"
          />
          <span className="campo-ayuda" id="texto-menu-ayuda">
            Debe contener las marcas ENTRADAS y FONDOS, en ese orden.
          </span>
        </div>

        {vista && (
          <div className="vista-previa" aria-live="polite">
            <h3 className="vista-previa-titulo">Vista previa</h3>
            {vista.ok ? (
              <div className="vista-previa-columnas">
                {[
                  ['Entradas', vista.entradas],
                  ['Fondos', vista.fondos],
                ].map(([titulo, platos]) => (
                  <div key={titulo}>
                    <span className="vista-previa-sub">
                      {titulo} <span className="contador">{platos.length}</span>
                    </span>
                    <ul>
                      {platos.map((p, i) => (
                        <li key={`${i}-${p}`} style={{ '--i': i }}>{p}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <p className="vista-previa-error">{vista.error}</p>
            )}
          </div>
        )}

        <Aviso mensaje={mensaje} />
        <button type="submit" disabled={!vista?.ok || enviando}>
          {enviando && <Cargando />}
          Publicar menú
        </button>
      </form>
    </section>
  );
}
