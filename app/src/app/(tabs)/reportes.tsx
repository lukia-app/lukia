import { View } from 'react-native';
import { PieChart } from 'lucide-react-native';
import { Pantalla, Tarjeta, Titulo } from '../../componentes/base';
import { Texto } from '../../componentes/Texto';
import { useTema } from '../../tema';

// shortcut: solo el espacio; la torta por categoría y las barras por día llegan en la sesión 7
export default function Reportes() {
  const { c } = useTema();
  return (
    <Pantalla>
      <Titulo>Reportes</Titulo>
      <Tarjeta className="items-center gap-3 p-6">
        <View className="h-14 w-14 items-center justify-center rounded-2xl bg-alta">
          <PieChart size={28} color={c.brillo} />
        </View>
        <Texto peso="negrita" className="text-base" accessibilityRole="header">
          ¿En qué se fue la plata?
        </Texto>
        <Texto tono="suave" className="text-center text-sm">
          Cuando tengas gastos este mes, aquí verás cuánto se fue en cada cosa y día por día.
        </Texto>
      </Tarjeta>
    </Pantalla>
  );
}
