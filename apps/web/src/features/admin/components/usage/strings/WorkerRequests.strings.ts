// The texts of WorkerRequests.

const percent = (share: number) =>
  share > 0 && share < 0.01 ? 'menos de 1 %' : `${Math.round(share * 100)} %`;

export const workerRequestsStrings = {
  title: 'Pedidos al Worker',
  help: (included: number) =>
    `Lo que Cloudflare cuenta contra los ${included.toLocaleString('es-CL')} pedidos al mes que incluye Workers Paid, sumando todos los Workers de la cuenta; pasado eso, cobra USD 0,30 por cada millón más. Los 30 días son una aproximación del mes de cobro, que no parte justo hoy. Cada día va de medianoche a medianoche UTC (21:00 en Chile con horario de verano) y las cifras llegan con unos minutos de atraso. En naranjo, desde el 80 %.`,
  unavailable: 'No se pudieron leer los pedidos. Intenta de nuevo en un rato.',
  total: (total: number, included: number, share: number) =>
    `Últimos 30 días: ${total.toLocaleString('es-CL')} de ${included.toLocaleString('es-CL')} (${percent(share)})`,
  day: 'Día (UTC)',
  requests: 'Pedidos',
  today: 'Hoy, hasta ahora',
} as const;
