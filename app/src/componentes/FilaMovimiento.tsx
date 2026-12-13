import { Pressable, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { IconoCategoria, tieneIcono } from '../categorias';
import { montoConSigno } from '../montos';
import { detalleDeMovimiento, origenDeMovimiento, type Movimiento } from '../movimientos';
import { useTema } from '../tema';
import { LogoMedio, tieneLogo } from './LogoMedio';
import { Texto } from './Texto';

export function FilaMovimiento({
  movimiento: m, onPress, onLongPress, pista, seleccionada, conFecha,
}: {
  movimiento: Movimiento;
  onPress?: () => void;
  onLongPress?: () => void;
  pista?: string;
  /** Si es booleano, la fila se puede marcar para borrar varias a la vez. */
  seleccionada?: boolean;
  /** Para las listas que no van agrupadas por día. */
  conFecha?: boolean;
}) {
  const marcando = seleccionada !== undefined;
  const { c } = useTema();
  const origen = origenDeMovimiento(m);
  const detalle = detalleDeMovimiento(m, conFecha);
  // sin una categoría que dibujar, dice más el medio que un signo de pregunta (que queda para lo que falta revisar)
  const logoGrande = !m.por_revisar && !tieneIcono(m.categoria) && tieneLogo(origen);
  const monto = montoConSigno(m.tipo, m.centimos);
  return (
    <Pressable
      accessibilityRole={marcando ? 'checkbox' : 'button'}
      accessibilityState={marcando ? { checked: seleccionada } : undefined}
      accessibilityLabel={`${origen}, ${detalle}, ${monto}`}
      accessibilityHint={pista}
      onPress={onPress}
      onLongPress={onLongPress}
      className="flex-row items-center gap-3 overflow-hidden rounded-2xl border border-borde bg-tarjeta px-3 py-2.5"
      android_ripple={{ color: c.glow, foreground: true }}
    >
      {marcando ? (
        <View
          className={`h-10 w-10 items-center justify-center rounded-xl border ${
            seleccionada ? 'border-principal bg-principal' : 'border-borde'
          }`}
        >
          {seleccionada && <Check size={22} color={c['sobre-principal']} />}
        </View>
      ) : logoGrande ? (
        <LogoMedio origen={origen} tamano={40} />
      ) : (
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-alta">
          <IconoCategoria categoria={m.categoria} color={c.brillo} />
          {/* el medio de pago va en la esquina: el dibujo grande dice en qué se gastó */}
          {tieneLogo(origen) && (
            <View className="absolute -bottom-1.5 -right-1.5 rounded-lg bg-tarjeta p-0.5">
              <LogoMedio origen={origen} tamano={20} />
            </View>
          )}
        </View>
      )}
      <View className="min-w-0 flex-1">
        <Texto peso="semi" className="text-[15px]" numberOfLines={1}>
          {origen}
        </Texto>
        <Texto tono="suave" className="text-[13px]" numberOfLines={1}>
          {detalle}
        </Texto>
      </View>
      <Texto tono={m.tipo === 'ingreso' ? 'entra' : 'sale'} peso="negrita" className="text-[15px]" numeros>
        {monto}
      </Texto>
    </Pressable>
  );
}
