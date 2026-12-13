import { View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { mayorCategoria, otros } from '../categorias';
import { formatearMonto, montoConSigno } from '../montos';
import { useTema } from '../tema';
import { Texto } from './Texto';

const RADIO = 15.915; // la circunferencia mide 100: cada trozo mide su porcentaje
const ALTO_BARRAS = 120;


/** Dona por categoría con su leyenda. `categorias` ya agrupadas (agruparCategorias) y con algo de gasto. */
export function Dona({ categorias }: { categorias: { categoria: string; centimos: number }[] }) {
  const { torta } = useTema();
  const total = categorias.reduce((s, f) => s + f.centimos, 0);
  const trozos: { categoria: string; centimos: number; porcentaje: number; desde: number; color: string }[] = [];
  let acumulado = 0;
  for (const [i, f] of categorias.entries()) {
    const porcentaje = (f.centimos * 100) / total;
    trozos.push({ ...f, porcentaje, desde: acumulado, color: torta[f.categoria === otros('gasto') ? 6 : i] });
    acumulado += porcentaje;
  }
  const mayor = mayorCategoria(trozos);
  return (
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
  );
}

/** Gasto de cada día del mes; la posición 0 es el día 1. Hoy va resaltado. */
export function Barras({ dias, hoy }: { dias: number[]; hoy: Date }) {
  const { c } = useTema();
  const maximo = Math.max(1, ...dias);
  return (
    <View className="gap-3">
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Gasto por día: el más alto fue el día ${dias.indexOf(maximo) + 1} con ${formatearMonto(maximo)}`}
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
    </View>
  );
}

const MES_CORTO = new Intl.DateTimeFormat('es-PE', { month: 'short' });

/** Lo que entró y salió cada mes, una barra verde y una roja por mes. */
export function BarrasMeses({ meses }: { meses: { mes: string; entradas: number; salidas: number }[] }) {
  const { c } = useTema();
  const maximo = Math.max(1, ...meses.flatMap((m) => [m.entradas, m.salidas]));
  const alto = (v: number) => Math.max(2, Math.round((v / maximo) * ALTO_BARRAS));
  return (
    <View className="gap-2">
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={meses
          .map((m) => `${MES_CORTO.format(new Date(m.mes))}: entró ${formatearMonto(m.entradas)}, salió ${formatearMonto(m.salidas)}`)
          .join('; ')}
        className="flex-row items-end gap-3"
        style={{ height: ALTO_BARRAS }}
      >
        {meses.map((m) => (
          <View key={m.mes} className="flex-1 flex-row items-end justify-center gap-1">
            <View className="flex-1 rounded-sm" style={{ height: alto(m.entradas), backgroundColor: c.entra }} />
            <View className="flex-1 rounded-sm" style={{ height: alto(m.salidas), backgroundColor: c.sale }} />
          </View>
        ))}
      </View>
      <View className="flex-row gap-3">
        {meses.map((m) => (
          <Texto key={m.mes} tono="suave" className="flex-1 text-center text-xs">
            {MES_CORTO.format(new Date(m.mes))}
          </Texto>
        ))}
      </View>
      <Texto tono="suave" className="text-xs">
        ▲ Verde: lo que entró · ▼ Rojo: lo que salió
      </Texto>
    </View>
  );
}

const ANCHO = 300;
const ALTO = 110;

/** Cómo baja la plata de hoy a fin de mes al ritmo actual: un punto por día. Bajo cero se pinta en rojo. */
export function LineaProyeccion({ puntos, etiqueta }: { puntos: number[]; etiqueta: string }) {
  const { c } = useTema();
  const max = Math.max(0, ...puntos);
  const min = Math.min(0, ...puntos);
  const rango = max - min || 1;
  const y = (v: number) => 4 + ((max - v) / rango) * (ALTO - 8);
  const x = (i: number) => (puntos.length > 1 ? (i / (puntos.length - 1)) * ANCHO : ANCHO / 2);
  const final = puntos.at(-1) ?? 0;
  const color = final < 0 ? c.sale : c.entra;
  return (
    <View className="gap-2">
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${etiqueta}: hoy ${formatearMonto(puntos[0] ?? 0)}, a fin de mes ${final < 0 ? 'te faltarían' : 'te quedarían'} ${formatearMonto(Math.abs(final))}`}
      >
        <Svg width="100%" height={ALTO} viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="none">
          <Line x1={0} x2={ANCHO} y1={y(0)} y2={y(0)} stroke={c.borde} strokeWidth={1.5} strokeDasharray="4 4" />
          <Polyline
            points={puntos.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </Svg>
      </View>
      <View className="flex-row justify-between">
        <View>
          <Texto tono="suave" className="text-xs">
            Hoy
          </Texto>
          <Texto peso="negrita" className="text-[13px]" numeros>
            {formatearMonto(puntos[0] ?? 0)}
          </Texto>
        </View>
        <View className="items-end">
          <Texto tono="suave" className="text-xs">
            Fin de mes
          </Texto>
          <Texto tono={final < 0 ? 'sale' : 'entra'} peso="negrita" className="text-[13px]" numeros>
            {final < 0 ? montoConSigno('gasto', -final) : formatearMonto(final)}
          </Texto>
        </View>
      </View>
    </View>
  );
}
