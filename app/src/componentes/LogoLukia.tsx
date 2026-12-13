import { useEffect } from 'react';
import Animated, {
  Easing, interpolate, useAnimatedProps, useSharedValue, withDelay, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';

// El logo es una constelación: tres estrellas unidas por líneas y una estrella de cuatro puntas arriba
const LINEAS = 'M34 27 34 72 70.7 72 45.5 60.5 34 27M45.5 60.5 34 72';
const LARGO = 162; // largo total de LINEAS, para dibujarlas de a poco
const PUNTOS = [
  { cx: 34, cy: 72 },
  { cx: 45.5, cy: 60.5 },
  { cx: 70.7, cy: 72 },
];
const ESTRELLA = 'M34 15 36.5 24.5 46 27 36.5 29.5 34 39 31.5 29.5 22 27 31.5 24.5z';

const LineasAnimadas = Animated.createAnimatedComponent(Path);
const PuntoAnimado = Animated.createAnimatedComponent(Circle);
const EstrellaAnimada = Animated.createAnimatedComponent(Path);
const ARMAR = 1100; // ms hasta que el logo queda completo

export function Logo({ tamano = 132 }: { tamano?: number }) {
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 100 100" accessibilityLabel="Logo de LukIA">
      <G stroke="#A78BFA" strokeWidth={2.5} fill="none" strokeLinecap="round">
        <Path d={LINEAS} />
      </G>
      <G fill="#EDE9FE" stroke="#8B5CF6" strokeWidth={2.5}>
        {PUNTOS.map((p) => (
          <Circle key={p.cx} {...p} r={4.5} />
        ))}
      </G>
      <Path d={ESTRELLA} fill="#8B5CF6" />
    </Svg>
  );
}

/**
 * El logo se arma solo: aparecen las tres estrellas moradas una tras otra, se unen con líneas
 * y la estrella de arriba titila mientras se espera.
 * Corre en el hilo de la interfaz (Reanimated): no se traba aunque JavaScript esté ocupado leyendo.
 * Con "Quitar animaciones" de Android, Reanimated lo muestra completo y quieto.
 */
export function LogoAnimado({ tamano = 120 }: { tamano?: number }) {
  const armado = useSharedValue(0);
  const brillo = useSharedValue(1);

  useEffect(() => {
    armado.value = withTiming(1, { duration: ARMAR, easing: Easing.out(Easing.cubic) });
    brillo.value = withDelay(
      ARMAR,
      withRepeat(withSequence(withTiming(0.45, { duration: 700 }), withTiming(1, { duration: 700 })), -1),
    );
  }, [armado, brillo]);

  // cada estrella crece con un pequeño rebote, un poco después de la anterior
  const punto0 = useAnimatedProps(() => ({ r: interpolate(armado.value, [0, 0.12, 0.2], [0, 6, 4.5], 'clamp') }));
  const punto1 = useAnimatedProps(() => ({ r: interpolate(armado.value, [0.1, 0.22, 0.3], [0, 6, 4.5], 'clamp') }));
  const punto2 = useAnimatedProps(() => ({ r: interpolate(armado.value, [0.2, 0.32, 0.4], [0, 6, 4.5], 'clamp') }));
  const lineas = useAnimatedProps(() => ({ strokeDashoffset: interpolate(armado.value, [0.3, 0.8], [LARGO, 0], 'clamp') }));
  const estrella = useAnimatedProps(() => ({
    opacity: interpolate(armado.value, [0.7, 1], [0, 1], 'clamp') * brillo.value,
  }));
  const puntos = [punto0, punto1, punto2];

  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 100 100" accessibilityLabel="Logo de LukIA">
      <LineasAnimadas
        d={LINEAS}
        stroke="#A78BFA"
        strokeWidth={2.5}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={LARGO}
        animatedProps={lineas}
      />
      {PUNTOS.map((p, i) => (
        <PuntoAnimado key={p.cx} {...p} r={0} fill="#EDE9FE" stroke="#8B5CF6" strokeWidth={2.5} animatedProps={puntos[i]} />
      ))}
      <EstrellaAnimada d={ESTRELLA} fill="#8B5CF6" opacity={0} animatedProps={estrella} />
    </Svg>
  );
}
