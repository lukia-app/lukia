import { useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { router } from 'expo-router';
import { BatteryMedium, Check, Lock, X } from 'lucide-react-native';
import LukiaNotificaciones from '../../modules/lukia-notificaciones';
import { Aviso, Boton, Etiqueta, Pantalla, Tarjeta, Titulo } from '../componentes/base';
import { Texto } from '../componentes/Texto';
import { avisarAppsAlLector } from '../datos/avisos';
import { useTema } from '../tema';

const alInicio = () => router.replace('/(tabs)');
// Desde Android 13, a una app instalada por APK (no desde Play) Android le bloquea este permiso hasta que el usuario lo permite
const BLOQUEO_APK = Platform.OS === 'android' && Number(Platform.Version) >= 33;

function Paso({ n, texto }: { n: number; texto: string }) {
  return (
    <View className="flex-row gap-2.5">
      <Texto tono="brillo" peso="negrita" className="w-5 text-[15px]">
        {n}.
      </Texto>
      <Texto className="flex-1 text-[15px]">{texto}</Texto>
    </View>
  );
}

function PasoBateria() {
  const { c } = useTema();
  return (
    <Pantalla>
      <Etiqueta tono="brillo">PASO 2 DE 2</Etiqueta>
      <Titulo>Que tu celular no la apague</Titulo>
      <Texto tono="suave" className="text-base">
        Xiaomi, Samsung, vivo y otros celulares apagan las apps para ahorrar batería. Si apagan LukIA, deja de anotar tus
        pagos.
      </Texto>
      <Tarjeta className="gap-2.5 p-4">
        <View className="flex-row gap-2.5">
          <BatteryMedium size={20} color={c.brillo} />
          <Texto peso="negrita" className="flex-1 text-[15px]">
            En la lista que se abre:
          </Texto>
        </View>
        <Paso n={1} texto="Busca LukIA (si no aparece, elige “Todas las apps”)." />
        <Paso n={2} texto="Tócala y elige “No optimizar” o “Sin restricciones”." />
      </Tarjeta>
      <View className="mt-auto gap-3 pt-4">
        <Boton texto="Abrir ahorro de batería" onPress={() => LukiaNotificaciones?.abrirAhorroDeBateria()} />
        <Boton variante="secundario" texto="Listo, ir al inicio" onPress={alInicio} />
      </View>
    </Pantalla>
  );
}

export default function Activar() {
  const { c } = useTema();
  const [paso, setPaso] = useState<1 | 2>(1);
  const [intento, setIntento] = useState(false); // ya fue a los ajustes y volvió sin el permiso

  // Al volver de los ajustes de Android, se mira si dio el permiso
  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active' || !LukiaNotificaciones) return;
      if (LukiaNotificaciones.tienePermiso()) setPaso(2);
      else setIntento(true);
    });
    return () => sub.remove();
  }, []);

  function pedirPermiso() {
    if (!LukiaNotificaciones) return alInicio();
    avisarAppsAlLector();
    if (LukiaNotificaciones.tienePermiso()) return setPaso(2);
    LukiaNotificaciones.abrirAjustesDeAvisos();
  }

  if (paso === 2) return <PasoBateria />;
  return (
    <Pantalla>
      <Etiqueta tono="brillo">PASO 1 DE 2</Etiqueta>
      <Titulo>Deja que LukIA anote por ti</Titulo>
      <Texto tono="suave" className="text-base">
        Cuando Yape o tu banco te avisan de un pago, LukIA lo anota solo. Para eso necesita leer esos avisos.
      </Texto>
      <Tarjeta className="gap-2.5 p-4">
        <Texto tono="entra" peso="negrita" className="text-sm">
          Sí leo
        </Texto>
        <View className="flex-row gap-2.5">
          <Check size={20} color={c.entra} />
          <Texto className="flex-1 text-[15px]">Avisos de Yape y bancos: monto, comercio y hora.</Texto>
        </View>
        <View className="h-px bg-borde" />
        <Texto tono="sale" peso="negrita" className="text-sm">
          No leo
        </Texto>
        {['WhatsApp, mensajes ni otras apps.', 'Códigos de verificación.'].map((t) => (
          <View key={t} className="flex-row gap-2.5">
            <X size={20} color={c.sale} />
            <Texto className="flex-1 text-[15px]">{t}</Texto>
          </View>
        ))}
      </Tarjeta>
      <View className="flex-row gap-3 rounded-2xl border border-borde bg-hero px-4 py-3.5">
        <Lock size={24} color={c.brillo} />
        <Texto className="flex-1 text-sm">
          Los nombres de quienes te yapean se quedan en tu celular. Nunca se suben a internet.
        </Texto>
      </View>
      {intento && BLOQUEO_APK && (
        <Tarjeta className="gap-2.5 p-4">
          <Aviso texto="¿Android no te deja activarlo? Pasa porque instalaste LukIA sin Play Store. Se arregla así:" />
          <Paso n={1} texto="Toca “Abrir info de LukIA”." />
          <Paso n={2} texto="Arriba a la derecha toca ⋮ y elige “Permitir ajustes restringidos”." />
          <Paso n={3} texto="Vuelve aquí y toca otra vez “Ir a los ajustes de Android”." />
          <Boton variante="secundario" texto="Abrir info de LukIA" onPress={() => LukiaNotificaciones?.abrirInfoDeApp()} />
        </Tarjeta>
      )}
      <View className="mt-auto gap-3 pt-4">
        <Boton texto="Ir a los ajustes de Android" onPress={pedirPermiso} />
        <Boton variante="secundario" texto="Ahora no, prefiero anotar yo" onPress={alInicio} />
      </View>
    </Pantalla>
  );
}
