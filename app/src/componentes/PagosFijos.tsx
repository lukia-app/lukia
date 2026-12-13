import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { CalendarClock, Check } from 'lucide-react-native';
import { ponerFijo, quitarFijo, type EstadoFijos, type Fijo } from '../fijos';
import { formatearMonto } from '../montos';
import { DIA_CORTO } from '../movimientos';
import { useTema } from '../tema';
import { Boton, Chip, Separador, Tarjeta } from './base';
import { HojaInferior } from './HojaInferior';
import { Texto } from './Texto';

/** Los pagos de todos los meses en Inicio: cuáles faltan, cuáles ya se pagaron y, si algo parece repetirse, la pregunta. */
export function PagosFijos({ estado: { lista, sugerencia }, onCambio }: { estado: EstadoFijos; onCambio: () => void }) {
  const { c } = useTema();
  const [abierto, setAbierto] = useState<Fijo | null>(null);
  if (!lista.length && !sugerencia) return null;
  const cambiar = (hacer: () => void) => {
    hacer();
    setAbierto(null);
    onCambio();
  };
  return (
    <View className="gap-2">
      <Texto peso="negrita" className="text-lg" accessibilityRole="header">
        Tus pagos fijos
      </Texto>
      {sugerencia && (
        <Tarjeta className="gap-3 p-4">
          <Texto className="text-[15px] leading-[22px]">
            ¿Pagas <Texto peso="negrita">{sugerencia.nombre}</Texto> todos los meses? Son{' '}
            <Texto peso="negrita" numeros>
              {formatearMonto(sugerencia.centimos)}
            </Texto>
            . Si es así, los aparto en tus cuentas.
          </Texto>
          <View className="flex-row flex-wrap gap-2">
            <Chip texto="Sí, cada mes" activo onPress={() => cambiar(() => ponerFijo(sugerencia))} />
            <Chip texto="No" onPress={() => cambiar(() => quitarFijo(sugerencia.nombre))} />
          </View>
        </Tarjeta>
      )}
      {lista.length > 0 && (
        <Tarjeta className="overflow-hidden">
          {lista.map(({ fijo, vence, pagado }, i) => (
            <View key={fijo.nombre}>
              {i > 0 && <Separador />}
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Abre la opción para quitarlo"
                onPress={() => setAbierto(fijo)}
                className="min-h-[60px] flex-row items-center gap-3 px-4 py-2"
                android_ripple={{ color: c.glow }}
              >
                {pagado ? <Check size={20} color={c.entra} /> : <CalendarClock size={20} color={c.aviso} />}
                <View className="flex-1">
                  <Texto peso="semi" className="text-[15px]" numberOfLines={1}>
                    {fijo.nombre}
                  </Texto>
                  <Texto tono="suave" className="text-[13px]">
                    {pagado ? 'Ya lo pagaste este mes' : `Falta pagar · ${DIA_CORTO.format(vence)}`}
                  </Texto>
                </View>
                <Texto peso="negrita" className="text-[15px]" numeros>
                  {formatearMonto(fijo.centimos)}
                </Texto>
              </Pressable>
            </View>
          ))}
        </Tarjeta>
      )}
      <HojaInferior visible={!!abierto} onCerrar={() => setAbierto(null)}>
        <Texto peso="negrita" className="text-lg" accessibilityRole="header">
          {abierto?.nombre}
        </Texto>
        <Texto tono="suave" className="text-sm leading-5">
          Lo aparto cada mes para decirte si te alcanza. Tus movimientos no cambian si lo quitas.
        </Texto>
        <Boton variante="secundario" texto="Ya no lo pago cada mes" onPress={() => abierto && cambiar(() => quitarFijo(abierto.nombre))} />
        <Boton texto="Cerrar" onPress={() => setAbierto(null)} />
      </HojaInferior>
    </View>
  );
}
