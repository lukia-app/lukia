import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, Sparkles } from 'lucide-react-native';
import { Pantalla, Tarjeta, Titulo } from '../../componentes/base';
import { FilaMovimiento } from '../../componentes/FilaMovimiento';
import { Texto } from '../../componentes/Texto';
import { listarMovimientos, totalesDelMes } from '../../datos/db';
import { useRecargar } from '../../datos/sync';
import { montoConSigno } from '../../montos';
import { FECHA_LARGA, type Movimiento } from '../../movimientos';
import { useTema } from '../../tema';

function Resumen({ tipo, centimos }: { tipo: 'ingreso' | 'gasto'; centimos: number }) {
  const { c } = useTema();
  const entra = tipo === 'ingreso';
  const Icono = entra ? ArrowDownLeft : ArrowUpRight;
  return (
    <Tarjeta className="flex-1 p-3.5">
      <View className="flex-row items-center gap-1.5">
        <Icono size={16} color={entra ? c.entra : c.sale} />
        <Texto tono="suave" className="text-[13px]">
          {entra ? 'Entró este mes' : 'Salió este mes'}
        </Texto>
      </View>
      <Texto tono={entra ? 'entra' : 'sale'} peso="extra" className="text-xl" numeros>
        {montoConSigno(tipo, centimos)}
      </Texto>
    </Tarjeta>
  );
}

export default function Inicio() {
  const { c } = useTema();
  const [ultimos, setUltimos] = useState<Movimiento[]>([]);
  const [totales, setTotales] = useState({ entradas: 0, salidas: 0 });

  const cargar = useCallback(() => {
    setUltimos(listarMovimientos(3));
    setTotales(totalesDelMes());
  }, []);
  useRecargar(cargar);

  const hoy = FECHA_LARGA.format(new Date());
  return (
    <Pantalla>
      <View>
        <Texto tono="suave" className="text-sm">
          {hoy.charAt(0).toUpperCase() + hoy.slice(1)}
        </Texto>
        <Titulo>¿Me alcanza?</Titulo>
      </View>
      {/* shortcut: mensaje fijo; en la sesión 7 aquí va la proyección real */}
      <View
        className="gap-2.5 rounded-[20px] border border-borde p-5"
        style={{
          experimental_backgroundImage: `linear-gradient(160deg, ${c.hero} 0%, ${c.tarjeta} 65%)`,
          boxShadow: `0 0 32px ${c.glow}`,
        }}
      >
        <View className="flex-row items-center gap-1.5 self-start rounded-full bg-tarjeta px-2.5 py-1">
          <Sparkles size={16} color={c.brillo} />
          <Texto tono="brillo" peso="negrita" className="text-[13px]">
            Empezando
          </Texto>
        </View>
        <Texto peso="negrita" className="text-[22px] leading-7">
          Cuando entren tus primeros pagos, aquí te digo si te alcanza hasta fin de mes.
        </Texto>
      </View>
      <View className="flex-row gap-3">
        <Resumen tipo="ingreso" centimos={totales.entradas} />
        <Resumen tipo="gasto" centimos={totales.salidas} />
      </View>
      <View className="flex-row items-center justify-between">
        <Texto peso="negrita" className="text-lg" accessibilityRole="header">
          Lo último
        </Texto>
        <Pressable accessibilityRole="link" onPress={() => router.navigate('/movimientos')} className="min-h-11 justify-center">
          <Texto tono="brillo" peso="semi" className="text-sm">
            Ver todo
          </Texto>
        </Pressable>
      </View>
      <View className="gap-2">
        {ultimos.length === 0 ? (
          <Texto tono="suave" className="text-sm">
            Todavía no hay movimientos.
          </Texto>
        ) : (
          ultimos.map((m) => <FilaMovimiento key={m.id} movimiento={m} onPress={() => router.navigate('/movimientos')} />)
        )}
      </View>
    </Pantalla>
  );
}
