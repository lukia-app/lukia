import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { Mic, Sparkles, Square, X } from 'lucide-react-native';
import { Aviso, Boton, Chip, Pantalla, Tarjeta } from '../componentes/base';
import { Texto } from '../componentes/Texto';
import { categoriasDe, otros } from '../categorias';
import { guardarMovimiento } from '../datos/db';
import { sincronizar } from '../datos/sync';
import { leerFrase, type Leido } from '../frase';
import { montoConSigno } from '../montos';
import { METODOS, type Movimiento } from '../movimientos';
import { api } from '../sesion';
import { useTema } from '../tema';

type Borrador = Pick<Movimiento, 'tipo' | 'centimos' | 'categoria' | 'metodo' | 'nota' | 'por_revisar'>;
type RespuestaIA = Omit<Borrador, 'centimos' | 'por_revisar'> & { centimos: number | null };

const SIN_MONTO = 'No entendí, escribe cuánto fue.';
const PREGUNTA = '¿Qué pagaste o te dieron?';
const EJEMPLOS = ['almuerzo 12 soles', 'pasaje 2.50', 'mi mamá me dio 50'];

export default function AnotarEfectivo() {
  const { c } = useTema();
  const [frase, setFrase] = useState('');
  const [pensando, setPensando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vista, setVista] = useState<Borrador | null>(null);
  const guardado = useRef(false); // un doble toque en Guardar no debe anotarlo dos veces
  const [escuchando, setEscuchando] = useState(false);
  const dictado = useRef(''); // lo último que entendió el micrófono
  // los eventos del micrófono llegan a todas las pantallas abiertas (el chat de Lukia también escucha):
  // esta solo atiende lo que empezó ella, y deja de escuchar al cerrarse
  const mio = useRef(false);
  useEffect(
    () => () => {
      if (mio.current) ExpoSpeechRecognitionModule.abort();
    },
    [],
  );

  // Un gasto por frase: primero el lector del celular; si duda, la IA; si la IA no responde, lo que se pudo leer.
  async function interpretar(escrito = frase) {
    const texto = escrito.trim();
    if (!texto || pensando) return;
    setError(null);
    const leido = leerFrase(texto);
    // sin monto en números ni en palabras no hay qué anotar: la IA lo inventaba ("!?" daba S/ 8.50).
    // Con dos montos distintos (centimos null) sí va a la IA, que elige uno de ellos.
    if (!leido.centimos && !/\d/.test(texto)) return setError(SIN_MONTO);
    let r: RespuestaIA | Leido = leido;
    if (!leido.seguro) {
      setPensando(true);
      // sin internet, límite de la IA o tiempo agotado: queda lo que leyó el celular (un 401 ya lo maneja api)
      r = await api<RespuestaIA>('POST', '/ia/interpretar', { texto }).catch(() => ({ ...leido, categoria: null }));
      setPensando(false);
    }
    const centimos = r.centimos || leido.centimos;
    if (!centimos) return setError(SIN_MONTO);
    const conocida = r.categoria !== null && categoriasDe(r.tipo).includes(r.categoria);
    setVista({
      tipo: r.tipo, centimos, metodo: r.metodo, nota: r.nota,
      categoria: conocida ? r.categoria! : otros(r.tipo), por_revisar: conocida ? 0 : 1,
    });
  }

  function cambiarFrase(t: string) {
    setFrase(t);
    setVista(null);
    setError(null);
  }

  /** El micrófono propio (no el del teclado): al terminar de hablar, LukIA lo interpreta solo. */
  async function tocarMicrofono() {
    if (escuchando) return ExpoSpeechRecognitionModule.stop();
    setError(null);
    try {
      const permiso = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permiso.granted) return setError('Para dictarlo, dale permiso al micrófono en los ajustes del celular.');
      dictado.current = '';
      mio.current = true;
      ExpoSpeechRecognitionModule.start({ lang: 'es-PE', interimResults: true });
    } catch (e) {
      mio.current = false;
      console.warn('anotar: micrófono', e);
      setError('No pude usar el micrófono. Escríbelo mejor.');
    }
  }

  useSpeechRecognitionEvent('start', () => mio.current && setEscuchando(true));
  useSpeechRecognitionEvent('result', (e) => {
    if (!mio.current) return;
    dictado.current = e.results[0]?.transcript ?? '';
    cambiarFrase(dictado.current);
  });
  useSpeechRecognitionEvent('end', () => {
    if (!mio.current) return;
    mio.current = false;
    setEscuchando(false);
    if (dictado.current) interpretar(dictado.current);
    dictado.current = '';
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!mio.current || e.error === 'no-speech' || e.error === 'aborted') return;
    setError('No pude escucharte. Prueba otra vez o escríbelo.');
  });

  function guardar() {
    if (!vista || guardado.current) return;
    guardado.current = true;
    guardarMovimiento({ ...vista, origen: 'frase', comercio: null, contraparte: null });
    sincronizar();
    router.back();
  }

  return (
    <Pantalla>
      <View className="flex-row items-center gap-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={() => router.back()}
          className="-ml-3 h-12 w-12 items-center justify-center"
        >
          <X size={24} color={c.texto} />
        </Pressable>
        <Texto peso="negrita" className="text-[22px]" accessibilityRole="header">
          Anotar efectivo
        </Texto>
      </View>
      <Tarjeta className="gap-3 p-4">
        <Texto peso="semi" className="text-base">
          {PREGUNTA}
        </Texto>
        <View className="flex-row items-end gap-3">
          <TextInput
            accessibilityLabel={PREGUNTA}
            value={frase}
            onChangeText={cambiarFrase}
            onSubmitEditing={() => interpretar()}
            editable={!pensando && !escuchando}
            maxLength={200}
            multiline
            submitBehavior="blurAndSubmit"
            returnKeyType="done"
            autoCorrect={false}
            placeholder={escuchando ? 'Te escucho…' : 'Ej.: almuerzo 12 soles'}
            placeholderTextColor={c.suave}
            textAlignVertical="top"
            className="min-h-[88px] flex-1 font-texto text-[18px] leading-7 text-texto"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={escuchando ? 'Dejar de escuchar' : 'Dictar con el micrófono'}
            accessibilityState={{ disabled: pensando, selected: escuchando }}
            onPress={tocarMicrofono}
            disabled={pensando}
            className={`h-14 w-14 items-center justify-center rounded-full ${escuchando ? 'bg-sale' : 'bg-principal'}`}
            style={({ pressed }) => [
              escuchando && { boxShadow: `0 0 0 8px ${c.glow}` },
              pressed && { opacity: 0.85 },
              pensando && { opacity: 0.5 },
            ]}
          >
            {escuchando ? <Square size={20} color="#FFFFFF" fill="#FFFFFF" /> : <Mic size={26} color="#FFFFFF" />}
          </Pressable>
        </View>
        <Texto tono={escuchando ? 'brillo' : 'suave'} className="text-[13px] leading-5" accessibilityLiveRegion="polite">
          {escuchando
            ? 'Te escucho. Cuando termines de hablar, lo anoto.'
            : 'Escríbelo como se lo contarías a un pata, o toca el micrófono y dilo.'}
        </Texto>
      </Tarjeta>
      {!frase && !vista && (
        <View className="gap-2">
          <Texto tono="suave" peso="semi" className="text-[13px]">
            Por ejemplo
          </Texto>
          <View className="flex-row flex-wrap gap-2">
            {EJEMPLOS.map((e) => (
              <View key={e} className="rounded-full border border-borde px-3 py-1.5">
                <Texto tono="suave" className="text-[13px]">
                  «{e}»
                </Texto>
              </View>
            ))}
          </View>
        </View>
      )}
      {error && <Aviso texto={error} />}

      {vista && (
        <>
          <View className="flex-row items-center gap-2">
            <Sparkles size={18} color={c.brillo} />
            <Texto tono="brillo" peso="negrita" className="text-sm">
              LukIA entendió esto. ¿Está bien?
            </Texto>
          </View>
          {vista.por_revisar === 1 && (
            <Aviso texto="No pude ordenarlo ahora. Elige en qué fue o guárdalo así y lo revisas después." />
          )}
          <Tarjeta className="gap-3 p-4">
            <View accessibilityRole="radiogroup" accessibilityLabel="Tipo" className="flex-row gap-2">
              {(['gasto', 'ingreso'] as const).map((tipo) => (
                <Chip
                  key={tipo}
                  rol="radio"
                  texto={tipo === 'gasto' ? 'Gasto' : 'Ingreso'}
                  activo={vista.tipo === tipo}
                  onPress={() => vista.tipo !== tipo && setVista({ ...vista, tipo, categoria: otros(tipo) })}
                />
              ))}
            </View>
            <Texto tono={vista.tipo === 'ingreso' ? 'entra' : 'sale'} peso="extra" className="text-[34px] leading-10" numeros>
              {montoConSigno(vista.tipo, vista.centimos)}
            </Texto>
            <Texto tono="suave" className="text-sm">
              {[vista.nota, METODOS[vista.metodo], 'hoy'].filter(Boolean).join(' · ')}
            </Texto>
            <Texto peso="negrita" className="text-sm">
              ¿En qué fue?
            </Texto>
            <View accessibilityRole="radiogroup" accessibilityLabel="Categoría" className="flex-row flex-wrap gap-2">
              {categoriasDe(vista.tipo).map((nombre) => (
                <Chip
                  key={nombre}
                  rol="radio"
                  texto={nombre}
                  activo={!vista.por_revisar && vista.categoria === nombre}
                  onPress={() => setVista({ ...vista, categoria: nombre, por_revisar: 0 })}
                />
              ))}
            </View>
          </Tarjeta>
        </>
      )}

      <View className="mt-auto gap-2.5 pt-4">
        {vista ? (
          <>
            <Boton texto="Guardar" onPress={guardar} />
            <Boton texto="Corregir" variante="secundario" onPress={() => setVista(null)} />
          </>
        ) : (
          <Boton
            texto={pensando ? 'Pensando…' : 'Listo'}
            icono={pensando && <ActivityIndicator color={c['sobre-principal']} />}
            onPress={() => interpretar()}
            desactivado={pensando || escuchando || !frase.trim()}
          />
        )}
      </View>
    </Pantalla>
  );
}
