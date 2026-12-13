import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LukiaConstancias from '../../modules/lukia-constancias';
import { useTema } from '../tema';

/** Hoja que sube desde abajo. Se cierra tocando fuera o con el botón atrás de Android. */
export function HojaInferior({ visible, onCerrar, children }: { visible: boolean; onCerrar: () => void; children: ReactNode }) {
  const { oscuro, variables } = useTema();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onCerrar}
      onShow={() => LukiaConstancias?.pintarBotonesDeAndroid(!oscuro).catch(console.warn)}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* El Modal se pinta fuera del árbol, así que necesita sus propias variables de color. */}
      <KeyboardAvoidingView behavior="padding" style={variables} className="flex-1 justify-end bg-velo">
        <Pressable accessibilityLabel="Cerrar" className="flex-1" onPress={onCerrar} />
        <View
          accessibilityViewIsModal
          className="max-h-[90%] w-full max-w-[640px] self-center rounded-t-3xl border-t border-borde bg-tarjeta px-5 pt-3"
          style={{ paddingBottom: bottom + 12 }}
        >
          <View className="h-1 w-10 self-center rounded-full bg-borde" />
          {/* con el teclado abierto o la letra grande, lo que no entra se desliza; el margen va adentro para no cortar la luz del botón */}
          <ScrollView className="-mx-5 grow-0" contentContainerClassName="gap-4 px-5 pb-3 pt-4" keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
