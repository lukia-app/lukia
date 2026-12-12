import { View } from 'react-native';
import { categoriasDe, otros } from '../categorias';
import { montoConSigno } from '../montos';
import type { Movimiento } from '../movimientos';
import { Chip, Tarjeta } from './base';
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
      <Texto peso="negrita" className="text-sm">
        ¿En qué fue?
      </Texto>
      <View accessibilityRole="radiogroup" accessibilityLabel="Categoría" className="flex-row flex-wrap gap-2">
        {categoriasDe(vista.tipo).map((nombre) => (
          <Chip
            key={nombre}
            rol="radio"
            texto={nombre}
            activo={!vista.por_revisar && vista.categoria === nombre}
            onPress={() => onCambio({ categoria: nombre, por_revisar: 0 })}
          />
        ))}
      </View>
    </Tarjeta>
  );
}
