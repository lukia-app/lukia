import { Redirect } from 'expo-router';

// shortcut: siempre abre en Bienvenida; en la sesión 3, con el login, ir a las pestañas si ya hay sesión
export default function Entrada() {
  return <Redirect href="/bienvenida" />;
}
