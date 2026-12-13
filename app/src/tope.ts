import Storage from 'expo-sqlite/kv-store';
import { formatearMonto } from './montos';

/** Cuánto quiere gastar el usuario como máximo en el mes, en céntimos. Solo vive en el celular. Avisa, no bloquea. */
export const CLAVE_TOPE = 'tope';
/** Hasta dónde se avisó este mes (`avisoTope.ts`): "2026-12|cerca". */
export const CLAVE_TOPE_AVISADO = 'tope:avisado';

export function leerTope(): number | null {
  const tope = Number(Storage.getItemSync(CLAVE_TOPE));
  return Number.isSafeInteger(tope) && tope > 0 ? tope : null;
}

export function guardarTope(centimos: number | null): void {
  if (centimos) Storage.setItemSync(CLAVE_TOPE, String(centimos));
  else Storage.removeItemSync(CLAVE_TOPE);
}

/** Cómo va el mes contra el tope: "cerca" desde el 80 %. */
export function estadoTope(gastado: number, tope: number): { estado: 'bien' | 'cerca' | 'pasado'; parte: number; texto: string } {
  const parte = Math.min(1, gastado / tope);
  if (gastado > tope) return { estado: 'pasado', parte, texto: `Te pasaste por ${formatearMonto(gastado - tope)}` };
  return { estado: parte >= 0.8 ? 'cerca' : 'bien', parte, texto: `Te quedan ${formatearMonto(tope - gastado)}` };
}

/** Lo que se dice al guardar un gasto: '' si no hay tope o todavía está lejos. */
export function avisoDeTope(gastado: number): string {
  const tope = leerTope();
  const r = tope && estadoTope(gastado, tope);
  return r && r.estado !== 'bien' ? `${r.texto} de tu tope del mes` : '';
}
