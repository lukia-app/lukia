/** Devuelve céntimos enteros, o null si el texto no es un monto válido. */
export function leerMonto(texto: string): number | null {
  // "1,250.50" como lo muestra la app: la coma seguida de 3 cifras es de miles; "8,50" sigue siendo decimal
  const partes = /^(\d{1,3},\d{3}|\d{1,6})(?:[.,](\d{1,2}))?$/.exec(texto.trim());
  if (!partes) return null;
  const centimos = Number(partes[1].replace(/,/g, '')) * 100 + Number((partes[2] ?? '').padEnd(2, '0'));
  return centimos > 0 ? centimos : null;
}

export function formatearMonto(centimos: number): string {
  // con coma de miles, como lo muestran Yape y los bancos: S/ 1,250.50
  return `S/ ${(centimos / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',')}`;
}

/** Con signo y flecha de texto, para no depender solo del color: "+ S/ 15.00" o "− S/ 8.00". */
export function montoConSigno(tipo: 'gasto' | 'ingreso', centimos: number): string {
  return `${tipo === 'ingreso' ? '+' : '−'} ${formatearMonto(centimos)}`;
}
