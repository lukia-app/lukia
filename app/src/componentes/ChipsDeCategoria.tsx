import { View } from 'react-native';
import { categoriasDe, IconoCategoria, tieneIcono } from '../categorias';
import { Chip } from './base';
import { Texto } from './Texto';

/** "¿En qué fue?": las categorías con el mismo dibujo que después se ve en la lista. */
export function ChipsDeCategoria({
  tipo, elegida, onElegir,
}: { tipo: 'gasto' | 'ingreso'; elegida: string | null; onElegir: (categoria: string) => void }) {
  return (
    <>
      <Texto peso="negrita" className="text-sm">
        ¿En qué fue?
      </Texto>
      <View accessibilityRole="radiogroup" accessibilityLabel="Categoría" className="flex-row flex-wrap gap-2">
        {categoriasDe(tipo).map((nombre) => (
          <Chip
            key={nombre}
            rol="radio"
            texto={nombre}
            icono={tieneIcono(nombre) ? (color) => <IconoCategoria categoria={nombre} color={color} tamano={16} /> : undefined}
            activo={elegida === nombre}
            onPress={() => onElegir(nombre)}
          />
        ))}
      </View>
    </>
  );
}
