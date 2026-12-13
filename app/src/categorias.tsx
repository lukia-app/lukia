import {
  BookOpen, Bus, CircleHelp, HandCoins, HeartPulse, PartyPopper, ShoppingBag, Smartphone, User,
  Utensils, Wallet, Briefcase, type LucideIcon,
} from 'lucide-react-native';

// Mapa, sección 6. El nombre es también lo que se guarda en movimientos.categoria.
export const CATEGORIAS_GASTO = [
  'Comida y menú', 'Pasajes', 'Universidad', 'Celular e internet', 'Salidas', 'Compras', 'Salud',
  'Yape a personas', 'Otros',
] as const;
export const CATEGORIAS_INGRESO = ['Mesada o propina', 'Cachuelo o trabajo', 'Me devolvieron', 'Otros ingresos'] as const;

export const categoriasDe = (tipo: 'gasto' | 'ingreso'): readonly string[] =>
  tipo === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO;
/** "Otros" u "Otros ingresos": la última de cada lista. */
export const otros = (tipo: 'gasto' | 'ingreso') => categoriasDe(tipo).at(-1)!;

/** La categoría con más gasto. */
export const mayorCategoria = <T extends { centimos: number }>(categorias: T[]) =>
  categorias.reduce((a, b) => (b.centimos > a.centimos ? b : a));

/** Para la torta: las 6 categorías con más gasto (vienen ordenadas) y el resto junto en "Otros", al final. */
export function agruparCategorias(filas: { categoria: string; centimos: number }[]) {
  const mayores = filas.filter((f) => f.categoria !== otros('gasto')).slice(0, 6);
  const resto = filas.reduce((s, f) => s + f.centimos, 0) - mayores.reduce((s, f) => s + f.centimos, 0);
  return resto > 0 ? [...mayores, { categoria: otros('gasto'), centimos: resto }] : mayores;
}

const ICONOS: Record<string, LucideIcon> = {
  'Comida y menú': Utensils,
  Pasajes: Bus,
  Universidad: BookOpen,
  'Celular e internet': Smartphone,
  Salidas: PartyPopper,
  Compras: ShoppingBag,
  Salud: HeartPulse,
  'Yape a personas': User,
  'Mesada o propina': Wallet,
  'Cachuelo o trabajo': Briefcase,
  'Me devolvieron': HandCoins,
};

/** false en "Otros", "Otros ingresos" y las que no conoce: no hay un dibujo que las cuente. */
export const tieneIcono = (categoria: string) => categoria in ICONOS;

/** Ícono de la categoría; las que no tienen uno propio (Otros, por revisar) usan un signo de pregunta. */
export function IconoCategoria({ categoria, color, tamano = 20 }: { categoria: string | null; color: string; tamano?: number }) {
  const Icono = (categoria && ICONOS[categoria]) || CircleHelp;
  return <Icono size={tamano} color={color} />;
}
