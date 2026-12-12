import { memo, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { ArrowLeft, ArrowUp, Mic, Square } from 'lucide-react-native';
import { Aviso, Boton, Chip } from '../componentes/base';
import { AvatarLukia, GraficoDeLukia, TarjetaPlan } from '../componentes/Lukia';
import { Texto } from '../componentes/Texto';
import {
  datosDeHoy, guardarChat, guardarPerfil, leerChat, leerPerfil, MAX_ENVIADOS, nuevoMensaje, respuestaDeLukia,
  type Accion, type Mensaje,
} from '../lukia';
import { api, ErrorServidor } from '../sesion';
import { useTema } from '../tema';

const SALUDO =
  '¡Hola! Soy Lukia, tu amiga para la plata. Te hago unas preguntitas para ayudarte mejor. ¿Cuánta plata tienes hoy, más o menos? Súmale lo de Yape, tus tarjetas y el efectivo.';
const SUGERENCIAS = ['¿En qué gasto más?', '¿Llego a fin de mes?', 'Ármame un plan de ahorro', 'Mi gasto día por día'];

function error(e: unknown): string {
  if (e instanceof ErrorServidor && e.status === 429) return 'Por hoy ya hablamos mucho. Mañana seguimos.';
  if (e instanceof ErrorServidor) return 'Lukia no pudo responder. Prueba otra vez en un ratito.';
  return 'No hay conexión. Revisa tu internet y prueba otra vez.';
}

const Burbuja = memo(function Burbuja({ m }: { m: Mensaje }) {
  if (m.rol === 'u') {
    return (
      <View className="max-w-[85%] self-end rounded-[20px] rounded-br-md bg-principal px-4 py-2.5">
        <Texto tono="sobre-principal" className="text-base leading-6">
          {m.texto}
        </Texto>
      </View>
    );
  }
  const ancho = m.grafico || m.plan ? 'flex-1' : 'shrink';
  return (
    <View className="flex-row items-end gap-2 pr-6">
      <AvatarLukia tamano={32} />
      <View className={`${ancho} gap-3 rounded-[20px] rounded-bl-md border border-borde bg-tarjeta px-4 py-3`}>
        <Texto className="text-base leading-6">{m.texto}</Texto>
        {m.grafico && <GraficoDeLukia grafico={m.grafico} />}
        {m.plan && <TarjetaPlan plan={m.plan} />}
      </View>
    </View>
  );
});

export default function Lukia() {
  const { c } = useTema();
  const inicio = useLocalSearchParams<{ inicio?: string }>().inicio === '1';
  const [mensajes, setMensajes] = useState<Mensaje[]>(() => {
    const guardados = leerChat();
    return guardados.length ? guardados : [nuevoMensaje('l', SALUDO)];
  });
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [escuchando, setEscuchando] = useState(false);
  const [conPerfil, setConPerfil] = useState(() => Object.keys(leerPerfil() ?? {}).length > 0);
  const lista = useRef<FlatList<Mensaje>>(null);
  const dictado = useRef(''); // lo último que entendió el micrófono

  useEffect(() => guardarChat(mensajes), [mensajes]);

  async function enviar(escrito: string) {
    const t = escrito.trim();
    if (!t || pensando) return;
    const conversacion = [...mensajes, nuevoMensaje('u', t)];
    setMensajes(conversacion);
    setTexto('');
    setAviso(null);
    setPensando(true);
    try {
      const r = await api<{ texto: string; acciones: Accion[] }>(
        'POST',
        '/ia/chat',
        {
          mensajes: conversacion.slice(-MAX_ENVIADOS).map(({ rol, texto }) => ({ rol, texto })),
          contexto: datosDeHoy().contexto,
        },
        30_000,
      );
      // fuera del setState: guarda perfil y planes una sola vez, antes de leer el perfil
      const respuesta = respuestaDeLukia(r.texto, r.acciones);
      setMensajes((antes) => [...antes, respuesta]);
      setConPerfil(Object.keys(leerPerfil() ?? {}).length > 0);
    } catch (e) {
      setAviso(error(e));
    } finally {
      setPensando(false);
    }
  }

  useSpeechRecognitionEvent('start', () => setEscuchando(true));
  useSpeechRecognitionEvent('result', (e) => {
    dictado.current = e.results[0]?.transcript ?? '';
    setTexto(dictado.current);
  });
  useSpeechRecognitionEvent('end', () => {
    setEscuchando(false);
    // al terminar de hablar se manda solo, como en una conversación
    if (dictado.current) enviar(dictado.current);
    dictado.current = '';
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    setAviso('No pude escucharte. Prueba otra vez o escríbeme.');
  });

  async function hablar() {
    if (escuchando) return ExpoSpeechRecognitionModule.stop();
    setAviso(null);
    const permiso = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permiso.granted) return setAviso('Para hablarme, dale permiso al micrófono en los ajustes del celular.');
    dictado.current = '';
    ExpoSpeechRecognitionModule.start({ lang: 'es-PE', interimResults: true });
  }

  function irAlInicio() {
    if (!leerPerfil()) guardarPerfil({}); // saltó la primera conversación: no se le vuelve a abrir sola
    router.replace('/(tabs)');
  }

  const listo = !texto.trim() || pensando;
  return (
    <SafeAreaView className="flex-1 bg-fondo" edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <View className="flex-row items-center gap-3 border-b border-borde px-3 py-2">
          {!inicio && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver"
              onPress={() => router.back()}
              className="h-12 w-12 items-center justify-center"
            >
              <ArrowLeft size={24} color={c.texto} />
            </Pressable>
          )}
          <View className={inicio ? 'pl-2' : ''}>
            <AvatarLukia />
          </View>
          <View className="flex-1">
            <Texto peso="negrita" className="text-lg" accessibilityRole="header">
              Lukia
            </Texto>
            <Texto tono={pensando || escuchando ? 'brillo' : 'suave'} className="text-[13px]">
              {escuchando ? 'Te escucho…' : pensando ? 'Escribiendo…' : 'Tu amiga para la plata'}
            </Texto>
          </View>
          {inicio && (
            <Pressable accessibilityRole="button" onPress={irAlInicio} className="min-h-12 justify-center px-3">
              <Texto tono="brillo" peso="semi" className="text-[15px]">
                Saltar
              </Texto>
            </Pressable>
          )}
        </View>

        <FlatList
          ref={lista}
          data={mensajes}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <Burbuja m={item} />}
          contentContainerClassName="gap-3 px-4 py-4"
          onContentSizeChange={() => lista.current?.scrollToEnd({ animated: true })}
          ListFooterComponent={
            pensando ? (
              <View className="flex-row items-center gap-2" accessibilityLiveRegion="polite">
                <AvatarLukia tamano={32} />
                <View className="flex-row items-center gap-2 rounded-[20px] rounded-bl-md border border-borde bg-tarjeta px-4 py-3">
                  <ActivityIndicator size="small" color={c.brillo} />
                  <Texto tono="suave" className="text-sm">
                    Lukia está pensando…
                  </Texto>
                </View>
              </View>
            ) : undefined
          }
        />

        <View className="gap-3 px-4 pb-3 pt-2">
          {aviso && <Aviso texto={aviso} />}
          {inicio && conPerfil && <Boton texto="Listo, ir al inicio" onPress={irAlInicio} />}
          {!inicio && !pensando && mensajes.length <= 2 && (
            <View className="flex-row flex-wrap gap-2">
              {SUGERENCIAS.map((s) => (
                <Chip key={s} texto={s} onPress={() => enviar(s)} />
              ))}
            </View>
          )}
          <View className="flex-row items-end gap-2">
            <TextInput
              accessibilityLabel="Escríbele a Lukia"
              value={texto}
              onChangeText={setTexto}
              placeholder={escuchando ? 'Te escucho…' : 'Escríbele a Lukia'}
              placeholderTextColor={c.suave}
              multiline
              maxLength={600}
              className="max-h-32 min-h-12 flex-1 rounded-3xl border border-borde bg-tarjeta px-4 py-3 font-texto text-base text-texto"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={escuchando ? 'Dejar de escuchar' : 'Hablarle a Lukia'}
              accessibilityState={{ selected: escuchando }}
              onPress={hablar}
              disabled={pensando}
              className={`h-12 w-12 items-center justify-center rounded-full ${escuchando ? 'bg-sale' : 'bg-alta'}`}
              style={({ pressed }) => [
                escuchando && { boxShadow: `0 0 0 6px ${c.glow}` },
                pressed && { transform: [{ scale: 0.95 }] },
                pensando && { opacity: 0.5 },
              ]}
            >
              {escuchando ? <Square size={18} color="#FFFFFF" fill="#FFFFFF" /> : <Mic size={22} color={c.brillo} />}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar"
              accessibilityState={{ disabled: listo }}
              onPress={() => enviar(texto)}
              disabled={listo}
              className="h-12 w-12 items-center justify-center rounded-full bg-principal"
              style={({ pressed }) => [listo && { opacity: 0.4 }, pressed && { transform: [{ scale: 0.95 }] }]}
            >
              <ArrowUp size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
