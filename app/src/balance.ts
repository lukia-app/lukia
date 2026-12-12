import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { agruparCategorias } from './categorias';
import { gastosPorCategoria, inicioDelMes, movimientosEntre, totalesDelMes } from './datos/db';
import { formatearMonto, montoConSigno } from './montos';

export type Balance = {
  titulo: string; // "diciembre de 2026"
  entradas: number;
  salidas: number;
  categorias: { categoria: string; centimos: number }[];
  /** Sin nombres de personas: el archivo puede terminar en cualquier lado. */
  filas: { fecha: string; detalle: string; categoria: string; centimos: number }[];
};

const MES_Y_ANO = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' });
const FECHA = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** El balance del mes que empieza en `mes` (ISO del día 1), leído de la base. */
export function balanceDelMes(mes: string): Balance {
  const inicio = new Date(mes);
  const fin = inicioDelMes(inicio, 1);
  return {
    titulo: MES_Y_ANO.format(inicio).toLowerCase(),
    ...totalesDelMes(inicio),
    categorias: agruparCategorias(gastosPorCategoria(inicio)),
    filas: movimientosEntre(inicio, fin).map((m) => ({
      fecha: FECHA.format(new Date(m.fecha)),
      detalle: m.comercio ?? m.nota ?? (m.tipo === 'ingreso' ? 'Te pagaron' : 'Pago'),
      categoria: m.categoria,
      centimos: m.tipo === 'ingreso' ? m.centimos : -m.centimos,
    })),
  };
}

const escapar = (t: string) =>
  t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const conSigno = (centimos: number) => montoConSigno(centimos < 0 ? 'gasto' : 'ingreso', Math.abs(centimos));

/** Una página que se abre en cualquier navegador, con los colores de LukIA. */
export function htmlDelBalance(b: Balance): string {
  const filaCategoria = (f: Balance['categorias'][number]) =>
    `<tr><td>${escapar(f.categoria)}</td><td class="n">${formatearMonto(f.centimos)}</td></tr>`;
  const filaMovimiento = (f: Balance['filas'][number]) =>
    `<tr><td>${f.fecha}</td><td>${escapar(f.detalle)}</td><td>${escapar(f.categoria)}</td>` +
    `<td class="n ${f.centimos < 0 ? 'sale' : 'entra'}">${conSigno(f.centimos)}</td></tr>`;
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Balance de ${escapar(b.titulo)} · LukIA</title>
<style>
body{font-family:system-ui,sans-serif;background:#F6F5FB;color:#14152B;margin:0;padding:24px}
main{max-width:720px;margin:auto}h1{font-size:26px;margin:0 0 4px}p{color:#5B5878;margin:0 0 20px}
.cajas{display:flex;gap:12px;margin-bottom:24px}.caja{flex:1;background:#fff;border:1px solid #E4E1F0;border-radius:16px;padding:16px}
.caja b{display:block;font-size:22px;font-variant-numeric:tabular-nums}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:16px;overflow:hidden;margin-bottom:24px}
td,th{padding:10px 12px;border-bottom:1px solid #E4E1F0;text-align:left}th{background:#EFEDF8}
.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.entra{color:#047857}.sale{color:#BE123C}
</style></head><body><main>
<h1>Balance de ${escapar(b.titulo)}</h1><p>Hecho con LukIA</p>
<div class="cajas">
<div class="caja">Entró<b class="entra">${conSigno(b.entradas)}</b></div>
<div class="caja">Salió<b class="sale">${conSigno(-b.salidas)}</b></div>
<div class="caja">Quedó<b>${conSigno(b.entradas - b.salidas)}</b></div>
</div>
<h2>Gasto por categoría</h2>
<table><tr><th>Categoría</th><th class="n">Gasto</th></tr>${b.categorias.map(filaCategoria).join('')}</table>
<h2>Movimientos</h2>
<table><tr><th>Fecha</th><th>Detalle</th><th>Categoría</th><th class="n">Monto</th></tr>${b.filas.map(filaMovimiento).join('')}</table>
</main></body></html>`;
}

// --- Excel (.xlsx): un zip sin comprimir con 5 archivos XML. Sin librería: SheetJS ya no está en npm.

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(datos: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of datos) c = TABLA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Un zip con los archivos guardados tal cual (método 0), que es lo que Excel necesita leer. */
export function zip(archivos: { nombre: string; texto: string }[]): Uint8Array {
  const utf8 = new TextEncoder();
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let posicion = 0;
  const cabecera = (largo: number, campos: [number, number][]) => {
    const b = new Uint8Array(largo);
    const v = new DataView(b.buffer);
    for (const [en, valor] of campos) v.setUint32(en, valor, true);
    return { b, v };
  };
  for (const a of archivos) {
    const nombre = utf8.encode(a.nombre);
    const datos = utf8.encode(a.texto);
    const crc = crc32(datos);
    const local = cabecera(30, [[0, 0x04034b50], [14, crc], [18, datos.length], [22, datos.length]]);
    local.v.setUint16(4, 20, true);
    local.v.setUint16(26, nombre.length, true);
    const dir = cabecera(46, [[0, 0x02014b50], [16, crc], [20, datos.length], [24, datos.length], [42, posicion]]);
    dir.v.setUint16(4, 20, true);
    dir.v.setUint16(6, 20, true);
    dir.v.setUint16(28, nombre.length, true);
    partes.push(local.b, nombre, datos);
    central.push(dir.b, nombre);
    posicion += 30 + nombre.length + datos.length;
  }
  const largoCentral = central.reduce((s, p) => s + p.length, 0);
  const fin = cabecera(22, [[0, 0x06054b50], [12, largoCentral], [16, posicion]]);
  fin.v.setUint16(8, archivos.length, true);
  fin.v.setUint16(10, archivos.length, true);
  const todo = [...partes, ...central, fin.b];
  const salida = new Uint8Array(todo.reduce((s, p) => s + p.length, 0));
  let i = 0;
  for (const p of todo) {
    salida.set(p, i);
    i += p.length;
  }
  return salida;
}

type Celda = string | number;

/** Una hoja de Excel: los textos van en línea y los montos como números en soles. */
export function xlsx(filas: Celda[][]): Uint8Array {
  const celda = (v: Celda) =>
    typeof v === 'number' ? `<c><v>${v}</v></c>` : `<c t="inlineStr"><is><t xml:space="preserve">${escapar(v)}</t></is></c>`;
  const hoja = filas.map((f) => `<row>${f.map(celda).join('')}</row>`).join('');
  const ns = 'http://schemas.openxmlformats.org';
  return zip([
    {
      nombre: '[Content_Types].xml',
      texto: `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    },
    {
      nombre: '_rels/.rels',
      texto: `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      nombre: 'xl/workbook.xml',
      texto: `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets><sheet name="Balance" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      nombre: 'xl/_rels/workbook.xml.rels',
      texto: `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    },
    {
      nombre: 'xl/worksheets/sheet1.xml',
      texto: `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${ns}/spreadsheetml/2006/main"><sheetData>${hoja}</sheetData></worksheet>`,
    },
  ]);
}

/** Las filas del Excel: resumen, gasto por categoría y movimientos. Montos en soles. */
export function filasDelBalance(b: Balance): Celda[][] {
  const soles = (c: number) => c / 100;
  return [
    [`Balance de ${b.titulo}`],
    [],
    ['Entró', soles(b.entradas)],
    ['Salió', soles(b.salidas)],
    ['Quedó', soles(b.entradas - b.salidas)],
    [],
    ['Categoría', 'Gasto (S/)'],
    ...b.categorias.map((f) => [f.categoria, soles(f.centimos)]),
    [],
    ['Fecha', 'Detalle', 'Categoría', 'Monto (S/)'],
    ...b.filas.map((f) => [f.fecha, f.detalle, f.categoria, soles(f.centimos)]),
  ];
}

const TIPOS = {
  html: 'text/html',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  png: 'image/png',
};

/** Guarda el balance y abre el menú de Android para guardarlo o mandarlo. `png` es la ruta de una captura. */
export async function compartirBalance(b: Balance, formato: keyof typeof TIPOS, png?: string): Promise<void> {
  const nombre = `balance-${b.titulo.replace(/\s+de\s+/, '-').replace(/\s+/g, '-')}.${formato}`;
  let uri = png;
  if (formato !== 'png') {
    const archivo = new File(Paths.cache, nombre);
    if (archivo.exists) archivo.delete();
    archivo.create();
    await archivo.write(formato === 'html' ? htmlDelBalance(b) : xlsx(filasDelBalance(b)));
    uri = archivo.uri;
  }
  await Sharing.shareAsync(uri!, { mimeType: TIPOS[formato], dialogTitle: `Balance de ${b.titulo}` });
}
