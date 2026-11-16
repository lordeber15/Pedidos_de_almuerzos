import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Aviso, Cargando, Esqueleto, useToast } from '../ui.jsx';

// Pestaña con la hora diaria de cierre de pedidos: a esa hora el sistema
// deja de aceptar pedidos y la pantalla pública muestra el countdown.
// Sin hora configurada no hay corte automático.
export default function TabHorario() {
  const notificar = useToast();
  // null = aún sin cargar; '' = sin corte configurado; 'HH:MM' = corte activo.
  const [hora, setHora] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api
      .obtenerHoraCierre()
      .then(({ hora_cierre }) => setHora(hora_cierre ?? ''))
      .catch((e) => setMensaje({ tipo: 'error', texto: e.message }));
  }, []);

  async function guardar(e) {
    e.preventDefault();
    setMensaje(null);
    setEnviando(true);
    try {
      // Campo vacío = desactivar el corte (el backend acepta null).
      const { hora_cierre } = await api.guardarHoraCierre(hora || null);
      setHora(hora_cierre ?? '');
      notificar(
        hora_cierre
          ? `Hora de cierre guardada: ${hora_cierre}. Los pedidos se cortarán a esa hora.`
          : 'Corte por hora desactivado: los pedidos se aceptan hasta cerrar el día manualmente.'
      );
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setEnviando(false);
    }
  }

  if (hora === null) {
    return (
      <section className="tarjeta">
        <Aviso mensaje={mensaje} />
        {!mensaje && <Esqueleto lineas={3} etiqueta="Cargando horario" />}
      </section>
    );
  }

  return (
    <section className="tarjeta">
      <h2>Hora de cierre de pedidos</h2>
      <p className="nota">
        A esta hora los pedidos del día dejan de aceptarse y los comensales
        ven un countdown con el tiempo que queda para pedir. Deja el campo
        vacío para desactivar el corte automático.
      </p>
      <form onSubmit={guardar}>
        <div className="campo">
          <label className="campo-label" htmlFor="hora-cierre">
            Hora de cierre (hora y minuto)
          </label>
          <input
            id="hora-cierre"
            type="time"
            value={hora}
            onChange={(e) => setHora(e.target.value)}
            aria-describedby="hora-cierre-ayuda"
          />
          <span className="campo-ayuda" id="hora-cierre-ayuda">
            Se aplica de inmediato, todos los días. Vacío = sin corte.
          </span>
        </div>
        <Aviso mensaje={mensaje} />
        <button type="submit" disabled={enviando}>
          {enviando && <Cargando />}
          {hora ? 'Guardar hora de cierre' : 'Desactivar corte'}
        </button>
      </form>
    </section>
  );
}
