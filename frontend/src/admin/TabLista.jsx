import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Aviso, Cargando, Esqueleto, IconoCheck, IconoCopiar } from '../ui.jsx';
import Vacio from './Vacio.jsx';

// Pestaña con los pedidos del día agrupados por comensal en texto plano,
// pensada para copiar y pegar (cocina / reparto).
export default function TabLista() {
  const [datos, setDatos] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function recargar() {
    setEnviando(true);
    setCopiado(false);
    try {
      setDatos(await api.listaPedidos());
      setMensaje(null);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setEnviando(false);
    }
  }

  useEffect(() => {
    recargar();
  }, []);

  // "Copiado" vuelve solo a "Copiar lista" a los 2 segundos.
  useEffect(() => {
    if (!copiado) return undefined;
    const id = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(id);
  }, [copiado]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(datos.texto);
      setCopiado(true);
    } catch {
      // Portapapeles no disponible (navegador sin permiso): dejamos que el
      // usuario seleccione el texto a mano.
      setMensaje({
        tipo: 'error',
        texto: 'No se pudo copiar automáticamente. Selecciona el texto y cópialo manualmente.',
      });
    }
  }

  return (
    <section className="tarjeta">
      <h2>Pedidos del día</h2>
      <p className="nota">
        Agrupados por comensal, listos para copiar y pegar.{' '}
        {datos ? `${datos.cantidad} pedido(s) el ${datos.fecha}` : ''}
      </p>
      <Aviso mensaje={mensaje} />
      {!datos ? (
        <Esqueleto lineas={5} etiqueta="Cargando pedidos" />
      ) : datos.cantidad === 0 ? (
        <Vacio texto="Todavía no hay pedidos hoy." />
      ) : (
        <>
          <pre className="lista-texto" aria-label="Lista de pedidos del día">
            {datos.texto}
          </pre>
          <div className="acciones-lista">
            <button
              onClick={copiar}
              disabled={enviando}
              className={copiado ? 'exito copiado' : ''}
              aria-live="polite"
            >
              {copiado ? <IconoCheck /> : <IconoCopiar />}
              {copiado ? 'Copiado' : 'Copiar lista'}
            </button>
            <button className="secundario" onClick={recargar} disabled={enviando}>
              {enviando && <Cargando />}
              Actualizar
            </button>
          </div>
        </>
      )}
    </section>
  );
}
