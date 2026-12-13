import { Fragment, useEffect, useState } from 'react';
import { AppState, ToastAndroid, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, CirclePlus, Info, LogOut, Share2, Trash2 } from 'lucide-react-native';
import LukiaConstancias from '../../../modules/lukia-constancias';
import LukiaNotificaciones from '../../../modules/lukia-notificaciones';
import { Aviso, Boton, Chip, Etiqueta, Interruptor, Opcion, Pantalla, Separador, Tarjeta, Titulo } from '../../componentes/base';
import { HojaInferior } from '../../componentes/HojaInferior';
import { SelectorTema } from '../../componentes/SelectorTema';
import { Texto } from '../../componentes/Texto';
import { APPS } from '../../avisos';
import { appLeida, ponerAppLeida } from '../../datos/avisos';
import { dejarDeLeerCorreos, leeCorreos, permitirCorreos } from '../../datos/correos';
import { contarPendientes } from '../../datos/db';
import { sincronizar } from '../../datos/sync';
import { guardarRecordatorio, HORAS, leerRecordatorio, permisoDeAvisos, type Recordatorio } from '../../recordatorio';
import { borrarCuenta, cerrarSesion } from '../../sesion';
import { useTema } from '../../tema';

function AppLeida({ nombre }: { nombre: string }) {
  const [activa, setActiva] = useState(() => appLeida(nombre));
  return (
    <Opcion texto={nombre}>
      <Interruptor
        etiqueta={`Leer avisos de ${nombre}`}
        valor={activa}
        onCambio={(v) => {
          setActiva(v);
          ponerAppLeida(nombre, v);
        }}
      />
    </Opcion>
  );
}

function CorreosDelBanco() {
  const [activa, setActiva] = useState(leeCorreos);
  return (
    <Opcion texto="Correos del banco">
      <Interruptor
        etiqueta="Leer los correos del banco"
        valor={activa}
        onCambio={async (v) => {
          if (!v) {
            dejarDeLeerCorreos();
            return setActiva(false);
          }
          const dado = await permitirCorreos().catch((e) => (console.warn('No se pudo dar permiso de Gmail', e?.code), false));
          setActiva(dado);
          if (dado) sincronizar(); // trae los correos de los últimos días
        }}
      />
    </Opcion>
  );
}

function RecordatorioEfectivo() {
  const [r, setR] = useState(leerRecordatorio);
  // sin el permiso de Android el aviso nunca sale: el interruptor no puede decir "encendido"
  const [permiso, setPermiso] = useState(true);
  useEffect(() => {
    const revisar = () => permisoDeAvisos().then(setPermiso, () => {});
    revisar();
    const s = AppState.addEventListener('change', (e) => e === 'active' && revisar()); // al volver de los ajustes
    return () => s.remove();
  }, []);
  function cambiar(nuevo: Recordatorio) {
    setR(nuevo);
    guardarRecordatorio(nuevo).catch(console.warn);
  }
  async function encender(v: boolean) {
    if (v && !permiso && !(await permisoDeAvisos(true))) return; // fue a los ajustes del celular
    setPermiso(true);
    cambiar({ ...r, encendido: v });
  }
  const encendido = r.encendido && permiso;
  return (
    <Tarjeta>
      <Opcion texto="Avisarme cada noche">
        <Interruptor etiqueta="Recordatorio de efectivo" valor={encendido} onCambio={encender} />
      </Opcion>
      {r.encendido && !permiso && (
        <Texto tono="suave" className="px-4 pb-4 text-sm">
          Las notificaciones de LukIA están apagadas en tu celular. Enciende el interruptor para activarlas.
        </Texto>
      )}
      {encendido && (
        <>
          <Separador />
          <View accessibilityRole="radiogroup" accessibilityLabel="Hora del recordatorio" className="flex-row flex-wrap gap-2 p-4">
            {HORAS.map((hora) => (
              <Chip key={hora} rol="radio" texto={`${hora}:00`} activo={r.hora === hora} onPress={() => cambiar({ ...r, hora })} />
            ))}
          </View>
        </>
      )}
    </Tarjeta>
  );
}

/** Android muestra su propia pregunta; si ya estaba puesto, también cuenta como sí. */
async function ponerMosaico() {
  const puesto = await LukiaConstancias?.ofrecerMosaico().catch((e) => (console.warn(e), false));
  if (puesto) ToastAndroid.show('Listo: baja la cortina de arriba y toca "Anotar gasto"', ToastAndroid.LONG);
}

export default function Ajustes() {
  const { c } = useTema();
  const [acerca, setAcerca] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [errorBorrar, setErrorBorrar] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [sinSubir, setSinSubir] = useState(0);

  async function salir() {
    if (saliendo) return;
    setSaliendo(true);
    await sincronizar(); // lo que no se suba se pierde al limpiar el celular
    const pendientes = contarPendientes();
    setSaliendo(false);
    if (pendientes > 0) setSinSubir(pendientes);
    else await salirYa();
  }

  async function salirYa() {
    setSinSubir(0);
    await cerrarSesion().catch(console.warn); // el token se borra antes de lo que puede fallar
    router.replace('/bienvenida');
  }

  async function confirmarBorrado() {
    setBorrando(true);
    setErrorBorrar(false);
    try {
      await borrarCuenta();
      setBorrar(false);
      router.replace('/bienvenida');
    } catch (e) {
      console.warn(e);
      setErrorBorrar(true);
    } finally {
      setBorrando(false);
    }
  }

  return (
    <Pantalla conBarra>
      <Titulo>Ajustes</Titulo>
      <Etiqueta>APARIENCIA</Etiqueta>
      <SelectorTema />
      <Etiqueta>LECTURA AUTOMÁTICA</Etiqueta>
      <Tarjeta>
        {LukiaNotificaciones ? (
          APPS.map(({ nombre }, i) => (
            <Fragment key={nombre}>
              {i > 0 && <Separador />}
              <AppLeida nombre={nombre} />
            </Fragment>
          ))
        ) : (
          <Opcion texto="Cómo anotar con tu constancia" icono={Share2} onPress={() => router.push('/activar')}>
            <ChevronRight size={20} color={c.suave} />
          </Opcion>
        )}
        <Separador />
        <CorreosDelBanco />
      </Tarjeta>
      {LukiaConstancias?.puedeOfrecerMosaico && (
        <>
          <Etiqueta>ANOTAR MÁS RÁPIDO</Etiqueta>
          <Tarjeta>
            <Opcion texto="Botón en los ajustes rápidos" icono={CirclePlus} onPress={ponerMosaico}>
              <ChevronRight size={20} color={c.suave} />
            </Opcion>
          </Tarjeta>
        </>
      )}
      <Etiqueta>RECORDATORIO DE EFECTIVO</Etiqueta>
      <RecordatorioEfectivo />
      <Etiqueta>CUENTA</Etiqueta>
      <Tarjeta>
        <Opcion texto="Acerca de LukIA" icono={Info} onPress={() => setAcerca(true)}>
          <ChevronRight size={20} color={c.suave} />
        </Opcion>
        <Separador />
        <Opcion texto={saliendo ? 'Guardando tus cambios…' : 'Cerrar sesión'} icono={LogOut} onPress={salir} />
        <Separador />
        <Opcion
          texto="Borrar mi cuenta"
          icono={Trash2}
          onPress={() => {
            setErrorBorrar(false);
            setBorrar(true);
          }}
        />
      </Tarjeta>
      <HojaInferior visible={acerca} onCerrar={() => setAcerca(false)}>
        <Texto peso="negrita" className="text-lg" accessibilityRole="header">
          Acerca de LukIA
        </Texto>
        <Texto tono="suave" className="text-sm leading-5">
          LukIA continúa el trabajo futuro propuesto por Grados-Espinoza (2025) sobre apps de finanzas para universitarios:
          más ayuda de la IA, mejor diseño y análisis de tendencias.
        </Texto>
      </HojaInferior>
      <HojaInferior visible={borrar} onCerrar={() => !borrando && setBorrar(false)}>
        <Texto peso="negrita" className="text-lg" accessibilityRole="header">
          ¿Borrar tu cuenta?
        </Texto>
        <Texto tono="suave" className="text-sm leading-5">
          Se borran tu cuenta, todo lo que LukIA guardó en el servidor y lo que hay en este celular. No se puede deshacer.
        </Texto>
        {errorBorrar && <Aviso texto="No pudimos borrarla. Revisa tu internet y prueba otra vez." />}
        <Boton texto={borrando ? 'Borrando…' : 'Sí, borrar mi cuenta'} onPress={confirmarBorrado} desactivado={borrando} />
        <Boton variante="secundario" texto="Cancelar" onPress={() => setBorrar(false)} desactivado={borrando} />
      </HojaInferior>
      <HojaInferior visible={sinSubir > 0} onCerrar={() => setSinSubir(0)}>
        <Texto peso="negrita" className="text-lg" accessibilityRole="header">
          ¿Salir sin guardar tus cambios?
        </Texto>
        <Texto tono="suave" className="text-sm leading-5">
          {sinSubir === 1 ? 'Tienes 1 cambio' : `Tienes ${sinSubir} cambios`} que aún no llegan al servidor. Revisa tu internet;
          si sales ahora, se pierden.
        </Texto>
        <Boton texto="Salir igual" onPress={salirYa} />
        <Boton variante="secundario" texto="Cancelar" onPress={() => setSinSubir(0)} />
      </HojaInferior>
    </Pantalla>
  );
}
