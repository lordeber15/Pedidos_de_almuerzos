import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconoCloche } from '../ui.jsx';

const TOQUES_ADMIN = 5;
const VENTANA_MS = 2000;

/* Encabezado con la marca de la pantalla pública.
   Acceso discreto al panel: 5 toques seguidos (en menos de 2 s) sobre la
   campana abren /admin. Sirve en la app instalada, que no tiene barra de
   direcciones; el panel igual pide usuario y contraseña. */
export default function Marca() {
  const navegar = useNavigate();
  const toques = useRef([]);

  function tocar() {
    const ahora = Date.now();
    toques.current = [...toques.current.filter((t) => ahora - t < VENTANA_MS), ahora];
    if (toques.current.length >= TOQUES_ADMIN) {
      toques.current = [];
      navegar('/admin');
    }
  }

  return (
    <header className="marca">
      <span className="marca-icono" onClick={tocar}><IconoCloche /></span>
      <h1>Almuerzo de la Oficina</h1>
      <p className="marca-sub">Elige tu entrada y fondo del día</p>
    </header>
  );
}
