import { useCallback, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { PieChart } from 'lucide-react-native';
import { agruparCategorias, otros } from '../../categorias';
import { Pantalla, Tarjeta, Titulo } from '../../componentes/base';
import { Texto } from '../../componentes/Texto';
import { gastosPorCategoria, gastosPorDia } from '../../datos/db';
import { useRecargar } from '../../datos/sync';
import { formatearMonto } from '../../montos';
import { useTema } from '../../tema';

const MES = new Intl.DateTimeFormat('es-PE', { month: 'long' });
const RADIO = 15.915; // la circunferencia mide 100: cada trozo mide su porcentaje
const ALTO_BARRAS = 120;

export default function Reportes() {
  const { c, torta } = useTema();
  const [categorias, setCategorias] = useState<{ categoria: string; centimos: number }[]>([]);
  const [dias, setDias] = useState<number[]>([]);

  const cargar = useCallback(() => {
    setCategorias(agruparCategorias(gastosPorCategoria()));
    setDias(gastosPorDia());
  }, []);
  useRecargar(cargar);

  const hoy = new Date();
  const mes = MES.format(hoy);
  const total = categorias.reduce((s, f) => s + f.centimos, 0);

  if (total === 0) {
    return (
      <Pantalla>
        <Titulo>Reportes</Titulo>
        <Tarjeta className="items-center gap-3 p-6">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-alta">
            <PieChart size={28} color={c.brillo} />
          </View>
          <Texto peso="negrita" className="text-base" accessibilityRole="header">
            ¿En qué se fue la plata?
          </Texto>
          <Texto tono="suave" className="text-center text-sm">
            Cuando tengas gastos este mes, aquí verás cuánto se fue en cada cosa y día por día.
          </Texto>
        </Tarjeta>
      </Pantalla>
    );
  }

  const trozos: { categoria: string; centimos: number; porcentaje: number; desde: number; color: string }[] = [];
  let acumulado = 0;
  categorias.forEach((f, i) => {
    const porcentaje = (f.centimos * 100) / total;
    trozos.push({ ...f, porcentaje, desde: acumulado, color: torta[f.categoria === otros('gasto') ? 6 : i] });
    acumulado += porcentaje;
  });
  const mayor = trozos.reduce((a, b) => (b.centimos > a.centimos ? b : a)); // "Otros" va al final aunque sea el mayor
  const maximo = Math.max(1, ...dias);
  const diaMaximo = dias.indexOf(maximo) + 1;

  return (
    <Pantalla>
      <View>
        <Titulo>Reportes</Titulo>
        <Texto tono="suave" className="text-sm">
          {mes.charAt(0).toUpperCase() + mes.slice(1)}
        </Texto>
      </View>
      <Tarjeta className="gap-3 p-4">
        <Texto peso="negrita" className="text-base" accessibilityRole="header">
          ¿En qué se fue la plata?
        </Texto>
        <View className="flex-row items-center gap-4">
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`Gasto por categoría: la mayor es ${mayor.categoria} con ${Math.round(mayor.porcentaje)}%`}
            className="h-[132px] w-[132px] items-center justify-center"
          >
            <Svg width={132} height={132} viewBox="0 0 42 42" style={{ position: 'absolute' }}>
              {trozos.map((t) => (
                <Circle
                  key={t.categoria}
                  cx={21}
                  cy={21}
                  r={RADIO}
                  fill="none"
                  stroke={t.color}
                  strokeWidth={6}
                  strokeDasharray={`${t.porcentaje} ${100 - t.porcentaje}`}
                  strokeDashoffset={25 - t.desde} // empieza arriba, como un reloj
                />
              ))}
            </Svg>
            <Texto tono="suave" className="text-xs">
              Salió
            </Texto>
            <Texto peso="negrita" className="text-[15px]" numeros>
              {formatearMonto(total)}
            </Texto>
          </View>
          <View className="flex-1 gap-1.5">
            {trozos.map((t) => (
              <View key={t.categoria} className="flex-row items-center gap-1.5">
                <View className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: t.color }} />
                <View className="flex-1">
                  <Texto className="text-[13px]">{t.categoria}</Texto>
                  <Texto tono="suave" className="text-xs" numeros>
                    {formatearMonto(t.centimos)}
                  </Texto>
                </View>
                <Texto peso="negrita" className="text-[13px]" numeros>
                  {Math.round(t.porcentaje)}%
                </Texto>
              </View>
            ))}
          </View>
        </View>
        <Texto tono="suave" className="text-sm">
          Lo que más pesa:{' '}
          <Texto peso="negrita">
            {mayor.categoria.toLowerCase()}, {formatearMonto(mayor.centimos)}
          </Texto>
          .
        </Texto>
      </Tarjeta>
      <Tarjeta className="gap-3 p-4">
        <Texto peso="negrita" className="text-base" accessibilityRole="header">
          Día por día
        </Texto>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Gasto por día: el más alto fue el día ${diaMaximo} con ${formatearMonto(maximo)}`}
          className="flex-row items-end gap-0.5"
          style={{ height: ALTO_BARRAS }}
        >
          {dias.map((centimos, i) => (
            <View
              key={i}
              className="flex-1 rounded-sm"
              style={{
                height: Math.max(2, Math.round((centimos / maximo) * ALTO_BARRAS)),
                backgroundColor: centimos === 0 ? c.borde : i + 1 === hoy.getDate() ? c.brillo : c.principal,
              }}
            />
          ))}
        </View>
        <View className="flex-row justify-between">
          <Texto tono="suave" className="text-xs">
            Día 1
          </Texto>
          <Texto tono="suave" className="text-xs">
            Día {dias.length}
          </Texto>
        </View>
        <Texto tono="suave" className="text-sm">
          El día que más gastaste fue el {diaMaximo}:{' '}
          <Texto peso="negrita" numeros>
            {formatearMonto(maximo)}
          </Texto>
          .
        </Texto>
      </Tarjeta>
    </Pantalla>
  );
}
