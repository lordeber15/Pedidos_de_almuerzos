import { CheckAnimado } from '../ui.jsx';
import BotonPagar from './BotonPagar.jsx';

/* Pedido ya registrado hoy: ticket, estado de pago o monto a pagar y la
   nota de "un solo menú por día". */
export default function PedidoDelDia({ pedidoHoy, recienRegistrado, nombreComensal }) {
  return (
    <>
      <div className="ticket" role="status">
        <CheckAnimado />
        <h3>{recienRegistrado ? '¡Pedido confirmado!' : 'Tu pedido de hoy'}</h3>
        {nombreComensal && (
          <p className="ticket-comensal">
            A nombre de <strong>{nombreComensal}</strong>
          </p>
        )}
        <p className="ticket-platos">
          <strong>{pedidoHoy.entrada}</strong>
          {pedidoHoy.fondo ? (
            <>
              <span className="ticket-mas" aria-hidden="true">+</span>
              <span className="solo-lectura"> con </span>
              <strong>{pedidoHoy.fondo}</strong>
            </>
          ) : (
            <span className="ticket-nota"> (solo entrada)</span>
          )}
        </p>
        {pedidoHoy.instrucciones && (
          <p className="ticket-nota">“{pedidoHoy.instrucciones}”</p>
        )}
        {recienRegistrado && <p className="ticket-saludo">¡Buen provecho!</p>}
      </div>

      {/* Pedido de hoy ya cobrado: reemplaza el monto a pagar. Puede
          pagarse antes del cierre, cuando aún no hay monto. */}
      {pedidoHoy.estado === 'pagado' && (
        <div className="monto-pagar" role="status">
          <span className="monto-etiqueta">Pedido de hoy</span>
          <span className="monto-valor">Pagado</span>
          <span className="monto-detalle">
            ¡Muchas gracias!
            {pedidoHoy.monto != null && ` · S/${Number(pedidoHoy.monto).toFixed(2)}`}
          </span>
        </div>
      )}

      {/* Monto a pagar: el backend lo envía solo cuando el día cerró
          (corte horario o cierre manual); antes no hay precio. */}
      {pedidoHoy.estado !== 'pagado' && pedidoHoy.monto != null && (
        <div className="monto-pagar" role="status">
          <span className="monto-etiqueta">Total a pagar</span>
          <span className="monto-valor">S/{Number(pedidoHoy.monto).toFixed(2)}</span>
          <span className="monto-detalle">
            Menú S/{(Number(pedidoHoy.monto) - Number(pedidoHoy.delivery)).toFixed(2)}
            {' + delivery S/'}
            {Number(pedidoHoy.delivery).toFixed(2)}
          </span>
        </div>
      )}

      {pedidoHoy.estado !== 'pagado' && <BotonPagar monto={pedidoHoy.monto ?? null} />}

      <p className="nota">
        Cada persona puede pedir un solo menú al día. Si necesitas
        cambiar tu pedido, pídele ayuda al administrador.
      </p>
    </>
  );
}
