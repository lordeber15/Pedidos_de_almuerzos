import { useState } from 'react';
import { api } from '../api.js';
import { Aviso, Cargando, useToast } from '../ui.jsx';

export default function TabPassword() {
  const notificar = useToast();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [mensaje, setMensaje] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function guardar(e) {
    e.preventDefault();
    setMensaje(null);
    setEnviando(true);
    try {
      await api.cambiarPassword(actual, nueva);
      notificar('Contraseña actualizada.');
      setActual('');
      setNueva('');
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="tarjeta">
      <h2>Cambiar contraseña</h2>
      <form onSubmit={guardar}>
        <div className="campo">
          <label className="campo-label" htmlFor="password-actual">Contraseña actual</label>
          <input
            id="password-actual"
            type="password"
            autoComplete="current-password"
            value={actual}
            onChange={(e) => setActual(e.target.value)}
          />
        </div>
        <div className="campo">
          <label className="campo-label" htmlFor="password-nueva">Nueva contraseña</label>
          <input
            id="password-nueva"
            type="password"
            autoComplete="new-password"
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
            aria-describedby="password-nueva-ayuda"
          />
          <span className="campo-ayuda" id="password-nueva-ayuda">
            Mínimo 6 caracteres. Se usará en el próximo inicio de sesión.
            {nueva.length > 0 && nueva.length < 6 && (
              <> Te faltan {6 - nueva.length}.</>
            )}
          </span>
        </div>
        <Aviso mensaje={mensaje} />
        <button type="submit" disabled={!actual || nueva.length < 6 || enviando}>
          {enviando && <Cargando />}
          Guardar contraseña
        </button>
      </form>
    </section>
  );
}
