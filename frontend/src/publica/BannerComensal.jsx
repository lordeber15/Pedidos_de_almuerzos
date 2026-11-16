import { fechaLarga } from './utilidades.js';

/* Banner fijo arriba de la tarjeta con el nombre de quien está pidiendo,
   en letra grande, para que nadie pida por error a nombre de otra persona.
   Incluye un acceso rápido para cambiar de persona (vuelve al PIN). */
export default function BannerComensal({ nombre, fecha, tienePedido, onCambiar }) {
  return (
    <div className="comensal-banner">
      <div className="comensal-banner-fila">
        <p className="comensal-banner-texto">
          <span className="comensal-banner-etiqueta">
            {tienePedido ? 'Pedido a nombre de' : 'Pidiendo como'}
          </span>
          <strong className="comensal-banner-nombre">{nombre}</strong>
        </p>
        <button type="button" className="comensal-banner-cambiar" onClick={onCambiar}>
          ¿No eres tú? Cambiar persona
        </button>
      </div>
      {fecha && (
        <span className="comensal-banner-fecha">
          {fechaLarga(fecha)}
        </span>
      )}
    </div>
  );
}
