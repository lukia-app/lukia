import type { EstadoFijos } from './fijos';
import { formatearMonto } from './montos';

export type DatosAlcanza = {
  hoy: Date;
  /** Céntimos gastados en los últimos 14 días, hoy incluido y sin los pagos fijos: el alquiler no es el gasto de cada día. */
  gastoReciente: number;
  /** Fecha del primer movimiento guardado, o null si no hay ninguno. */
  primerMovimiento: Date | null;
  mes: { entradas: number; salidas: number };
  /** Último saldo escrito a mano, con lo que entró y salió desde que se escribió. */
  saldo: { centimos: number; entradas: number; salidas: number } | null;
  /** Los pagos fijos del mes. */
  fijos?: EstadoFijos;
};

export type Alcance = {
  estado: 'empezando' | 'bien' | 'ojo';
  mensaje: string;
  /** Gasto promedio por día, en céntimos. */
  ritmo: number;
  /** Pagos fijos del mes que faltan, en céntimos: ya están descontados. */
  porPagar: number;
  /** Días que quedan del mes, sin contar hoy. */
  diasQueFaltan: number;
  /** Solo con saldo. */
  saldoHoy: number | null;
  /** Solo con saldo; null si a este ritmo no se acaba (no hay gastos). */
  sinPlata: Date | null;
  /** Solo sin saldo; negativo si faltaría plata. */
  sobrante: number | null;
};

const DIA_MS = 86_400_000;
const DIA_Y_MES = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'long' });
const inicioDelDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** "¿Me alcanza?" (mapa, sección 8): con saldo, el día en que se acaba la plata; sin saldo, lo que sobraría a fin de mes. */
export function calcularAlcance({ hoy, gastoReciente, primerMovimiento, mes, saldo, fijos }: DatosAlcanza): Alcance {
  // Si recién empezó, se divide entre los días que lleva y no entre 14
  const diasDeUso = primerMovimiento
    ? Math.round((inicioDelDia(hoy).getTime() - inicioDelDia(primerMovimiento).getTime()) / DIA_MS) + 1
    : 1;
  const ritmo = Math.round(gastoReciente / Math.min(14, Math.max(1, diasDeUso)));
  const diasQueFaltan = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate() - hoy.getDate();
  const porPagar = fijos?.porPagar ?? 0;
  const base = { ritmo, porPagar, diasQueFaltan, saldoHoy: null, sinPlata: null, sobrante: null };

  if (saldo) {
    const saldoHoy = saldo.centimos + saldo.entradas - saldo.salidas;
    if (saldoHoy <= 0) {
      return {
        ...base, saldoHoy, sinPlata: inicioDelDia(hoy), estado: 'ojo',
        mensaje: 'Según tu saldo ya no te queda plata. Si te entró algo, ajústalo.',
      };
    }
    const libre = saldoHoy - porPagar;
    if (porPagar > 0 && libre <= 0) {
      return {
        ...base, saldoHoy, sinPlata: inicioDelDia(hoy), estado: 'ojo',
        mensaje: `Tienes ${formatearMonto(saldoHoy)} y te falta pagar ${formatearMonto(porPagar)} de tus pagos fijos.`,
      };
    }
    if (ritmo === 0) {
      return { ...base, saldoHoy, estado: 'bien', mensaje: `Vas bien: tienes ${formatearMonto(saldoHoy)} y estos días no gastaste.` };
    }
    // shortcut: no aparta los pagos fijos del mes que viene; si la fecha pasa de fin de mes, es aproximada
    const dias = Math.floor(libre / ritmo);
    const sinPlata = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + dias);
    if (dias >= diasQueFaltan) {
      return {
        ...base, saldoHoy, sinPlata, estado: 'bien',
        mensaje: `Vas bien: a este ritmo tu plata te dura hasta el ${DIA_Y_MES.format(sinPlata)}.`,
      };
    }
    return {
      ...base, saldoHoy, sinPlata, estado: 'ojo',
      mensaje: dias === 0 ? 'A este ritmo te quedas sin plata hoy.' : `A este ritmo te quedas sin plata el día ${sinPlata.getDate()}.`,
    };
  }

  if (!primerMovimiento) {
    return { ...base, estado: 'empezando', mensaje: 'Con tus primeros pagos anotados, aquí te digo si te alcanza hasta fin de mes.' };
  }
  // sin saldo ni ingresos anotados no se sabe con qué plata cuenta: decir "te faltarían" sería inventar
  if (mes.entradas === 0) {
    return { ...base, estado: 'empezando', mensaje: 'Para saber si te alcanza, dime cuánta plata tienes hoy.' };
  }
  const sobrante = mes.entradas - mes.salidas - porPagar - ritmo * diasQueFaltan;
  return sobrante >= 0
    ? { ...base, sobrante, estado: 'bien', mensaje: `Vas bien: te sobrarían ${formatearMonto(sobrante)} a fin de mes.` }
    : { ...base, sobrante, estado: 'ojo', mensaje: `A este ritmo te faltarían ${formatearMonto(-sobrante)} para fin de mes.` };
}
