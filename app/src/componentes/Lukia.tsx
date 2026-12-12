import type { ReactNode } from 'react';
import { View } from 'react-native';
import { PiggyBank, Sparkles } from 'lucide-react-native';
import { IconoCategoria } from '../categorias';
import { caminoDelPlan, explicacion, semanasDe, type DatosGrafico, type Grafico, type Plan } from '../lukia';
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
      <CaminoDelPlan plan={plan} />
      <Texto tono="suave" className="text-[13px] leading-5">
        Guardando {formatearMonto(plan.semanal)} cada semana juntas {formatearMonto(plan.meta)} en{' '}
        {semanas === 1 ? '1 semana' : `${semanas} semanas`}
        {semanas >= 8 ? ` (unos ${Math.round(semanas / 4.3)} meses)` : ''}.
      </Texto>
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

const ALTO_CAMINO = 64;

/** Barras de lo juntado semana a semana: la última es la meta. */
function CaminoDelPlan({ plan }: { plan: Plan }) {
  const { c } = useTema();
  const pasos = caminoDelPlan(plan);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={pasos.map((p) => `semana ${p.semana}: ${formatearMonto(p.juntado)}`).join(', ')}
      className="flex-row items-end gap-2"
    >
      {pasos.map((p, i) => {
        const ultimo = i === pasos.length - 1;
        return (
          <View key={p.semana} className="flex-1 items-center gap-1">
            <Texto tono={ultimo ? 'brillo' : 'suave'} peso={ultimo ? 'negrita' : undefined} className="text-[11px]" numeros>
              {formatearMonto(p.juntado)}
            </Texto>
            <View
              className="w-full rounded-lg"
              style={{
                height: Math.max(6, Math.round((p.juntado / plan.meta) * ALTO_CAMINO)),
                backgroundColor: ultimo ? c.brillo : c.principal,
                opacity: ultimo ? 1 : 0.45 + (0.4 * (i + 1)) / pasos.length,
              }}
            />
            <Texto tono="suave" className="text-[11px]">
              sem. {p.semana}
            </Texto>
          </View>
        );
      })}
    </View>
  );
}

const TITULOS: Record<Grafico, string> = {
  categorias: '¿En qué se fue la plata?',
  dias: 'Día por día',
  proyeccion: 'Así llegas a fin de mes',
};

/** El gráfico que pidió Lukia, con los datos del celular de ese momento (nunca con números de la IA). */
export function GraficoDeLukia({ grafico: g }: { grafico: DatosGrafico }) {
  const contenido =
    g.tipo === 'categorias' ? (
      g.categorias.length > 0 && <Dona categorias={g.categorias} />
    ) : g.tipo === 'dias' ? (
      g.dias.some((d) => d > 0) && <Barras dias={g.dias} hoy={new Date(g.hoy)} />
    ) : (
      g.puntos.length > 0 && <LineaProyeccion puntos={g.puntos} etiqueta={g.conSaldo ? 'Tu plata' : 'Lo que te sobra del mes'} />
    );
  const frase = contenido ? explicacion(g) : null;
  return (
    <View className="gap-3 rounded-2xl border border-borde bg-alta p-3.5">
      <Texto peso="negrita" className="text-sm" accessibilityRole="header">
        {TITULOS[g.tipo]}
      </Texto>
      {contenido || (
        <Texto tono="suave" className="text-[13px]">
          Todavía no hay gastos este mes para dibujarlo.
        </Texto>
      )}
      {frase && (
        <View className="rounded-xl bg-tarjeta px-3 py-2.5">
          <Texto className="text-[13px] leading-5">{frase}</Texto>
        </View>
      )}
    </View>
  );
}

/** El globo de Lukia en el chat, con su cara al lado. `ancho` para los que llevan gráfico o plan. */
export function BurbujaLukia({ children, ancho }: { children: ReactNode; ancho?: boolean }) {
  return (
    <View className="flex-row items-end gap-2 pr-6">
      <AvatarLukia tamano={32} />
      <View
        className={`${ancho ? 'flex-1' : 'shrink'} gap-3 rounded-[20px] rounded-bl-md border border-borde bg-tarjeta px-4 py-3`}
      >
        {children}
      </View>
    </View>
  );
}
