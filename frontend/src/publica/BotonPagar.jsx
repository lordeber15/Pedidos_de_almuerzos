import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { IconoMonedas } from '../ui.jsx';

// Una sola consulta por carga de página aunque haya varios botones.
let infoPago = null;
const cargarInfoPago = () => {
  infoPago ??= api.infoPago().catch(() => {
    infoPago = null;
    return { disponible: false };
  });
  return infoPago;
};

/* Botón "Pagar con Yape": abre el QR de pago que configuró el
   administrador. No aparece si no hay QR. El pago no se verifica solo: el
   administrador lo marca como pagado al recibirlo. */
export default function BotonPagar({ monto = null, detalle }) {
  const [pago, setPago] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    let vigente = true;
    cargarInfoPago().then((d) => vigente && setPago(d));
    return () => {
      vigente = false;
    };
  }, []);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) dialogo.showModal();
    if (!abierto && dialogo.open) dialogo.close();
  }, [abierto]);

  if (!pago?.disponible) return null;

  return (
    <>
      <button type="button" className="ancho boton-pagar" onClick={() => setAbierto(true)}>
        <IconoMonedas />
        Pagar con Yape
        {monto != null && ` · S/${Number(monto).toFixed(2)}`}
      </button>

      <dialog
        ref={ref}
        className="dialogo"
        aria-labelledby="pago-titulo"
        onCancel={(e) => {
          e.preventDefault();
          setAbierto(false);
        }}
        onClick={(e) => {
          if (e.target === ref.current) setAbierto(false);
        }}
      >
        <div className="dialogo-caja pago-caja">
          <h2 id="pago-titulo">Escanea para pagar</h2>
          {monto != null ? (
            <p className="pago-monto">
              Monto: <strong>S/{Number(monto).toFixed(2)}</strong>
              {detalle && <span className="pago-detalle">{detalle}</span>}
            </p>
          ) : (
            <p className="nota">
              El monto exacto se conoce al cerrar el día, porque el delivery se
              reparte entre todos los pedidos. Consúltalo con el administrador.
            </p>
          )}
          {abierto && (
            <img
              className="pago-qr"
              src={api.urlQrPago(pago.version)}
              alt="Código QR para pagar con Yape"
            />
          )}
          <p className="nota">
            Después de pagar, avisa al administrador para que marque tu pedido
            como pagado.
          </p>
          <div className="dialogo-acciones">
            <button type="button" className="secundario" onClick={() => setAbierto(false)}>
              Cerrar
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
