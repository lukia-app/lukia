import { View } from 'react-native';
import { otros } from '../categorias';
import { montoConSigno } from '../montos';
import type { Movimiento } from '../movimientos';
import { Chip, Tarjeta } from './base';
import { ChipsDeCategoria } from './ChipsDeCategoria';
import { Texto } from './Texto';

type Vista = Pick<Movimiento, 'tipo' | 'centimos' | 'categoria' | 'por_revisar'>;

/** Lo que se va a guardar, con el tipo y la categoría para corregir antes. */
export function TarjetaMovimiento({
  vista, detalle, onCambio,
}: { vista: Vista; detalle: string; onCambio: (cambio: Partial<Vista>) => void }) {
  return (
    <Tarjeta className="gap-3 p-4">
      <View accessibilityRole="radiogroup" accessibilityLabel="Tipo" className="flex-row gap-2">
        {(['gasto', 'ingreso'] as const).map((tipo) => (
          <Chip
            key={tipo}
            rol="radio"
            texto={tipo === 'gasto' ? 'Gasto' : 'Ingreso'}
            activo={vista.tipo === tipo}
            onPress={() => vista.tipo !== tipo && onCambio({ tipo, categoria: otros(tipo) })}
          />
        ))}
      </View>
      <Texto tono={vista.tipo === 'ingreso' ? 'entra' : 'sale'} peso="extra" className="text-[34px] leading-[44px]" numeros>
        {montoConSigno(vista.tipo, vista.centimos)}
      </Texto>
      <Texto tono="suave" className="text-sm">
        {detalle}
      </Texto>
      <ChipsDeCategoria
        tipo={vista.tipo}
        elegida={vista.por_revisar ? null : vista.categoria}
        onElegir={(categoria) => onCambio({ categoria, por_revisar: 0 })}
      />
    </Tarjeta>
  );
}
