import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Aviso, Esqueleto } from '../ui.jsx';
import Vacio from './Vacio.jsx';

const PERIODOS = [7, 30, 90];

// "27/11" a partir de "2026-11-27".
const diaMes = (fecha) => `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;

// Minutos a texto legible: "45 min", "2 h 10 min", "1,5 días".
function duracion(min) {
  if (min === null || min === undefined) return '—';
  if (min < 60) return `${min} min`;
  if (min < 24 * 60) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const d = Math.round((min / (24 * 60)) * 10) / 10;
  return `${String(d).replace('.', ',')} ${d === 1 ? 'día' : 'días'}`;
}

// Tiempos de pago de cada comensal en el periodo.
function TiemposPago({ datos, dias }) {
  const t = datos.tiempos_pago;
  if (!t) return null;
  const max = Math.max(1, ...t.por_comensal.map((c) => c.promedio_min ?? 0));
  return (
    <section className="tarjeta">
      <h2>Tiempos de pago</h2>
      <p className="nota">
        Desde la hora de cierre del día (o desde el pedido, si pidió después)
        hasta que se marcó pagado, en los últimos {dias} días.
      </p>
      {t.por_comensal.length === 0 ? (
        <Vacio texto="Aún no hay pagos registrados en este periodo." />
      ) : (
        <>
          <div className="resumen">
            <div className="dato">
              <span className="dato-etiqueta">Promedio general</span>
              <span className="dato-valor">{duracion(t.promedio_min)}</span>
              <span className="dato-sub">{t.pagos} pago(s)</span>
            </div>
            <div className="dato cobrado">
              <span className="dato-etiqueta">Pagan el mismo día</span>
              <span className="dato-valor">{t.mismo_dia_pct ?? '—'}{t.mismo_dia_pct !== null && '%'}</span>
              <span className="dato-sub">de los pagos</span>
            </div>
            <div className="dato pendiente">
              <span className="dato-etiqueta">Sin pagar</span>
              <span className="dato-valor">{t.pendientes}</span>
              <span className="dato-sub">pedido(s) de días pasados</span>
            </div>
          </div>
          <div className="tabla-envoltura">
            <table className="tabla">
              <caption className="solo-lectura">Tiempo de pago por comensal, del más rápido al más lento</caption>
              <thead>
                <tr>
                  <th scope="col">Comensal</th>
                  <th scope="col">Promedio</th>
                  <th scope="col">Más tardío</th>
                  <th scope="col" className="num">Mismo día</th>
                  <th scope="col" className="num">Pagos</th>
                  <th scope="col" className="num">Sin pagar</th>
                </tr>
              </thead>
              <tbody>
                {t.por_comensal.map((c) => (
                  <tr key={c.comensal_id}>
                    <td data-label="Comensal"><strong>{c.comensal}</strong></td>
                    <td data-label="Promedio">
                      <span className="semana-pista tiempo-pista" aria-hidden="true">
                        <span
                          className="semana-barra"
                          style={{ width: `${((c.promedio_min ?? 0) / max) * 100}%` }}
                        />
                      </span>
                      {duracion(c.promedio_min)}
                    </td>
                    <td data-label="Más tardío">{duracion(c.maximo_min)}</td>
                    <td className="num" data-label="Mismo día">
                      {c.mismo_dia_pct === null ? '—' : `${c.mismo_dia_pct}%`}
                    </td>
                    <td className="num" data-label="Pagos">{c.pagos}</td>
                    <td className="num" data-label="Sin pagar">
                      {c.pendientes > 0 ? <span className="badge pendiente">{c.pendientes}</span> : 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

// Barras de pedidos por día con la línea del promedio. Cada barra muestra
// su valor al pasar el mouse o enfocarla con el teclado.
function GraficoPedidos({ serie, promedio, hoy }) {
  const [activo, setActivo] = useState(null);
  const ALTO = 180;
  const maximo = Math.max(1, ...serie.map((d) => d.cantidad), promedio);
  // Escala con un poco de aire arriba, redondeada a un número "limpio".
  const tope = Math.ceil((maximo * 1.15) / 5) * 5;
  const y = (v) => ALTO - (v / tope) * ALTO;
  const ancho = 100 / serie.length;
  // Con muchos días no caben todas las fechas: se rotulan algunas.
  const cadaCuanto = Math.ceil(serie.length / 10);

  return (
    <div className="grafico" onMouseLeave={() => setActivo(null)}>
      <div className="grafico-ejes">
        <span>{tope}</span>
        <span>{tope / 2}</span>
        <span>0</span>
      </div>
      <div className="grafico-area" style={{ height: ALTO }}>
        <div className="grafico-guia" style={{ top: 0 }} />
        <div className="grafico-guia" style={{ top: ALTO / 2 }} />
        <div className="grafico-promedio" style={{ top: y(promedio) }}>
          <span>Promedio {promedio}</span>
        </div>
        {serie.map((d, i) => {
          const esHoy = d.fecha === hoy;
          return (
            <button
              type="button"
              key={d.fecha}
              className={`grafico-columna ${activo === i ? 'activa' : ''}`}
              style={{ left: `${i * ancho}%`, width: `${ancho}%` }}
              onMouseEnter={() => setActivo(i)}
              onFocus={() => setActivo(i)}
              onBlur={() => setActivo(null)}
              aria-label={`${d.fecha}${esHoy ? ' (hoy)' : ''}: ${d.cantidad} pedido(s)`}
            >
              <span
                className={`grafico-barra ${esHoy ? 'hoy' : ''}`}
                style={{ height: `${(d.cantidad / tope) * 100}%` }}
              />
            </button>
          );
        })}
        {activo !== null && serie[activo] && (
          <div
            className="grafico-tooltip"
            style={{
              left: `${(activo + 0.5) * ancho}%`,
              top: y(serie[activo].cantidad),
            }}
          >
            <strong>{serie[activo].cantidad} pedido(s)</strong>
            <span>
              {serie[activo].fecha === hoy ? 'Hoy (en curso)' : diaMes(serie[activo].fecha)}
            </span>
          </div>
        )}
      </div>
      <div className="grafico-fechas" aria-hidden="true">
        {serie.map((d, i) => (
          <span key={d.fecha} style={{ left: `${(i + 0.5) * ancho}%` }}>
            {i % cadaCuanto === 0 || i === serie.length - 1 ? diaMes(d.fecha) : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

// Pestaña de estadísticas: quiénes pidieron hoy y cuántos pedidos entran
// por día en promedio.
export default function TabEstadisticas() {
  const [dias, setDias] = useState(30);
  const [datos, setDatos] = useState(null);
  const [mensaje, setMensaje] = useState(null);

  useEffect(() => {
    let vigente = true;
    setMensaje(null);
    api
      .estadisticas(dias)
      .then((d) => vigente && setDatos(d))
      .catch((err) => vigente && setMensaje({ tipo: 'error', texto: err.message }));
    return () => {
      vigente = false;
    };
  }, [dias]);

  const hoy = datos?.hoy;
  const pagados = hoy ? hoy.pedidos.filter((p) => p.estado === 'pagado').length : 0;

  return (
    <>
      <section className="tarjeta">
        <h2>Pedidos de hoy</h2>
        <Aviso mensaje={mensaje} />
        {!datos ? (
          !mensaje && <Esqueleto lineas={4} etiqueta="Cargando estadísticas" />
        ) : (
          <>
            <div className="resumen">
              <div className="dato">
                <span className="dato-etiqueta">Pidieron hoy</span>
                <span className="dato-valor">{hoy.cantidad}</span>
                <span className="dato-sub">
                  {pagados} pagado(s) · {hoy.cantidad - pagados} pendiente(s)
                </span>
              </div>
              <div className="dato pendiente">
                <span className="dato-etiqueta">No pidieron hoy</span>
                <span className="dato-valor">{hoy.sin_pedir.length}</span>
                <span className="dato-sub">pidieron en los últimos {datos.dias} días</span>
              </div>
            </div>

            {hoy.cantidad === 0 ? (
              <Vacio texto="Todavía no hay pedidos hoy." />
            ) : (
              <div className="tabla-envoltura">
                <table className="tabla">
                  <caption className="solo-lectura">Comensales que pidieron hoy</caption>
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Comensal</th>
                      <th scope="col">Pedido</th>
                      <th scope="col">Hora</th>
                      <th scope="col">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hoy.pedidos.map((p, i) => (
                      <tr key={p.id}>
                        <td data-label="#">{i + 1}</td>
                        <td data-label="Comensal"><strong>{p.comensal}</strong></td>
                        <td data-label="Pedido">
                          {p.entrada}
                          {p.fondo ? ` + ${p.fondo}` : ' (solo entrada)'}
                        </td>
                        <td data-label="Hora">{p.hora}</td>
                        <td data-label="Estado">
                          <span className={`badge ${p.estado}`}>{p.estado}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {hoy.sin_pedir.length > 0 && (
              <>
                <h3>Suelen pedir pero hoy no</h3>
                <ul className="lista-chips">
                  {hoy.sin_pedir.map((c) => (
                    <li key={c.comensal_id}>
                      {c.comensal}
                      <span className="nota">
                        {' '}· {c.pedidos_periodo} pedido(s), último {diaMes(c.ultimo_pedido)}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </section>

      <section className="tarjeta">
        <div className="deudor-cabecera">
          <h2>Pedidos por día</h2>
          <div className="segmentado" role="group" aria-label="Periodo">
            {PERIODOS.map((n) => (
              <button
                key={n}
                type="button"
                className={n === dias ? 'activa' : 'secundario'}
                aria-pressed={n === dias}
                onClick={() => setDias(n)}
              >
                {n} días
              </button>
            ))}
          </div>
        </div>
        <p className="nota">
          El promedio cuenta solo los días con pedidos y deja fuera hoy, que
          todavía está en curso.
        </p>
        {!datos ? (
          !mensaje && <Esqueleto lineas={4} etiqueta="Cargando gráfico" />
        ) : datos.serie.length === 0 ? (
          <Vacio texto="Aún no hay pedidos en este periodo." />
        ) : (
          <>
            <div className="resumen">
              <div className="dato">
                <span className="dato-etiqueta">Promedio por día</span>
                <span className="dato-valor">{datos.promedio}</span>
                <span className="dato-sub">{datos.dias_con_pedidos} día(s) con pedidos</span>
              </div>
              <div className="dato cobrado">
                <span className="dato-etiqueta">Día con más pedidos</span>
                <span className="dato-valor">{datos.maximo ? datos.maximo.cantidad : '—'}</span>
                <span className="dato-sub">
                  {datos.maximo ? diaMes(datos.maximo.fecha) : 'sin días completos'}
                </span>
              </div>
              <div className="dato">
                <span className="dato-etiqueta">Total del periodo</span>
                <span className="dato-valor">{datos.total_pedidos}</span>
                <span className="dato-sub">sin contar hoy</span>
              </div>
            </div>

            <GraficoPedidos serie={datos.serie} promedio={datos.promedio} hoy={datos.fecha} />

            {datos.por_dia_semana.length > 0 && (
              <>
                <h3>Promedio por día de la semana</h3>
                <div className="semana">
                  {datos.por_dia_semana.map((d) => {
                    const max = Math.max(...datos.por_dia_semana.map((x) => x.promedio));
                    return (
                      <div className="semana-fila" key={d.dia}>
                        <span className="semana-dia">{d.dia}</span>
                        <span className="semana-pista">
                          <span
                            className="semana-barra"
                            style={{ width: `${(d.promedio / max) * 100}%` }}
                          />
                        </span>
                        <span className="semana-valor">{d.promedio}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <details className="grafico-tabla">
              <summary>Ver como tabla</summary>
              <div className="tabla-envoltura">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th scope="col">Fecha</th>
                      <th scope="col" className="num">Pedidos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...datos.serie].reverse().map((d) => (
                      <tr key={d.fecha}>
                        <td data-label="Fecha">
                          {d.fecha}
                          {d.fecha === datos.fecha && ' (hoy)'}
                        </td>
                        <td className="num" data-label="Pedidos">{d.cantidad}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </section>

      {datos && <TiemposPago datos={datos} dias={datos.dias} />}
    </>
  );
}
