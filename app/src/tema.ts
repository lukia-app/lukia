import { Appearance, useColorScheme } from 'react-native';
import { vars } from 'nativewind';
import { colores, torta } from './colores';
import Storage from 'expo-sqlite/kv-store';

export type Preferencia = 'sistema' | 'oscuro' | 'claro';
export type Colores = (typeof colores)['oscuro'];

// vars() agrega el "--" a cada nombre.
const VARIABLES = { oscuro: vars(colores.oscuro), claro: vars(colores.claro) };

const ESQUEMA = { sistema: 'unspecified', oscuro: 'dark', claro: 'light' } as const;

export function temaGuardado(): Preferencia {
  const valor = Storage.getItemSync('tema');
  // claro por defecto (decisión del usuario, 11/12); "Sistema" queda solo si se elige en Ajustes
  return valor === 'oscuro' || valor === 'sistema' ? valor : 'claro';
}

/** Cambia el tema de toda la app (y de los diálogos de Android) y lo recuerda. */
export function elegirTema(preferencia: Preferencia): void {
  Storage.setItemSync('tema', preferencia);
  Appearance.setColorScheme(ESQUEMA[preferencia]);
}

export function aplicarTemaGuardado(): void {
  Appearance.setColorScheme(ESQUEMA[temaGuardado()]);
}

/** El tema que se ve ahora: los valores para íconos y estilos, las variables para NativeWind y los colores de la torta. */
export function useTema() {
  const nombre = useColorScheme() === 'light' ? 'claro' : 'oscuro';
  return { oscuro: nombre === 'oscuro', c: colores[nombre] as Colores, variables: VARIABLES[nombre], torta: torta[nombre] };
}
