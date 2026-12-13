import * as Crypto from 'expo-crypto';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import LukiaNotificaciones from '../../modules/lukia-notificaciones';
import { categoriaDeAviso, type Aviso, type AvisoLeido } from '../avisos';
import type { DatosAlcanza } from '../alcanza';
import { CLAVE_TOPE, CLAVE_TOPE_AVISADO } from '../tope';
import { CLAVE_FIJOS, esPagoDe, estadoFijos } from '../fijos';
import type { Movimiento } from '../movimientos';

// Cada texto es una versión; nunca se edita una ya publicada, se agrega otra al final.
const MIGRACIONES = [
  `CREATE TABLE movimientos (
    id TEXT PRIMARY KEY NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('gasto', 'ingreso')),
    centimos INTEGER NOT NULL CHECK (centimos > 0),
    categoria TEXT NOT NULL,
    metodo TEXT NOT NULL CHECK (metodo IN ('yape', 'plin', 'tarjeta', 'efectivo', 'otro')),
    origen TEXT NOT NULL CHECK (origen IN ('notificacion', 'frase', 'manual', 'captura')),
    comercio TEXT,
    nota TEXT,
    contraparte TEXT,
    fecha TEXT NOT NULL,
    huella TEXT,
    actualizado_en TEXT NOT NULL,
    borrado INTEGER NOT NULL DEFAULT 0,
    por_revisar INTEGER NOT NULL DEFAULT 0,
    pendiente_sync INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX movimientos_fecha ON movimientos (fecha);
  CREATE TABLE contrapartes_locales (nombre TEXT PRIMARY KEY NOT NULL, categoria_preferida TEXT NOT NULL);
  CREATE TABLE avisos_procesados (huella TEXT PRIMARY KEY NOT NULL);`,
  // shortcut: los pases entre cuentas propias solo viven en el celular; si hacen falta en otro, sincronizarlos
  'CREATE TABLE pases_propios (fecha TEXT NOT NULL, centimos INTEGER NOT NULL);',
  // para buscar repetidos por huella sin recorrer toda la tabla (12/12)
  'CREATE INDEX movimientos_huella ON movimientos (huella);',
];

type GastoViejo = { centimos: number; descripcion: string; fecha: number };
const MAX_CENTIMOS = 2 ** 31 - 1; // el servidor guarda los céntimos en un integer de Postgres

/**
 * Convierte los gastos de la versión 1.0 (guardados en kv-store) en filas de movimientos.
 * Devuelve null si el texto no se puede leer; las entradas sueltas inválidas se saltan.
 */
export function gastosViejosAFilas(texto: string | null, nuevoId: () => string) {
  let gastos: unknown;
  try {
    gastos = JSON.parse(texto ?? '[]');
  } catch {
    return null;
  }
  if (!Array.isArray(gastos)) return null;
  return gastos
    .filter(
      (g: Partial<GastoViejo>): g is GastoViejo =>
        Number.isSafeInteger(g?.centimos) && g.centimos! > 0 && g.centimos! <= MAX_CENTIMOS &&
        typeof g.descripcion === 'string' && Number.isFinite(g.fecha),
    )
    .map((g) => {
      const fecha = new Date(g.fecha).toISOString();
      // el servidor rechaza notas de más de 500 letras, y una sola fila rechazada traba toda la sincronización
      return [nuevoId(), g.centimos, [...g.descripcion].slice(0, 500).join(''), fecha, fecha];
    });
}

export function migrar(db: SQLiteDatabase): void {
  const version = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  for (let v = version; v < MIGRACIONES.length; v++) {
    db.withTransactionSync(() => {
      db.execSync(MIGRACIONES[v]);
      db.execSync(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

const HUELLA_V1 = 'v1:importado';
const GASTOS_V1 = 'gastos';
// Claves de kv-store que se borran con los datos
export const CLAVE_CURSOR = 'sync:cursor';
export const CLAVE_USUARIO = 'usuario'; // de quién son los datos del celular
export const CLAVE_SALDO = 'saldo'; // { centimos, fecha }: lo escribe el usuario y no se sincroniza
export const CLAVE_COMERCIOS = 'ia:comercios'; // comercios ya preguntados al servidor
export const CLAVE_CORREOS = 'leer:correos'; // 'si' si dio permiso para leer los correos del banco
export const CLAVE_CORREOS_VISTOS = 'correos:vistos'; // ids de Gmail ya revisados, para no bajarlos otra vez
export const CLAVE_GMAIL_PAUSA = 'correos:pausa'; // hasta cuándo (ms) Gmail pidió no llamarlo: frenó por muchos pedidos
export const CLAVE_ANALISIS = 'correos:analisis'; // 'si' tras leer los correos desde el mes pasado (la primera vez)
// Lo de Lukia: solo del celular, no se sincroniza (como el saldo)
export const CLAVE_PERFIL = 'lukia:perfil';
export const CLAVE_PLANES = 'lukia:planes';
export const CLAVE_CHAT = 'lukia:chat';
export const CLAVE_CHATS = 'lukia:chats'; // los chats anteriores; el abierto va en CLAVE_CHAT
export const CLAVE_CONSTANCIAS = 'constancias:vistas'; // 'si' tras ver cómo se comparten (versión sin lector de avisos)
export const CLAVE_CONOCIDA = 'lukia:conocida'; // 'si' tras la primera conversación (o si la saltó)
export const CLAVE_MODELO = 'lukia:modelo'; // 'gratis' o 'deepseek' cuando ya abrió el candado; sin valor, cerrado

/**
 * Pasa los gastos de la 1.0 una sola vez: la marca va en la misma transacción que las filas.
 * Si lo viejo está dañado no se marca nada y se reintenta al abrir. Solo se borra con `limpiarDatosLocales`.
 */
export function importarGastosViejos(db: SQLiteDatabase): void {
  if (db.getFirstSync('SELECT 1 FROM movimientos WHERE huella = ? LIMIT 1', HUELLA_V1)) return;
  const filas = gastosViejosAFilas(Storage.getItemSync(GASTOS_V1), Crypto.randomUUID);
  if (!filas?.length) return;
  db.withTransactionSync(() => {
    for (const fila of filas) {
      db.runSync(
        `INSERT INTO movimientos (id, tipo, centimos, categoria, metodo, origen, nota, fecha, actualizado_en, huella)
         VALUES (?, 'gasto', ?, 'Otros', 'otro', 'manual', ?, ?, ?, ?)`,
        ...fila, HUELLA_V1,
      );
    }
  });
}

let abierta: SQLiteDatabase | null = null;

export function db(): SQLiteDatabase {
  if (!abierta) {
    const nueva = openDatabaseSync('lukia.db');
    migrar(nueva);
    importarGastosViejos(nueva);
    abierta = nueva; // solo se guarda si migró bien; si falló, se reintenta en la próxima llamada
  }
  return abierta;
}

const COLUMNAS = 'id, tipo, centimos, categoria, metodo, origen, comercio, nota, contraparte, fecha, por_revisar, huella';

export function listarMovimientos(limite = 500): Movimiento[] {
  return db().getAllSync<Movimiento>(
    `SELECT ${COLUMNAS} FROM movimientos WHERE borrado = 0 ORDER BY fecha DESC LIMIT ?`,
    limite,
  );
}

/** Los movimientos entre `desde` y `hasta`, del más viejo al más nuevo (para el balance). */
export function movimientosEntre(desde: Date, hasta: Date): Movimiento[] {
  return db().getAllSync<Movimiento>(
    `SELECT ${COLUMNAS} FROM movimientos WHERE borrado = 0 AND fecha >= ? AND fecha < ? ORDER BY fecha`,
    desde.toISOString(), hasta.toISOString(),
  );
}

// SQLite compara las fechas como texto: tiene que ser una fecha ISO normal. new Date(8.64e15) da "+275760-…",
// que queda antes que "2026-…" y dejaba en cero el gasto reciente y el saldo de "¿Me alcanza?".
const SIN_FIN = new Date('9999-12-31T23:59:59.999Z');

/** Entradas y salidas desde `desde` (y antes de `hasta`, si viene). */
export function totalesDesde(desde: Date, hasta?: Date): { entradas: number; salidas: number } {
  const fila = db().getFirstSync<{ entradas: number | null; salidas: number | null }>(
    `SELECT SUM(CASE WHEN tipo = 'ingreso' THEN centimos END) AS entradas,
            SUM(CASE WHEN tipo = 'gasto' THEN centimos END) AS salidas
     FROM movimientos WHERE borrado = 0 AND fecha >= ? AND fecha < ?`,
    desde.toISOString(), (hasta ?? SIN_FIN).toISOString(),
  );
  return { entradas: fila?.entradas ?? 0, salidas: fila?.salidas ?? 0 };
}

/** El día 1 del mes de `hoy`, o de `meses` antes o después (-1: el mes pasado). */
export const inicioDelMes = (hoy: Date, meses = 0) => new Date(hoy.getFullYear(), hoy.getMonth() + meses, 1);

/** Entradas y salidas del mes local de `hoy`. */
export function totalesDelMes(hoy = new Date()): { entradas: number; salidas: number } {
  return totalesDesde(inicioDelMes(hoy), new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1));
}

/** Entradas y salidas de los últimos `n` meses (el de `hoy` al final), desde el primero con movimientos. */
export function totalesPorMes(n: number, hoy = new Date()): { mes: string; entradas: number; salidas: number }[] {
  const primero = primerMovimiento();
  return Array.from({ length: n }, (_, i) => new Date(hoy.getFullYear(), hoy.getMonth() - n + 1 + i, 1))
    .filter((mes) => primero && new Date(mes.getFullYear(), mes.getMonth() + 1, 1) > primero)
    .map((mes) => ({ mes: mes.toISOString(), ...totalesDelMes(mes) }));
}

export function primerMovimiento(): Date | null {
  const fecha = db().getFirstSync<{ fecha: string | null }>('SELECT MIN(fecha) AS fecha FROM movimientos WHERE borrado = 0')?.fecha;
  return fecha ? new Date(fecha) : null;
}

/** Gasto del mes de `hoy` por categoría, de la que más tiene a la que menos. */
export function gastosPorCategoria(hoy = new Date()): { categoria: string; centimos: number }[] {
  return db().getAllSync<{ categoria: string; centimos: number }>(
    `SELECT categoria, SUM(centimos) AS centimos FROM movimientos
     WHERE borrado = 0 AND tipo = 'gasto' AND fecha >= ? AND fecha < ?
     GROUP BY categoria ORDER BY centimos DESC`,
    inicioDelMes(hoy).toISOString(), new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1).toISOString(),
  );
}

/** Gasto de cada día del mes local de `hoy`; la posición 0 es el día 1. */
export function gastosPorDia(hoy = new Date()): number[] {
  const desde = inicioDelMes(hoy);
  const hasta = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
  const dias = Array<number>(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate()).fill(0);
  // se agrupa aquí y no en SQL porque las fechas están en UTC y el día es el local
  const filas = db().getAllSync<{ fecha: string; centimos: number }>(
    `SELECT fecha, centimos FROM movimientos WHERE borrado = 0 AND tipo = 'gasto' AND fecha >= ? AND fecha < ?`,
    desde.toISOString(), hasta.toISOString(),
  );
  for (const f of filas) dias[new Date(f.fecha).getDate() - 1] += f.centimos;
  return dias;
}

/** El último saldo que escribió el usuario, o null si nunca escribió uno (o está dañado). */
export function leerSaldo(): { centimos: number; fecha: string } | null {
  try {
    const saldo = JSON.parse(Storage.getItemSync(CLAVE_SALDO) ?? 'null');
    return Number.isSafeInteger(saldo?.centimos) && typeof saldo.fecha === 'string' ? saldo : null;
  } catch {
    return null;
  }
}

/** Lo que necesita "¿Me alcanza?" (src/alcanza.ts), leído de la base. */
export function datosAlcanza(hoy = new Date()): DatosAlcanza {
  const saldo = leerSaldo();
  const desde14 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 13);
  const movimientos = movimientosEntre(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 75), SIN_FIN);
  const fijos = estadoFijos(movimientos, hoy);
  const fijosRecientes = movimientos
    .filter((m) => m.fecha >= desde14.toISOString() && fijos.lista.some(({ fijo }) => esPagoDe(fijo, m)))
    .reduce((s, m) => s + m.centimos, 0);
  return {
    hoy,
    mes: totalesDelMes(hoy),
    gastoReciente: totalesDesde(desde14).salidas - fijosRecientes,
    fijos,
    primerMovimiento: primerMovimiento(),
    saldo: saldo && { centimos: saldo.centimos, ...totalesDesde(new Date(saldo.fecha)) },
  };
}

export function guardarSaldo(centimos: number): void {
  Storage.setItemSync(CLAVE_SALDO, JSON.stringify({ centimos, fecha: new Date().toISOString() }));
}

export const borrarSaldo = () => Storage.removeItemSync(CLAVE_SALDO);

/** Guarda un movimiento nuevo (de hoy si no trae fecha), pendiente de subir. Devuelve su id. */
export function guardarMovimiento(m: Omit<Movimiento, 'id' | 'fecha'> & { fecha?: string; huella?: string }): string {
  const id = Crypto.randomUUID();
  const ahora = new Date().toISOString();
  db().runSync(
    `INSERT INTO movimientos (id, tipo, centimos, categoria, metodo, origen, comercio, nota, contraparte, fecha,
       huella, actualizado_en, por_revisar, pendiente_sync)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    id, m.tipo, m.centimos, m.categoria, m.metodo, m.origen, m.comercio, m.nota, m.contraparte, m.fecha ?? ahora,
    m.huella ?? null, ahora, m.por_revisar,
  );
  return id;
}

const TRES_MINUTOS = 3 * 60_000;

/** La categoría que el usuario eligió antes para esa persona. */
export function categoriaRecordada(nombre: string | null): string | null {
  return nombre
    ? (db().getFirstSync<{ categoria_preferida: string }>(
        'SELECT categoria_preferida FROM contrapartes_locales WHERE nombre = ?', nombre,
      )?.categoria_preferida ?? null)
    : null;
}

const APP_CONSTANCIA = 'constancia:';

/** Si el pago de una constancia ya está: por la misma constancia o por un aviso o correo a ± 3 minutos. */
export function constanciaRepetida(huella: string, tipo: Movimiento['tipo'], centimos: number, fecha: Date): 'constancia' | 'aviso' | null {
  if (db().getFirstSync('SELECT 1 FROM movimientos WHERE borrado = 0 AND huella = ?', APP_CONSTANCIA + huella)) return 'constancia';
  return db().getFirstSync(
    `SELECT 1 FROM movimientos WHERE borrado = 0 AND origen = 'notificacion' AND tipo = ? AND centimos = ? AND fecha BETWEEN ? AND ?`,
    tipo, centimos, new Date(fecha.getTime() - TRES_MINUTOS).toISOString(), new Date(fecha.getTime() + TRES_MINUTOS).toISOString(),
  )
    ? 'aviso'
    : null;
}

/** Guarda una constancia confirmada por el usuario. Si el pago ya estaba por un aviso o correo, lo reemplaza. */
export function guardarConstancia(m: Omit<Movimiento, 'id' | 'fecha' | 'origen'> & { fecha: Date; huella: string }): void {
  const base = db();
  base.withTransactionSync(() => {
    const id = guardarMovimiento({ ...m, origen: 'captura', fecha: m.fecha.toISOString(), huella: APP_CONSTANCIA + m.huella });
    if (!m.por_revisar) recordarCategoria(id);
    quitarRepetidos(base);
  });
}

/**
 * Guarda los avisos ya leídos, todos juntos. Se salta los ya vistos (misma huella) y el mismo pago avisado
 * por otra app (mismo monto y dirección a ± 3 minutos). Los correos de cada banco cuentan como una app aparte. Una salida a una persona con `nombrePropio` (el nombre
 * del usuario, en mayúsculas y sin tildes) es un pase entre cuentas propias: no es gasto ni ingreso, se anota en
 * `pases_propios` y su entrada (mismo monto a ± 3 minutos, llegue antes o después) tampoco se guarda.
 * Devuelve cuántos movimientos creó.
 */
export function guardarAvisos(avisos: { huella: string; aviso: Aviso; leido: AvisoLeido }[], nombrePropio: string | null): number {
  const base = db();
  let nuevos = 0;
  base.withTransactionSync(() => {
    for (const { huella, aviso, leido } of avisos) {
      if (base.runSync('INSERT OR IGNORE INTO avisos_procesados (huella) VALUES (?)', huella).changes === 0) continue;
      const desde = new Date(aviso.hora - TRES_MINUTOS).toISOString();
      const hasta = new Date(aviso.hora + TRES_MINUTOS).toISOString();
      // la misma huella: un correo releído tras volver a entrar (avisos_procesados se limpió, el movimiento bajó)
      const repetido = base.getFirstSync(
        `SELECT 1 FROM movimientos WHERE huella = ? OR (origen IN ('notificacion', 'captura') AND tipo = ? AND centimos = ?
           AND fecha BETWEEN ? AND ? AND instr(huella, ?) <> 1) LIMIT 1`,
        `${aviso.app}:${huella}`, leido.tipo, leido.centimos, desde, hasta, `${aviso.app}:`,
      );
      if (repetido) continue;
      const hayPase = () =>
        base.getFirstSync('SELECT 1 FROM pases_propios WHERE centimos = ? AND fecha BETWEEN ? AND ?', leido.centimos, desde, hasta);
      // Plata a tu nombre: es un pase aunque la entrada nunca avise (Yape no avisa montos chicos).
      // shortcut: compara solo el primer nombre; si se confunde con otra persona, comparar también el apellido
      if (leido.tipo === 'gasto' && nombrePropio && leido.contraparte?.toUpperCase().startsWith(nombrePropio)) {
        if (hayPase()) continue; // el mismo pase avisado por otra app
        base.runSync(
          `UPDATE movimientos SET borrado = 1, pendiente_sync = 1, actualizado_en = ?
           WHERE id = (SELECT id FROM movimientos WHERE origen = 'notificacion' AND borrado = 0 AND tipo = 'ingreso'
             AND centimos = ? AND fecha BETWEEN ? AND ? LIMIT 1)`,
          new Date().toISOString(), leido.centimos, desde, hasta,
        );
        base.runSync('INSERT INTO pases_propios (fecha, centimos) VALUES (?, ?)', new Date(aviso.hora).toISOString(), leido.centimos);
        continue;
      }
      // la entrada de un pase que ya se anotó
      if (leido.tipo === 'ingreso' && hayPase()) continue;
      const { categoria, porRevisar } = categoriaDeAviso(leido, categoriaRecordada(leido.contraparte));
      guardarMovimiento({
        tipo: leido.tipo, centimos: leido.centimos, categoria, metodo: leido.metodo, origen: 'notificacion',
        comercio: leido.comercio, nota: null, contraparte: leido.contraparte, por_revisar: porRevisar ? 1 : 0,
        fecha: new Date(aviso.hora).toISOString(), huella: `${aviso.app}:${huella}`,
      });
      nuevos++;
    }
  });
  return nuevos;
}

/** Plata que pasó entre cuentas propias: se muestra aparte y no cuenta como gasto ni ingreso. */
export function listarPases(limite = 100): { fecha: string; centimos: number }[] {
  return db().getAllSync('SELECT fecha, centimos FROM pases_propios ORDER BY fecha DESC LIMIT ?', limite);
}

/** Comercios de avisos que esperan categoría, para preguntarle al servidor. */
export function comerciosPorRevisar(limite: number): string[] {
  return db()
    .getAllSync<{ comercio: string }>(
      `SELECT DISTINCT comercio FROM movimientos
       WHERE por_revisar = 1 AND borrado = 0 AND origen = 'notificacion' AND comercio IS NOT NULL LIMIT ?`,
      limite,
    )
    .map((f) => f.comercio);
}

/** Pone la categoría que llegó a los movimientos de ese comercio que seguían por revisar. */
export function ponerCategoriaDeComercio(comercio: string, categoria: string): number {
  return db().runSync(
    `UPDATE movimientos SET categoria = ?, por_revisar = 0, pendiente_sync = 1, actualizado_en = ?
     WHERE comercio = ? AND por_revisar = 1 AND borrado = 0 AND origen = 'notificacion'`,
    categoria, new Date().toISOString(), comercio,
  ).changes;
}

/** Si el movimiento es de una persona, recuerda su categoría para los próximos. Solo vive en el celular. */
function recordarCategoria(id: string): void {
  db().runSync(
    `INSERT INTO contrapartes_locales (nombre, categoria_preferida)
     SELECT contraparte, categoria FROM movimientos WHERE id = ? AND contraparte IS NOT NULL
     ON CONFLICT (nombre) DO UPDATE SET categoria_preferida = excluded.categoria_preferida`,
    id,
  );
}

/** Cambia la categoría y, si es de una persona, la recuerda en el celular para sus próximos avisos. */
export function cambiarCategoria(id: string, categoria: string): void {
  const base = db();
  base.withTransactionSync(() => {
    base.runSync(
      `UPDATE movimientos SET categoria = ?, por_revisar = 0, pendiente_sync = 1, actualizado_en = ? WHERE id = ?`,
      categoria, new Date().toISOString(), id,
    );
    recordarCategoria(id);
  });
}

/** Lo marca borrado (no lo quita) para que el borrado también llegue al servidor. */
export function borrarMovimiento(id: string): void {
  db().runSync(
    'UPDATE movimientos SET borrado = 1, pendiente_sync = 1, actualizado_en = ? WHERE id = ?',
    new Date().toISOString(), id,
  );
}

/** Un movimiento como viaja a /sync: sin `contraparte` ni `por_revisar`, que solo viven en el celular. */
export type FilaSync = Omit<Movimiento, 'contraparte' | 'por_revisar'> & {
  huella: string | null;
  actualizado_en: string;
  borrado: boolean;
};

const CAMPOS_SYNC = 'id, tipo, centimos, categoria, metodo, origen, comercio, nota, fecha, huella, actualizado_en, borrado';

export function pendientesDeSubir(limite: number): FilaSync[] {
  return db()
    .getAllSync<Omit<FilaSync, 'borrado'> & { borrado: number }>(
      `SELECT ${CAMPOS_SYNC} FROM movimientos WHERE pendiente_sync = 1 LIMIT ?`,
      limite,
    )
    .map((f) => ({ ...f, borrado: !!f.borrado }));
}

export function contarPendientes(): number {
  return db().getFirstSync<{ n: number }>('SELECT count(*) AS n FROM movimientos WHERE pendiente_sync = 1')?.n ?? 0;
}

/**
 * Marca lo subido y guarda lo que llegó del servidor, todo junto.
 * Solo se marca lo que no se editó mientras viajaba, y lo que llega solo pisa si es más nuevo.
 * Devuelve cuántas filas cambiaron por lo que llegó (el servidor también devuelve lo recién subido).
 */
export function aplicarSync(subidas: FilaSync[], llegadas: FilaSync[]): number {
  const base = db();
  let cambiadas = 0;
  base.withTransactionSync(() => {
    for (const s of subidas) {
      base.runSync('UPDATE movimientos SET pendiente_sync = 0 WHERE id = ? AND actualizado_en = ?', s.id, s.actualizado_en);
    }
    for (const l of llegadas) {
      cambiadas += base.runSync(
        `INSERT INTO movimientos (${CAMPOS_SYNC}, pendiente_sync) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
         ON CONFLICT (id) DO UPDATE SET
           tipo = excluded.tipo, centimos = excluded.centimos, categoria = excluded.categoria, metodo = excluded.metodo,
           origen = excluded.origen, comercio = excluded.comercio, nota = excluded.nota, fecha = excluded.fecha,
           huella = excluded.huella, actualizado_en = excluded.actualizado_en, borrado = excluded.borrado, pendiente_sync = 0,
           -- si otro celular le cambió la categoría, ya está revisado
           por_revisar = CASE WHEN excluded.categoria <> movimientos.categoria THEN 0 ELSE movimientos.por_revisar END
         WHERE excluded.actualizado_en > movimientos.actualizado_en`,
        // el servidor manda las fechas en otro formato; se guardan como toISOString para poder compararlas como texto
        l.id, l.tipo, l.centimos, l.categoria, l.metodo, l.origen, l.comercio, l.nota,
        new Date(l.fecha).toISOString(), l.huella, new Date(l.actualizado_en).toISOString(), l.borrado ? 1 : 0,
      ).changes;
    }
    // una vez al abrir (limpia los de antes) y después solo si bajó algo: lo que baja puede traer un repetido nuevo
    if (llegadas.length || !repetidosRevisados) cambiadas += quitarRepetidos(base);
    repetidosRevisados = true;
  });
  return cambiadas;
}

let repetidosRevisados = false;
const PREFIJO = (t: string) => `substr(${t}.huella, 1, instr(${t}.huella, ':'))`;

/**
 * Borra los movimientos que repiten un pago ya anotado, con la misma regla que `guardarAvisos`: misma huella,
 * o mismo monto y dirección a ± 3 minutos desde otra app (o entre correos). Se queda el de id menor, así todos
 * los celulares de la cuenta borran el mismo. Una constancia la confirmó el usuario: nunca se borra, se queda ella. Limpia los repetidos de antes del 12/12 y los que bajan de otro celular.
 */
export function quitarRepetidos(base = db()): number {
  return base.runSync(
    `UPDATE movimientos SET borrado = 1, pendiente_sync = 1, actualizado_en = ?
     WHERE borrado = 0 AND origen = 'notificacion' AND huella IS NOT NULL AND EXISTS (
       SELECT 1 FROM movimientos o WHERE o.borrado = 0 AND (o.origen = 'captura' OR (o.origen = 'notificacion' AND o.id < movimientos.id))
         AND (o.huella = movimientos.huella OR (o.tipo = movimientos.tipo AND o.centimos = movimientos.centimos
           AND o.fecha BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ', movimientos.fecha, '-3 minutes')
                           AND strftime('%Y-%m-%dT%H:%M:%fZ', movimientos.fecha, '+3 minutes')
           -- 'gmail:' es de antes del 12/12, sin el banco: esos correos se comparan todos entre sí
           AND ((o.huella LIKE 'gmail:%' AND movimientos.huella LIKE 'gmail:%') OR ${PREFIJO('o')} <> ${PREFIJO('movimientos')}))))`,
    new Date().toISOString(),
  ).changes;
}

/** Deja el celular como recién instalado (salvo tema y apps leídas): al cerrar sesión o borrar la cuenta. */
export function limpiarDatosLocales(): void {
  // Lo de la 1.0 primero (para que no se reimporte) y la marca de dueño al final:
  // si se corta a la mitad, la próxima cuenta que entre igual limpia lo que quedó
  Storage.removeItemSync(GASTOS_V1);
  LukiaNotificaciones?.vaciarCola(); // los avisos que esperan son de la cuenta que sale
  const base = db();
  base.withTransactionSync(() =>
    base.execSync('DELETE FROM movimientos; DELETE FROM contrapartes_locales; DELETE FROM avisos_procesados; DELETE FROM pases_propios;'),
  );
  Storage.removeItemSync(CLAVE_CURSOR);
  Storage.removeItemSync(CLAVE_SALDO);
  Storage.removeItemSync(CLAVE_FIJOS);
  Storage.removeItemSync(CLAVE_TOPE);
  Storage.removeItemSync(CLAVE_TOPE_AVISADO);
  Storage.removeItemSync(CLAVE_COMERCIOS);
  Storage.removeItemSync(CLAVE_CORREOS); // el permiso de Gmail es de la cuenta que sale
  Storage.removeItemSync(CLAVE_CORREOS_VISTOS);
  Storage.removeItemSync(CLAVE_ANALISIS);
  Storage.removeItemSync(CLAVE_GMAIL_PAUSA);
  Storage.removeItemSync(CLAVE_PERFIL);
  Storage.removeItemSync(CLAVE_PLANES);
  Storage.removeItemSync(CLAVE_CHAT);
  Storage.removeItemSync(CLAVE_CHATS);
  Storage.removeItemSync(CLAVE_CONOCIDA);
  Storage.removeItemSync(CLAVE_MODELO); // el candado se abrió con la cuenta que sale
  Storage.removeItemSync(CLAVE_USUARIO);
}
