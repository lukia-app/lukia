import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect, Text } from 'react-native-svg';

/**
 * Dibujos propios que recuerdan a cada app o banco por su color y sus letras. No son los logos oficiales: son marcas
 * de sus dueños, Google Play pide permiso escrito para usarlas y LukIA no lo tiene (ver
 * docs/backend/play/logos-de-terceros.md). La clave es lo que devuelve `origenDeMovimiento`.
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
  // una moneda de sol sobre un billete
  Efectivo: {
    fondo: '#15803D',
    dibujo: (
      <>
        <Rect x={3} y={10} width={34} height={20} rx={3} fill="#BBF7D0" />
        <Circle cx={20} cy={20} r={12.5} fill="#FACC15" stroke="#FEF3C7" strokeWidth={1.5} />
        <Text x={20} y={25.2} fontSize={14.5} fontFamily="PlusJakartaSans_800ExtraBold" textAnchor="middle" fill="#5B3A06">
          S/
        </Text>
      </>
    ),
  },
  Tarjeta: {
    fondo: '#334155',
    dibujo: (
      <>
        <Rect x={6} y={10.5} width={28} height={19} rx={3.5} fill="#FFFFFF" />
        <Rect x={6} y={14.5} width={28} height={4.5} fill="#334155" />
        <Rect x={9.5} y={23} width={8} height={2.6} rx={1.3} fill="#94A3B8" />
      </>
    ),
  },
};

export const tieneLogo = (origen: string) => origen in MARCAS;

export function LogoMedio({ origen, tamano }: { origen: string; tamano: number }) {
  const marca = MARCAS[origen];
  if (!marca) return null;
  // en la esquina (20 px o menos) solo entran una o dos letras
  const letras = (tamano < 28 ? marca.inicial : marca.letras) ?? '';
  // las letras van en el SVG para que la letra grande del celular no las saque del cuadro
  const letra = [0, 25, 20, 15, 12.5][letras.length];
  return (
    <Svg testID={`logo-${origen}`} width={tamano} height={tamano} viewBox="0 0 40 40">
      <Rect width={40} height={40} rx={11} fill={marca.fondo} />
      {marca.dibujo ?? (
        <Text x={20} y={20 + letra * 0.36} fontSize={letra} fontFamily="PlusJakartaSans_800ExtraBold" textAnchor="middle" fill="#FFFFFF">
          {letras}
        </Text>
      )}
    </Svg>
  );
}
