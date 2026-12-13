import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Mic, Sparkles, X } from 'lucide-react-native';
import { Aviso, Boton, Campo, Chip, Pantalla, Tarjeta } from '../componentes/base';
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

export default function AnotarEfectivo() {
  const { c } = useTema();
  const [frase, setFrase] = useState('');
  const [pensando, setPensando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vista, setVista] = useState<Borrador | null>(null);
  const guardado = useRef(false); // un doble toque en Guardar no debe anotarlo dos veces

  // Un gasto por frase: primero el lector del celular; si duda, la IA; si la IA no responde, lo que se pudo leer.
  async function interpretar() {
    const texto = frase.trim();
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
      <Campo
        etiqueta="¿Qué pagaste o te dieron?"
        value={frase}
        onChangeText={(t) => {
          setFrase(t);
          setVista(null);
          setError(null);
        }}
        onSubmitEditing={interpretar}
        editable={!pensando}
        maxLength={200}
        placeholder="menu 8 lucas"
        autoCorrect={false}
        returnKeyType="done"
      />
      <View className="-mt-2 flex-row items-center gap-2">
        <Mic size={16} color={c.suave} />
        <Texto tono="suave" className="text-[13px]">
          Puedes dictarlo con el micrófono del teclado.
        </Texto>
      </View>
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
            onPress={interpretar}
            desactivado={pensando || !frase.trim()}
          />
        )}
      </View>
    </Pantalla>
  );
}
