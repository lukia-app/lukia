import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Clock, Mic, X } from 'lucide-react-native';
import { Boton, Campo, Pantalla } from '../componentes/base';
import { Texto } from '../componentes/Texto';
import { useTema } from '../tema';

export default function AnotarEfectivo() {
  const { c } = useTema();
  const [frase, setFrase] = useState('');
  return (
    <Pantalla conBarra={false}>
      <View className="flex-row items-center gap-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={() => router.back()}
          className="-ml-3 h-12 w-12 items-center justify-center"
        >
          <X size={24} color={c.texto} />
        </Pressable>
        <Texto peso="negrita" className="text-[22px]" accessibilityRole="header">
          Anotar efectivo
        </Texto>
      </View>
      <Campo
        etiqueta="¿Qué pagaste o te dieron?"
        value={frase}
        onChangeText={setFrase}
        placeholder="menu 8 lucas y pasaje 2.50"
        autoCorrect={false}
        returnKeyType="done"
      />
      <View className="-mt-2 flex-row items-center gap-2">
        <Mic size={16} color={c.suave} />
        <Texto tono="suave" className="text-[13px]">
          Puedes dictarlo con el micrófono del teclado.
        </Texto>
      </View>
      <View className="flex-row gap-2.5 rounded-xl border border-dashed border-borde px-3.5 py-3">
        <Clock size={20} color={c.suave} />
        <Texto tono="suave" className="flex-1 text-[13px]">
          Pronto LukIA entenderá lo que escribas y lo ordenará solo. Llega en la próxima versión.
        </Texto>
      </View>
      {/* shortcut: aún no guarda; en la sesión 5 la frase se interpreta y se muestra la vista previa */}
      <View className="mt-auto pt-4">
        <Boton texto="Volver" variante="secundario" onPress={() => router.back()} />
      </View>
    </Pantalla>
  );
}
