import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { Cargando, IconoAlerta, IconoCalendario, IconoCandado, IconoSaludo } from './ui.jsx';
import { MENSAJE_SIN_PUBLICAR } from './publica/utilidades.js';
import { useMenuVigente } from './publica/useMenuVigente.js';
import Marca from './publica/Marca.jsx';
import BotonAvisos from './publica/BotonAvisos.jsx';
import PantallaCargando from './publica/PantallaCargando.jsx';
import Countdown from './publica/Countdown.jsx';
import PasoPin from './publica/PasoPin.jsx';
import PasoRegistro from './publica/PasoRegistro.jsx';
import BannerComensal from './publica/BannerComensal.jsx';
import PedidoDelDia from './publica/PedidoDelDia.jsx';
import AvisoDeuda from './publica/AvisoDeuda.jsx';
import FormularioPedido from './publica/FormularioPedido.jsx';

// Sesión del comensal guardada en el dispositivo (token de 8 h del PIN):
// al recargar sigue identificado hasta que pulse "Cambiar de comensal".
const CLAVE_SESION = 'sesion_comensal';
const sesionGuardada = () => localStorage.getItem(CLAVE_SESION);
const guardarSesion = (token) =>
  token ? localStorage.setItem(CLAVE_SESION, token) : localStorage.removeItem(CLAVE_SESION);

export default function PantallaPublica() {
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Menú vigente, su resincronización y el countdown hasta el cierre.
  const { menu, setMenu, cargandoMenu, restante } = useMenuVigente(setError);

  const [comensal, setComensal] = useState(null);
  const [pin, setPin] = useState('');
  const [nombre, setNombre] = useState('');
  const [modoRegistro, setModoRegistro] = useState(false);
  const [mensajeId, setMensajeId] = useState('');
  // Dispara la animación de "sacudida" del PIN cuando es rechazado.
  const [sacudirPin, setSacudirPin] = useState(false);

  const [entrada, setEntrada] = useState('');
  const [fondo, setFondo] = useState('');
  const [soloEntrada, setSoloEntrada] = useState(false);
  // Instrucciones adicionales opcionales del pedido (ej. "sin cebolla").
  const [instrucciones, setInstrucciones] = useState('');
  // Error al confirmar el pedido: se muestra junto al botón, no arriba.
  const [errorPedido, setErrorPedido] = useState('');
  // Pedido ya registrado hoy por este comensal: solo se puede pedir un
  // menú por día, así que en ese caso no se vuelve a mostrar el formulario.
  const [pedidoHoy, setPedidoHoy] = useState(null);
  // true si el pedido se registró en esta sesión (vs. venir ya registrado
  // al identificarse por PIN), para usar el mensaje correcto.
  const [recienRegistrado, setRecienRegistrado] = useState(false);
  // Deuda de días anteriores ({ total, detalle } o null). Sin excepción de
  // hoy, bloquea el formulario hasta que el administrador registre el pago.
  const [deuda, setDeuda] = useState(null);
  const [excepcionHoy, setExcepcionHoy] = useState(false);
  const [verificando, setVerificando] = useState(false);
  // Token de la sesión del comensal identificado: permite volver a verificar
  // la deuda ("Ya pagué") sin pedirle el PIN otra vez.
  const pinIdentificado = useRef('');
  const [retomando, setRetomando] = useState(() => Boolean(sesionGuardada()));

  // Al abrir o recargar la app se retoma la sesión guardada.
  useEffect(() => {
    const token = sesionGuardada();
    if (!token) return;
    api
      .retomarSesion(token)
      .then((datos) => {
        if (pinIdentificado.current) return; // ya ingresó un PIN mientras tanto
        pinIdentificado.current = token;
        aplicarIdentificacion(datos);
      })
      .catch((err) => {
        if (err.status === 401) guardarSesion(null);
      })
      .finally(() => setRetomando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Al completar los 4 dígitos se entra solo, sin tener que pulsar "Entrar".
  useEffect(() => {
    if (!comensal && !modoRegistro && pin.length === 4) identificar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  function rechazarPin() {
    setSacudirPin(true);
    setPin('');
  }

  function aplicarIdentificacion(datos) {
    setComensal(datos);
    setPedidoHoy(datos.pedido_hoy || null);
    setDeuda(datos.deuda_pendiente || null);
    setExcepcionHoy(Boolean(datos.excepcion_hoy));
  }

  // "Ya pagué" / "Volver a revisar": vuelve a consultar la deuda del
  // comensal y el menú (por si ya se publicó o se registró el pago).
  async function actualizarEstado() {
    setVerificando(true);
    setError('');
    const pinConsultado = pinIdentificado.current;
    try {
      const [datos, m] = await Promise.all([
        api.retomarSesion(pinConsultado),
        api.menuVigente(),
      ]);
      // Si mientras tanto se cambió de persona, la respuesta ya no aplica.
      if (pinIdentificado.current !== pinConsultado) return;
      aplicarIdentificacion(datos);
      setMenu(m);
    } catch (err) {
      if (pinIdentificado.current !== pinConsultado) return;
      // Pasaron las 8 h de la sesión: vuelve a pedir el PIN.
      if (err.status === 401) cambiarComensal();
      setError(err.message);
    } finally {
      setVerificando(false);
    }
  }

  async function identificar(e) {
    e?.preventDefault();
    if (enviando) return;
    setError('');
    setMensajeId('');
    setEnviando(true);
    try {
      const datos = await api.identificarPorPin(pin);
      pinIdentificado.current = datos.token_avisos;
      guardarSesion(datos.token_avisos);
      aplicarIdentificacion(datos);
      setRecienRegistrado(false);
      setPin('');
    } catch (err) {
      // El backend consultó la base y confirmó que el PIN no existe: no es
      // un error, es alguien nuevo. Se ofrece el registro con ese mismo PIN.
      // Cualquier otro fallo (incluido un 404 sin este código) se muestra
      // como error.
      if (err.codigo === 'PIN_NO_REGISTRADO') {
        setModoRegistro(true);
        setMensajeId('¡Te damos la bienvenida! Es tu primera vez por aquí: dinos tu nombre y listo.');
      } else {
        setError(err.message);
        rechazarPin();
      }
    } finally {
      setEnviando(false);
    }
  }

  async function registrar(e) {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      const datos = await api.registrarComensal(nombre, pin);
      pinIdentificado.current = datos.token_avisos;
      guardarSesion(datos.token_avisos);
      setComensal(datos);
      // Recién registrado: aún no tiene pedido de hoy ni deudas.
      setPedidoHoy(null);
      setDeuda(null);
      setExcepcionHoy(false);
      setRecienRegistrado(false);
      setModoRegistro(false);
      // Se retira el aviso de bienvenida.
      setMensajeId('');
      setNombre('');
      setPin('');
    } catch (err) {
      setError(err.message);
      setSacudirPin(true);
    } finally {
      setEnviando(false);
    }
  }

  function volverAPin() {
    setModoRegistro(false);
    setMensajeId('');
    setError('');
    setPin('');
    setNombre('');
  }

  async function confirmarPedido(e) {
    e.preventDefault();
    setErrorPedido('');
    if (!entrada) {
      setErrorPedido('Selecciona una entrada.');
      return;
    }
    if (!soloEntrada && !fondo) {
      setErrorPedido('Selecciona un fondo o marca "Solo entradas".');
      return;
    }
    setEnviando(true);
    const pinConsultado = pinIdentificado.current;
    try {
      const pedido = await api.crearPedido(
        comensal.id,
        entrada,
        soloEntrada ? null : fondo,
        instrucciones.trim() || null
      );
      // Se cambió de persona mientras se enviaba: no mostrar su pedido aquí.
      if (pinIdentificado.current !== pinConsultado) return;
      setPedidoHoy(pedido);
      setRecienRegistrado(true);
      setEntrada('');
      setFondo('');
      setSoloEntrada(false);
      setInstrucciones('');
    } catch (err) {
      // La deuda apareció (o se retiró la excepción) mientras elegía: se
      // reemplaza el formulario por el aviso de deuda.
      if (pinIdentificado.current !== pinConsultado) return;
      if (err.codigo === 'DEUDA_PENDIENTE') {
        setDeuda(err.datos.deuda);
        setExcepcionHoy(false);
      } else {
        setErrorPedido(err.message);
      }
    } finally {
      setEnviando(false);
    }
  }

  function cambiarComensal() {
    pinIdentificado.current = '';
    guardarSesion(null);
    setComensal(null);
    setPedidoHoy(null);
    setDeuda(null);
    setExcepcionHoy(false);
    setRecienRegistrado(false);
    setMensajeId('');
    setError('');
    setErrorPedido('');
    setEntrada('');
    setFondo('');
    setSoloEntrada(false);
    setInstrucciones('');
  }

  if (cargandoMenu || retomando) return <PantallaCargando />;

  // El día sigue aceptando pedidos si el servidor lo dice y el countdown
  // local no llegó a cero (la hora de cierre ya pasó en esta pantalla).
  const pedidosAbiertos =
    Boolean(menu?.pedidos_abiertos) && !(restante !== null && restante <= 0);
  // Sin platos el menú de hoy aún no se publica o el día ya se cerró.
  const hayMenu = Boolean(menu?.entradas);
  const sinPublicar = menu?.estado === 'sin_publicar';
  const bloqueadoPorDeuda = Boolean(deuda) && !excepcionHoy;
  const mostrarCountdown =
    Boolean(menu?.hora_cierre) && pedidosAbiertos && restante !== null && restante > 0;
  const mensajeCierre = menu?.dia_cerrado
    ? 'El día ya fue cerrado. Ya no se aceptan más pedidos.'
    : `Los pedidos de hoy están cerrados${
        menu?.hora_cierre ? ` (cierre a ${menu.hora_cierre})` : ''
      }. Ya no se aceptan más pedidos.`;

  // Clave del paso: al cambiar, la tarjeta se monta de nuevo y anima su entrada.
  const pasoTarjeta = comensal ? 'pedido' : modoRegistro ? 'registro' : 'pin';
  const finSacudida = () => setSacudirPin(false);

  return (
    <div className="contenedor">
      <Marca />
      <BotonAvisos tokenAvisos={comensal?.token_avisos} />

      {error && (
        <div className="aviso" role="alert">
          <IconoAlerta /> {error}
        </div>
      )}
      {mensajeId && (
        <div className="aviso bienvenida" role="status">
          <IconoSaludo /> {mensajeId}
        </div>
      )}

      {mostrarCountdown && <Countdown restante={restante} horaCierre={menu.hora_cierre} />}

      {/* Menú de hoy aún sin publicar: se avisa desde la entrada y no hay
          countdown. */}
      {!comensal && sinPublicar && (
        <div className="aviso info" role="status">
          <IconoCalendario />
          <span>{MENSAJE_SIN_PUBLICAR}</span>
        </div>
      )}

      {/* Aviso de cierre visible también antes de identificarse: cuando el
          countdown llega a cero la pantalla informa que ya no se pide. */}
      {!comensal && menu && !sinPublicar && !pedidosAbiertos && (
        <div className="aviso info" role="status">
          <IconoCandado />
          <span>{mensajeCierre}</span>
        </div>
      )}

      {!comensal && (
        <section className="tarjeta" key={pasoTarjeta}>
          {!modoRegistro ? (
            <PasoPin
              pin={pin}
              setPin={setPin}
              sacudirPin={sacudirPin}
              onFinSacudida={finSacudida}
              enviando={enviando}
              onSubmit={identificar}
            />
          ) : (
            <PasoRegistro
              nombre={nombre}
              setNombre={setNombre}
              pin={pin}
              setPin={setPin}
              sacudirPin={sacudirPin}
              onFinSacudida={finSacudida}
              enviando={enviando}
              onSubmit={registrar}
              onVolver={volverAPin}
            />
          )}
        </section>
      )}

      {comensal && (
        <section className="tarjeta" key={pasoTarjeta}>
          <BannerComensal
            nombre={comensal.nombre}
            fecha={menu?.fecha}
            tienePedido={Boolean(pedidoHoy)}
            onCambiar={cambiarComensal}
          />

          {pedidoHoy && (
            <PedidoDelDia
              pedidoHoy={pedidoHoy}
              recienRegistrado={recienRegistrado}
              nombreComensal={comensal.nombre}
            />
          )}

          {/* Deuda de días anteriores sin excepción: va antes que cualquier
              otro aviso, así se entera aunque el menú aún no se publique. */}
          {!pedidoHoy && bloqueadoPorDeuda && (
            <AvisoDeuda deuda={deuda} verificando={verificando} onVerificar={actualizarEstado} />
          )}

          {!pedidoHoy && !bloqueadoPorDeuda && sinPublicar && (
            <>
              <div className="aviso info" role="status">
                <IconoCalendario />
                <span>{MENSAJE_SIN_PUBLICAR}</span>
              </div>
              <button className="ancho" onClick={actualizarEstado} disabled={verificando}>
                {verificando && <Cargando />}
                {verificando ? 'Revisando…' : 'Volver a revisar'}
              </button>
            </>
          )}

          {!pedidoHoy && !bloqueadoPorDeuda && menu && !sinPublicar && !pedidosAbiertos && (
            <div className="aviso info" role="status">
              <IconoCandado />
              <span>{mensajeCierre}</span>
            </div>
          )}

          {!pedidoHoy && !bloqueadoPorDeuda && hayMenu && pedidosAbiertos && deuda && (
            <div className="aviso info" role="status">
              <IconoAlerta />
              <span>
                Tienes una deuda acumulada de S/{deuda.total.toFixed(2)}. El
                administrador te autorizó a pedir hasta que pagues; este pedido
                se sumará a lo que debes.
              </span>
            </div>
          )}

          {!pedidoHoy && !bloqueadoPorDeuda && hayMenu && pedidosAbiertos && (
            <FormularioPedido
              menu={menu}
              nombreComensal={comensal.nombre}
              entrada={entrada}
              setEntrada={setEntrada}
              fondo={fondo}
              setFondo={setFondo}
              soloEntrada={soloEntrada}
              setSoloEntrada={setSoloEntrada}
              instrucciones={instrucciones}
              setInstrucciones={setInstrucciones}
              errorPedido={errorPedido}
              enviando={enviando}
              onSubmit={confirmarPedido}
            />
          )}

          <button className="secundario ancho espacio-arriba" onClick={cambiarComensal}>
            Cambiar de comensal
          </button>
        </section>
      )}
    </div>
  );
}
