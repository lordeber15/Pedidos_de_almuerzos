import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  IconoAlerta,
  IconoCandado,
  IconoEtiqueta,
  IconoGrafico,
  IconoLista,
  IconoMenu,
  IconoMonedas,
  IconoReloj,
  IconoSalir,
} from '../ui.jsx';
import TabMenu from './TabMenu.jsx';
import TabLista from './TabLista.jsx';
import TabPrecios from './TabPrecios.jsx';
import TabHorario from './TabHorario.jsx';
import TabCobros from './TabCobros.jsx';
import TabDeudas from './TabDeudas.jsx';
import TabEstadisticas from './TabEstadisticas.jsx';
import TabPassword from './TabPassword.jsx';

const PESTANAS = [
  ['menu', 'Menú del día', IconoMenu],
  ['lista', 'Pedidos del día', IconoLista],
  ['precios', 'Precios', IconoEtiqueta],
  ['horario', 'Horario', IconoReloj],
  ['cobros', 'Cobros del día', IconoMonedas],
  ['deudas', 'Deudas', IconoAlerta],
  ['estadisticas', 'Estadísticas', IconoGrafico],
  ['password', 'Contraseña', IconoCandado],
];

export default function Panel({ onSalir }) {
  // La pestaña activa vive en el hash de la URL (#cobros) para no perderla
  // al recargar y poder compartir el enlace directo.
  const { hash } = useLocation();
  const navegar = useNavigate();
  const idHash = hash.replace('#', '');
  const pestania = PESTANAS.some(([id]) => id === idHash) ? idHash : 'menu';

  const lista = useRef(null);
  const [indicador, setIndicador] = useState(null);
  // true cuando en móvil quedan pestañas ocultas a la derecha (difumina el borde).
  const [hayMas, setHayMas] = useState(false);

  function revisarDesborde() {
    const el = lista.current;
    if (el) setHayMas(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }

  // Indicador deslizante bajo la pestaña activa: se mide la posición del
  // botón activo y se recalcula al cambiar de pestaña o de tamaño.
  useLayoutEffect(() => {
    function medir() {
      const boton = lista.current?.querySelector('[aria-current="page"]');
      if (!boton) return;
      setIndicador({
        left: boton.offsetLeft,
        top: boton.offsetTop,
        width: boton.offsetWidth,
        height: boton.offsetHeight,
      });
      revisarDesborde();
    }
    medir();
    // Centra la pestaña activa (solo desplaza la lista, no la página): en
    // móvil siempre asoman las pestañas vecinas a los lados.
    const el = lista.current;
    const boton = el?.querySelector('[aria-current="page"]');
    if (el && boton) {
      el.scrollTo({ left: boton.offsetLeft - (el.clientWidth - boton.offsetWidth) / 2 });
    }
    window.addEventListener('resize', medir);
    // Las fuentes web cambian el ancho de los botones al terminar de cargar.
    document.fonts?.ready.then(medir);
    return () => window.removeEventListener('resize', medir);
  }, [pestania]);

  return (
    <div className="contenedor">
      <div className="barra-superior">
        <button className="secundario sesion" onClick={onSalir}>
          <IconoSalir tam={16} />
          Cerrar sesión
        </button>
      </div>
      <header className="marca">
        <span className="marca-icono"><IconoCandado tam={30} /></span>
        <h1>Panel de administración</h1>
        <p className="marca-sub">Menú, precios y cobros del día</p>
      </header>

      <nav className="pestanas" aria-label="Secciones de administración">
        <div
          className={`pestanas-lista ${hayMas ? 'hay-mas' : ''}`}
          ref={lista}
          onScroll={revisarDesborde}
        >
          {indicador && (
            <span
              className="pestanas-indicador"
              aria-hidden="true"
              style={{
                transform: `translate(${indicador.left}px, ${indicador.top}px)`,
                width: indicador.width,
                height: indicador.height,
              }}
            />
          )}
          {PESTANAS.map(([id, etiqueta, Icono]) => (
            <button
              key={id}
              className={pestania === id ? 'activa' : ''}
              aria-current={pestania === id ? 'page' : undefined}
              onClick={() => navegar({ hash: id }, { replace: true })}
            >
              <Icono tam={16} />
              {etiqueta}
            </button>
          ))}
        </div>
      </nav>

      {/* key: al cambiar de pestaña el contenido se monta de nuevo y anima */}
      <div className="panel-pestana" key={pestania}>
        {pestania === 'menu' && <TabMenu />}
        {pestania === 'lista' && <TabLista />}
        {pestania === 'precios' && <TabPrecios />}
        {pestania === 'horario' && <TabHorario />}
        {pestania === 'cobros' && <TabCobros />}
        {pestania === 'deudas' && <TabDeudas />}
        {pestania === 'estadisticas' && <TabEstadisticas />}
        {pestania === 'password' && <TabPassword />}
      </div>
    </div>
  );
}
