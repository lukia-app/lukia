import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Gauge } from 'lucide-react-native';
import { topeCambiado } from '../avisoTope';
import { formatearMonto, leerMonto } from '../montos';
import { useTema } from '../tema';
import { estadoTope, guardarTope, leerTope } from '../tope';
import { Aviso, Boton, Campo } from './base';
import { HojaInferior } from './HojaInferior';
import { Texto } from './Texto';

const TONOS = { bien: 'entra', cerca: 'aviso', pasado: 'sale' } as const;

/** Un solo tope para todo el mes: cuánto queda, o la invitación a ponerlo. Avisa, no bloquea nada. */
export function TopeDelMes({ gastado }: { gastado: number }) {
  const { c } = useTema();
  const [tope, setTope] = useState(leerTope);
  const [hoja, setHoja] = useState(false);
  const [escrito, setEscrito] = useState('');
  const [error, setError] = useState(false);

  function poner(nuevo: number | null) {
    guardarTope(nuevo);
    topeCambiado().catch(console.warn);
    setTope(nuevo);
    setHoja(false);
  }
  function guardar() {
    const centimos = leerMonto(escrito);
    if (centimos === null) setError(true);
    else poner(centimos);
  }

  const r = tope && estadoTope(gastado, tope);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Abre para poner o cambiar tu tope"
        onPress={() => {
          setEscrito(tope ? (tope / 100).toFixed(2) : '');
          setError(false);
          setHoja(true);
        }}
        className="gap-2.5 overflow-hidden rounded-2xl border border-borde bg-tarjeta p-4"
        android_ripple={{ color: c.glow, foreground: true }}
      >
        <View className="flex-row items-center gap-2.5">
          <Gauge size={20} color={r ? c[TONOS[r.estado]] : c.suave} />
          <View className="flex-1">
            <Texto peso="semi" className="text-[15px]">
              {r ? r.texto : 'Ponle un tope a tu mes'}
            </Texto>
            <Texto tono="suave" className="text-[13px]">
              {tope ? `Tu tope del mes es ${formatearMonto(tope)}` : 'Te aviso cuando estés cerca. No bloquea nada.'}
            </Texto>
          </View>
        </View>
        {r ? (
          <View className="h-2 overflow-hidden rounded-full bg-alta" importantForAccessibility="no-hide-descendants">
            <View className="h-2 rounded-full" style={{ width: `${r.parte * 100}%`, backgroundColor: c[TONOS[r.estado]] }} />
          </View>
        ) : null}
      </Pressable>
      <HojaInferior visible={hoja} onCerrar={() => setHoja(false)}>
        <Texto peso="negrita" className="text-lg" accessibilityRole="header">
          ¿Cuánto quieres gastar como máximo al mes?
        </Texto>
        <Campo
          enHoja
          etiqueta="Tu tope del mes (S/)"
          value={escrito}
          onChangeText={(t) => {
            setEscrito(t);
            setError(false);
          }}
          onSubmitEditing={guardar}
          keyboardType="decimal-pad"
          placeholder="600"
          maxLength={9}
          returnKeyType="done"
        />
        {error && <Aviso texto="Escríbelo con números, por ejemplo 600." />}
        <Boton texto="Guardar" onPress={guardar} />
        {tope !== null && <Boton variante="secundario" texto="Quitar el tope" onPress={() => poner(null)} />}
      </HojaInferior>
    </>
  );
}
