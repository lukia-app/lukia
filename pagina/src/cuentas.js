// Las cuentas de la demostración "¿Me alcanza?": un diciembre inventado que avanza con el scroll.
export const TOPE = 500;
export const ENTRO = 640;
const DIAS = 31;

export const acotar = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
export const soles = (n) => `S/\u00a0${n.toFixed(2)}`;

/** Estado del mes cuando la escena va en `p` (de 0 a 1): del día 4 al 21, con gastos que se aceleran. */
export function mesEn(p) {
  const dia = 4 + Math.round(p * 17);
  const gastado = Math.round(24 + 556 * p ** 1.2);
  const tengo = ENTRO - gastado;
  const diario = gastado / dia;
  const hasta = dia + Math.floor(tengo / diario); // último día con plata a este ritmo
  return {
    dia, gastado, tengo, diario, hasta,
    alcanza: hasta >= DIAS,
    estado: gastado > TOPE ? 'sale' : gastado >= TOPE * 0.8 ? 'aviso' : 'entra',
  };
}
