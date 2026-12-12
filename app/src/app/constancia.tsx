import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { clearSharedPayloads, getResolvedSharedPayloadsAsync, getSharedPayloads } from 'expo-sharing';
import { Lock, X } from 'lucide-react-native';
import LukiaConstancias from '../../modules/lukia-constancias';
import { Aviso, Boton, Campo, Pantalla } from '../componentes/base';
import { TarjetaMovimiento } from '../componentes/TarjetaMovimiento';
import { Texto } from '../componentes/Texto';
import { categoriaDeConstancia, enRenglones, leerConstancia, textoDeHuellaConstancia, type ConstanciaLeida } from '../constancias';
import { categoriaRecordada, constanciaRepetida, guardarConstancia } from '../datos/db';
import { sincronizar } from '../datos/sync';
import { leerMonto } from '../montos';
import { FECHA_LARGA, HORA, METODOS, type Movimiento } from '../movimientos';
import { useTema } from '../tema';

type Borrador = Pick<Movimiento, 'tipo' | 'categoria' | 'por_revisar'> &
  Pick<ConstanciaLeida, 'metodo' | 'contraparte'> & { fecha: Date; huella: string };

/** El texto de lo compartido. La copia de la imagen se borra al terminar: no queda en el celular ni sale de él. */
async function textoCompartido(): Promise<string> {
  try {
    const [compartido] = getSharedPayloads();
    if (compartido?.shareType === 'text') return compartido.value;
    if (compartido?.shareType !== 'image' || !LukiaConstancias) return '';
    const [imagen] = await getResolvedSharedPayloadsAsync();
    return imagen?.contentUri ? enRenglones(await LukiaConstancias.leerTexto(imagen.contentUri)) : '';
  } catch (e) {
    console.warn('No se pudo leer la constancia', e);
    return '';
  } finally {
    clearSharedPayloads();
  }
}

const salir = () => (router.canGoBack() ? router.back() : router.replace('/'));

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
    salir();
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
        <View className="flex-1 items-center justify-center gap-4">
          <ActivityIndicator size="large" color={c.brillo} />
          <Texto tono="suave">Leyendo tu constancia…</Texto>
        </View>
      ) : (
        <>
          {corrigiendo && (
            <>
              {!centimos && <Aviso texto="No encontré el monto. Escríbelo tú y lo anoto igual." />}
              <Campo
                etiqueta="¿Cuánto fue?"
                value={monto}
                onChangeText={setMonto}
                keyboardType="decimal-pad"
                maxLength={9}
                placeholder="20.00"
              />
            </>
          )}
          {centimos && (
            <TarjetaMovimiento
              vista={{ ...vista, centimos }}
              detalle={[vista.contraparte, METODOS[vista.metodo], FECHA_LARGA.format(vista.fecha), HORA.format(vista.fecha)]
                .filter(Boolean)
                .join(' · ')}
              onCambio={({ tipo = vista.tipo, categoria = vista.categoria, por_revisar = vista.por_revisar }) =>
                setVista({ ...vista, tipo, categoria, por_revisar })
              }
            />
          )}
          {repetida === 'constancia' && <Aviso texto="Esta constancia ya está anotada." />}
          {repetida === 'aviso' && (
            <Aviso texto="Ya tengo anotado un pago igual a esa hora. Si guardas, esta constancia lo reemplaza: no se suma dos veces." />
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
