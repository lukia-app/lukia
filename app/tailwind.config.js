const { colores } = require('./src/colores');

// Cada color apunta a una variable que el layout raíz llena según el tema (ver src/tema.tsx).
const variables = Object.fromEntries(Object.keys(colores.oscuro).map((n) => [n, `var(--${n})`]));

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: variables,
      fontFamily: {
        texto: ['PlusJakartaSans_400Regular'],
        semi: ['PlusJakartaSans_600SemiBold'],
        negrita: ['PlusJakartaSans_700Bold'],
        extra: ['PlusJakartaSans_800ExtraBold'],
      },
    },
  },
  plugins: [],
};
