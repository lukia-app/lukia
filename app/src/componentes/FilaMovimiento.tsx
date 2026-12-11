import { Pressable, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { IconoCategoria } from '../categorias';
import { montoConSigno } from '../montos';
import { detalleDeMovimiento, nombreDeMovimiento, type Movimiento } from '../movimientos';
import { useTema } from '../tema';
import { Texto } from './Texto';

export function FilaMovimiento({
  movimiento: m, onPress, onLongPress, pista, seleccionada,
}: {
  movimiento: Movimiento;
  onPress?: () => void;
  onLongPress?: () => void;
  pista?: string;
  /** Si es booleano, la fila se puede marcar para borrar varias a la vez. */
  seleccionada?: boolean;
}) {
  const marcando = seleccionada !== undefined;
  const { c } = useTema();
  const revisar = !!m.por_revisar;
  const nombre = nombreDeMovimiento(m);
  const monto = montoConSigno(m.tipo, m.centimos);
  return (
    <Pressable
      accessibilityRole={marcando ? 'checkbox' : 'button'}
      accessibilityState={marcando ? { checked: seleccionada } : undefined}
      accessibilityLabel={`${nombre}, ${monto}`}
      accessibilityHint={pista}
      onPress={onPress}
      onLongPress={onLongPress}
      className={`flex-row items-center gap-3 rounded-2xl border px-3 py-2.5 ${
        revisar ? 'border-aviso-borde bg-aviso-fondo' : 'border-borde bg-tarjeta'
      }`}
      style={({ pressed }) => pressed && { transform: [{ scale: 0.98 }] }}
    >
      {marcando ? (
        <View
          className={`h-10 w-10 items-center justify-center rounded-xl border ${
            seleccionada ? 'border-principal bg-principal' : 'border-borde'
          }`}
        >
          {seleccionada && <Check size={22} color={c['sobre-principal']} />}
        </View>
      ) : (
        <View className={`h-10 w-10 items-center justify-center rounded-xl ${revisar ? '' : 'bg-alta'}`}>
          <IconoCategoria categoria={revisar ? null : m.categoria} color={revisar ? c.aviso : c.brillo} />
        </View>
      )}
      <View className="min-w-0 flex-1">
        <Texto peso="semi" className="text-[15px]" numberOfLines={1}>
          {nombre}
        </Texto>
        <Texto tono={revisar ? 'aviso' : 'suave'} className="text-[13px]" numberOfLines={1}>
          {detalleDeMovimiento(m)}
        </Texto>
      </View>
      <Texto tono={m.tipo === 'ingreso' ? 'entra' : 'sale'} peso="negrita" className="text-[15px]" numeros>
        {monto}
      </Texto>
    </Pressable>
  );
}
