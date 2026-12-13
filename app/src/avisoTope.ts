import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationPriority, AndroidNotificationVisibility } from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { totalesDelMes } from './datos/db';
import { formatearMonto } from './montos';
import { permisoDeAvisos } from './recordatorio';
import { CLAVE_TOPE_AVISADO, estadoTope, leerTope } from './tope';

const ID = 'tope-del-mes'; // fijo: "te pasaste" reemplaza a "ya estás cerca", no se juntan
const CANAL = 'tope';

const NIVELES = ['bien', 'cerca', 'pasado'];
const claveMes = (hoy: Date) => `${hoy.getFullYear()}-${hoy.getMonth() + 1}`;
const marcar = (hoy: Date, estado: string) => Storage.setItemSync(CLAVE_TOPE_AVISADO, `${claveMes(hoy)}|${estado}`);

/** Lo que dice la notificación: cuánto queda y, sobre todo, para cuánto tiene que alcanzar. */
export function textoDeTope(gastado: number, tope: number, hoy: Date): { title: string; body: string } {
  if (gastado > tope) {
    return {
      title: 'Te pasaste de tu tope del mes',
      body: `Llevas ${formatearMonto(gastado)} y tu tope era ${formatearMonto(tope)}. Mira en qué se fue.`,
    };
  }
  const queda = tope - gastado;
  if (queda === 0) return { title: 'Llegaste a tu tope del mes', body: `Ya usaste los ${formatearMonto(tope)}. Mira en qué se fueron.` };
  const dias = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate() - hoy.getDate() + 1; // con hoy
  const alcance =
    dias === 1 ? 'para hoy, el último día del mes' : `para ${dias} días: unos ${formatearMonto(Math.floor(queda / dias))} por día`;
  return {
    title: `Ya usaste el ${Math.floor((gastado / tope) * 100)} % de tu tope del mes`,
    body: `Te quedan ${formatearMonto(queda)} ${alcance}.`,
  };
}

/** Al poner o cambiar el tope: lo que ya se ve en la tarjeta no se vuelve a avisar. Desde ahora, lo que falte. */
export async function topeCambiado(hoy = new Date()): Promise<void> {
  const tope = leerTope();
  await Notifications.dismissNotificationAsync(ID); // hablaba del tope anterior
  if (!tope) {
    Storage.removeItemSync(CLAVE_TOPE_AVISADO);
    return;
  }
  marcar(hoy, estadoTope(totalesDelMes(hoy).salidas, tope).estado);
  await Notifications.requestPermissionsAsync(); // si ya respondió, Android no vuelve a preguntar
}

/**
 * Avisa al llegar al 80 % y al pasarse, una vez cada uno por mes: borrar un gasto y volver a cruzar no repite.
 * Se llama en cada sincronización, así que cuenta lo anotado a mano, las constancias y los correos.
 */
export async function avisarTope(hoy = new Date()): Promise<void> {
  const tope = leerTope();
  if (!tope) return;
  const gastado = totalesDelMes(hoy).salidas;
  const { estado } = estadoTope(gastado, tope);
  // sin permiso no se marca: si lo da después, todavía le sirve
  if (estado === 'bien' || !(await permisoDeAvisos())) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: 'Tope del mes',
      description: 'Cuando estás por llegar a tu tope de gastos y cuando te pasas.',
      importance: AndroidImportance.HIGH, // se asoma arriba: sirve antes del próximo gasto
      lockscreenVisibility: AndroidNotificationVisibility.PRIVATE, // los montos no son para quien mire el celular bloqueado
    });
  }
  // se lee después de esperar y se marca enseguida: dos llamadas juntas no avisan dos veces
  const [mes, avisado] = (Storage.getItemSync(CLAVE_TOPE_AVISADO) ?? '').split('|');
  if (mes === claveMes(hoy) && NIVELES.indexOf(avisado) >= NIVELES.indexOf(estado)) return;
  marcar(hoy, estado);
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: { ...textoDeTope(gastado, tope, hoy), data: { url: '/reportes' }, priority: AndroidNotificationPriority.HIGH },
    trigger: { channelId: CANAL },
  });
}
