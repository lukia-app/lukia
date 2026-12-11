import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Moon, Smartphone, Sun } from 'lucide-react-native';
import { elegirTema, temaGuardado, useTema, type Preferencia } from '../tema';
import { Texto } from './Texto';

const OPCIONES = [
  { valor: 'oscuro', texto: 'Oscuro', Icono: Moon },
  { valor: 'claro', texto: 'Claro', Icono: Sun },
  { valor: 'sistema', texto: 'Sistema', Icono: Smartphone },
] as const;

export function SelectorTema() {
  const { c } = useTema();
  const [elegido, setElegido] = useState<Preferencia>(temaGuardado);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Tema" className="flex-row gap-1 rounded-full bg-alta p-1">
      {OPCIONES.map(({ valor, texto, Icono }) => {
        const activo = elegido === valor;
        return (
          <Pressable
            key={valor}
            accessibilityRole="radio"
            accessibilityState={{ checked: activo }}
            onPress={() => {
              setElegido(valor);
              elegirTema(valor);
            }}
            className={`min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-full ${activo ? 'bg-tarjeta' : ''}`}
            style={activo && { boxShadow: '0 1px 4px rgba(0,0,0,0.15)' }}
          >
            <Icono size={16} color={activo ? c.texto : c.suave} />
            <Texto tono={activo ? 'texto' : 'suave'} peso="semi" className="text-sm">
              {texto}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
}
