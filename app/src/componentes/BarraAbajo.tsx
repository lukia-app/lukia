import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { House, List, PieChart, Plus, SlidersHorizontal, type LucideIcon } from 'lucide-react-native';
import { useTema } from '../tema';
import { Texto } from './Texto';

const PESTANAS: Record<string, { texto: string; Icono: LucideIcon }> = {
  index: { texto: 'Inicio', Icono: House },
  movimientos: { texto: 'Movimientos', Icono: List },
  reportes: { texto: 'Reportes', Icono: PieChart },
  ajustes: { texto: 'Ajustes', Icono: SlidersHorizontal },
};

/** Cuatro pestañas y, al medio, el botón grande para anotar efectivo (abre una pantalla sin barra). */
/** Alto de la barra sin el borde de abajo del celular. */
export const ALTO_BARRA = 80;

export function BarraAbajo({ state, navigateToTab, insets }: BottomTabBarProps) {
  const { c } = useTema();
  const { bottom } = insets;
  const pestanas = state.routes.map((ruta, i) => {
    if (!PESTANAS[ruta.name]) return null; // una ruta nueva en (tabs) no rompe la barra
    const { texto, Icono } = PESTANAS[ruta.name];
    const activa = state.index === i;
    return (
      <Pressable
        key={ruta.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: activa }}
        onPress={() => !activa && navigateToTab(ruta.key)}
        className="h-14 flex-1 items-center justify-center gap-0.5"
      >
        <Icono size={24} color={activa ? c.brillo : c.suave} />
        <Texto tono={activa ? 'brillo' : 'suave'} peso={activa ? 'negrita' : 'semi'} className="text-xs" numberOfLines={1} adjustsFontSizeToFit>
          {texto}
        </Texto>
      </Pressable>
    );
  });
  return (
    <View
      accessibilityRole="tablist"
      className="flex-row items-center justify-around border-t border-borde bg-barra px-2"
      style={{ height: ALTO_BARRA + bottom, paddingBottom: bottom }}
    >
      {pestanas.slice(0, 2)}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Anotar efectivo"
        onPress={() => router.push('/anotar-efectivo')}
        className="-mt-6 mx-1 h-[58px] w-[58px] items-center justify-center rounded-full bg-principal"
        style={{ boxShadow: `0 0 24px ${c.glow}` }}
      >
        <Plus size={28} strokeWidth={2.5} color={c['sobre-principal']} />
      </Pressable>
      {pestanas.slice(2)}
    </View>
  );
}
