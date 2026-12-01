import { Fragment, useState } from 'react';
import { router } from 'expo-router';
import { ChevronRight, Info, LogOut, Trash2 } from 'lucide-react-native';
import { Aviso, Boton, Etiqueta, Interruptor, Opcion, Pantalla, Separador, Tarjeta, Titulo } from '../../componentes/base';
import { HojaInferior } from '../../componentes/HojaInferior';
import { SelectorTema } from '../../componentes/SelectorTema';
import { Texto } from '../../componentes/Texto';
import Storage from 'expo-sqlite/kv-store';
import { borrarCuenta, cerrarSesion } from '../../sesion';
import { useTema } from '../../tema';

// shortcut: lista corta y solo se recuerda; en la sesión 6 decide qué avisos lee el módulo de Kotlin
const APPS = ['Yape', 'Plin', 'BCP', 'Interbank', 'BBVA', 'Scotiabank'];

function AppLeida({ nombre }: { nombre: string }) {
  const clave = `leer:${nombre}`;
  const [activa, setActiva] = useState(() => Storage.getItemSync(clave) !== 'no');
  return (
    <Opcion texto={nombre}>
      <Interruptor
        etiqueta={`Leer avisos de ${nombre}`}
        valor={activa}
        onCambio={(v) => {
          setActiva(v);
          Storage.setItemSync(clave, v ? 'si' : 'no');
        }}
      />
    </Opcion>
  );
}

export default function Ajustes() {
  const { c } = useTema();
  const [acerca, setAcerca] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [errorBorrar, setErrorBorrar] = useState(false);

  async function salir() {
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
    <Pantalla>
      <Titulo>Ajustes</Titulo>
      <Etiqueta>APARIENCIA</Etiqueta>
      <SelectorTema />
      <Etiqueta>LECTURA AUTOMÁTICA</Etiqueta>
      <Tarjeta>
        {APPS.map((nombre, i) => (
          <Fragment key={nombre}>
            {i > 0 && <Separador />}
            <AppLeida nombre={nombre} />
          </Fragment>
        ))}
      </Tarjeta>
      <Etiqueta>CUENTA</Etiqueta>
      <Tarjeta>
        <Opcion texto="Acerca de LukIA" icono={Info} onPress={() => setAcerca(true)}>
          <ChevronRight size={20} color={c.suave} />
        </Opcion>
        <Separador />
        <Opcion texto="Cerrar sesión" icono={LogOut} onPress={salir} />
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
          Se borran tu cuenta y todo lo que LukIA guardó en el servidor. No se puede deshacer.
        </Texto>
        {errorBorrar && <Aviso texto="No pudimos borrarla. Revisa tu internet y prueba otra vez." />}
        <Boton texto={borrando ? 'Borrando…' : 'Sí, borrar mi cuenta'} onPress={confirmarBorrado} desactivado={borrando} />
        <Boton variante="secundario" texto="Cancelar" onPress={() => setBorrar(false)} desactivado={borrando} />
      </HojaInferior>
    </Pantalla>
  );
}
