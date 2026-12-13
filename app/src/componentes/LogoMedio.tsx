import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect, Text } from 'react-native-svg';

/**
 * Dibujos propios que recuerdan a cada app o banco por su color y sus letras. No son los logos oficiales: son marcas
 * registradas y LukIA no es de ninguno de ellos. La clave es lo que devuelve `origenDeMovimiento`.
 */
type Marca = { fondo: string; letras?: string; inicial?: string; dibujo?: ReactNode };
const TRAZO = { stroke: '#FFFFFF', strokeWidth: 4.5, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;
const MARCAS: Record<string, Marca> = {
  Yape: {
    fondo: '#6B2180',
    dibujo: (
      <>
        <Path d="M12 11 19.5 20.5 27 11M19.5 20.5V30" {...TRAZO} />
        <Circle cx={28} cy={28} r={3.2} fill="#2DD4BF" />
      </>
    ),
  },
  Plin: {
    fondo: '#007A94',
    dibujo: (
      <>
        <Path d="M14 30V11H20A5.75 5.75 0 0 1 20 22.5H14" {...TRAZO} />
        <Path d="M29.5 11 32 8.5M31 16.5H34.5" {...TRAZO} strokeWidth={2.8} stroke="#A5F3FC" />
      </>
    ),
  },
  BCP: { fondo: '#0B4A9E', letras: 'BCP', inicial: 'B' },
  Interbank: { fondo: '#007A3D', letras: 'IBK', inicial: 'I' },
  BBVA: { fondo: '#12326E', letras: 'BBVA', inicial: 'BB' },
  Scotiabank: { fondo: '#C8102E', letras: 'SBK', inicial: 'S' },
  BanBif: { fondo: '#0369A1', letras: 'BIF', inicial: 'BF' },
  'Banco de la Nación': { fondo: '#A31621', letras: 'BN', inicial: 'BN' },
};

export const tieneLogo = (origen: string) => origen in MARCAS;

/** `redondo`: el distintivo chico, donde solo entran una o dos letras. */
export function LogoMedio({ origen, tamano, redondo }: { origen: string; tamano: number; redondo?: boolean }) {
  const marca = MARCAS[origen];
  if (!marca) return null;
  const letras = (redondo ? marca.inicial : marca.letras) ?? '';
  // las letras van en el SVG para que la letra grande del celular no las saque del cuadro
  const letra = [0, 25, 20, 15, 12.5][letras.length];
  return (
    <Svg testID={`logo-${origen}`} width={tamano} height={tamano} viewBox="0 0 40 40">
      <Rect width={40} height={40} rx={redondo ? 20 : 12} fill={marca.fondo} />
      {marca.dibujo ?? (
        <Text x={20} y={20 + letra * 0.36} fontSize={letra} fontFamily="PlusJakartaSans_800ExtraBold" textAnchor="middle" fill="#FFFFFF">
          {letras}
        </Text>
      )}
    </Svg>
  );
}
