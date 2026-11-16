import { IconoLista } from '../ui.jsx';

export default function Vacio({ texto }) {
  return (
    <div className="vacio">
      <IconoLista tam={28} />
      <p>{texto}</p>
    </div>
  );
}
