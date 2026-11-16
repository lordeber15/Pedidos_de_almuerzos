import { useState } from 'react';
import { api } from '../api.js';
import { Aviso, Cargando, IconoCandado } from '../ui.jsx';

export default function Login({ onOk }) {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [mensaje, setMensaje] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setMensaje(null);
    setEnviando(true);
    try {
      const { token } = await api.loginAdmin(usuario, password);
      localStorage.setItem('token_admin', token);
      onOk();
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="contenedor contenedor-estrecho">
      <header className="marca">
        <span className="marca-icono"><IconoCandado tam={30} /></span>
        <h1>Administración</h1>
        <p className="marca-sub">Acceso restringido al personal a cargo</p>
      </header>
      <section className="tarjeta">
        <form onSubmit={enviar}>
          <div className="campo">
            <label className="campo-label" htmlFor="usuario">Usuario</label>
            <input
              id="usuario"
              type="text"
              autoComplete="username"
              placeholder="Tu usuario"
              autoFocus
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
            />
          </div>
          <div className="campo">
            <label className="campo-label" htmlFor="password">Contraseña</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Tu contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Aviso mensaje={mensaje} />
          <button type="submit" className="ancho" disabled={enviando}>
            {enviando && <Cargando />}
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>
      </section>
    </div>
  );
}
