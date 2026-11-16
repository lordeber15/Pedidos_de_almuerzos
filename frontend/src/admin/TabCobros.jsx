import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Aviso, DialogoConfirmar, Esqueleto, useToast } from '../ui.jsx';
import BloqueCobros from './BloqueCobros.jsx';
import Vacio from './Vacio.jsx';

/* Aplica un cambio de estado a la copia local de los cobros (actualización
   optimista): mueve el total del pedido entre "cobrado" y "por cobrar". */
function aplicarEstado(datos, id, estado) {
  const ajustarDia = (dia) => {
    const pedido = dia.pedidos.find((p) => p.id === id);
    if (!pedido || pedido.estado === estado) return dia;
    const signo = estado === 'pagado' ? 1 : -1;
    const t = dia.totales;
    return {
      ...dia,
      pedidos: dia.pedidos.map((p) => (p.id === id ? { ...p, estado } : p)),
      totales: {
        ...t,
        total_pagado: t.total_pagado + signo * pedido.total,
        total_pendiente: t.total_pendiente - signo * pedido.total,
        cantidad_pendientes: t.cantidad_pendientes - signo,
      },
    };
  };
  return { ...ajustarDia(datos), dias_pendientes: datos.dias_pendientes.map(ajustarDia) };
}

export default function TabCobros() {
  const notificar = useToast();
  const [datos, setDatos] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const [enviando, setEnviando] = useState(false);
  // Ids de pedidos cuyo cambio de estado se está guardando.
  const [guardando, setGuardando] = useState(() => new Set());
  // Fecha del día a cerrar mientras el diálogo de confirmación está abierto.
  const [porCerrar, setPorCerrar] = useState(null);

  async function recargar() {
    try {
      setDatos(await api.cobrosDelDia());
      setMensaje(null);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    }
  }

  useEffect(() => {
    recargar();
  }, []);

  async function cambiarEstado(id, estado) {
    setMensaje(null);
    setGuardando((s) => new Set(s).add(id));
    // Se refleja al instante; si el servidor falla, recargar() revierte.
    setDatos((d) => aplicarEstado(d, id, estado));
    try {
      await api.cambiarEstadoPedido(id, estado);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      await recargar();
      setGuardando((s) => {
        const copia = new Set(s);
        copia.delete(id);
        return copia;
      });
    }
  }

  // Excepción para el comensal: su pedido impago no impide cerrar el día y
  // queda como deuda (también lo deja pedir los días siguientes hasta pagar).
  async function dejarComoDeuda(comensalId, nombre) {
    setMensaje(null);
    setEnviando(true);
    try {
      await api.otorgarExcepcion(comensalId);
      await recargar();
      notificar(`${nombre} queda con deuda: puede seguir pidiendo hasta que pague.`);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setEnviando(false);
    }
  }

  async function cerrarDia(fecha) {
    setPorCerrar(null);
    setMensaje(null);
    setEnviando(true);
    try {
      await api.cerrarDia(fecha);
      const fechaCierre = fecha || datos?.fecha || '';
      await recargar();
      notificar(`Día ${fechaCierre} cerrado.`);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setEnviando(false);
    }
  }

  const diaPorCerrar =
    porCerrar &&
    (porCerrar === datos?.fecha ? datos : datos?.dias_pendientes.find((d) => d.fecha === porCerrar));

  return (
    <section className="tarjeta">
      <h2>Cobros del día</h2>
      <Aviso mensaje={mensaje} />
      {!datos ? (
        !mensaje && <Esqueleto lineas={5} etiqueta="Cargando cobros" />
      ) : datos.pedidos.length === 0 && datos.dias_pendientes.length === 0 ? (
        <Vacio texto="Todavía no hay pedidos hoy." />
      ) : (
        <>
          {datos.pedidos.length > 0 && (
            <BloqueCobros
              etiqueta={`Hoy · ${datos.fecha}`}
              dia={datos}
              cerrado={datos.cerrado}
              cierre={datos.cierre}
              onCambiarEstado={cambiarEstado}
              onDejarComoDeuda={dejarComoDeuda}
              onCerrar={setPorCerrar}
              enviando={enviando}
              guardando={guardando}
            />
          )}
          {datos.dias_pendientes.length > 0 && (
            <>
              <h3>Días anteriores sin cerrar</h3>
              <p className="nota">
                Estas deudas siguen visibles hasta que cierres cada día.
              </p>
              {datos.dias_pendientes.map((d) => (
                <BloqueCobros
                  key={d.fecha}
                  etiqueta={`Día ${d.fecha}`}
                  dia={d}
                  cerrado={false}
                  onCambiarEstado={cambiarEstado}
                  onDejarComoDeuda={dejarComoDeuda}
                  onCerrar={setPorCerrar}
                  enviando={enviando}
                  guardando={guardando}
                />
              ))}
            </>
          )}
        </>
      )}

      <DialogoConfirmar
        abierto={Boolean(porCerrar)}
        titulo={`¿Cerrar el día ${porCerrar ?? ''}?`}
        textoConfirmar="Sí, cerrar el día"
        onConfirmar={() => cerrarDia(porCerrar)}
        onCancelar={() => setPorCerrar(null)}
      >
        {diaPorCerrar && (
          <p>
            Se registrará un total de{' '}
            <strong>S/{diaPorCerrar.totales.total_dia.toFixed(2)}</strong> por{' '}
            {diaPorCerrar.totales.cantidad_pedidos} pedido(s).
          </p>
        )}
        {diaPorCerrar && diaPorCerrar.totales.cantidad_pendientes > 0 && (
          <p>
            <strong>{diaPorCerrar.totales.cantidad_pendientes} pedido(s)</strong> sin
            pagar quedarán como deuda (S/
            {diaPorCerrar.totales.total_pendiente.toFixed(2)}).
          </p>
        )}
        <p className="nota">
          Después de cerrarlo solo podrás marcar como pagadas sus deudas
          (pestaña Deudas) y su menú dejará de mostrarse en la pantalla
          pública. Esta acción no se puede deshacer.
        </p>
      </DialogoConfirmar>
    </section>
  );
}
