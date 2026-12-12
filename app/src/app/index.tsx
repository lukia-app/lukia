import { Redirect } from 'expo-router';
import { yaConoceALukia } from '../lukia';
import { haySesion } from '../sesion';

// Si el token ya no sirve, `api` (src/sesion.ts) lo borra con el primer 401 y vuelve a Bienvenida.
// Con sesión, la primera vez conversa con Lukia antes del inicio.
export default function Entrada() {
  if (!haySesion()) return <Redirect href="/bienvenida" />;
  return <Redirect href={yaConoceALukia() ? '/(tabs)' : '/lukia?inicio=1'} />;
}
