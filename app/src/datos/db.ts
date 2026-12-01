import * as Crypto from 'expo-crypto';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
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
  CREATE TABLE avisos_procesados (huella TEXT PRIMARY KEY NOT NULL);
  CREATE TABLE ajustes (clave TEXT PRIMARY KEY NOT NULL, valor TEXT NOT NULL);`,
];

type GastoViejo = { centimos: number; descripcion: string; fecha: number };

/**
 * Convierte los gastos de la versión 1.0 (guardados en kv-store) en filas de movimientos.
 * Si el texto está dañado devuelve [] y lo viejo queda intacto en kv-store.
 */
export function gastosViejosAFilas(texto: string | null, nuevoId: () => string) {
  let gastos: unknown;
  try {
    gastos = JSON.parse(texto ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(gastos)) return [];
  return gastos
    .filter(
      (g: Partial<GastoViejo>): g is GastoViejo =>
        Number.isSafeInteger(g?.centimos) && g.centimos! > 0 && typeof g.descripcion === 'string' && Number.isFinite(g.fecha),
    )
    .map((g) => {
      const fecha = new Date(g.fecha).toISOString();
      return [nuevoId(), g.centimos, g.descripcion, fecha, fecha];
    });
}

export function migrar(db: SQLiteDatabase): void {
  const version = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  for (let v = version; v < MIGRACIONES.length; v++) {
    db.withTransactionSync(() => {
      db.execSync(MIGRACIONES[v]);
      if (v === 0) {
        for (const fila of gastosViejosAFilas(Storage.getItemSync('gastos'), Crypto.randomUUID)) {
          db.runSync(
            `INSERT INTO movimientos (id, tipo, centimos, categoria, metodo, origen, nota, fecha, actualizado_en)
             VALUES (?, 'gasto', ?, 'Otros', 'otro', 'manual', ?, ?, ?)`,
            ...fila,
          );
        }
      }
      db.execSync(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

let abierta: SQLiteDatabase | null = null;

export function db(): SQLiteDatabase {
  if (!abierta) {
    abierta = openDatabaseSync('lukia.db');
    migrar(abierta);
  }
  return abierta;
}

export function leerAjuste(clave: string): string | null {
  return db().getFirstSync<{ valor: string }>('SELECT valor FROM ajustes WHERE clave = ?', clave)?.valor ?? null;
}

export function guardarAjuste(clave: string, valor: string): void {
  db().runSync('INSERT OR REPLACE INTO ajustes (clave, valor) VALUES (?, ?)', clave, valor);
}

const COLUMNAS = 'id, tipo, centimos, categoria, metodo, origen, comercio, nota, contraparte, fecha, por_revisar';

export function listarMovimientos(limite = 500): Movimiento[] {
  return db().getAllSync<Movimiento>(
    `SELECT ${COLUMNAS} FROM movimientos WHERE borrado = 0 ORDER BY fecha DESC LIMIT ?`,
    limite,
  );
}

/** Entradas y salidas desde el primer día del mes local de `hoy`. */
export function totalesDelMes(hoy = new Date()): { entradas: number; salidas: number } {
  const desde = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString();
  const fila = db().getFirstSync<{ entradas: number | null; salidas: number | null }>(
    `SELECT SUM(CASE WHEN tipo = 'ingreso' THEN centimos END) AS entradas,
            SUM(CASE WHEN tipo = 'gasto' THEN centimos END) AS salidas
     FROM movimientos WHERE borrado = 0 AND fecha >= ?`,
    desde,
  );
  return { entradas: fila?.entradas ?? 0, salidas: fila?.salidas ?? 0 };
}

export function cambiarCategoria(id: string, categoria: string): void {
  db().runSync(
    `UPDATE movimientos SET categoria = ?, por_revisar = 0, pendiente_sync = 1, actualizado_en = ? WHERE id = ?`,
    categoria, new Date().toISOString(), id,
  );
}
