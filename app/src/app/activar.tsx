import { View } from 'react-native';
import { router } from 'expo-router';
import { BatteryMedium, Check, Lock, X } from 'lucide-react-native';
import { Boton, Etiqueta, Pantalla, Tarjeta, Titulo } from '../componentes/base';
import { Texto } from '../componentes/Texto';
import { useTema } from '../tema';

export default function Activar() {
  const { c } = useTema();
  // shortcut: ambos botones van al inicio; en la sesión 6 el principal abre el permiso de Android
  const alInicio = () => router.replace('/(tabs)');
  return (
    <Pantalla conBarra={false}>
      <Etiqueta tono="brillo">PASO 1 DE 2</Etiqueta>
      <Titulo>Deja que LukIA anote por ti</Titulo>
      <Texto tono="suave" className="text-base">
        Cuando Yape o tu banco te avisan de un pago, LukIA lo anota solo. Para eso necesita leer esos avisos.
      </Texto>
      <Tarjeta className="gap-2.5 p-4">
        <Texto tono="entra" peso="negrita" className="text-sm">
          Sí leo
        </Texto>
        <View className="flex-row gap-2.5">
          <Check size={20} color={c.entra} />
          <Texto className="flex-1 text-[15px]">Avisos de Yape, Plin y bancos: monto, comercio y hora.</Texto>
        </View>
        <View className="h-px bg-borde" />
        <Texto tono="sale" peso="negrita" className="text-sm">
          No leo
        </Texto>
        {['WhatsApp, mensajes ni otras apps.', 'Códigos de verificación.'].map((t) => (
          <View key={t} className="flex-row gap-2.5">
            <X size={20} color={c.sale} />
            <Texto className="flex-1 text-[15px]">{t}</Texto>
          </View>
        ))}
      </Tarjeta>
      <View className="flex-row gap-3 rounded-2xl border border-borde bg-hero px-4 py-3.5">
        <Lock size={24} color={c.brillo} />
        <Texto className="flex-1 text-sm">
          Los nombres de quienes te yapean se quedan en tu celular. Nunca se suben a internet.
        </Texto>
      </View>
      <View className="flex-row gap-3">
        <BatteryMedium size={24} color={c.suave} />
        <Texto tono="suave" className="flex-1 text-sm">
          Paso 2: si tu celular es Xiaomi, Samsung o vivo, te enseñamos a quitarle el ahorro de batería a LukIA para que
          no deje de leer.
        </Texto>
      </View>
      <View className="mt-auto gap-3 pt-4">
        <Boton texto="Ir a los ajustes de Android" onPress={alInicio} />
        <Boton variante="secundario" texto="Ahora no, prefiero anotar yo" onPress={alInicio} />
      </View>
    </Pantalla>
  );
}
