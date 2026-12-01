import { Appearance, useColorScheme } from 'react-native';
import { vars } from 'nativewind';
import { colores } from './colores';
import { guardarAjuste, leerAjuste } from './datos/db';

export type Preferencia = 'sistema' | 'oscuro' | 'claro';
export type Colores = (typeof colores)['oscuro'];

const VARIABLES = {
  oscuro: vars(Object.fromEntries(Object.entries(colores.oscuro).map(([n, v]) => [`--${n}`, v]))),
  claro: vars(Object.fromEntries(Object.entries(colores.claro).map(([n, v]) => [`--${n}`, v]))),
};

const ESQUEMA = { sistema: 'unspecified', oscuro: 'dark', claro: 'light' } as const;

export function temaGuardado(): Preferencia {
  const valor = leerAjuste('tema');
  return valor === 'oscuro' || valor === 'claro' ? valor : 'sistema';
}

/** Cambia el tema de toda la app (y de los diálogos de Android) y lo recuerda. */
export function elegirTema(preferencia: Preferencia): void {
  guardarAjuste('tema', preferencia);
  Appearance.setColorScheme(ESQUEMA[preferencia]);
}

export function aplicarTemaGuardado(): void {
  Appearance.setColorScheme(ESQUEMA[temaGuardado()]);
}

/** El tema que se ve ahora: los valores para íconos y estilos, y las variables para NativeWind. */
export function useTema() {
  const nombre = useColorScheme() === 'light' ? 'claro' : 'oscuro';
  return { oscuro: nombre === 'oscuro', c: colores[nombre] as Colores, variables: VARIABLES[nombre] };
}
