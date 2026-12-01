import '../../global.css';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { aplicarTemaGuardado, useTema } from '../tema';

SplashScreen.preventAutoHideAsync();
aplicarTemaGuardado();

export default function Raiz() {
  const { oscuro, c, variables } = useTema();
  const [cargadas, error] = useFonts({
    PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  const lista = cargadas || !!error; // sin la letra se sigue con la del sistema

  useEffect(() => {
    if (lista) SplashScreen.hideAsync();
  }, [lista]);

  if (!lista) return null;
  return (
    <View style={[{ flex: 1, backgroundColor: c.fondo }, variables]}>
      <StatusBar style={oscuro ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.fondo } }}>
        <Stack.Screen name="anotar-efectivo" options={{ presentation: 'modal' }} />
      </Stack>
    </View>
  );
}
