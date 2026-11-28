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
