import { Redirect } from 'expo-router';
import { haySesion } from '../sesion';

// shortcut: solo mira si hay token guardado; en la sesión 4, con /sync, un 401 del servidor debe borrar el token y volver a Bienvenida
export default function Entrada() {
  return <Redirect href={haySesion() ? '/(tabs)' : '/bienvenida'} />;
}
