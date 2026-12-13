import { useEffect, useState } from 'react';
import { Linking, ScrollView } from 'react-native';
import { buscarActualizacion, type Nueva } from '../actualizacion';
import { Boton } from './base';
import { HojaInferior } from './HojaInferior';
import { Texto } from './Texto';

/**
 * Al abrir LukIA busca una versión nueva en GitHub; si la hay, abre su descarga en el navegador.
 * LukIA no instala APK por su cuenta: el permiso REQUEST_INSTALL_PACKAGES hace que Play Protect la trate como sospechosa.
 */
export function Actualizacion() {
  const [nueva, setNueva] = useState<Nueva | null>(null);

  useEffect(() => {
    buscarActualizacion().then(setNueva);
  }, []);

  if (!nueva) return null;
  const cerrar = () => setNueva(null);
  return (
    <HojaInferior visible onCerrar={cerrar}>
      <Texto peso="negrita" className="text-lg" accessibilityRole="header">
        Hay una versión nueva de LukIA ({nueva.version})
      </Texto>
      {!!nueva.notas && (
        <ScrollView style={{ maxHeight: 200 }}>
          <Texto tono="suave" className="text-base">
            {nueva.notas}
          </Texto>
        </ScrollView>
      )}
      <Texto tono="suave" className="text-sm">
        Se descarga en tu navegador. Ábrela y toca “Actualizar”: tus datos se quedan.
      </Texto>
      <Boton
        texto="Descargar"
        onPress={() => {
          Linking.openURL(nueva.apk);
          cerrar();
        }}
      />
      <Boton texto="Más tarde" variante="secundario" onPress={cerrar} />
    </HojaInferior>
  );
}
