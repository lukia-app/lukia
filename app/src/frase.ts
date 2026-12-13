import type { CATEGORIAS_GASTO, CATEGORIAS_INGRESO } from './categorias';
import { leerMonto } from './montos';
import type { Movimiento } from './movimientos';

/** Lo que el lector del celular entendió de una frase (docs/backend/ia/03b, sección 1). */
export type Leido = {
  tipo: Movimiento['tipo'];
  centimos: number | null; // null si no hay monto o hay dos distintos
  categoria: string | null;
  metodo: Movimiento['metodo'];
  nota: string | null;
  /** Exactamente un monto y una categoría: se muestra la vista previa sin llamar a la IA. */
  seguro: boolean;
};

// Sin prototipo: si no, "constructor" o "valueOf" darían una función en vez de undefined
const NUMEROS: Record<string, number> = Object.assign(Object.create(null), {
  un: 1, una: 1, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuna: 21, treinta: 30, cuarenta: 40, cincuenta: 50,
  sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300,
  cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900, mil: 1000,
});
const MAX_CENTIMOS = 99_999_999; // el tope de leerMonto
['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'].forEach((p, i) => {
  NUMEROS[p] = i + 1;
  NUMEROS[`veinti${p}`] = 21 + i;
});

const MONEDA = /^(lucas?|mangos?|sol|soles)$/;
const MEDIA = /^medi[oa]$/;

// Además de las palabras de INGRESOS, estas también dicen que es ingreso (pero no en qué categoría)
const VERBOS_INGRESO = { ingreso: ['me dieron', 'me yapearon', 'me plinearon', 'recibi'] };

// Palabras ya sin tildes; las de varias palabras van con espacio. También cuentan en plural (+s o +es).
const GASTOS: Partial<Record<(typeof CATEGORIAS_GASTO)[number], string[]>> = {
  'Comida y menú': [
    'menu', 'almuerzo', 'almorce', 'desayuno', 'desayune', 'cena', 'cene', 'comida', 'lonche', 'chifa', 'pollo',
    'pollada', 'broaster', 'salchipapa', 'hamburguesa', 'pizza', 'ceviche', 'anticucho', 'chicharron', 'tamal',
    'empanada', 'sanguche', 'sandwich', 'pan', 'cafe', 'jugo', 'gaseosa', 'inca kola', 'coca', 'agua', 'galleta',
    'snack', 'chocolate', 'helado', 'fruta', 'golosina', 'keke', 'bodega', 'mercado', 'comedor', 'cafeteria', 'kiosko',
    'tambo', 'oxxo', 'plaza vea', 'tottus', 'metro', 'wong', 'mass', 'vivanda', 'bembos', 'kfc', 'mcdonalds',
    'popeyes', 'starbucks', 'norkys', 'rokys', 'dominos', 'papa johns', 'rappi', 'pedidosya',
  ],
  Pasajes: [
    'pasaje', 'combi', 'micro', 'bus', 'omnibus', 'taxi', 'mototaxi', 'uber', 'didi', 'indrive', 'cabify',
    'metropolitano', 'tren', 'corredor', 'colectivo', 'peaje',
  ],
  Universidad: [
    'copia', 'fotocopia', 'impresion', 'anillado', 'matricula', 'pension', 'libro', 'cuaderno', 'utiles', 'lapicero',
    'lapiz', 'folder', 'separata', 'crisol', 'tesis', 'inscripcion', 'curso', 'universidad',
  ],
  'Celular e internet': ['recarga', 'internet', 'plan', 'megas', 'celular', 'chip', 'claro', 'movistar', 'entel', 'bitel'],
  Salidas: [
    'cine', 'cineplanet', 'cinemark', 'discoteca', 'chela', 'cerveza', 'trago', 'salida', 'juego', 'fiesta', 'tono',
    'karaoke', 'concierto', 'entrada', 'teatro', 'netflix', 'spotify', 'disney', 'hbo', 'steam', 'playstation',
  ],
  Compras: [
    'ropa', 'zapatilla', 'polo', 'pantalon', 'jean', 'casaca', 'mochila', 'regalo', 'audifono', 'saga', 'falabella',
    'ripley', 'oechsle', 'sodimac', 'promart', 'gamarra', 'mall',
  ],
  Salud: [
    'farmacia', 'botica', 'inkafarma', 'mifarma', 'pastilla', 'medicina', 'remedio', 'doctor', 'consulta', 'clinica',
    'dentista', 'analisis', 'vacuna',
  ],
};
const INGRESOS: Partial<Record<(typeof CATEGORIAS_INGRESO)[number], string[]>> = {
  'Me devolvieron': ['me devolvieron'],
  'Mesada o propina': ['propina', 'mesada'],
  // "pago" y "trabajo" no: también aparecen en gastos ("pago de la pensión")
  'Cachuelo o trabajo': ['cachuelo', 'chamba', 'sueldo', 'me pagaron', 'vendi', 'cobre'],
};

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');

/** Monto en una palabra o número: céntimos, o null si no lo es. "un/una/uno" solo cuentan con moneda ("un sol"). */
function numero(palabras: string[], i: number): number | null {
  const p = palabras[i];
  if (/^\d/.test(p)) return leerMonto(p);
  if (p === 'luca') return 100; // "luca y media"; "mango" solo no, que también es fruta
  const n = NUMEROS[p];
  if (!n) return null;
  const conMedia = palabras[i + 1] === 'y' && MEDIA.test(palabras[i + 2] ?? '');
  if (n === 1 && !MONEDA.test(palabras[i + 1] ?? '') && !conMedia) return null;
  return n * 100;
}

/** Busca la palabra clave en las palabras de la frase; devuelve la categoría y dónde está. */
function buscar(palabras: string[], diccionario: Partial<Record<string, string[]>>) {
  const hallados: { categoria: string; i: number; n: number }[] = [];
  for (const [categoria, claves] of Object.entries(diccionario)) {
    for (const clave of claves!) {
      const partes = clave.split(' ');
      const n = partes.length;
      for (let i = 0; i + n <= palabras.length; i++) {
        const coincide = partes.every((parte, k) => {
          const p = palabras[i + k];
          return p === parte || (k === n - 1 && (p === `${parte}s` || p === `${parte}es`));
        });
        if (coincide) hallados.push({ categoria, i, n });
      }
    }
  }
  return hallados.sort((a, b) => a.i - b.i);
}

export function leerFrase(texto: string): Leido {
  // "8lucas" → "8 lucas", "s/12" → "s 12"; las palabras quedan con sus tildes para la nota
  const originales = texto
    .toLowerCase()
    .replace(/(\d)(\p{L})/gu, '$1 $2')
    .replace(/(\p{L})(\d)/gu, '$1 $2')
    .split(/[^\p{L}\p{N}.,]+/u)
    .map((p) => p.replace(/^[.,]+|[.,]+$/g, ''))
    .filter(Boolean);
  const palabras = originales.map(sinTildes);

  const montos = new Set<number>();
  for (let i = 0; i < palabras.length; i++) {
    let valor = numero(palabras, i);
    if (valor === null) continue;
    // "doscientos cincuenta", "dos mil quinientos": las palabras seguidas se suman de mayor a menor y "mil" multiplica
    if (!/^\d/.test(palabras[i])) {
      // lo que sigue cabe en los ceros del anterior: "ciento treinta" sí, "cinco cuatro" son dos montos
      const ceros = (n: number) => 10 ** /0*$/.exec(String(n))![0].length;
      let ultimo = NUMEROS[palabras[i]];
      for (let sig = palabras[i + 1]; sig === 'mil' || NUMEROS[sig] < ceros(ultimo); sig = palabras[i + 1]) {
        valor = sig === 'mil' ? valor * 1000 : valor + NUMEROS[sig] * 100;
        ultimo = NUMEROS[sig];
        i++;
      }
    }
    const decena = NUMEROS[palabras[i]];
    if (decena >= 30 && decena % 10 === 0 && palabras[i + 1] === 'y' && NUMEROS[palabras[i + 2]] < 10) {
      valor += NUMEROS[palabras[i + 2]] * 100; // "treinta y cinco"
      i += 2;
    }
    if (MONEDA.test(palabras[i + 1] ?? '')) i++;
    const centavos = palabras[i + 2] ?? '';
    if (palabras[i + 1] === 'con' && (/^\d\d$/.test(centavos) || NUMEROS[centavos] >= 10)) {
      valor += /^\d/.test(centavos) ? Number(centavos) : NUMEROS[centavos]; // "8 con 50", "ocho con cincuenta"
      i += 2;
    } else if (palabras[i + 1] === 'y' && MEDIA.test(centavos)) {
      valor += 50;
      i += 2;
    }
    if (valor <= MAX_CENTIMOS) montos.add(valor);
  }

  const ingresos = buscar(palabras, INGRESOS);
  const tipo = ingresos.length || buscar(palabras, VERBOS_INGRESO).length ? 'ingreso' : 'gasto';
  const metodo = palabras.some((p) => p.startsWith('yape'))
    ? 'yape'
    : palabras.some((p) => p.startsWith('plin'))
      ? 'plin'
      : palabras.includes('tarjeta')
        ? 'tarjeta'
        : 'efectivo';

  const hallados = tipo === 'ingreso' ? ingresos : buscar(palabras, GASTOS);
  const categorias = new Set(hallados.map((h) => h.categoria));
  const primero = hallados[0];
  const nota = primero ? originales.slice(primero.i, primero.i + primero.n).join(' ') : null;

  return {
    tipo,
    centimos: montos.size === 1 ? [...montos][0] : null,
    categoria: primero?.categoria ?? null,
    metodo,
    nota: nota && nota[0].toUpperCase() + nota.slice(1),
    seguro: montos.size === 1 && categorias.size === 1,
  };
}
