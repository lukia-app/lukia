import { Tabs } from 'expo-router';
import { BarraAbajo } from '../../componentes/BarraAbajo';

export default function Pestanas() {
  return (
    <Tabs tabBar={(props) => <BarraAbajo {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="movimientos" />
      <Tabs.Screen name="reportes" />
      <Tabs.Screen name="ajustes" />
    </Tabs>
  );
}
