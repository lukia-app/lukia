import type { ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTema } from '../tema';

/** Hoja que sube desde abajo. Se cierra tocando fuera o con el botón atrás de Android. */
export function HojaInferior({ visible, onCerrar, children }: { visible: boolean; onCerrar: () => void; children: ReactNode }) {
  const { variables } = useTema();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCerrar} statusBarTranslucent navigationBarTranslucent>
      {/* El Modal se pinta fuera del árbol, así que necesita sus propias variables de color. */}
      <View style={variables} className="flex-1 justify-end bg-velo">
        <Pressable accessibilityLabel="Cerrar" className="flex-1" onPress={onCerrar} />
        <View
          accessibilityViewIsModal
          className="gap-4 rounded-t-3xl border-t border-borde bg-tarjeta px-5 pt-3"
          style={{ paddingBottom: bottom + 24 }}
        >
          <View className="h-1 w-10 self-center rounded-full bg-borde" />
          {children}
        </View>
      </View>
    </Modal>
  );
}
