import { Text, type TextProps } from 'react-native';

const TONOS = {
  texto: 'text-texto', suave: 'text-suave', brillo: 'text-brillo', entra: 'text-entra', sale: 'text-sale',
  aviso: 'text-aviso', 'sobre-principal': 'text-sobre-principal', google: 'text-[#14152B]',
};
const PESOS = { texto: 'font-texto', semi: 'font-semi', negrita: 'font-negrita', extra: 'font-extra' };

type Props = TextProps & { tono?: keyof typeof TONOS; peso?: keyof typeof PESOS; numeros?: boolean };

/** Texto con la letra de LukIA. El tamaño va en className (text-base, text-sm…); color y peso por props para que no choquen. */
export function Texto({ tono = 'texto', peso = 'texto', numeros, className, style, ...props }: Props) {
  return (
    <Text
      className={`${TONOS[tono]} ${PESOS[peso]} ${className ?? ''}`}
      style={[numeros && { fontVariant: ['tabular-nums'] }, style]}
      {...props}
    />
  );
}
