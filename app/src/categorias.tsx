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

/** Ícono de la categoría; las que no tienen uno propio (Otros, por revisar) usan un signo de pregunta. */
export function IconoCategoria({ categoria, color, size = 20 }: { categoria: string | null; color: string; size?: number }) {
  const Icono = (categoria && ICONOS[categoria]) || CircleHelp;
  return <Icono size={size} color={color} />;
}
