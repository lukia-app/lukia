import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plus } from 'lucide-react-native';
import type { Chat } from '../lukia';
import { FECHA_LARGA } from '../movimientos';
import { useTema } from '../tema';
import { Boton } from './base';
import { Texto } from './Texto';

/**
 * Historial de chats que sale desde la izquierda. Tocar un chat lo abre; mantenerlo presionado pregunta si borrarlo.
 * `abierto` es el título del chat abierto (null si aún no escribió nada); `onBorrar(null)` borra el abierto.
 */
export function CajonChats({
  visible, onCerrar, abierto, chats, onNuevo, onAbrir, onBorrar,
}: {
  visible: boolean;
  onCerrar: () => void;
  abierto: string | null;
  chats: Chat[];
  onNuevo: () => void;
  onAbrir: (chat: Chat) => void;
  onBorrar: (id: string | null) => void;
}) {
  const { c, variables } = useTema();
  const { top, bottom } = useSafeAreaInsets();
  const ancho = Math.min(320, useWindowDimensions().width * 0.85);
  const [montado, setMontado] = useState(visible);
  const [porBorrar, setPorBorrar] = useState<{ id: string | null; titulo: string } | null>(null);
  const [abre] = useState(() => new Animated.Value(0));
  // al abrir se monta en este mismo render; al cerrar, el Modal se quita cuando termina de salir
  if (visible && !montado) setMontado(true);

  useEffect(() => {
    Animated.timing(abre, { toValue: visible ? 1 : 0, duration: 220, useNativeDriver: true }).start(({ finished }) => {
      if (finished && !visible) {
        setMontado(false);
        setPorBorrar(null);
      }
    });
  }, [visible, abre]);

  const fila = (id: string | null, titulo: string, detalle: string, onPress: () => void) => (
    <Pressable
      key={id ?? 'abierto'}
      accessibilityRole="button"
      accessibilityHint="Mantén presionado para borrarlo"
      onPress={onPress}
      onLongPress={() => setPorBorrar({ id, titulo })}
      className={`min-h-12 justify-center rounded-2xl px-3 py-2 ${id === null ? 'bg-alta' : ''}`}
      style={({ pressed }) => pressed && { opacity: 0.7 }}
    >
      <Texto peso="semi" className="text-[15px]" numberOfLines={1}>
        {titulo}
      </Texto>
      <Texto tono="suave" className="text-[13px]">
        {detalle}
      </Texto>
    </Pressable>
  );

  return (
    <Modal
      visible={montado}
      transparent
      animationType="none"
      // atrás de Android: primero cierra la pregunta de borrar
      onRequestClose={() => (porBorrar ? setPorBorrar(null) : onCerrar())}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* El Modal se pinta fuera del árbol, así que necesita sus propias variables de color. */}
      <View style={variables} className="flex-1">
        <Animated.View className="absolute inset-0 bg-velo" style={{ opacity: abre }}>
          <Pressable accessibilityLabel="Cerrar" className="flex-1" onPress={onCerrar} />
        </Animated.View>
        {/* con la pregunta de borrar abierta, el lector de pantalla solo ve la pregunta */}
        <Animated.View
          accessibilityViewIsModal={!porBorrar}
          importantForAccessibility={porBorrar ? 'no-hide-descendants' : 'auto'}
          className="absolute bottom-0 left-0 top-0 gap-4 border-r border-borde bg-tarjeta px-4"
          style={{
            width: ancho,
            paddingTop: top + 16,
            paddingBottom: bottom + 16,
            transform: [{ translateX: abre.interpolate({ inputRange: [0, 1], outputRange: [-ancho, 0] }) }],
          }}
        >
          <Texto peso="negrita" className="text-lg" accessibilityRole="header">
            Chats
          </Texto>
          <Boton texto="Nuevo chat" icono={<Plus size={20} color={c['sobre-principal']} />} onPress={onNuevo} />
          <ScrollView className="flex-1" contentContainerClassName="gap-1">
            {abierto !== null && fila(null, abierto, 'Abierto ahora', onCerrar)}
            {chats.map((ch) => fila(ch.id, ch.titulo, FECHA_LARGA.format(new Date(ch.fecha)), () => onAbrir(ch)))}
            {abierto === null && !chats.length && (
              <Texto tono="suave" className="px-3 text-sm leading-5">
                Aquí se guardan tus conversaciones con Lukia.
              </Texto>
            )}
          </ScrollView>
          {!!(abierto !== null || chats.length) && (
            <Texto tono="suave" className="text-center text-[13px]">
              Mantén presionado un chat para borrarlo
            </Texto>
          )}
        </Animated.View>

        {porBorrar && (
          <View className="absolute inset-0 items-center justify-center bg-velo px-6">
            <View accessibilityViewIsModal className="w-full max-w-sm gap-4 rounded-3xl border border-borde bg-tarjeta p-5">
              <Texto peso="negrita" className="text-lg" accessibilityRole="header">
                ¿Seguro que quieres borrar este chat?
              </Texto>
              <Texto tono="suave" className="text-sm leading-5" numberOfLines={3}>
                «{porBorrar.titulo}». Se borra la conversación y los planes que Lukia armó en ella. No se puede deshacer.
              </Texto>
              <Boton
                texto="Sí, borrar"
                onPress={() => {
                  onBorrar(porBorrar.id);
                  setPorBorrar(null);
                }}
              />
              <Boton variante="secundario" texto="Cancelar" onPress={() => setPorBorrar(null)} />
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}
