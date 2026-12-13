import type { ReactNode } from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Text } from 'react-native-svg';
import * as T from './trazosLogos';

/**
 * El ícono de cada app, banco o medio de pago, como se ve en la pantalla del celular: es lo que la gente reconoce.
 * En vector pesa poco y se ve nítido en cualquier pantalla. La clave es lo que devuelve `origenDeMovimiento`.
 */
type Marca = { fondo?: [string, string]; borde?: string; dibujo: ReactNode };
const TRAZADO = 'translate(0 40) scale(0.005 -0.005)'; // los que salen del trazador, con el eje Y hacia arriba
const MARCAS: Record<string, Marca> = {
  Yape: {
    fondo: ['#8526A3', '#611080'],
    dibujo: (
      <G transform="translate(-13 -0.3) scale(0.15)">
        <Path d={T.YAPE_LETRAS} fill="#FFFFFF" />
        <Path d={T.YAPE_GLOBO} fill="#05CAB5" />
        <Path d={T.YAPE_SOL} fill="#721892" />
      </G>
    ),
  },
  Plin: {
    dibujo: (
      <G transform={TRAZADO}>
        <Path d={T.PLIN_GLOBO} fill="#22A5B8" />
        <Path d={T.PLIN_LETRAS} fill="#FFFFFF" />
        <Circle cx={4453} cy={5387} r={290} fill="#F263AF" />
      </G>
    ),
  },
  BCP: {
    fondo: ['#0257B5', '#002977'],
    dibujo: (
      <G transform="translate(2 15.5) scale(0.036)">
        <Path d={T.BCP_LETRAS} fill="#FFFFFF" />
        <Path d={T.BCP_COMILLAS} fill="#FF5A14" />
        <Path d={T.BCP_PUNTAS} fill="#FFFFFF" />
      </G>
    ),
  },
  Interbank: { fondo: ['#05BE50', '#05BE50'], dibujo: <Path transform={TRAZADO} d={T.INTERBANK} fill="#0038A6" fillRule="evenodd" /> },
  BBVA: { fondo: ['#001391', '#001391'], dibujo: <Path transform="translate(3.5 15) scale(0.055)" d={T.BBVA} fill="#FFFFFF" /> },
  Scotiabank: { fondo: ['#EC111A', '#EC111A'], dibujo: <Path transform={TRAZADO} d={T.SCOTIABANK} fill="#FFFFFF" /> },
  BanBif: {
    fondo: ['#1FA5FF', '#5A4FA0'],
    dibujo: <Path transform="translate(11 7) scale(0.218)" d={T.BANBIF} fill="#FFFFFF" />,
  },
  'Banco de la Nación': {
    fondo: ['#FFFFFF', '#FFFFFF'],
    borde: '#D4D4D8',
    dibujo: <Path transform="translate(3 37) scale(0.00425 -0.00425)" d={T.NACION} fill="#C41B1C" />,
  },
  // una moneda de sol sobre un billete
  Efectivo: {
    fondo: ['#22A35A', '#15803D'],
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
    fondo: ['#475569', '#1E293B'],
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
  return (
    <Svg testID={`logo-${origen}`} width={tamano} height={tamano} viewBox="0 0 40 40">
      {marca.fondo && (
        <>
          <Defs>
            <LinearGradient id="fondo" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={marca.fondo[0]} />
              <Stop offset="1" stopColor={marca.fondo[1]} />
            </LinearGradient>
          </Defs>
          <Rect width={40} height={40} rx={11} fill="url(#fondo)" />
          {marca.borde && <Rect x={0.5} y={0.5} width={39} height={39} rx={10.5} fill="none" stroke={marca.borde} />}
        </>
      )}
      {marca.dibujo}
    </Svg>
  );
}
