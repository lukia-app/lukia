import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { useTema } from '../tema';
import { Texto } from './Texto';

const CADA = 2500; // ms en cada paso

/** Tres puntos que laten uno tras otro: que se note que sigue trabajando. */
function Puntos() {
  const { c } = useTema();
  const [valor] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const vuelta = Animated.loop(Animated.timing(valor, { toValue: 3, duration: 1200, useNativeDriver: true }));
    vuelta.start();
    return () => vuelta.stop();
  }, [valor]);
  return (
    <View className="flex-row gap-1.5">
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          className="h-2.5 w-2.5 rounded-full"
          style={{
            backgroundColor: c.brillo,
            opacity: valor.interpolate({ inputRange: [i, i + 0.5, i + 1], outputRange: [0.3, 1, 0.3], extrapolate: 'clamp' }),
          }}
        />
      ))}
    </View>
  );
}

/**
 * Lo que está haciendo la app mientras espera: muestra cada paso un rato y se queda en el último.
 * Los pasos son una aproximación (no se sabe en qué va el servidor), en el orden en que suelen pasar.
 */
export function Esperando({ pasos, className = '' }: { pasos: string[]; className?: string }) {
  const [paso, setPaso] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setPaso((p) => Math.min(p + 1, pasos.length - 1)), CADA);
    return () => clearInterval(t);
  }, [pasos.length]);
  return (
    <View className={`flex-row items-center gap-3 ${className}`} accessibilityLiveRegion="polite">
      <Puntos />
      <Texto tono="suave" className="flex-1 text-sm">
        {pasos[paso]}
      </Texto>
    </View>
  );
}
