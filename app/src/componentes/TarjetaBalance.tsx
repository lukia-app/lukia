import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { FileSpreadsheet, FileText, Image as Imagen } from 'lucide-react-native';
import { balanceDelMes, compartirBalance } from '../balance';
import { formatearMonto, montoConSigno } from '../montos';
import { useTema } from '../tema';
import { Texto } from './Texto';

const FORMATOS = [
  { formato: 'png', texto: 'Imagen', Icono: Imagen },
  { formato: 'html', texto: 'Página', Icono: FileText },
  { formato: 'xlsx', texto: 'Excel', Icono: FileSpreadsheet },
] as const;

/** El balance del mes que armó Lukia, para guardarlo o mandarlo como imagen, página web o Excel. */
export function TarjetaBalance({ mes }: { mes: string }) {
  const { c } = useTema();
  const resumen = useRef<ComponentRef<typeof View>>(null);
  const [error, setError] = useState(false);
  // se lee al mostrarlo; al descargarlo se vuelve a leer, por si entraron movimientos
  const b = useMemo(() => balanceDelMes(mes), [mes]);

  async function descargar(formato: (typeof FORMATOS)[number]['formato']) {
    setError(false);
    try {
      const png = formato === 'png' ? await captureRef(resumen as never, { format: 'png', result: 'tmpfile' }) : undefined;
      await compartirBalance(balanceDelMes(mes), formato, png);
    } catch (e) {
      console.warn('balance:', e);
      setError(true);
    }
  }

  const fila = (texto: string, valor: string, tono?: 'entra' | 'sale') => (
    <View className="flex-row justify-between">
      <Texto tono="suave" className="text-sm">
        {texto}
      </Texto>
      <Texto tono={tono} peso="negrita" className="text-sm" numeros>
        {valor}
      </Texto>
    </View>
  );
  return (
    <View className="gap-3 rounded-2xl border border-borde bg-alta p-3.5">
      {/* lo que sale en la imagen: necesita fondo propio */}
      <View ref={resumen} collapsable={false} className="gap-2 rounded-xl bg-tarjeta p-3">
        <Texto peso="negrita" className="text-[15px]" accessibilityRole="header">
          Balance de {b.titulo}
        </Texto>
        {fila('Entró', montoConSigno('ingreso', b.entradas), 'entra')}
        {fila('Salió', montoConSigno('gasto', b.salidas), 'sale')}
        {fila('Quedó', formatearMonto(b.entradas - b.salidas))}
        {b.categorias.slice(0, 3).map((f) => (
          <View key={f.categoria}>{fila(f.categoria, formatearMonto(f.centimos))}</View>
        ))}
        <Texto tono="suave" className="text-xs">
          {b.filas.length} movimientos · LukIA
        </Texto>
      </View>
      <Texto tono="suave" className="text-[13px]">
        Descárgalo o mándalo:
      </Texto>
      <View className="flex-row gap-2">
        {FORMATOS.map(({ formato, texto, Icono }) => (
          <Pressable
            key={formato}
            accessibilityRole="button"
            accessibilityLabel={`Descargar el balance como ${texto.toLowerCase()}`}
            onPress={() => descargar(formato)}
            className="min-h-12 flex-1 flex-row items-center justify-center gap-1.5 overflow-hidden rounded-full bg-tarjeta px-2"
            android_ripple={{ color: c.glow, foreground: true }}
          >
            <Icono size={16} color={c.brillo} />
            <Texto tono="brillo" peso="semi" className="text-sm">
              {texto}
            </Texto>
          </Pressable>
        ))}
      </View>
      {error && (
        <Texto tono="sale" className="text-[13px]">
          No pude armar el archivo. Prueba otra vez.
        </Texto>
      )}
    </View>
  );
}
