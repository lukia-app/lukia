import { View } from 'react-native';
import { PiggyBank, Sparkles } from 'lucide-react-native';
import { agruparCategorias, IconoCategoria } from '../categorias';
import { calcularAlcance } from '../alcanza';
import { datosAlcanza, gastosPorCategoria, gastosPorDia } from '../datos/db';
import { proyeccion, semanasDe, type Grafico, type Plan } from '../lukia';
import { formatearMonto } from '../montos';
import { useTema } from '../tema';
import { Barras, Dona, LineaProyeccion } from './Graficos';
import { Texto } from './Texto';

/** La cara de Lukia: un círculo morado con brillo. */
export function AvatarLukia({ tamano = 40 }: { tamano?: number }) {
  const { c } = useTema();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center rounded-full"
      style={{
        width: tamano,
        height: tamano,
        experimental_backgroundImage: `linear-gradient(135deg, #A78BFA 0%, ${c.principal} 100%)`,
        boxShadow: `0 0 16px ${c.glow}`,
      }}
    >
      <Sparkles size={tamano * 0.5} color="#FFFFFF" />
    </View>
  );
}

export function TarjetaPlan({ plan }: { plan: Plan }) {
  const { c } = useTema();
  const semanas = semanasDe(plan);
  return (
    <View className="gap-2.5 rounded-2xl border border-borde bg-alta p-3.5">
      <View className="flex-row items-center gap-2.5">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-tarjeta">
          <PiggyBank size={20} color={c.brillo} />
        </View>
        <View className="flex-1">
          <Texto peso="negrita" className="text-[15px]">
            {plan.nombre}
          </Texto>
          <Texto tono="suave" className="text-[13px]" numeros>
            Meta: {formatearMonto(plan.meta)}
          </Texto>
        </View>
      </View>
      <View className="flex-row items-baseline gap-1">
        <Texto tono="brillo" peso="extra" className="text-[22px]" numeros>
          {formatearMonto(plan.semanal)}
        </Texto>
        <Texto tono="suave" className="text-sm">
          por semana · {semanas === 1 ? '1 semana' : `${semanas} semanas`}
        </Texto>
      </View>
      {plan.recorte && (
        <View className="flex-row items-center gap-2">
          <IconoCategoria categoria={plan.recorte} color={c.suave} />
          <Texto tono="suave" className="text-[13px]">
            Bájale a: <Texto peso="semi">{plan.recorte.toLowerCase()}</Texto>
          </Texto>
        </View>
      )}
    </View>
  );
}

const TITULOS: Record<Grafico, string> = {
  categorias: '¿En qué se fue la plata?',
  dias: 'Día por día',
  proyeccion: 'Así llegas a fin de mes',
};

/** El gráfico que pidió Lukia, con los datos de hoy del celular (nunca con números de la IA). */
export function GraficoDeLukia({ grafico }: { grafico: Grafico }) {
  const hoy = new Date();
  let contenido;
  if (grafico === 'categorias') {
    const categorias = agruparCategorias(gastosPorCategoria(hoy));
    contenido = categorias.length ? <Dona categorias={categorias} /> : null;
  } else if (grafico === 'dias') {
    const dias = gastosPorDia(hoy);
    contenido = dias.some((d) => d > 0) ? <Barras dias={dias} hoy={hoy} /> : null;
  } else {
    const datos = datosAlcanza(hoy);
    const alcance = calcularAlcance(datos);
    contenido =
      alcance.estado === 'empezando' ? null : (
        <LineaProyeccion
          puntos={proyeccion(alcance, datos.mes)}
          etiqueta={alcance.saldoHoy === null ? 'Lo que te sobra del mes' : 'Tu plata'}
        />
      );
  }
  return (
    <View className="gap-3 rounded-2xl border border-borde bg-alta p-3.5">
      <Texto peso="negrita" className="text-sm" accessibilityRole="header">
        {TITULOS[grafico]}
      </Texto>
      {contenido ?? (
        <Texto tono="suave" className="text-[13px]">
          Todavía no hay gastos este mes para dibujarlo.
        </Texto>
      )}
    </View>
  );
}
