import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { ArrowDownLeft, ArrowUpRight, Check, ChevronRight, Sparkles, TriangleAlert, Wallet } from 'lucide-react-native';
import LukiaNotificaciones from '../../../modules/lukia-notificaciones';
import { calcularAlcance, type Alcance } from '../../alcanza';
import { AVISO_CONSTANCIAS, avisoDeLectura } from '../../avisos';
import { Aviso, Boton, Campo, Pantalla, Tarjeta, Titulo } from '../../componentes/base';
import { FilaMovimiento } from '../../componentes/FilaMovimiento';
import { PagosFijos } from '../../componentes/PagosFijos';
import { HojaInferior } from '../../componentes/HojaInferior';
import { AvatarLukia, TarjetaPlan } from '../../componentes/Lukia';
import { Texto } from '../../componentes/Texto';
import { TopeDelMes } from '../../componentes/TopeDelMes';
import { CLAVE_CONSTANCIAS, datosAlcanza, guardarSaldo, listarMovimientos } from '../../datos/db';
import type { EstadoFijos } from '../../fijos';
import { useRecargar } from '../../datos/sync';
import { leerPlanes, type Plan } from '../../lukia';
import { formatearMonto, leerMonto, montoConSigno } from '../../montos';
import { FECHA_LARGA, type Movimiento } from '../../movimientos';
import { useTema } from '../../tema';

const ESTADOS = {
  empezando: { texto: 'Empezando', tono: 'brillo', Icono: Sparkles },
  bien: { texto: 'Te alcanza', tono: 'entra', Icono: Check },
  ojo: { texto: 'Ojo', tono: 'aviso', Icono: TriangleAlert },
} as const;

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

function cuantoFalta(dias: number): string {
  return dias === 0 ? 'hoy acaba el mes' : dias === 1 ? 'falta 1 día' : `faltan ${dias} días`;
}

export default function Inicio() {
  const { c } = useTema();
  const [ultimos, setUltimos] = useState<Movimiento[]>([]);
  const [totales, setTotales] = useState({ entradas: 0, salidas: 0 });
  const [alcance, setAlcance] = useState<Alcance | null>(null);
  const [fijos, setFijos] = useState<EstadoFijos>();
  const [hoja, setHoja] = useState(false);
  const [saldoEscrito, setSaldoEscrito] = useState('');
  const [errorSaldo, setErrorSaldo] = useState(false);
  const [lectura, setLectura] = useState<string | null>(null);
  const [planes, setPlanes] = useState<Plan[]>([]);

  const cargar = useCallback(() => {
    const datos = datosAlcanza();
    setUltimos(listarMovimientos(3));
    if (LukiaNotificaciones) setLectura(avisoDeLectura(LukiaNotificaciones.tienePermiso(), LukiaNotificaciones.ultimoAviso()));
    else setLectura(Storage.getItemSync(CLAVE_CONSTANCIAS) === 'si' ? null : AVISO_CONSTANCIAS);
    setTotales(datos.mes);
    setPlanes(leerPlanes().reverse());
    setFijos(datos.fijos);
    setAlcance(calcularAlcance(datos));
  }, []);
  useRecargar(cargar);

  function abrirHoja() {
    setSaldoEscrito('');
    setErrorSaldo(false);
    setHoja(true);
  }

  function guardar() {
    const centimos = leerMonto(saldoEscrito);
    if (centimos === null) return setErrorSaldo(true);
    guardarSaldo(centimos);
    setHoja(false);
    cargar();
  }

  const hoy = FECHA_LARGA.format(new Date());
  const estado = ESTADOS[alcance?.estado ?? 'empezando'];
  return (
    <Pantalla conBarra>
      <View>
        <Texto tono="suave" className="text-sm">
          {hoy.charAt(0).toUpperCase() + hoy.slice(1)}
        </Texto>
        <Titulo>¿Me alcanza?</Titulo>
      </View>
      {lectura && <Aviso texto={lectura} accion={LukiaNotificaciones ? 'Revisar' : 'Ver cómo'} onAccion={() => router.push('/activar')} />}
      <View
        className="gap-2.5 rounded-[20px] border border-borde p-5"
        style={{
          experimental_backgroundImage: `linear-gradient(160deg, ${c.hero} 0%, ${c.tarjeta} 65%)`,
          boxShadow: `0 0 32px ${c.glow}`,
        }}
      >
        <View className="flex-row items-center gap-1.5 self-start rounded-full bg-tarjeta px-2.5 py-1">
          <estado.Icono size={16} color={c[estado.tono]} />
          <Texto tono={estado.tono} peso="negrita" className="text-[13px]">
            {estado.texto}
          </Texto>
        </View>
        <Texto peso="negrita" className="text-[22px] leading-[29px]" accessibilityRole="summary">
          {alcance?.mensaje}
        </Texto>
        {alcance && alcance.estado !== 'empezando' && (
          <Texto tono="suave" className="text-sm">
            Gastas unos{' '}
            <Texto peso="negrita" numeros>
              {formatearMonto(alcance.ritmo)}
            </Texto>{' '}
            al día ·{' '}
            {alcance.saldoHoy === null ? cuantoFalta(alcance.diasQueFaltan) : `tienes ${formatearMonto(alcance.saldoHoy)}`}
          </Texto>
        )}
        {!!alcance?.porPagar && alcance.estado !== 'empezando' && (
          <Texto tono="suave" className="text-sm">
            Ya aparté{' '}
            <Texto peso="negrita" numeros>
              {formatearMonto(alcance.porPagar)}
            </Texto>{' '}
            de los pagos fijos que te faltan.
          </Texto>
        )}
        <Boton variante="secundario" texto="Ajustar con mi saldo" icono={<Wallet size={20} color={c.texto} />} onPress={abrirHoja} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Abre el chat con Lukia"
        onPress={() => router.push('/lukia')}
        className="flex-row items-center gap-3 overflow-hidden rounded-2xl border border-borde bg-tarjeta p-4"
        android_ripple={{ color: c.glow, foreground: true }}
      >
        <AvatarLukia tamano={44} />
        <View className="flex-1">
          <Texto peso="negrita" className="text-base">
            Pregúntale a Lukia
          </Texto>
          <Texto tono="suave" className="text-[13px]">
            Gráficos, cómo llegas a fin de mes y planes de ahorro.
          </Texto>
        </View>
        <ChevronRight size={20} color={c.suave} />
      </Pressable>
      {planes.length > 0 && (
        <View className="gap-2">
          <Texto peso="negrita" className="text-lg" accessibilityRole="header">
            Tus planes
          </Texto>
          {planes.map((p) => (
            <TarjetaPlan key={p.id} plan={p} />
          ))}
        </View>
      )}
      {fijos && <PagosFijos estado={fijos} onCambio={cargar} />}
      <View className="flex-row gap-3">
        <Resumen tipo="ingreso" centimos={totales.entradas} />
        <Resumen tipo="gasto" centimos={totales.salidas} />
      </View>
      <TopeDelMes gastado={totales.salidas} />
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
          ultimos.map((m) => <FilaMovimiento key={m.id} movimiento={m} conFecha onPress={() => router.navigate({ pathname: '/movimientos', params: { ver: m.id } })} />)
        )}
      </View>
      <HojaInferior visible={hoja} onCerrar={() => setHoja(false)}>
        <Texto peso="negrita" className="text-lg" accessibilityRole="header">
          ¿Cuánta plata tienes ahora?
        </Texto>
        <Texto tono="suave" className="text-sm leading-5">
          Suma lo que tienes en Yape, en tus tarjetas y en efectivo. Desde ahora cuento lo que entra y sale.
        </Texto>
        <Campo
          enHoja
          etiqueta="Tu plata hoy (S/)"
          value={saldoEscrito}
          onChangeText={(t) => {
            setSaldoEscrito(t);
            setErrorSaldo(false);
          }}
          onSubmitEditing={guardar}
          keyboardType="decimal-pad"
          placeholder="120.50"
          maxLength={9}
          returnKeyType="done"
        />
        {errorSaldo && <Aviso texto="Escríbelo con números, por ejemplo 120.50." />}
        <Boton texto="Guardar" onPress={guardar} />
      </HojaInferior>
    </Pantalla>
  );
}
