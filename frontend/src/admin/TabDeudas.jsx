import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Aviso, Cargando, Esqueleto, IconoCheck, useToast } from '../ui.jsx';
import Vacio from './Vacio.jsx';

// Pestaña con las deudas de días anteriores (cerrados o no) por comensal.
// Quien debe no puede pedir; el administrador puede cobrar la deuda o darle
// permiso para pedir (excepción) que vale hasta que pague todo.
export default function TabDeudas() {
  const notificar = useToast();
  const [datos, setDatos] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  // Clave de la acción en curso (para deshabilitar y mostrar el spinner).
  const [ocupado, setOcupado] = useState(null);

  async function recargar() {
    try {
      setDatos(await api.deudas());
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    }
  }

  useEffect(() => {
    recargar();
  }, []);

  async function ejecutar(clave, accion, textoOk) {
    setOcupado(clave);
    setMensaje(null);
    try {
      await accion();
      notificar(textoOk);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      await recargar();
      setOcupado(null);
    }
  }

  const cobrarTodo = (g) =>
    ejecutar(
      `todo-${g.comensal_id}`,
      async () => {
        for (const p of g.pedidos) await api.cambiarEstadoPedido(p.id, 'pagado');
      },
      `Deuda de ${g.comensal} cobrada: S/${g.total.toFixed(2)}.`
    );

  const cambiarPermiso = (g) =>
    ejecutar(
      `exc-${g.comensal_id}`,
      () =>
        g.excepcion_hoy ? api.quitarExcepcion(g.comensal_id) : api.otorgarExcepcion(g.comensal_id),
      g.excepcion_hoy
        ? `${g.comensal} ya no puede pedir hasta pagar.`
        : `${g.comensal} puede pedir hasta que pague; sus pedidos se sumarán a la deuda.`
    );

  return (
    <section className="tarjeta">
      <h2>Deudas pendientes</h2>
      <p className="nota">
        Pedidos sin pagar de días anteriores. Quien debe no puede pedir hasta
        pagar, salvo que le permitas pedir: el permiso vale hasta que pague
        todo y sus nuevos pedidos se suman a la deuda.
      </p>
      <Aviso mensaje={mensaje} />
      {!datos ? (
        !mensaje && <Esqueleto lineas={4} etiqueta="Cargando deudas" />
      ) : datos.comensales.length === 0 ? (
        <Vacio texto="Nadie tiene deudas pendientes." />
      ) : (
        datos.comensales.map((g) => (
          <div className="dia-cobros" key={g.comensal_id}>
            <div className="deudor-cabecera">
              <h3>
                {g.comensal}
                {g.excepcion_hoy && <span className="badge excepcion">Puede pedir</span>}
              </h3>
              <span className="deudor-total">S/{g.total.toFixed(2)}</span>
            </div>
            <div className="tabla-envoltura">
              <table className="tabla">
                <caption className="solo-lectura">Pedidos adeudados por {g.comensal}</caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Pedido</th>
                    <th scope="col" className="num">Total</th>
                    <th scope="col"><span className="solo-lectura">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {g.pedidos.map((p) => (
                    <tr key={p.id}>
                      <td data-label="Fecha">{p.fecha}</td>
                      <td data-label="Pedido">
                        {p.entrada}
                        {p.fondo ? ` + ${p.fondo}` : ' (solo entrada)'}
                      </td>
                      <td className="num" data-label="Total">
                        <strong>S/{p.monto.toFixed(2)}</strong>
                      </td>
                      <td className="celda-accion">
                        <button
                          onClick={() =>
                            ejecutar(
                              `pedido-${p.id}`,
                              () => api.cambiarEstadoPedido(p.id, 'pagado'),
                              `Pedido del ${p.fecha} de ${g.comensal} marcado como pagado.`
                            )
                          }
                          disabled={Boolean(ocupado)}
                        >
                          {ocupado === `pedido-${p.id}` && <Cargando />}
                          Marcar pagado
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="acciones acciones-deudor">
              <button
                className="secundario"
                onClick={() => cambiarPermiso(g)}
                disabled={Boolean(ocupado)}
              >
                {ocupado === `exc-${g.comensal_id}` && <Cargando />}
                {g.excepcion_hoy ? 'Quitar permiso' : 'Permitir pedir'}
              </button>
              <button className="exito" onClick={() => cobrarTodo(g)} disabled={Boolean(ocupado)}>
                {ocupado === `todo-${g.comensal_id}` ? <Cargando /> : <IconoCheck />}
                Marcar todo pagado
              </button>
            </div>
          </div>
        ))
      )}
    </section>
  );
}
