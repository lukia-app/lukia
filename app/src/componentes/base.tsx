import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Switch, TextInput, View, type TextInputProps, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TriangleAlert, type LucideIcon } from 'lucide-react-native';
import { colores } from '../colores';
import { useTema } from '../tema';
import { Texto } from './Texto';

/** Fondo, márgenes y scroll de cada pantalla. `conBarra`: la barra de pestañas ya deja libre el borde de abajo. */
export function Pantalla({ children, conBarra }: { children: ReactNode; conBarra?: boolean }) {
  return (
    <SafeAreaView className="flex-1 bg-fondo" edges={conBarra ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}>
      {/* con el teclado abierto, los botones de abajo suben en vez de quedar tapados, y se tocan al primer intento */}
      {/* 'padding', como el chat: con 'height' el celular (edge-to-edge) no achicaba la pantalla y Guardar quedaba tapado */}
      <KeyboardAvoidingView className="flex-1" behavior="padding">
        <ScrollView
          // con la barra de pestañas, la burbuja de Lukia flota abajo a la derecha: el final de la lista tiene que pasar por encima
          // en una tableta o un plegable abierto, una columna centrada: las filas de lado a lado no se leen
          contentContainerClassName={`w-full max-w-[640px] grow gap-4 self-center px-5 pt-6 ${conBarra ? 'pb-28' : 'pb-8'}`}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Titulo({ children }: { children: ReactNode }) {
  return (
    <Texto peso="negrita" className="text-[26px] leading-[34px]" accessibilityRole="header">
      {children}
    </Texto>
  );
}

export function Etiqueta({ children, tono = 'suave' }: { children: ReactNode; tono?: 'suave' | 'brillo' }) {
  return (
    <Texto tono={tono} peso="negrita" className="mt-1.5 text-[13px] tracking-wide">
      {children}
    </Texto>
  );
}

export function Tarjeta({ className, ...props }: ViewProps) {
  return <View className={`overflow-hidden rounded-2xl border border-borde bg-tarjeta ${className ?? ''}`} {...props} />;
}

const BOTONES = {
  principal: { caja: 'min-h-14 bg-principal', tono: 'sobre-principal' },
  secundario: { caja: 'min-h-[52px] border border-borde', tono: 'texto' },
  google: { caja: 'min-h-14 border border-borde bg-white', tono: 'texto' },
} as const;

export function Boton({
  texto, onPress, variante = 'principal', icono, desactivado,
}: { texto: string; onPress: () => void; variante?: keyof typeof BOTONES; icono?: ReactNode; desactivado?: boolean }) {
  const { c } = useTema();
  const estilo = BOTONES[variante];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={desactivado}
      accessibilityState={{ disabled: !!desactivado }}
      className={`flex-row items-center justify-center gap-2.5 overflow-hidden rounded-full px-6 ${estilo.caja}`}
      // style fijo y no una función: con className, NativeWind ignoraba la función y el botón
      // desactivado se veía igual que el activo (en el celular, "Guardar" sin monto no hacía nada y no se notaba)
      style={[variante === 'principal' && !desactivado && { boxShadow: `0 0 24px ${c.glow}` }, desactivado && { opacity: 0.45 }]}
      android_ripple={{ color: c.glow, foreground: true }}
    >
      {icono}
      <Texto
        tono={estilo.tono}
        peso={variante === 'secundario' ? 'semi' : 'negrita'}
        className="text-base"
        style={variante === 'google' && { color: colores.claro.texto }} // fondo blanco fijo en los dos temas
      >
        {texto}
      </Texto>
    </Pressable>
  );
}

export function Chip({
  texto, activo, onPress, revisar, rol = 'button', icono,
}: {
  texto: string;
  activo?: boolean;
  onPress?: () => void;
  revisar?: boolean;
  rol?: 'button' | 'radio';
  /** Recibe el color que se lee sobre el chip, marcado o no. */
  icono?: (color: string) => ReactNode;
}) {
  const { c } = useTema();
  const caja = activo
    ? 'border-principal bg-principal'
    : revisar
      ? 'border-aviso-borde bg-aviso-fondo'
      : 'border-borde bg-alta';
  return (
    <Pressable
      accessibilityRole={rol}
      accessibilityState={rol === 'radio' ? { checked: !!activo } : { selected: !!activo }}
      onPress={onPress}
      className={`min-h-11 flex-row items-center gap-1.5 overflow-hidden rounded-full border px-3.5 ${caja}`}
      android_ripple={{ color: c.glow, foreground: true }}
    >
      {icono?.(activo ? c['sobre-principal'] : c.brillo)}
      <Texto tono={activo ? 'sobre-principal' : revisar ? 'aviso' : 'texto'} peso="semi" className="text-sm">
        {texto}
      </Texto>
    </Pressable>
  );
}

export function Aviso({ texto, accion, onAccion }: { texto: string; accion?: string; onAccion?: () => void }) {
  const { c } = useTema();
  return (
    <View
      accessibilityRole="alert"
      className="flex-row items-center gap-2.5 rounded-xl border border-aviso-borde bg-aviso-fondo px-3.5 py-1"
    >
      <TriangleAlert size={20} color={c.aviso} />
      <Texto className="flex-1 py-2 text-sm">{texto}</Texto>
      {accion && (
        <Pressable accessibilityRole="button" onPress={onAccion} className="min-h-11 justify-center">
          <Texto tono="brillo" peso="negrita" className="text-sm">
            {accion}
          </Texto>
        </Pressable>
      )}
    </View>
  );
}

/** `enHoja`: abre el teclado solo, dentro de una HojaInferior (en un Modal de Android, `autoFocus` enfoca pero no lo abre). */
export function Campo({ etiqueta, enHoja, ...props }: TextInputProps & { etiqueta: string; enHoja?: boolean }) {
  const { c } = useTema();
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (!enHoja) return;
    const t = setTimeout(() => campo.current?.focus(), 350); // cuando la hoja ya subió
    return () => clearTimeout(t);
  }, [enHoja]);
  return (
    <View className="gap-2">
      <Texto peso="semi" className="text-base">
        {etiqueta}
      </Texto>
      <TextInput
        ref={campo}
        accessibilityLabel={etiqueta}
        placeholderTextColor={c.suave}
        className="min-h-[60px] rounded-xl border-2 border-principal bg-tarjeta px-4 font-texto text-[17px] text-texto"
        {...props}
      />
    </View>
  );
}

/** Opción que se prende y se apaga. Responde toda la fila: con solo el interruptor, tocar el texto no hacía nada. */
export function OpcionInterruptor({
  texto, etiqueta = texto, valor, onCambio,
}: { texto: string; /** Lo que lee TalkBack, si el texto solo no alcanza. */ etiqueta?: string; valor: boolean; onCambio: (v: boolean) => void }) {
  const { c } = useTema();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={etiqueta}
      accessibilityState={{ checked: valor }}
      onPress={() => onCambio(!valor)}
      className="min-h-[52px] flex-row items-center gap-2.5 px-4"
      android_ripple={{ color: c.glow }}
    >
      <Texto className="flex-1 text-[15px]">{texto}</Texto>
      {/* solo se ve: el toque y TalkBack son de la fila */}
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Switch value={valor} trackColor={{ false: c.borde, true: c.principal }} thumbColor={valor ? '#FFFFFF' : c.suave} />
      </View>
    </Pressable>
  );
}

/** Fila de una lista de opciones dentro de una Tarjeta (Ajustes). */
export function Opcion({
  texto, children, onPress, icono: Icono,
}: { texto: string; children?: ReactNode; onPress?: () => void; icono?: LucideIcon }) {
  const { c } = useTema();
  const contenido = (
    <>
      {Icono && <Icono size={20} color={c.suave} />}
      <Texto className="flex-1 text-[15px]">
        {texto}
      </Texto>
      {children}
    </>
  );
  const clase = 'min-h-[52px] flex-row items-center gap-2.5 px-4';
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} className={clase} android_ripple={{ color: c.glow }}>
      {contenido}
    </Pressable>
  ) : (
    <View className={clase}>{contenido}</View>
  );
}

export function Separador() {
  return <View className="mx-4 h-px bg-borde" />;
}
