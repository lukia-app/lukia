import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { Tabs, usePathname } from 'expo-router';
import { addNetworkStateListener } from 'expo-network';
import { BarraAbajo } from '../../componentes/BarraAbajo';
import { BurbujaFlotante } from '../../componentes/Lukia';
import { sincronizar } from '../../datos/sync';
import { escucharToques, prepararRecordatorio } from '../../recordatorio';

export default function Pestanas() {
  const enInicio = usePathname() === '/';
  // Sincroniza al abrir, al volver a la app y al volver la señal
  useEffect(() => {
    sincronizar();
    const app = AppState.addEventListener('change', (estado) => estado === 'active' && sincronizar());
    // la red avisa también cambios de señal: solo cuenta cuando vuelve el internet o cambia de red
    // (de datos a wifi, por ejemplo: el pedido anterior pudo fallar por la red vieja)
    let antes = { hay: true, tipo: '' };
    const red = addNetworkStateListener(({ isInternetReachable = false, type }) => {
      if (isInternetReachable && (!antes.hay || type !== antes.tipo)) sincronizar();
      antes = { hay: isInternetReachable, tipo: String(type) };
    });
    return () => {
      app.remove();
      red.remove();
    };
  }, []);

  // Recordatorio de efectivo: aquí ya hay sesión
  useEffect(() => {
    prepararRecordatorio().catch(console.warn);
    const toques = escucharToques();
    return () => toques.remove();
  }, []);

  return (
    <View className="flex-1">
      <Tabs tabBar={(props) => <BarraAbajo {...props} />} screenOptions={{ headerShown: false }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="movimientos" />
        <Tabs.Screen name="reportes" />
        <Tabs.Screen name="ajustes" />
      </Tabs>
      {/* en Inicio ya está "Pregúntale a Lukia", y la burbuja tapaba el monto de los últimos movimientos */}
      {!enInicio && <BurbujaFlotante />}
    </View>
  );
}
