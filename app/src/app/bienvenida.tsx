import { useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, Share2, ShieldCheck, Smartphone, type LucideIcon } from 'lucide-react-native';
import LukiaNotificaciones from '../../modules/lukia-notificaciones';
import { Aviso, Boton, Pantalla, Tarjeta } from '../componentes/base';
import { Logo } from '../componentes/LogoLukia';
import { Texto } from '../componentes/Texto';
import { entrarConGoogle, SinGooglePlay } from '../sesion';
import { useTema } from '../tema';

const POLITICA = 'https://lukia-app.github.io/lukia/privacidad.html';

const PUNTOS: [LucideIcon, string][] = [
  LukiaNotificaciones
    ? [Bell, 'Anota sola tus pagos de Yape, Plin y tu banco.']
    : [Share2, 'Comparte la constancia de tu Yape, Plin o banco y la anoto.'],
  [ShieldCheck, 'Los nombres de personas no salen de tu celular.'],
  [Smartphone, 'Si cambias de celular, recuperas todo.'],
];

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
          Al continuar aceptas la{' '}
          <Texto
            tono="brillo"
            className="text-[13px] underline"
            accessibilityRole="link"
            onPress={() => Linking.openURL(POLITICA)}
          >
            política de privacidad
          </Texto>
          .
        </Texto>
      </View>
    </Pantalla>
  );
}
