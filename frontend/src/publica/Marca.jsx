import { IconoCloche } from '../ui.jsx';

/* Encabezado con la marca de la pantalla pública. */
export default function Marca() {
  return (
    <header className="marca">
      <span className="marca-icono"><IconoCloche /></span>
      <h1>Almuerzo de la Oficina</h1>
      <p className="marca-sub">Elige tu entrada y fondo del día</p>
    </header>
  );
}
