// Estadisticas de pedidos para el administrador: cuantos pedidos entran
// cada dia y el promedio. Solo se cuentan los dias con pedidos (fines de
// semana o feriados sin almuerzo no bajan el promedio) y el dia de hoy queda
// fuera del promedio porque todavia puede recibir pedidos.

const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

const red1 = (n) => Math.round(n * 10) / 10;

// 0 (domingo) .. 6 (sabado) de una fecha "YYYY-MM-DD", sin depender de la TZ.
export function diaSemana(fecha) {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

// Nucleo puro. `dias`: [{ fecha: 'YYYY-MM-DD', cantidad }] ordenados.
export function resumirPedidosPorDia(dias, hoy) {
  const serie = dias.map((d) => ({ fecha: d.fecha, cantidad: Number(d.cantidad) }));
  const completos = serie.filter((d) => d.fecha !== hoy && d.cantidad > 0);
  const suma = completos.reduce((acc, d) => acc + d.cantidad, 0);
  const maximo = completos.reduce((max, d) => (d.cantidad > (max?.cantidad ?? -1) ? d : max), null);

  // Promedio por dia de la semana (lunes primero), solo los que tuvieron pedidos.
  const porSemana = new Map();
  for (const d of completos) {
    const dia = diaSemana(d.fecha);
    const acc = porSemana.get(dia) || { suma: 0, dias: 0 };
    acc.suma += d.cantidad;
    acc.dias += 1;
    porSemana.set(dia, acc);
  }
  const por_dia_semana = [1, 2, 3, 4, 5, 6, 0]
    .filter((dia) => porSemana.has(dia))
    .map((dia) => {
      const { suma: s, dias: n } = porSemana.get(dia);
      return { dia: DIAS_SEMANA[dia], promedio: red1(s / n), dias: n };
    });

  return {
    serie,
    dias_con_pedidos: completos.length,
    total_pedidos: suma,
    promedio: completos.length ? red1(suma / completos.length) : 0,
    maximo: maximo ? { fecha: maximo.fecha, cantidad: maximo.cantidad } : null,
    por_dia_semana,
  };
}

// Nucleo puro: tiempos de pago por comensal. `filas`:
// [{ comensal_id, comensal, minutos, mismo_dia, pendiente }] donde `minutos`
// es lo que tardo en pagar desde la hora de cierre (o desde su pedido si lo
// hizo despues), y `pendiente` marca pedidos de dias pasados aun sin pagar.
export function resumirTiemposPago(filas) {
  const grupos = new Map();
  for (const f of filas) {
    if (!grupos.has(f.comensal_id)) {
      grupos.set(f.comensal_id, { comensal_id: f.comensal_id, comensal: f.comensal, tiempos: [], mismoDia: 0, pendientes: 0 });
    }
    const g = grupos.get(f.comensal_id);
    if (f.pendiente) {
      g.pendientes += 1;
    } else if (f.minutos !== null && f.minutos !== undefined) {
      g.tiempos.push(Math.max(0, Number(f.minutos)));
      if (f.mismo_dia) g.mismoDia += 1;
    }
  }

  const promedio = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  const pct = (n, total) => (total ? Math.round((n / total) * 100) : null);

  const por_comensal = [...grupos.values()]
    .map((g) => ({
      comensal_id: g.comensal_id,
      comensal: g.comensal,
      pagos: g.tiempos.length,
      pendientes: g.pendientes,
      promedio_min: promedio(g.tiempos),
      maximo_min: g.tiempos.length ? Math.round(Math.max(...g.tiempos)) : null,
      mismo_dia_pct: pct(g.mismoDia, g.tiempos.length),
    }))
    // Mas rapido primero; quien aun no registra pagos, al final.
    .sort(
      (a, b) =>
        (a.promedio_min ?? Infinity) - (b.promedio_min ?? Infinity) ||
        a.comensal.localeCompare(b.comensal, 'es')
    );

  const todos = [...grupos.values()].flatMap((g) => g.tiempos);
  const mismoDia = [...grupos.values()].reduce((acc, g) => acc + g.mismoDia, 0);
  return {
    pagos: todos.length,
    promedio_min: promedio(todos),
    mismo_dia_pct: pct(mismoDia, todos.length),
    pendientes: por_comensal.reduce((acc, c) => acc + c.pendientes, 0),
    por_comensal,
  };
}
