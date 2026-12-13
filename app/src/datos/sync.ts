import { useEffect } from 'react';
import { useFocusEffect } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { avisarTope } from '../avisoTope';
import { api, tokenActual } from '../sesion';
import { categorizarComercios, procesarAvisos } from './avisos';
import { leerCorreos } from './correos';
import { aplicarSync, CLAVE_CURSOR, CLAVE_USUARIO, contarPendientes, pendientesDeSubir, type FilaSync } from './db';

const LOTE = 500; // lo máximo que acepta el servidor por pedido
const PAGINA = 1000; // lo máximo que devuelve

const oyentes = new Set<() => void>();
let enCurso: Promise<void> | null = null;

/**
 * Carga los datos de una pantalla al entrar y cada vez que llegan del servidor
 * (las pestañas siguen montadas, así que entrar no basta). `cargar` debe venir de useCallback.
 */
export function useRecargar(cargar: () => void) {
  useFocusEffect(cargar);
  useEffect(() => {
    oyentes.add(cargar);
    return () => {
      oyentes.delete(cargar);
    };
  }, [cargar]);
}

/**
 * Sube lo pendiente y baja lo nuevo. Si ya está corriendo, espera a esa misma vuelta.
 * Sin internet no pasa nada: lo pendiente se queda para la próxima.
 */
export function sincronizar(): Promise<void> {
  avisarTope().catch(console.warn); // por lo recién anotado, sin esperar a la red
  enCurso ??= vuelta()
    .then(() => avisarTope()) // por lo que llegó del banco
    .catch(console.warn)
    .finally(() => {
      enCurso = null;
    });
  return enCurso;
}

async function vuelta() {
  let cambiadas = 0;
  try {
    // los avisos de Yape y del banco que llegaron con la app cerrada; sin esto no hay nada nuevo que subir
    cambiadas += await procesarAvisos().catch((e) => (console.warn(e), 0));
    if (!tokenActual()) return;
    // primero baja lo del servidor: tras volver a entrar, los correos releídos encuentran ahí su movimiento
    cambiadas += await subirYBajar();
    const nuevas =
      (await leerCorreos().catch((e) => (console.warn(e), 0))) +
      (await categorizarComercios().catch((e) => (console.warn(e), 0)));
    if (nuevas > 0) cambiadas += nuevas + (await subirYBajar());
  } finally {
    if (cambiadas > 0) oyentes.forEach((fn) => fn());
  }
}

/** Sube lo pendiente y baja lo nuevo hasta quedar al día. Devuelve cuántas filas cambiaron por lo que llegó. */
async function subirYBajar(): Promise<number> {
  let cambiadas = 0;
  for (let token = tokenActual(); token; ) {
    const subidas = pendientesDeSubir(LOTE);
    const cursor = Number(Storage.getItemSync(CLAVE_CURSOR) ?? 0);
    const r = await api<{ cambios: FilaSync[]; cursor: number; usuario: string }>('POST', '/sync', {
      cambios: subidas,
      cursor,
    });
    // si se cerró sesión (o entró otra cuenta) mientras viajaba, la respuesta ya no es de este celular
    if (tokenActual() !== token) break;
    cambiadas += aplicarSync(subidas, r.cambios);
    Storage.setItemSync(CLAVE_USUARIO, r.usuario);
    // va después de guardar las filas: si se corta en medio, solo se vuelven a bajar
    Storage.setItemSync(CLAVE_CURSOR, String(r.cursor));
    // sigue si el servidor tiene más o si algo se editó (o se quitó un repetido) mientras viajaba
    if (r.cambios.length < PAGINA && contarPendientes() === 0) break;
  }
  return cambiadas;
}
