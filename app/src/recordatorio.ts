import { Linking, Platform } from 'react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications'; // por el namespace, eslint (import/namespace) no ve este enum
import Storage from 'expo-sqlite/kv-store';

export const HORAS = [19, 20, 21, 22];
export type Recordatorio = { encendido: boolean; hora: number };

const ID = 'recordatorio-efectivo'; // fijo: siempre hay a lo más un aviso programado
const CANAL = 'recordatorio';
const RUTA = '/anotar-efectivo';
const RUTAS = [RUTA, '/reportes'] as const; // las de los avisos de LukIA: este y el del tope del mes
const CLAVE = 'recordatorio'; // 'si' o 'no'
const CLAVE_HORA = 'recordatorio:hora';
const CLAVE_PEDIDO = 'recordatorio:permiso-pedido';

// Sin esto, el aviso no se muestra si LukIA está abierta a esa hora
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Por defecto encendido a las 21:00. */
export function leerRecordatorio(): Recordatorio {
  const hora = Number(Storage.getItemSync(CLAVE_HORA));
  return { encendido: Storage.getItemSync(CLAVE) !== 'no', hora: HORAS.includes(hora) ? hora : 21 };
}

export async function guardarRecordatorio(r: Recordatorio) {
  Storage.setItemSync(CLAVE, r.encendido ? 'si' : 'no');
  Storage.setItemSync(CLAVE_HORA, String(r.hora));
  await programarRecordatorio();
}

/** Cancela el aviso y, si está encendido, lo vuelve a programar a la hora guardada. */
async function programarRecordatorio() {
  const { encendido, hora } = leerRecordatorio();
  await apagarRecordatorio();
  if (!encendido) return;
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: {
      title: '¿Pagaste algo en efectivo hoy?',
      body: 'Anótalo en un toque, antes de que se te pase.',
      data: { url: RUTA },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: hora, minute: 0, channelId: CANAL },
  });
}

const apagarRecordatorio = () => Notifications.cancelScheduledNotificationAsync(ID);

/** Al cerrar sesión: que no siga avisando ni queden montos en la cortina. Al volver a entrar se programa otra vez. */
export async function quitarAvisos() {
  await apagarRecordatorio();
  await Notifications.dismissAllNotificationsAsync();
}

/**
 * Al entrar con sesión: crea el canal, pide permiso una sola vez en la vida de la app
 * (si dice que no, no se insiste) y programa el aviso.
 */
export async function prepararRecordatorio() {
  // en Android 13+ el pedido de permiso no aparece si no hay al menos un canal
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: 'Recordatorio de efectivo',
      importance: AndroidImportance.DEFAULT,
    });
  }
  if (!Storage.getItemSync(CLAVE_PEDIDO)) {
    Storage.setItemSync(CLAVE_PEDIDO, 'si');
    await Notifications.requestPermissionsAsync();
  }
  await programarRecordatorio();
}

/**
 * ¿Puede LukIA mostrar el aviso? Con `pedir`, lo pide; si Android ya no deja preguntar
 * (dijo que no, o cerró el pedido con atrás), abre los ajustes de LukIA en el celular.
 */
export async function permisoDeAvisos(pedir = false): Promise<boolean> {
  const actual = await Notifications.getPermissionsAsync();
  if (actual.granted || !pedir) return actual.granted;
  if (actual.canAskAgain && (await Notifications.requestPermissionsAsync()).granted) return true;
  await Linking.openSettings();
  return false;
}

/** Al tocar un aviso se abre su pantalla (Anotar efectivo o Reportes), también si la app estaba cerrada (patrón de la doc de Expo Router). */
export function escucharToques() {
  const abrir = (r: Notifications.NotificationResponse | null) => {
    const ruta = RUTAS.find((x) => x === r?.notification.request.content.data?.url);
    if (!ruta) return;
    Notifications.clearLastNotificationResponse(); // para que no se vuelva a abrir al montar otra vez
    router.navigate(ruta); // si ya está abierta, no apila otra igual
  };
  abrir(Notifications.getLastNotificationResponse());
  return Notifications.addNotificationResponseReceivedListener(abrir);
}
