import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { buscarActualizacion, descargarApk, instalarApk, type Nueva } from '../actualizacion';
import { Aviso, Boton } from './base';
import { HojaInferior } from './HojaInferior';
import { Texto } from './Texto';

/** Al abrir LukIA busca una versión nueva en GitHub; si la hay, ofrece bajarla e instalarla. */
export function Actualizacion() {
  const [nueva, setNueva] = useState<Nueva | null>(null);
  const [paso, setPaso] = useState<'aviso' | 'bajando' | 'listo' | 'error'>('aviso');
  const [avance, setAvance] = useState(0);
  const [uri, setUri] = useState('');
  const cancelar = useRef<AbortController | null>(null);

  useEffect(() => {
    buscarActualizacion().then(setNueva);
  }, []);

  async function actualizar() {
    if (!nueva) return;
    cancelar.current = new AbortController();
    setAvance(0);
    setPaso('bajando');
    try {
      setUri(await descargarApk(nueva.apk, setAvance, cancelar.current.signal));
      setPaso('listo');
    } catch {
      setPaso('error');
    }
  }

  async function instalar() {
    try {
      await instalarApk(uri); // vuelve aquí si se cancela o se va al ajuste; el botón sigue disponible
    } catch {
      setPaso('error');
    }
  }

  function cerrar() {
    cancelar.current?.abort();
    setNueva(null);
  }

  if (!nueva) return null;
  return (
    <HojaInferior visible onCerrar={cerrar}>
      <Texto peso="negrita" className="text-lg" accessibilityRole="header">
        Hay una versión nueva de LukIA ({nueva.version})
      </Texto>
      {!!nueva.notas && (
        <ScrollView style={{ maxHeight: 200 }}>
          <Texto tono="suave" className="text-base">
            {nueva.notas}
          </Texto>
        </ScrollView>
      )}

      {paso === 'aviso' && (
        <>
          <Boton texto="Actualizar" onPress={actualizar} />
          <Boton texto="Más tarde" variante="secundario" onPress={cerrar} />
        </>
      )}

      {paso === 'bajando' && (
        <View className="gap-2">
          <Texto className="text-base">{avance >= 0 ? `Descargando… ${avance}%` : 'Descargando…'}</Texto>
          <View
            accessibilityRole="progressbar"
            accessibilityValue={avance >= 0 ? { min: 0, max: 100, now: avance } : undefined}
            className="h-2 overflow-hidden rounded-full bg-borde"
          >
            <View className="h-full rounded-full bg-principal" style={{ width: `${Math.max(avance, 0)}%` }} />
          </View>
        </View>
      )}

      {paso === 'listo' && <Boton texto="Instalar y reiniciar" onPress={instalar} />}

      {paso === 'error' && (
        <>
          <Aviso texto="No se pudo actualizar. Revisa tu internet y prueba otra vez." />
          <Boton texto="Probar otra vez" onPress={actualizar} />
          <Boton texto="Más tarde" variante="secundario" onPress={cerrar} />
        </>
      )}
    </HojaInferior>
  );
}
