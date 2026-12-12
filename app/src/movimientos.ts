// Mismos campos que en el servidor (mapa, sección 6), más los que solo viven en el celular.
export type Movimiento = {
  id: string;
  tipo: 'gasto' | 'ingreso';
  centimos: number;
  categoria: string;
  metodo: 'yape' | 'plin' | 'tarjeta' | 'efectivo' | 'otro';
  origen: 'notificacion' | 'frase' | 'manual' | 'captura';
  comercio: string | null;
  nota: string | null;
  /** Nombre de la persona. Nunca sale del celular. */
  contraparte: string | null;
  fecha: string; // ISO en UTC
  por_revisar: number; // 0 o 1, como lo guarda SQLite
};

// Crear un Intl.DateTimeFormat es caro en Hermes: se crean una vez.
export const FECHA_LARGA = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
const FECHA_CON_ANIO = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const MES = new Intl.DateTimeFormat('es-PE', { month: 'long' });
export const HORA = new Intl.DateTimeFormat('es-PE', { hour: 'numeric', minute: '2-digit' });

export type Filtro = 'todo' | 'entra' | 'sale' | 'revisar';

export function filtrar(movimientos: Movimiento[], filtro: Filtro): Movimiento[] {
  if (filtro === 'todo') return movimientos;
  if (filtro === 'revisar') return movimientos.filter((m) => m.por_revisar);
  return movimientos.filter((m) => (m.tipo === 'ingreso') === (filtro === 'entra'));
}

export type Dia = { clave: string; titulo: string; entradas: number; salidas: number; movimientos: Movimiento[] };

function claveDia(fecha: Date): string {
  return `${fecha.getFullYear()}-${fecha.getMonth()}-${fecha.getDate()}`;
}

/** Agrupa por día local, en el orden en que llegan (se esperan de más nuevo a más viejo). */
export function agruparPorDia(movimientos: Movimiento[], hoy = new Date()): Dia[] {
  const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  const dias = new Map<string, Dia>();
  for (const m of movimientos) {
    const fecha = new Date(m.fecha);
    const clave = claveDia(fecha);
    let dia = dias.get(clave);
    if (!dia) {
      const nombre = (fecha.getFullYear() === hoy.getFullYear() ? FECHA_LARGA : FECHA_CON_ANIO).format(fecha);
      const titulo =
        clave === claveDia(hoy) ? 'Hoy' : clave === claveDia(ayer) ? `Ayer, ${nombre.split(',')[0]}` : nombre;
      dia = { clave, titulo: titulo.toUpperCase(), entradas: 0, salidas: 0, movimientos: [] };
      dias.set(clave, dia);
    }
    dia.movimientos.push(m);
    if (m.tipo === 'ingreso') dia.entradas += m.centimos;
    else dia.salidas += m.centimos;
  }
  return [...dias.values()];
}

/** Lo que se muestra en grande en la fila: comercio, persona o nota, en ese orden. */
export function nombreDeMovimiento(m: Movimiento): string {
  if (m.por_revisar) return '¿En qué fue esto?';
  return m.comercio ?? m.contraparte ?? m.nota ?? m.categoria;
}

export const METODOS: Record<Movimiento['metodo'], string> = {
  yape: 'Yape', plin: 'Plin', tarjeta: 'Tarjeta', efectivo: 'Efectivo', otro: 'Otro',
};

export function detalleDeMovimiento(m: Movimiento): string {
  const hora = HORA.format(new Date(m.fecha));
  return [m.por_revisar ? 'Por revisar' : m.categoria, METODOS[m.metodo], hora].join(' · ');
}
