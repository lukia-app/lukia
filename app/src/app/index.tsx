import { Redirect } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import LukiaNotificaciones from '../../modules/lukia-notificaciones';
import { CLAVE_CONSTANCIAS } from '../datos/db';
import { yaConoceALukia } from '../lukia';
import { haySesion } from '../sesion';

// Si el token ya no sirve, `api` (src/sesion.ts) lo borra con el primer 401 y vuelve a Bienvenida.
// Con sesión, la primera vez conversa con Lukia antes del inicio.
export default function Entrada() {
  if (!haySesion()) return <Redirect href="/bienvenida" />;
  // sin lector de avisos, compartir la constancia es la forma de anotar: la guía sigue hasta que la lea
  if (!LukiaNotificaciones && Storage.getItemSync(CLAVE_CONSTANCIAS) !== 'si') return <Redirect href="/activar" />;
  return <Redirect href={yaConoceALukia() ? '/(tabs)' : '/lukia?inicio=1'} />;
}
