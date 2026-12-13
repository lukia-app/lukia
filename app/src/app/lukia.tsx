import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, KeyboardAvoidingView, Pressable, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { ArrowLeft, ArrowUp, AudioLines, Check, ChevronDown, Lock, Menu, Mic, Paperclip, Square, X } from 'lucide-react-native';
import { Aviso, Boton, Chip } from '../componentes/base';
import { Esperando } from '../componentes/Esperando';
import { CajonChats } from '../componentes/CajonChats';
import { HojaInferior } from '../componentes/HojaInferior';
import { TarjetaBalance } from '../componentes/TarjetaBalance';
import { AvatarLukia, BurbujaLukia, GraficoDeLukia, TarjetaPlan } from '../componentes/Lukia';
import { Texto } from '../componentes/Texto';
import {
  borrarChat, cambiarDeChat, contextoDeHoy, faltaContar, guardarChat, guardarModelo, leerChat, leerChats, leerModelo, leerPerfil, leerPlanes, llenadoDelChat, marcarConocida,
  nuevoMensaje, paraEnviar, pasosDeEspera, respuestaDeLukia,
  type Accion, type Chat, type Mensaje, type Modelo,
} from '../lukia';
import { leerSaldo } from '../datos/db';
import { api, ErrorServidor } from '../sesion';
import { useTema } from '../tema';

const SALUDO =
  '¡Hola! Soy Lukia, tu amiga para la plata. Te hago unas preguntitas para ayudarte mejor. ¿Cuánta plata tienes hoy, más o menos? Súmale lo de Yape, tus tarjetas y el efectivo.';
const OTRO_CHAT = '¡Hola de nuevo! ¿En qué te ayudo?';
const MAX_MENSAJE = 600; // tope del servidor; el dictado no pasa por el maxLength de la caja
const SUGERENCIAS = ['¿En qué gasto más?', '¿Llego a fin de mes?', 'Ármame un plan de ahorro', 'Dame mi balance del mes'];
const MAX_ARCHIVO = 7_000_000; // bytes: en base64 crece un tercio y el servidor acepta 10 MB
type Archivo = { nombre: string; datos: string; tipo: 'pdf' | 'imagen' };
const MODELOS = [
  { id: 'gratis', nombre: 'Gratis', detalle: 'GLM 4.7 Flash. Sin costo, para todos.' },
  { id: 'deepseek', nombre: 'DeepSeek Flash', detalle: 'Lo paga el equipo de LukIA. Se abre con un código de acceso.' },
] as const;

// Voces de hombre de Google en español (Android): latinas primero. Decisión del usuario (12/12): voz del celular.
const VOCES_DE_HOMBRE = ['es-us-x-esd', 'es-us-x-esc', 'es-es-x-eed', 'es-es-x-eef'];

/** Una voz de hombre en español si el celular tiene una; si no, la de siempre. */
async function vozDeLukia(): Promise<string | null> {
  const voces = await Speech.getAvailableVoicesAsync().catch(() => []);
  const enEspanol = voces.filter((v) => v.language.toLowerCase().startsWith('es'));
  const conocida = VOCES_DE_HOMBRE.map((pre) => enEspanol.find((v) => v.identifier.toLowerCase().startsWith(pre))).find(
    Boolean,
  );
  return (conocida ?? enEspanol.find((v) => /(^|[^e])male/i.test(`${v.name} ${v.identifier}`)))?.identifier ?? null;
}

/** Lo que se lee en cada momento de la voz: arriba, en el panel de conversación y en el botón grande. */
const VOZ = {
  escuchando: { arriba: 'Te escucho…', panel: 'Te escucho…', boton: 'Listo, ya hablé' },
  pensando: { arriba: 'Escribiendo…', panel: 'Lukia está pensando…', boton: 'Lukia está pensando' },
  hablando: { arriba: 'Hablando…', panel: 'Lukia te está hablando. Toca para interrumpir.', boton: 'Interrumpir a Lukia' },
  quieto: { arriba: 'Tu amiga para la plata', panel: 'Toca el micrófono para hablarme', boton: 'Hablarle a Lukia' },
};

function error(e: unknown): string {
  if (e instanceof ErrorServidor && e.status === 429) return 'Por hoy ya hablamos mucho. Mañana seguimos.';
  if (e instanceof ErrorServidor) return 'Lukia no pudo responder. Prueba otra vez en un ratito.';
  // fetch sin red lanza TypeError; el tiempo límite, TimeoutError o AbortError (no siempre es un Error)
  const nombre = (e as { name?: string } | null)?.name;
  if (e instanceof TypeError || nombre === 'TimeoutError' || nombre === 'AbortError')
    return 'No hay conexión. Revisa tu internet y prueba otra vez.';
  console.error('lukia:', e);
  return 'Algo falló de mi lado. Prueba otra vez.';
}

/** Lo que responde `/ia/desbloquear` (server/src/candado.rs) cuando el código no abre. */
function errorDeCodigo(e: unknown): string {
  if (e instanceof ErrorServidor && e.status === 403) return 'Ese código no es. Revísalo y prueba otra vez.';
  if (e instanceof ErrorServidor && e.status === 429) return 'Probaste muchas veces hoy. Prueba otra vez mañana.';
  if (e instanceof ErrorServidor && e.status === 503) return 'DeepSeek no está disponible ahora. Sigue con el gratis.';
  return error(e);
}

const Burbuja = memo(function Burbuja({ m }: { m: Mensaje }) {
  if (m.rol === 'u') {
    return (
      <View className="max-w-[85%] gap-1 self-end rounded-[20px] rounded-br-md bg-principal px-4 py-2.5">
        {m.archivo && (
          <Texto tono="sobre-principal" peso="semi" className="text-[13px]" numberOfLines={1}>
            📎 {m.archivo.nombre}
          </Texto>
        )}
        <Texto tono="sobre-principal" className="text-base leading-6">
          {m.texto}
        </Texto>
      </View>
    );
  }
  return (
    <BurbujaLukia ancho={!!(m.grafico || m.plan || m.balance)}>
      <Texto className="text-base leading-6">{m.texto}</Texto>
      {m.grafico && <GraficoDeLukia grafico={m.grafico} />}
      {m.plan && <TarjetaPlan plan={m.plan} />}
      {m.balance && <TarjetaBalance mes={m.balance} />}
    </BurbujaLukia>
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
  const [subiendo, setSubiendo] = useState(false);
  const [conClave, setConClave] = useState<Archivo | null>(null); // un PDF que pide clave
  const [clave, setClave] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const [escuchando, setEscuchando] = useState(false);
  // modo conversación: Lukia responde en voz alta y vuelve a escuchar sola
  const [conversando, setConversando] = useState(false);
  const [hablando, setHablando] = useState(false);
  const enConversacion = useRef(false);
  const voz = useRef<string | null | undefined>(undefined); // null: no hay voz de hombre
  const lista = useRef<FlatList<Mensaje>>(null);
  const dictado = useRef(''); // lo último que entendió el micrófono
  // los eventos del micrófono llegan a todas las pantallas abiertas: aquí solo los que empezó el chat
  const mio = useRef(false);
  const [cajon, setCajon] = useState(false);
  const [chats, setChats] = useState<Chat[]>([]);
  const [modelo, setModelo] = useState<Modelo>(leerModelo);
  const [hojaModelo, setHojaModelo] = useState(false);
  const [pidiendoCodigo, setPidiendoCodigo] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [abriendo, setAbriendo] = useState(false);
  const [avisoCodigo, setAvisoCodigo] = useState<string | null>(null);

  function cambiarModelo(m: Modelo) {
    guardarModelo(m);
    setModelo(m);
  }

  function cerrarHojaModelo() {
    setHojaModelo(false);
    setPidiendoCodigo(false);
    setCodigo('');
    setAvisoCodigo(null);
  }

  /** DeepSeek con el candado cerrado pide el código; si no, cambia de modelo. */
  function elegirModelo(m: 'gratis' | 'deepseek') {
    if (m === 'deepseek' && modelo === null) return setPidiendoCodigo(true);
    if (modelo !== null) cambiarModelo(m);
    cerrarHojaModelo();
  }

  /** El servidor revisa el código y pone el tope de intentos; aquí solo se guarda que ya abrió. */
  async function abrirCandado() {
    const c = codigo.trim();
    if (!c || abriendo) return;
    setAbriendo(true);
    setAvisoCodigo(null);
    try {
      await api('POST', '/ia/desbloquear', { codigo: c });
      cambiarModelo('deepseek');
      cerrarHojaModelo();
    } catch (e) {
      setAvisoCodigo(errorDeCodigo(e));
    } finally {
      setAbriendo(false);
    }
  }

  function abrirCajon() {
    setChats(leerChats());
    setCajon(true);
  }

  /** Abre un chat anterior, o uno nuevo si es null; el abierto queda guardado. */
  function abrirChat(siguiente: Chat | null) {
    const m = cambiarDeChat(siguiente);
    setMensajes(m.length ? m : [nuevoMensaje('l', OTRO_CHAT)]);
    setAviso(null);
    setCajon(false);
  }

  /** Borra un chat (null: el abierto) y los planes que salieron de él. */
  function borrar(id: string | null) {
    borrarChat(id);
    if (id === null) {
      setMensajes([nuevoMensaje('l', OTRO_CHAT)]);
      setAviso(null);
    }
    setChats(leerChats());
  }

  /** Manda el mensaje y devuelve lo que respondió Lukia (null si falló). */
  async function enviar(escrito: string, archivo?: Mensaje['archivo']): Promise<string | null> {
    const t = escrito.trim().slice(0, MAX_MENSAJE);
    if (!t || pensando) return null;
    const conversacion = [...mensajes, { ...nuevoMensaje('u', t), ...(archivo && { archivo }) }];
    let final = conversacion;
    setMensajes(conversacion);
    setTexto('');
    setAviso(null);
    setPensando(true);
    try {
      const r = await api<{ texto: string; acciones: Accion[] }>(
        'POST',
        '/ia/chat',
        // version 3: entiende plan mensual, balance, el gráfico mes a mes y olvidar (server/src/chat.rs)
        { ...paraEnviar(conversacion), contexto: contextoDeHoy(inicio), version: 3, ...(modelo === 'deepseek' && { modelo }) },
        35_000,
      );
      // fuera del setState: guarda perfil y planes una sola vez
      final = [...conversacion, respuestaDeLukia(r.texto, r.acciones)];
      setMensajes(final);
      return r.texto;
    } catch (e) {
      // el equipo cambió el código en el servidor: se vuelve a cerrar
      if (modelo === 'deepseek' && e instanceof ErrorServidor && e.status === 403) {
        cambiarModelo(null);
        setAviso('El código de DeepSeek cambió. Pide el nuevo o sigue con el gratis.');
      } else setAviso(error(e));
      return null;
    } finally {
      setPensando(false);
      guardarChat(final); // una vez por vuelta; si falló, queda al menos lo que escribió
    }
  }

  async function elegirArchivo() {
    setAviso(null);
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
      if (r.canceled) return;
      const a = r.assets[0];
      if ((a.size ?? 0) > MAX_ARCHIVO) return setAviso('Ese archivo pesa mucho. Prueba con uno más liviano o con una captura.');
      const pdf = a.mimeType === 'application/pdf' || a.name.toLowerCase().endsWith('.pdf');
      await subirArchivo({ nombre: a.name, datos: await new File(a.uri).base64(), tipo: pdf ? 'pdf' : 'imagen' });
    } catch (e) {
      setAviso(error(e));
    }
  }

  /** El servidor saca el texto del archivo (lee el PDF o mira la imagen) y Lukia lo comenta. */
  async function subirArchivo(a: Archivo, conLaClave?: string) {
    setSubiendo(true);
    try {
      const { texto } = await api<{ texto: string }>(
        'POST', '/ia/archivo', { tipo: a.tipo, datos: a.datos, ...(conLaClave && { clave: conLaClave }) }, 60_000,
      );
      setConClave(null);
      setClave('');
      setSubiendo(false); // ahora espera la respuesta de Lukia
      await enviar(`Te mando mi archivo ${a.nombre}. Revísalo y cuéntame qué ves.`, { nombre: a.nombre, texto });
    } catch (e) {
      const motivo = e instanceof ErrorServidor && e.status === 422 ? e.motivo : undefined;
      if (motivo === 'clave') {
        setConClave(a);
        if (conLaClave) setAviso('Esa clave no abre el PDF. Revísala y prueba otra vez.');
      } else if (motivo === 'ilegible') {
        setAviso('No pude leer ese archivo. Prueba con una foto más clara o con el PDF que te manda el banco.');
      } else setAviso(error(e));
    } finally {
      setSubiendo(false);
    }
  }

  function decir(t: string) {
    setHablando(true);
    const fin = () => setHablando(false);
    Speech.speak(t, {
      language: 'es-US', // acento latino; los celulares no suelen tener voz es-PE
      voice: voz.current ?? undefined,
      onDone: () => {
        fin();
        if (enConversacion.current) escuchar();
      },
      onStopped: fin,
      onError: fin,
    });
  }

  async function conversar() {
    enConversacion.current = true;
    setConversando(true);
    voz.current ??= await vozDeLukia();
    escuchar();
  }

  function terminarConversacion() {
    enConversacion.current = false;
    setConversando(false);
    dictado.current = '';
    Speech.stop();
    ExpoSpeechRecognitionModule.abort();
  }

  // al salir de la pantalla se corta todo: que Lukia no hable ni escuche desde otra
  useEffect(() => terminarConversacion, []);

  /** El micrófono: interrumpe a Lukia, manda lo dicho o empieza a escuchar. */
  function tocarMicrofono() {
    if (escuchando) return ExpoSpeechRecognitionModule.stop();
    if (hablando) Speech.stop();
    escuchar();
  }

  async function escuchar() {
    setAviso(null);
    try {
      const permiso = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permiso.granted) return setAviso('Para hablarme, dale permiso al micrófono en los ajustes del celular.');
      dictado.current = '';
      mio.current = true;
      ExpoSpeechRecognitionModule.start({ lang: 'es-PE', interimResults: true });
    } catch (e) {
      mio.current = false;
      console.warn('lukia: micrófono', e);
      setAviso('No pude usar el micrófono. Escríbeme mejor.');
    }
  }

  useSpeechRecognitionEvent('start', () => mio.current && setEscuchando(true));
  useSpeechRecognitionEvent('result', (e) => {
    if (!mio.current) return;
    dictado.current = e.results[0]?.transcript ?? '';
    setTexto(dictado.current);
  });
  useSpeechRecognitionEvent('end', () => {
    if (!mio.current) return;
    mio.current = false;
    setEscuchando(false);
    // al terminar de hablar se manda solo; en modo conversación, Lukia responde en voz alta
    if (dictado.current)
      enviar(dictado.current).then((r) => {
        if (r && enConversacion.current) decir(r);
      });
    dictado.current = '';
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!mio.current || e.error === 'no-speech' || e.error === 'aborted') return;
    setAviso('No pude escucharte. Prueba otra vez o escríbeme.');
  });

  function irAlInicio() {
    marcarConocida(); // terminó o saltó la primera conversación: no se abre sola otra vez
    router.replace('/(tabs)');
  }

  // en la primera conversación, el botón atrás es "Saltar": si no, salía de LukIA y la conversación volvía a abrirse sola
  useEffect(() => {
    if (!inicio) return;
    const s = BackHandler.addEventListener('hardwareBackPress', () => (irAlInicio(), true));
    return () => s.remove();
  }, [inicio]);

  // la primera conversación termina cuando Lukia ya tiene todo (y arma el plan);
  // perfil, saldo y planes solo cambian con una respuesta, que también cambia `mensajes`
  const terminada = useMemo(
    () =>
      inicio &&
      (mensajes.some((m) => m.plan) || faltaContar(leerPerfil(), leerSaldo() !== null, leerPlanes().length > 0).length === 0),
    [inicio, mensajes],
  );
  const ocupada = pensando || subiendo;
  const listo = !texto.trim() || ocupada;
  const ultimo = mensajes.at(-1);
  const estado = escuchando ? 'escuchando' : pensando ? 'pensando' : hablando ? 'hablando' : 'quieto';
  const textos = VOZ[estado];
  const llenado = llenadoDelChat(mensajes);
  return (
    <SafeAreaView className="flex-1 bg-fondo" edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <View className="flex-row items-center gap-3 border-b border-borde px-3 py-3">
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
          {!inicio && !conversando && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chats: historial y nuevo chat"
              accessibilityState={{ disabled: ocupada || escuchando }}
              onPress={abrirCajon}
              // con una respuesta en camino (o un dictado que la va a pedir), cambiar de chat la guardaría en el otro
              disabled={ocupada || escuchando}
              className="-ml-2 h-12 w-12 items-center justify-center"
              style={(ocupada || escuchando) && { opacity: 0.5 }}
            >
              <Menu size={24} color={c.texto} />
            </Pressable>
          )}
          <View className={inicio ? 'pl-2' : ''}>
            <AvatarLukia />
          </View>
          <View className="flex-1 gap-0.5">
            <Texto peso="negrita" className="text-lg leading-6" accessibilityRole="header">
              Lukia
            </Texto>
            <Texto tono={estado === 'quieto' ? 'suave' : 'brillo'} className="text-[13px] leading-[18px]">
              {textos.arriba}
            </Texto>
          </View>
          {!inicio && !conversando && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Modelo: ${modelo === 'deepseek' ? 'DeepSeek' : 'gratis'}. Cambiar`}
              accessibilityState={{ disabled: ocupada }}
              onPress={() => setHojaModelo(true)}
              disabled={ocupada}
              className="min-h-12 flex-row items-center gap-1 rounded-full bg-alta px-3"
              style={ocupada && { opacity: 0.5 }}
            >
              <Texto peso="semi" className="text-[13px]">
                {modelo === 'deepseek' ? 'DeepSeek' : 'Gratis'}
              </Texto>
              <ChevronDown size={16} color={c.suave} />
            </Pressable>
          )}
          {!conversando && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Conversar con Lukia en voz alta"
              accessibilityState={{ disabled: pensando }}
              onPress={conversar}
              disabled={pensando}
              className="h-12 w-12 items-center justify-center rounded-full bg-alta"
              style={pensando && { opacity: 0.5 }}
            >
              <AudioLines size={22} color={c.brillo} />
            </Pressable>
          )}
          {inicio && (
            <Pressable accessibilityRole="button" onPress={irAlInicio} className="min-h-12 justify-center px-3">
              <Texto tono="brillo" peso="semi" className="text-[15px]">
                Saltar
              </Texto>
            </Pressable>
          )}
        </View>

        {!inicio && (
          // Lukia solo ve los últimos mensajes: cuando se llena, conviene un chat nuevo
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Memoria de Lukia en este chat"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(llenado * 100) }}
            className="flex-row items-center gap-3 border-b border-borde px-4 py-2"
          >
            <Texto tono="suave" className="text-xs">
              Memoria del chat
            </Texto>
            <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-alta">
              <View
                className={`h-1.5 rounded-full ${llenado >= 0.75 ? 'bg-aviso' : 'bg-principal'}`}
                style={{ width: `${llenado * 100}%` }}
              />
            </View>
            <Texto tono={llenado >= 0.75 ? 'aviso' : 'suave'} peso="semi" numeros className="text-xs">
              {Math.round(llenado * 100)}%
            </Texto>
          </View>
        )}
        {!inicio && llenado >= 1 && (
          <Pressable
            accessibilityRole="button"
            onPress={() => abrirChat(null)}
            disabled={ocupada}
            className="flex-row items-center gap-3 border-b border-borde px-4 py-2"
          >
            <Texto tono="suave" className="flex-1 text-[13px] leading-5">
              Este chat ya es largo y Lukia no ve el inicio. Para un tema nuevo, abre otro chat.
            </Texto>
            <Texto tono="brillo" peso="semi" className="text-[13px]">
              Nuevo chat
            </Texto>
          </Pressable>
        )}

        <FlatList
          ref={lista}
          data={mensajes}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <Burbuja m={item} />}
          contentContainerClassName="gap-3 px-4 py-4"
          onContentSizeChange={() => lista.current?.scrollToEnd({ animated: true })}
          ListFooterComponent={
            ocupada ? (
              <BurbujaLukia>
                {/* key: con cada pedido los pasos empiezan de nuevo */}
                <Esperando
                  key={subiendo ? 'archivo' : ultimo?.id}
                  pasos={pasosDeEspera(ultimo?.texto ?? '', subiendo || !!ultimo?.archivo)}
                />
              </BurbujaLukia>
            ) : undefined
          }
        />

        <View className="gap-3 px-4 pb-3 pt-2">
          {aviso && <Aviso texto={aviso} />}
          {terminada && <Boton texto="Ir a la app" onPress={irAlInicio} />}
          {conClave && (
            <View className="gap-2 rounded-2xl border border-borde bg-tarjeta p-3">
              <Texto className="text-[15px]">
                {conClave.nombre} tiene clave. Los bancos suelen usar tu DNI. ¿Cuál es?
              </Texto>
              <View className="flex-row gap-2">
                <TextInput
                  accessibilityLabel="Clave del PDF"
                  value={clave}
                  onChangeText={setClave}
                  secureTextEntry
                  placeholder="Clave"
                  placeholderTextColor={c.suave}
                  className="min-h-12 flex-1 rounded-xl border border-borde bg-fondo px-3 font-texto text-base text-texto"
                />
                <Boton texto="Abrir" onPress={() => clave.trim() && !subiendo && subirArchivo(conClave, clave.trim())} />
              </View>
            </View>
          )}
          {!inicio && !conversando && !ocupada && mensajes.length <= 2 && (
            <View className="flex-row flex-wrap gap-2">
              {SUGERENCIAS.map((s) => (
                <Chip key={s} texto={s} onPress={() => enviar(s)} />
              ))}
            </View>
          )}
          {conversando ? (
            <View className="items-center gap-3 rounded-3xl border border-borde bg-tarjeta px-4 pb-4 pt-3">
              <Texto
                tono={estado === 'escuchando' || estado === 'hablando' ? 'brillo' : 'suave'}
                peso="semi"
                className="text-center text-[15px]"
                accessibilityLiveRegion="polite"
              >
                {textos.panel}
              </Texto>
              {escuchando && !!texto && (
                <Texto tono="suave" className="text-center text-sm" numberOfLines={2}>
                  {texto}
                </Texto>
              )}
              <View className="w-full flex-row items-center justify-between px-6">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Terminar la conversación por voz"
                  onPress={terminarConversacion}
                  className="h-12 w-12 items-center justify-center rounded-full bg-alta"
                >
                  <X size={22} color={c.texto} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={textos.boton}
                  onPress={tocarMicrofono}
                  disabled={pensando}
                  className={`h-20 w-20 items-center justify-center rounded-full ${escuchando ? 'bg-sale' : 'bg-principal'}`}
                  style={[{ boxShadow: `0 0 0 ${escuchando || hablando ? 10 : 0}px ${c.glow}` }, pensando && { opacity: 0.5 }]}
                >
                  {pensando ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : escuchando ? (
                    <Square size={26} color="#FFFFFF" fill="#FFFFFF" />
                  ) : hablando ? (
                    <AudioLines size={32} color="#FFFFFF" />
                  ) : (
                    <Mic size={32} color="#FFFFFF" />
                  )}
                </Pressable>
                <View className="h-12 w-12" />
              </View>
            </View>
          ) : (
          <View className="flex-row items-end gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mandarle un archivo a Lukia (PDF o foto)"
              accessibilityState={{ disabled: ocupada }}
              onPress={elegirArchivo}
              disabled={ocupada}
              className="h-12 w-10 items-center justify-center"
              style={ocupada && { opacity: 0.4 }}
            >
              <Paperclip size={22} color={c.suave} />
            </Pressable>
            <TextInput
              accessibilityLabel="Escríbele a Lukia"
              value={texto}
              onChangeText={setTexto}
              placeholder={escuchando ? 'Te escucho…' : 'Escríbele a Lukia'}
              placeholderTextColor={c.suave}
              multiline
              maxLength={MAX_MENSAJE}
              className="max-h-32 min-h-12 flex-1 rounded-3xl border border-borde bg-tarjeta px-4 py-3 font-texto text-base text-texto"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={escuchando ? 'Dejar de escuchar' : 'Hablarle a Lukia'}
              accessibilityState={{ selected: escuchando }}
              onPress={tocarMicrofono}
              disabled={pensando}
              className={`h-12 w-12 items-center justify-center rounded-full ${escuchando ? 'bg-sale' : 'bg-alta'}`}
              style={[escuchando && { boxShadow: `0 0 0 6px ${c.glow}` }, pensando && { opacity: 0.5 }]}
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
              style={listo && { opacity: 0.4 }} // fijo: con className, NativeWind ignora el style en forma de función
            >
              <ArrowUp size={22} color="#FFFFFF" />
            </Pressable>
          </View>
          )}
        </View>
      </KeyboardAvoidingView>

      <CajonChats
        visible={cajon}
        onCerrar={() => setCajon(false)}
        abierto={mensajes.find((m) => m.rol === 'u')?.texto ?? null}
        chats={chats}
        onNuevo={() => abrirChat(null)}
        onAbrir={abrirChat}
        onBorrar={borrar}
      />
      <HojaInferior visible={hojaModelo} onCerrar={() => !abriendo && cerrarHojaModelo()}>
        <Texto peso="negrita" className="text-lg" accessibilityRole="header">
          Modelo de Lukia
        </Texto>
        {MODELOS.map((m) => {
          const elegido = (modelo ?? 'gratis') === m.id;
          const cerrado = m.id === 'deepseek' && modelo === null;
          return (
            <Pressable
              key={m.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: elegido }}
              accessibilityHint={cerrado ? 'Pide un código de acceso' : undefined}
              onPress={() => elegirModelo(m.id)}
              className={`min-h-12 flex-row items-center gap-3 rounded-2xl border p-4 ${elegido ? 'border-principal' : 'border-borde'}`}
            >
              <View className="flex-1 gap-0.5">
                <Texto peso="semi" className="text-base">
                  {m.nombre}
                </Texto>
                <Texto tono="suave" className="text-sm leading-5">
                  {m.detalle}
                </Texto>
              </View>
              {cerrado ? <Lock size={20} color={c.suave} /> : elegido && <Check size={20} color={c.brillo} />}
            </Pressable>
          );
        })}
        {pidiendoCodigo && (
          <View className="gap-2">
            <Texto className="text-[15px]">Escribe el código de acceso que te dio el equipo de LukIA.</Texto>
            <TextInput
              accessibilityLabel="Código de acceso"
              value={codigo}
              onChangeText={setCodigo}
              onSubmitEditing={abrirCandado}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              maxLength={64}
              placeholder="Código"
              placeholderTextColor={c.suave}
              className="min-h-12 rounded-xl border border-borde bg-fondo px-3 font-texto text-base text-texto"
            />
            {avisoCodigo && <Aviso texto={avisoCodigo} />}
            <Boton texto={abriendo ? 'Revisando…' : 'Desbloquear'} onPress={abrirCandado} desactivado={abriendo || !codigo.trim()} />
          </View>
        )}
      </HojaInferior>
    </SafeAreaView>
  );
}
