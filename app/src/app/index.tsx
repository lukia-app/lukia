import { Redirect } from 'expo-router';
import { haySesion } from '../sesion';

// Si el token ya no sirve, `api` (src/sesion.ts) lo borra con el primer 401 y vuelve a Bienvenida
export default function Entrada() {
  return <Redirect href={haySesion() ? '/(tabs)' : '/bienvenida'} />;
}
