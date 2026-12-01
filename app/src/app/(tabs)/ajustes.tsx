import { Fragment, useState } from 'react';
import { ChevronRight, Info } from 'lucide-react-native';
import { Etiqueta, Interruptor, Opcion, Pantalla, Separador, Tarjeta, Titulo } from '../../componentes/base';
import { HojaInferior } from '../../componentes/HojaInferior';
import { SelectorTema } from '../../componentes/SelectorTema';
import { Texto } from '../../componentes/Texto';
import { guardarAjuste, leerAjuste } from '../../datos/db';
import { useTema } from '../../tema';

// shortcut: lista corta y solo se recuerda; en la sesión 6 decide qué avisos lee el módulo de Kotlin
const APPS = ['Yape', 'Plin', 'BCP', 'Interbank', 'BBVA', 'Scotiabank'];

function AppLeida({ nombre }: { nombre: string }) {
  const clave = `leer:${nombre}`;
  const [activa, setActiva] = useState(() => leerAjuste(clave) !== 'no');
  return (
    <Opcion texto={nombre}>
      <Interruptor
        etiqueta={`Leer avisos de ${nombre}`}
        valor={activa}
        onCambio={(v) => {
          setActiva(v);
          guardarAjuste(clave, v ? 'si' : 'no');
        }}
      />
    </Opcion>
  );
}

export default function Ajustes() {
  const { c } = useTema();
  const [acerca, setAcerca] = useState(false);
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
    </Pantalla>
  );
}
