import Marca from './Marca.jsx';

/* Esqueleto mientras llega el menú vigente. */
export default function PantallaCargando() {
  return (
    <div className="contenedor">
      <Marca />
      <section className="tarjeta" role="status" aria-label="Cargando menú">
        <span className="esqueleto esqueleto-titulo" />
        <div className="lista radio">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i} className="esqueleto esqueleto-opcion" />
          ))}
        </div>
        <span className="esqueleto esqueleto-boton" />
      </section>
    </div>
  );
}
