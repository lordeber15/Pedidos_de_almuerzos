import { Cargando, IconoCalendario, IconoCheck, Soles } from '../ui.jsx';

// Vista de cobros de un solo día (resumen, tabla y pie con el cierre).
// Se usa para el día de hoy y para cada día anterior sin cerrar.
export default function BloqueCobros({
  etiqueta,
  dia,
  cerrado,
  cierre,
  onCambiarEstado,
  onDejarComoDeuda,
  onCerrar,
  enviando,
  guardando,
}) {
  const t = dia.totales;
  // Un pedido pendiente bloquea el cierre salvo que su comensal tenga
  // excepción: en ese caso queda como deuda.
  const bloqueantes = dia.pedidos.filter((p) => p.estado !== 'pagado' && !p.excepcion).length;
  const comoDeuda = t.cantidad_pendientes - bloqueantes;
  const puedeCerrar = t.cantidad_pedidos > 0 && bloqueantes === 0;
  const pagados = t.cantidad_pedidos - t.cantidad_pendientes;
  const fraccion = t.total_dia > 0 ? t.total_pagado / t.total_dia : 0;
  return (
    <div className="dia-cobros">
      <h3>{etiqueta}</h3>
      <div className="resumen">
        <div className="dato">
          <span className="dato-etiqueta">Total del día</span>
          <span className="dato-valor"><Soles valor={t.total_dia} /></span>
          <span className="dato-sub">
            {t.cantidad_pedidos} pedido(s) · delivery S/
            {dia.por_comensal.toFixed(2)} c/u
          </span>
        </div>
        <div className="dato cobrado">
          <span className="dato-etiqueta">Cobrado</span>
          <span className="dato-valor"><Soles valor={t.total_pagado} /></span>
          <span className="dato-sub">{pagados} pagado(s)</span>
        </div>
        <div className="dato pendiente">
          <span className="dato-etiqueta">Por cobrar</span>
          <span className="dato-valor"><Soles valor={t.total_pendiente} /></span>
          <span className="dato-sub">{t.cantidad_pendientes} sin pagar</span>
        </div>
      </div>

      <div
        className="progreso"
        role="progressbar"
        aria-label="Avance de cobro"
        aria-valuemin={0}
        aria-valuemax={t.cantidad_pedidos}
        aria-valuenow={pagados}
        aria-valuetext={`${pagados} de ${t.cantidad_pedidos} pagados`}
      >
        <span className="progreso-barra" style={{ transform: `scaleX(${fraccion})` }} />
      </div>
      <p className="progreso-texto">
        {pagados} de {t.cantidad_pedidos} pagados
      </p>

      <div className="tabla-envoltura">
        <table className="tabla">
          <caption className="solo-lectura">
            Pedidos del día con su precio, delivery, total y estado de pago
          </caption>
          <thead>
            <tr>
              <th scope="col">Comensal</th>
              <th scope="col">Pedido</th>
              <th scope="col" className="num">Precio</th>
              <th scope="col" className="num">Delivery</th>
              <th scope="col" className="num">Total</th>
              <th scope="col">Estado</th>
              <th scope="col"><span className="solo-lectura">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {dia.pedidos.map((p) => {
              const ocupado = guardando.has(p.id);
              return (
                <tr key={p.id} className={p.estado === 'pagado' ? 'fila-pagada' : ''}>
                  <td className="celda-comensal" data-label="Comensal">
                    {p.comensal}
                    {p.con_excepcion && (
                      <span className="badge excepcion" title="Pidió con deuda pendiente">
                        Con excepción
                      </span>
                    )}
                  </td>
                  <td data-label="Pedido">
                    {p.entrada}
                    {p.fondo ? ` + ${p.fondo}` : ' (solo entrada)'}
                  </td>
                  <td className="num" data-label="Precio">S/{p.precio_base.toFixed(2)}</td>
                  <td className="num" data-label="Delivery">S/{p.delivery.toFixed(2)}</td>
                  <td className="num" data-label="Total">
                    <strong>S/{p.total.toFixed(2)}</strong>
                  </td>
                  <td data-label="Estado">
                    {/* key: el badge "rebota" al cambiar de estado */}
                    <span key={p.estado} className={`badge ${p.estado}`}>
                      {p.estado}
                    </span>
                    {p.estado === 'pendiente' && p.excepcion && (
                      <span className="badge deuda">Queda como deuda</span>
                    )}
                  </td>
                  <td className="celda-accion">
                    {cerrado ? (
                      <span className="nota" aria-label="Día cerrado, sin acciones">—</span>
                    ) : p.estado === 'pendiente' ? (
                      <div className="acciones-fila">
                        <button onClick={() => onCambiarEstado(p.id, 'pagado')} disabled={ocupado}>
                          {ocupado && <Cargando />}
                          Marcar pagado
                        </button>
                        {!p.excepcion && (
                          <button
                            className="secundario"
                            onClick={() => onDejarComoDeuda(p.comensal_id, p.comensal)}
                            disabled={ocupado || enviando}
                          >
                            Dejar como deuda
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        className="secundario"
                        onClick={() => onCambiarEstado(p.id, 'pendiente')}
                        disabled={ocupado}
                      >
                        {ocupado && <Cargando />}
                        Marcar pendiente
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="pie-cobros">
        {cerrado ? (
          <div className="aviso exito" role="status">
            <IconoCheck />
            <span>
              Día cerrado el{' '}
              {new Date(cierre.cerrado_en).toLocaleString('es-PE')} ·
              total S/{Number(cierre.total_dia).toFixed(2)}
            </span>
          </div>
        ) : (
          <>
            <div>
              <p className="nota">
                El delivery de S/
                {Number(dia.delivery_total).toFixed(2)} está repartido entre
                los {t.cantidad_pedidos} pedido(s).
              </p>
              {bloqueantes > 0 && (
                <p className="nota">
                  Para cerrar el día, marca como pagados o deja como deuda los{' '}
                  {bloqueantes} pedido(s) pendientes.
                </p>
              )}
              {comoDeuda > 0 && (
                <p className="nota">
                  {comoDeuda} pedido(s) quedarán como deuda al cerrar.
                </p>
              )}
            </div>
            <div className="acciones">
              <button
                className="exito"
                disabled={!puedeCerrar || enviando || guardando.size > 0}
                onClick={() => onCerrar(dia.fecha)}
              >
                {enviando ? <Cargando /> : <IconoCalendario />} Cerrar el día {dia.fecha}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
