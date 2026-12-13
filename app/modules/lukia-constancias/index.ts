import { requireOptionalNativeModule } from 'expo';
import type { Linea } from '../../src/constancias';

type Nativo = {
  leerTexto(uri: string): Promise<Linea[]>;
  publicarAtajo(): void;
  puedeOfrecerMosaico: boolean;
  ofrecerMosaico(): Promise<boolean>;
  pintarBotonesDeAndroid(claro: boolean): Promise<void>;
};

/** Lo propio de Android: leer constancias sin internet, los atajos y los botones del sistema. Es null donde no existe (pruebas, web, iOS). */
export default requireOptionalNativeModule<Nativo>('LukiaConstancias');
