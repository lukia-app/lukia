import { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Pressable, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { clearSharedPayloads, getResolvedSharedPayloadsAsync, getSharedPayloads } from 'expo-sharing';
import { Check, Lock, X } from 'lucide-react-native';
import LukiaConstancias from '../../modules/lukia-constancias';
import { Aviso, Boton, Campo, Pantalla } from '../componentes/base';
import { LogoAnimado } from '../componentes/LogoLukia';
import { TarjetaMovimiento } from '../componentes/TarjetaMovimiento';
import { Texto } from '../componentes/Texto';
import { categoriaDeConstancia, enRenglones, leerConstancia, textoDeHuellaConstancia, type ConstanciaLeida } from '../constancias';
import { categoriaRecordada, constanciaRepetida, guardarConstancia, totalesDelMes } from '../datos/db';
import { sincronizar } from '../datos/sync';
import { leerMonto } from '../montos';
import { FECHA_LARGA, HORA, METODOS, type Movimiento } from '../movimientos';
import { useTema } from '../tema';
import { avisoDeTope } from '../tope';

type Borrador = Pick<Movimiento, 'tipo' | 'categoria' | 'por_revisar'> &
  Pick<ConstanciaLeida, 'metodo' | 'contraparte'> & { fecha: Date; huella: string };

/** El texto de lo compartido. La copia de la imagen o el PDF se borra al terminar: no queda en el celular ni sale de él. */
async function textoCompartido(): Promise<string> {
  try {
    const [compartido] = getSharedPayloads();
    if (compartido?.shareType === 'text') return compartido.value;
    // los bancos suelen compartir la constancia en PDF: se lee igual que una foto
    const legible = compartido?.shareType === 'image' || compartido?.mimeType === 'application/pdf';
    if (!legible || !LukiaConstancias) return '';
    const [archivo] = await getResolvedSharedPayloadsAsync();
    return archivo?.contentUri ? enRenglones(await LukiaConstancias.leerTexto(archivo.contentUri)) : '';
  } catch (e) {
    console.warn('No se pudo leer la constancia', e);
    return '';
  } finally {
    clearSharedPayloads();
  }
}

const VER_LISTO = 1300; // ms con el visto bueno antes de volver
const SIN_PARPADEO = 300; // ms: si leer tarda menos, no se muestra la carga

/** El logo armándose mientras se lee. Si la lectura es casi instantánea no aparece: evita un parpadeo. */
function Leyendo() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), SIN_PARPADEO);
    return () => clearTimeout(t);
  }, []);
  if (!visible) return <View className="flex-1" />;
  return (
    <View className="flex-1 items-center justify-center gap-4" accessibilityLiveRegion="polite">
      <LogoAnimado />
      <Texto tono="suave">Leyendo tu constancia…</Texto>
    </View>
  );
}

/** Vuelve a la app desde la que se compartió (Yape, la galería…): LukIA queda atrás, donde estaba. */
function salir() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
  BackHandler.exitApp();
}

/** El visto bueno al guardar: se nota que quedó anotada sin tener que buscarla. */
function Listo({ tope }: { tope: string }) {
  const { c } = useTema();
  const [escala] = useState(() => new Animated.Value(0.6));
  useEffect(() => {
    Animated.spring(escala, { toValue: 1, friction: 5, useNativeDriver: true }).start();
  }, [escala]);
  return (
    <View className="flex-1 items-center justify-center gap-4" accessibilityLiveRegion="polite">
      <Animated.View
        className="h-24 w-24 items-center justify-center rounded-full"
        style={{ backgroundColor: c.principal, transform: [{ scale: escala }] }}
      >
        <Check size={48} color="#FFFFFF" strokeWidth={3} />
      </Animated.View>
      <Texto peso="negrita" className="text-xl">
        Anotado
      </Texto>
      <Texto tono="suave" className="text-sm">
        {tope || 'Lo verás en tu inicio de LukIA'}
      </Texto>
    </View>
  );
}

/** Se abre al compartir con LukIA la constancia de Yape, Plin o del banco. Cada una empieza de cero. */
export default function Constancia() {
  const { n } = useLocalSearchParams<{ n?: string }>();
  return <UnaConstancia key={n} />;
}

function UnaConstancia() {
  const { c } = useTema();
  const [vista, setVista] = useState<Borrador | null>(null);
  const [monto, setMonto] = useState('');
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [sinTexto, setSinTexto] = useState(false); // una foto cualquiera, no una constancia
  const [listo, setListo] = useState(false);
  const guardado = useRef(false); // un doble toque en Guardar no debe anotarlo dos veces

  useEffect(() => {
    let vigente = true;
    (async () => {
      const texto = await textoCompartido();
      const leida = leerConstancia(texto);
      const { categoria, porRevisar } = categoriaDeConstancia(leida, categoriaRecordada(leida.contraparte));
      const huella = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, textoDeHuellaConstancia(leida, texto));
      if (!vigente) return; // ya se compartió otra
      setMonto(leida.centimos ? (leida.centimos / 100).toFixed(2) : '');
      setCorrigiendo(!leida.centimos);
      setSinTexto(!texto.trim());
      setVista({
        tipo: leida.tipo, categoria, por_revisar: porRevisar ? 1 : 0, metodo: leida.metodo,
        contraparte: leida.contraparte, fecha: leida.fecha ?? new Date(), huella,
      });
    })();
    return () => {
      vigente = false;
    };
  }, []);

  const centimos = leerMonto(monto);
  const repetida = vista && centimos ? constanciaRepetida(vista.huella, vista.tipo, centimos, vista.fecha) : null;

  function guardar() {
    if (!vista || !centimos || guardado.current) return;
    guardado.current = true;
    guardarConstancia({ ...vista, centimos, comercio: null, nota: null });
    sincronizar();
    setListo(true);
  }

  useEffect(() => {
    if (!listo) return;
    const t = setTimeout(salir, VER_LISTO);
    return () => clearTimeout(t);
  }, [listo]);

  if (listo) {
    return (
      <Pantalla>
        <Listo tope={vista?.tipo === 'gasto' ? avisoDeTope(totalesDelMes().salidas) : ''} />
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <View className="flex-row items-center gap-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={salir}
          className="-ml-3 h-12 w-12 items-center justify-center"
        >
          <X size={24} color={c.texto} />
        </Pressable>
        <Texto peso="negrita" className="text-[22px]" accessibilityRole="header">
          Tu constancia
        </Texto>
      </View>

      {!vista ? (
        <Leyendo />
      ) : (
        <>
          {corrigiendo && (
            <>
              {!centimos && (
                <Aviso
                  texto={
                    sinTexto
                      ? 'No pude leer una constancia en esta imagen. Si fue un pago, escribe el monto y lo anoto igual.'
                      : 'No encontré el monto. Escríbelo tú y lo anoto igual.'
                  }
                />
              )}
              <Campo
                etiqueta="¿Cuánto fue?"
                value={monto}
                onChangeText={setMonto}
                keyboardType="decimal-pad"
                maxLength={9}
                placeholder="20.00"
                autoFocus // sin monto o al tocar "Corregir monto": se viene a escribir
                returnKeyType="done"
                onSubmitEditing={guardar} // el botón del teclado guarda: no hay que cerrarlo para buscar Guardar
              />
            </>
          )}
          {centimos && (
            <TarjetaMovimiento
              vista={{ ...vista, centimos }}
              // "Otro" no le dice nada a quien compartió una transferencia: solo se muestra el medio conocido
              detalle={[vista.contraparte, vista.metodo !== 'otro' && METODOS[vista.metodo], FECHA_LARGA.format(vista.fecha), HORA.format(vista.fecha)]
                .filter(Boolean)
                .join(' · ')}
              onCambio={({ tipo = vista.tipo, categoria = vista.categoria, por_revisar = vista.por_revisar }) =>
                setVista({ ...vista, tipo, categoria, por_revisar })
              }
            />
          )}
          {repetida === 'constancia' && <Aviso texto="Esta constancia ya está anotada." />}
          {repetida === 'aviso' && (
            <Aviso texto="Este pago ya estaba anotado. Si guardas, se actualiza con esta constancia: no se suma dos veces." />
          )}
          <View className="flex-row items-center gap-2">
            <Lock size={16} color={c.suave} />
            <Texto tono="suave" className="flex-1 text-[13px]">
              La leí en tu celular. La imagen y los nombres no se suben a internet.
            </Texto>
          </View>
          <View className="mt-auto gap-2.5 pt-4">
            {repetida === 'constancia' ? (
              <Boton texto="Entendido" onPress={salir} />
            ) : (
              <>
                <Boton texto="Guardar" onPress={guardar} desactivado={!centimos} />
                {!corrigiendo && <Boton texto="Corregir monto" variante="secundario" onPress={() => setCorrigiendo(true)} />}
              </>
            )}
          </View>
        </>
      )}
    </Pantalla>
  );
}
