import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Aviso, Cargando, DialogoConfirmar, Esqueleto, IconoCloche, useToast } from '../ui.jsx';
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
  const [confirmarAviso, setConfirmarAviso] = useState(false);
  const [avisando, setAvisando] = useState(false);
  // Resultado del último aviso de cobro (a quiénes no les llegó).
  const [resultadoAviso, setResultadoAviso] = useState(null);
  const [avisandoLlegada, setAvisandoLlegada] = useState(false);
  const [sinAvisoLlegada, setSinAvisoLlegada] = useState(null);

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

  // Aviso personal "toca pagar" a cada comensal que debe, con su monto.
  async function avisarCobro() {
    setConfirmarAviso(false);
    setMensaje(null);
    setResultadoAviso(null);
    setAvisando(true);
    try {
      const r = await api.notificarCobro();
      setResultadoAviso(r);
      notificar(
        r.dispositivos > 0 && r.entregados === 0
          ? `No se pudo entregar ningún aviso (${r.dispositivos} dispositivo(s)). Revisa los logs del backend.`
          : `Aviso entregado en ${r.entregados} de ${r.dispositivos} dispositivo(s); ${r.avisados} de ${r.deudores} comensal(es) con avisos.`
      );
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setAvisando(false);
    }
  }

  // Aviso "llegó el almuerzo, ven a recogerlo" a quienes pidieron hoy.
  async function avisarLlegada() {
    setMensaje(null);
    setSinAvisoLlegada(null);
    setAvisandoLlegada(true);
    try {
      const r = await api.notificarLlegada();
      setSinAvisoLlegada(r.sin_aviso);
      notificar(`Aviso de llegada entregado en ${r.entregados} de ${r.dispositivos} dispositivo(s).`);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setAvisandoLlegada(false);
    }
  }

  const diaPorCerrar =
    porCerrar &&
    (porCerrar === datos?.fecha ? datos : datos?.dias_pendientes.find((d) => d.fecha === porCerrar));

  return (
    <section className="tarjeta">
      <h2>Cobros del día</h2>
      <Aviso mensaje={mensaje} />
      {datos && (
        <div className="aviso-cobro">
          <button
            type="button"
            className="secundario"
            onClick={() => setConfirmarAviso(true)}
            disabled={avisando}
          >
            {avisando ? <Cargando /> : <IconoCloche tam={18} />}
            Avisar que toca pagar
          </button>
          <button
            type="button"
            className="secundario"
            onClick={avisarLlegada}
            disabled={avisandoLlegada || datos.pedidos.length === 0}
          >
            {avisandoLlegada ? <Cargando /> : <IconoCloche tam={18} />}
            Avisar que llegó el almuerzo
          </button>
          {sinAvisoLlegada?.length > 0 && (
            <p className="nota">
              No recibieron el aviso de llegada: <strong>{sinAvisoLlegada.join(', ')}</strong>
            </p>
          )}
          {resultadoAviso?.recibieron?.length > 0 && (
            <p className="nota">
              Aviso entregado a: <strong>{resultadoAviso.recibieron.join(', ')}</strong>
            </p>
          )}
          {resultadoAviso?.fallidos?.length > 0 && (
            <p className="nota">
              No se pudo entregar (que vuelvan a activar los avisos):{' '}
              <strong>{resultadoAviso.fallidos.join(', ')}</strong>
            </p>
          )}
          {resultadoAviso?.sin_avisos.length > 0 && (
            <p className="nota">
              Sin avisos en su teléfono (deben abrir la app, poner su PIN y activar
              los avisos): <strong>{resultadoAviso.sin_avisos.join(', ')}</strong>
            </p>
          )}
        </div>
      )}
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
        abierto={confirmarAviso}
        titulo="¿Avisar que toca pagar?"
        textoConfirmar="Sí, enviar aviso"
        onConfirmar={avisarCobro}
        onCancelar={() => setConfirmarAviso(false)}
      >
        <p>
          Cada comensal que debe recibirá en su teléfono un aviso con su monto
          (lo de hoy y lo de días anteriores) y el acceso para pagar con Yape.
        </p>
        {datos && !datos.pedidos_cerrados && (
          <p>
            <strong>Los pedidos de hoy siguen abiertos:</strong> el monto puede
            bajar si entran más pedidos (el delivery se reparte entre todos).
          </p>
        )}
      </DialogoConfirmar>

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
