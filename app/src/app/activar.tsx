import { useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { router } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { BatteryMedium, Check, Lock, Mail, Plus, Share2, X } from 'lucide-react-native';
import LukiaNotificaciones from '../../modules/lukia-notificaciones';
import { Aviso, Boton, Etiqueta, Pantalla, Tarjeta, Titulo } from '../componentes/base';
import { Esperando } from '../componentes/Esperando';
import { AvatarLukia } from '../componentes/Lukia';
import { Texto } from '../componentes/Texto';
import { avisarAppsAlLector } from '../datos/avisos';
import { gmailEnPausaHasta, leerCorreos, permitirCorreos } from '../datos/correos';
import { CLAVE_CONSTANCIAS, inicioDelMes, movimientosEntre } from '../datos/db';
import { HORA, MES } from '../movimientos';
import { sincronizar } from '../datos/sync';
import { useTema } from '../tema';

// La versión de GitHub va sin el lector de avisos (ver package.json): su paso 1 son las constancias y no hay paso 3
const PASOS = LukiaNotificaciones ? 3 : 2;
// La entrada (src/app/index.tsx) decide: el inicio, o Lukia si es la primera vez
const alInicio = () => router.replace('/');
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
      <Etiqueta tono="brillo">PASO 3 DE 3</Etiqueta>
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


function PasoConstancias({ seguir }: { seguir: () => void }) {
  const { c } = useTema();
  return (
    <Pantalla>
      <Etiqueta tono="brillo">PASO 1 DE 2</Etiqueta>
      <Titulo>Paga, comparte y listo</Titulo>
      <Texto tono="suave" className="text-base">
        Yape, Plin y tu banco te muestran una constancia al terminar. Compártela conmigo y la anoto.
      </Texto>
      <Tarjeta className="gap-2.5 p-4">
        <View className="flex-row gap-2.5">
          <Share2 size={20} color={c.brillo} />
          <Texto peso="negrita" className="flex-1 text-[15px]">
            En la constancia:
          </Texto>
        </View>
        <Paso n={1} texto="Toca el botón “Compartir” de la constancia. Si no lo ves, toma una captura y compártela desde la Galería." />
        <Paso n={2} texto="Elige “Anotar en LukIA” o LukIA. Si no sale, toca “Más”." />
        <Paso n={3} texto="Revisa el monto y toca “Guardar”." />
      </Tarjeta>
      <View className="flex-row gap-3 rounded-2xl border border-borde bg-hero px-4 py-3.5">
        <Lock size={24} color={c.brillo} />
        <Texto className="flex-1 text-sm">
          La imagen se lee en tu celular, sin internet. Ni ella ni los nombres de personas se suben.
        </Texto>
      </View>
      <View className="flex-row gap-3 px-1">
        <Plus size={22} color={c.brillo} />
        <Texto tono="suave" className="flex-1 text-sm">
          ¿Pagaste en efectivo? Toca el botón + de abajo en tu inicio y escríbelo como hablas: “menú 8 soles”.
        </Texto>
      </View>
      <View className="mt-auto gap-3 pt-4">
        <Boton texto="Entendido" onPress={seguir} />
      </View>
    </Pantalla>
  );
}

/** Mientras se leen los correos desde el mes pasado (el primer análisis), y cuántos movimientos salieron. */
function Analisis({ encontrados, seguir }: { encontrados: 'leyendo' | number; seguir: () => void }) {
  const pausa = encontrados === 'leyendo' ? null : gmailEnPausaHasta();
  const hoy = new Date();
  const meses = `${MES.format(inicioDelMes(hoy, -1)).toLowerCase()} y ${MES.format(hoy).toLowerCase()}`;
  return (
    <Pantalla>
      <View className="flex-1 items-center justify-center gap-5">
        <AvatarLukia tamano={72} />
        <Titulo>{encontrados === 'leyendo' ? 'Estoy revisando tus correos' : '¡Listo!'}</Titulo>
        {encontrados === 'leyendo' ? (
          <Esperando
            className="self-stretch px-4"
            pasos={[
              'Buscando los correos de tu banco…',
              `Leyendo tus pagos de ${meses}…`,
              'Separando lo que entra de lo que sale…',
              'Ordenando tus gastos por categoría…',
              'Ya casi termino…',
            ]}
          />
        ) : (
          <Texto tono="suave" className="text-center text-base">
            {encontrados === 1 ? 'Encontré 1 movimiento' : `Encontré ${encontrados} movimientos`} de {meses}. Con esto Lukia
            ya conoce tus gastos.
          </Texto>
        )}
        {pausa && (
          <Texto tono="suave" className="text-center text-base">
            Gmail me pidió esperar un rato. Desde las {HORA.format(pausa)} sigo leyendo el resto de tus correos, sin que hagas nada.
          </Texto>
        )}
      </View>
      {encontrados !== 'leyendo' && <Boton texto="Seguir" onPress={seguir} />}
    </Pantalla>
  );
}

function PasoCorreos({ seguir }: { seguir: () => void }) {
  const { c } = useTema();
  // 'permiso': no marcó la casilla de Gmail o canceló; 'red': falló la lectura
  const [error, setError] = useState<'permiso' | 'red' | null>(null);
  const [analisis, setAnalisis] = useState<'leyendo' | number | null>(null);
  async function permitir() {
    setError(null);
    try {
      if (!(await permitirCorreos())) return setError('permiso');
      setAnalisis('leyendo');
      await sincronizar(); // baja lo del servidor (y quizá ya lee los correos)
      // aquí y no solo dentro de sincronizar, que se traga los errores: si Gmail falla, se avisa
      await leerCorreos(); // la primera vez, desde el día 1 del mes pasado
      sincronizar(); // sube lo que salió
      setAnalisis(movimientosEntre(inicioDelMes(new Date(), -1), new Date()).length);
    } catch (e) {
      console.warn(e);
      setAnalisis(null);
      setError('red');
    }
  }
  if (analisis !== null) return <Analisis encontrados={analisis} seguir={seguir} />;
  return (
    <Pantalla>
      <Etiqueta tono="brillo">{`PASO 2 DE ${PASOS}`}</Etiqueta>
      <Titulo>Lo que pagas tú</Titulo>
      <Texto tono="suave" className="text-base">
        Cuando pagas con tu tarjeta, con Yape o con Plin, muchos bancos solo te avisan por correo. Si me dejas leer esos
        correos, también los anoto solo.
      </Texto>
      <Tarjeta className="gap-2.5 p-4">
        <View className="flex-row gap-2.5">
          <Mail size={20} color={c.entra} />
          <Texto className="flex-1 text-[15px]">Solo busco correos de BCP, Yape, Scotiabank, Interbank, BBVA, BanBif y Banco de la Nación.</Texto>
        </View>
        <View className="flex-row gap-2.5">
          <Lock size={20} color={c.brillo} />
          <Texto className="flex-1 text-[15px]">Los leo en tu celular. El correo no se sube a ningún lado: solo el monto y el comercio.</Texto>
        </View>
      </Tarjeta>
      <Texto className="text-[15px]">
        Google te avisará que LukIA no está verificada: es normal, todavía está en prueba. Toca “Continuar” (o
        “Avanzado” y luego “Ir a LukIA”) y marca la casilla de Gmail.
      </Texto>
      {error && (
        <Aviso
          texto={
            error === 'permiso'
              ? 'No me diste permiso para leer Gmail. Si quieres, prueba otra vez y marca la casilla de Gmail.'
              : 'No pude leer tus correos. Revisa tu internet y prueba otra vez.'
          }
        />
      )}
      <View className="mt-auto gap-3 pt-4">
        <Boton texto="Leer mis correos del banco" onPress={permitir} />
        <Boton variante="secundario" texto="Ahora no" onPress={seguir} />
      </View>
    </Pantalla>
  );
}

export default function Activar() {
  const { c } = useTema();
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [intento, setIntento] = useState(false); // ya fue a los ajustes y volvió sin el permiso

  // Al volver de los ajustes de Android, se mira si dio el permiso
  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active' || !LukiaNotificaciones) return;
      if (LukiaNotificaciones.tienePermiso()) setPaso((p) => (p === 1 ? 2 : p));
      else setIntento(true);
    });
    return () => sub.remove();
  }, []);

  function pedirPermiso() {
    avisarAppsAlLector();
    if (LukiaNotificaciones?.tienePermiso()) return setPaso(2);
    LukiaNotificaciones?.abrirAjustesDeAvisos();
  }

  if (paso === 2) return <PasoCorreos seguir={() => (LukiaNotificaciones ? setPaso(3) : alInicio())} />;
  if (paso === 3) return <PasoBateria />;
  if (!LukiaNotificaciones) {
    const seguir = () => {
      Storage.setItemSync(CLAVE_CONSTANCIAS, 'si');
      setPaso(2);
    };
    return <PasoConstancias seguir={seguir} />;
  }
  return (
    <Pantalla>
      <Etiqueta tono="brillo">PASO 1 DE 3</Etiqueta>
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
