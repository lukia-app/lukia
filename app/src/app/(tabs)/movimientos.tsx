import { useCallback, useMemo, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Boton, Chip, Interruptor, Opcion, Pantalla, Tarjeta, Titulo } from '../../componentes/base';
import { FilaMovimiento } from '../../componentes/FilaMovimiento';
import { ChipsDeCategoria } from '../../componentes/ChipsDeCategoria';
import { HojaInferior } from '../../componentes/HojaInferior';
import { LogoMedio } from '../../componentes/LogoMedio';
import { Texto } from '../../componentes/Texto';
import { IconoCategoria } from '../../categorias';
import { borrarMovimiento, cambiarCategoria, listarMovimientos, listarPases } from '../../datos/db';
import { esPagoDe, fijoDe, leerFijos, ponerFijo, quitarFijo } from '../../fijos';
import { sincronizar, useRecargar } from '../../datos/sync';
import { formatearMonto, montoConSigno } from '../../montos';
import { agruparPorDia, FECHA_LARGA, filtrar, HORA, nombreDeMovimiento, origenDeMovimiento, type Filtro, type Movimiento } from '../../movimientos';
import { useTema } from '../../tema';
import { AVISO_CONSTANCIAS } from '../../avisos';
import LukiaNotificaciones from '../../../modules/lukia-notificaciones';

const FILTROS: [Filtro, string][] = [
  ['todo', 'Todo'],
  ['entra', 'Entradas'],
  ['sale', 'Salidas'],
];

export default function Movimientos() {
  const { c } = useTema();
  const [todos, setTodos] = useState<Movimiento[]>([]);
  const [pases, setPases] = useState<{ fecha: string; centimos: number }[]>([]);
  const [filtro, setFiltro] = useState<Filtro | 'pases'>('todo');
  const [abierto, setAbierto] = useState<Movimiento | null>(null);
  const [categoria, setCategoria] = useState('');
  const [fijo, setFijo] = useState(false);
  // null: modo normal; un Set: marcando movimientos para borrar varios a la vez
  const [marcados, setMarcados] = useState<Set<string> | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [seguro, setSeguro] = useState(false); // borrar uno pide un segundo toque: está justo debajo de Guardar

  const cargar = useCallback(() => {
    setTodos(listarMovimientos());
    setPases(listarPases());
  }, []);
  useRecargar(cargar);

  // marcando para borrar: atrás cancela la selección, y salir de la pestaña también (que no quede nada marcado sin ver)
  const marcando = marcados !== null;
  useFocusEffect(
    useCallback(() => {
      if (!marcando) return;
      const s = BackHandler.addEventListener('hardwareBackPress', () => (setMarcados(null), true));
      return () => s.remove();
    }, [marcando]),
  );
  useFocusEffect(useCallback(() => () => setMarcados(null), []));

  const porRevisar = useMemo(() => filtrar(todos, 'revisar').length, [todos]);
  // Si se revisó lo último pendiente, el chip "Revisar" desaparece: se vuelve a mostrar todo.
  const filtroVisible = filtro === 'revisar' && porRevisar === 0 ? 'todo' : filtro;
  const dias = useMemo(
    () => (filtroVisible === 'pases' ? [] : agruparPorDia(filtrar(todos, filtroVisible))),
    [todos, filtroVisible],
  );

  function abrir(m: Movimiento) {
    setAbierto(m);
    setSeguro(false);
    setCategoria(m.por_revisar ? '' : m.categoria);
    setFijo(leerFijos().some((f) => esPagoDe(f, m)));
  }

  // desde Inicio, tocar un movimiento lo abre aquí directo (no solo la lista).
  // Se ajusta al cambiar el parámetro, durante el render (patrón de React, sin efecto).
  const { ver } = useLocalSearchParams<{ ver?: string }>();
  const [visto, setVisto] = useState<string>();
  if (ver !== visto) {
    setVisto(ver);
    const m = ver ? listarMovimientos().find((x) => x.id === ver) : undefined;
    if (m) abrir(m);
  }
  function cerrar() {
    setAbierto(null);
    if (ver) router.setParams({ ver: undefined }); // así, tocar el mismo otra vez desde Inicio lo vuelve a abrir
  }

  function guardar() {
    if (abierto && categoria) {
      cambiarCategoria(abierto.id, categoria);
      const suyo = fijoDe(abierto);
      const eraFijo = leerFijos().some((f) => esPagoDe(f, abierto));
      if (suyo && fijo !== eraFijo) {
        if (fijo) ponerFijo(suyo);
        else quitarFijo(suyo.nombre);
      }
      setTodos((lista) => lista.map((m) => (m.id === abierto.id ? { ...m, categoria, por_revisar: 0 } : m)));
      sincronizar();
    }
    cerrar();
  }

  // para lo que la lectura automática leyó mal (publicidad, pagos de otra cuenta)
  function borrar() {
    if (!seguro) return setSeguro(true);
    if (abierto) {
      borrarMovimiento(abierto.id);
      setTodos((lista) => lista.filter((m) => m.id !== abierto.id));
      sincronizar();
    }
    cerrar();
  }

  // al cambiar de filtro se deja de seleccionar: no se borra lo que ya no se ve
  function cambiarFiltro(f: Filtro | 'pases') {
    setFiltro(f);
    setMarcados(null);
  }

  function marcar(id: string) {
    setMarcados((antes) => {
      const nuevos = new Set(antes);
      if (!nuevos.delete(id)) nuevos.add(id);
      return nuevos;
    });
  }

  function borrarMarcados() {
    if (marcados) {
      marcados.forEach(borrarMovimiento);
      setTodos((lista) => lista.filter((m) => !marcados.has(m.id)));
      sincronizar();
    }
    setConfirmar(false);
    setMarcados(null);
  }

  const cuantos = marcados?.size ?? 0;
  const nMovimientos = cuantos === 1 ? '1 movimiento' : `${cuantos} movimientos`;

  return (
    <Pantalla conBarra>
      <Titulo>Movimientos</Titulo>
      <View accessibilityLabel="Filtrar" className="flex-row flex-wrap gap-2">
        {FILTROS.map(([valor, texto]) => (
          <Chip key={valor} texto={texto} activo={filtroVisible === valor} onPress={() => cambiarFiltro(valor)} />
        ))}
        {porRevisar > 0 && (
          <Chip texto={`Revisar ${porRevisar}`} revisar activo={filtroVisible === 'revisar'} onPress={() => cambiarFiltro('revisar')} />
        )}
        {pases.length > 0 && (
          <Chip texto="Entre tus cuentas" activo={filtroVisible === 'pases'} onPress={() => cambiarFiltro('pases')} />
        )}
        {filtroVisible !== 'pases' && dias.length > 0 && (
          <Chip
            texto={marcados ? 'Cancelar' : 'Seleccionar'}
            activo={!!marcados}
            onPress={() => setMarcados(marcados ? null : new Set())}
          />
        )}
      </View>
      {marcados && (
        <Boton
          texto={cuantos ? `Borrar ${nMovimientos}` : 'Toca los que quieras borrar'}
          onPress={() => setConfirmar(true)}
          desactivado={!cuantos}
        />
      )}
      {filtroVisible === 'pases' && (
        <View className="gap-2">
          <Texto tono="suave" className="text-sm">
            Plata que pasó de una cuenta tuya a otra. No cuenta como gasto ni como ingreso.
          </Texto>
          {pases.map((p, i) => (
            <View key={i} className="flex-row items-center justify-between rounded-2xl border border-borde bg-tarjeta px-3 py-3">
              <Texto className="text-[15px]">
                {FECHA_LARGA.format(new Date(p.fecha))} · {HORA.format(new Date(p.fecha))}
              </Texto>
              <Texto tono="suave" peso="negrita" className="text-[15px]" numeros>
                {formatearMonto(p.centimos)}
              </Texto>
            </View>
          ))}
        </View>
      )}
      {filtroVisible !== 'pases' && dias.length === 0 && (
        <Texto tono="suave" className="text-base">
          {todos.length === 0
            ? LukiaNotificaciones
              ? 'Aún no hay movimientos. Cuando pagues o te paguen, aparecerán aquí.'
              : `Aún no hay movimientos. ${AVISO_CONSTANCIAS} El efectivo, con el botón +.`
            : 'No hay movimientos con este filtro.'}
        </Texto>
      )}
      {dias.map((dia) => (
        <View key={dia.clave} className="gap-2">
          <View className="mt-1 flex-row justify-between">
            <Texto tono="suave" peso="negrita" className="text-[13px] tracking-wide">
              {dia.titulo}
            </Texto>
            <Texto tono="suave" peso="negrita" className="text-[13px]" numeros>
              {[dia.salidas && `− ${formatearMonto(dia.salidas)}`, dia.entradas && `+ ${formatearMonto(dia.entradas)}`]
                .filter(Boolean)
                .join(' · ')}
            </Texto>
          </View>
          {dia.movimientos.map((m) => (
            <FilaMovimiento
              key={m.id}
              movimiento={m}
              pista={marcados ? undefined : 'Cambiar la categoría. Mantén presionado para elegir varios'}
              seleccionada={marcados ? marcados.has(m.id) : undefined}
              onPress={() => (marcados ? marcar(m.id) : abrir(m))}
              onLongPress={() => (marcados ? marcar(m.id) : setMarcados(new Set([m.id])))}
            />
          ))}
        </View>
      ))}

      <HojaInferior visible={!!abierto} onCerrar={cerrar}>
        {abierto && (
          <>
            <View className="flex-row items-center gap-3">
              <View className="h-11 w-11 items-center justify-center rounded-xl bg-alta">
                <IconoCategoria categoria={abierto.categoria} color={c.brillo} />
              </View>
              <View className="flex-1">
                <Texto peso="negrita" className="text-lg" numberOfLines={2} accessibilityRole="header">
                  {nombreDeMovimiento(abierto)}
                </Texto>
                <View className="flex-row items-center gap-1.5">
                  <LogoMedio origen={origenDeMovimiento(abierto)} tamano={18} />
                  <Texto tono="suave" className="flex-1 text-[13px]">
                    {`${origenDeMovimiento(abierto)} · ${FECHA_LARGA.format(new Date(abierto.fecha))}, ${HORA.format(new Date(abierto.fecha))}`}
                  </Texto>
                </View>
              </View>
              <Texto tono={abierto.tipo === 'ingreso' ? 'entra' : 'sale'} peso="extra" className="text-lg" numeros>
                {montoConSigno(abierto.tipo, abierto.centimos)}
              </Texto>
            </View>
            <ChipsDeCategoria tipo={abierto.tipo} elegida={categoria} onElegir={setCategoria} />
            {fijoDe(abierto) && (
              <Tarjeta>
                <Opcion texto="Lo pago todos los meses">
                  <Interruptor etiqueta="Lo pago todos los meses" valor={fijo} onCambio={setFijo} />
                </Opcion>
              </Tarjeta>
            )}
            <Boton texto="Guardar" onPress={guardar} desactivado={!categoria} />
            <Boton
              variante="secundario"
              texto={seguro ? 'Sí, borrar (no se puede deshacer)' : 'Borrar este movimiento'}
              onPress={borrar}
            />
          </>
        )}
      </HojaInferior>

      <HojaInferior visible={confirmar} onCerrar={() => setConfirmar(false)}>
        <Texto peso="negrita" className="text-lg" accessibilityRole="header">
          ¿Borrar {nMovimientos}?
        </Texto>
        <Texto tono="suave" className="text-sm leading-5">
          Se borran de tu lista y de tus reportes. No se puede deshacer.
        </Texto>
        <Boton texto="Sí, borrar" onPress={borrarMarcados} />
        <Boton variante="secundario" texto="Cancelar" onPress={() => setConfirmar(false)} />
      </HojaInferior>
    </Pantalla>
  );
}
