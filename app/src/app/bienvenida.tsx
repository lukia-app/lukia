import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { Bell, Share2, ShieldCheck, Smartphone, type LucideIcon } from 'lucide-react-native';
import LukiaNotificaciones from '../../modules/lukia-notificaciones';
import { Aviso, Boton, Pantalla, Tarjeta } from '../componentes/base';
import { Texto } from '../componentes/Texto';
import { entrarConGoogle, SinGooglePlay } from '../sesion';
import { useTema } from '../tema';

const PUNTOS: [LucideIcon, string][] = [
  LukiaNotificaciones
    ? [Bell, 'Anota sola tus pagos de Yape, Plin y tu banco.']
    : [Share2, 'Comparte la constancia de tu Yape, Plin o banco y la anoto.'],
  [ShieldCheck, 'Los nombres de personas no salen de tu celular.'],
  [Smartphone, 'Si cambias de celular, recuperas todo.'],
];

function Logo() {
  return (
    <Svg width={132} height={132} viewBox="0 0 100 100" accessibilityLabel="Logo de LukIA">
      <G stroke="#A78BFA" strokeWidth={2.5} fill="none" strokeLinecap="round">
        <Path d="M34 27 34 72 70.7 72 45.5 60.5 34 27M45.5 60.5 34 72" />
      </G>
      <G fill="#EDE9FE" stroke="#8B5CF6" strokeWidth={2.5}>
        <Circle cx={45.5} cy={60.5} r={4.5} />
        <Circle cx={34} cy={72} r={4.5} />
        <Circle cx={70.7} cy={72} r={4.5} />
      </G>
      <Path d="M34 15 36.5 24.5 46 27 36.5 29.5 34 39 31.5 29.5 22 27 31.5 24.5z" fill="#8B5CF6" />
    </Svg>
  );
}

export default function Bienvenida() {
  const { c } = useTema();
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function entrar() {
    setEntrando(true);
    setError(null);
    try {
      if (await entrarConGoogle()) router.replace('/activar');
    } catch (e) {
      console.warn(e);
      setError(
        e instanceof SinGooglePlay
          ? 'Para entrar, tu celular necesita los Servicios de Google Play. Instálalos o actualízalos y prueba otra vez.'
          : 'No pudimos entrar. Revisa tu internet y prueba otra vez.',
      );
    } finally {
      setEntrando(false);
    }
  }

  return (
    <Pantalla>
      <View className="items-center gap-3 pt-8">
        <View
          className="h-[168px] w-[168px] items-center justify-center rounded-full"
          style={{ experimental_backgroundImage: `radial-gradient(circle, ${c.glow} 0%, transparent 70%)` }}
        >
          <Logo />
        </View>
        <Texto peso="extra" className="text-[40px] tracking-tighter" accessibilityRole="header">
          LukIA
        </Texto>
        <Texto tono="suave" className="text-center text-lg">
          {'Lleva la cuenta de tu plata\n' + (LukiaNotificaciones ? 'sin anotar nada.' : 'casi sin anotar nada.')}
        </Texto>
      </View>
      <View className="mt-3 gap-3">
        {PUNTOS.map(([Icono, texto]) => (
          <Tarjeta key={texto} className="flex-row items-center gap-3.5 px-4 py-3.5">
            <Icono size={24} color={c.brillo} />
            <Texto className="flex-1 text-[15px]">{texto}</Texto>
          </Tarjeta>
        ))}
      </View>
      <View className="mt-auto gap-3.5 pt-4">
        {error && <Aviso texto={error} />}
        <Boton
          variante="google"
          texto={entrando ? 'Entrando…' : 'Continuar con Google'}
          onPress={entrar}
          desactivado={entrando}
          icono={
            <View className="h-6 w-6 items-center justify-center rounded-full border-2 border-[#4285F4]">
              <Texto peso="extra" className="text-[13px]" style={{ color: '#4285F4' }}>
                G
              </Texto>
            </View>
          }
        />
        <Texto tono="suave" className="text-center text-[13px]">
          Al continuar aceptas la política de privacidad.
        </Texto>
      </View>
    </Pantalla>
  );
}
