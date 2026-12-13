import '../../global.css';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import LukiaConstancias from '../../modules/lukia-constancias';
import { Actualizacion } from '../componentes/Actualizacion';
import { Boton } from '../componentes/base';
import { Texto } from '../componentes/Texto';
import { aplicarTemaGuardado, useTema } from '../tema';

SplashScreen.preventAutoHideAsync();
aplicarTemaGuardado();
LukiaConstancias?.publicarAtajo(); // "Anotar en LukIA" arriba al compartir

/** Si algo falla (por ejemplo, leer la base del celular), un mensaje claro en vez de cerrarse. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  const { c, variables } = useTema();
  return (
    <View style={[{ flex: 1, backgroundColor: c.fondo }, variables]} className="justify-center gap-4 px-5">
      <Texto peso="negrita" className="text-[22px]" accessibilityRole="header">
        Algo salió mal
      </Texto>
      <Texto tono="suave" className="text-base">
        No pudimos leer tus datos. No se borró nada. Prueba otra vez y, si sigue, cierra y abre LukIA.
      </Texto>
      <Boton texto="Probar otra vez" onPress={retry} />
    </View>
  );
}

export default function Raiz() {
  const { oscuro, c, variables } = useTema();
  const [cargadas, error] = useFonts({
    PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  const lista = cargadas || !!error; // sin la letra se sigue con la del sistema

  useEffect(() => {
    if (lista) SplashScreen.hideAsync();
  }, [lista]);

  // Android vuelve a crear la pantalla al reabrir LukIA tras el botón atrás y React olvida el tema elegido:
  // con el celular en modo noche se veía la app oscura con la barra de abajo clara. Se reaplica al montar y al volver.
  useEffect(() => {
    aplicarTemaGuardado();
    const s = AppState.addEventListener('change', (estado) => estado === 'active' && aplicarTemaGuardado());
    return () => s.remove();
  }, []);

  // también al volver: Android puede crear otra vez la ventana, con los colores del modo del celular
  useEffect(() => {
    const pintar = () => LukiaConstancias?.pintarBotonesDeAndroid(!oscuro).catch(console.warn);
    pintar();
    const s = AppState.addEventListener('change', (estado) => estado === 'active' && pintar());
    return () => s.remove();
  }, [oscuro]);

  if (!lista) return null;
  return (
    <View style={[{ flex: 1, backgroundColor: c.fondo }, variables]}>
      <StatusBar style={oscuro ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.fondo } }}>
        <Stack.Screen name="anotar-efectivo" options={{ presentation: 'modal' }} />
        <Stack.Screen name="constancia" options={{ presentation: 'modal' }} />
        <Stack.Screen name="lukia" />
      </Stack>
      <Actualizacion />
    </View>
  );
}
