import { requireOptionalNativeModule } from 'expo';
import type { Linea } from '../../src/constancias';

type Nativo = { leerTexto(uri: string): Promise<Linea[]>; publicarAtajo(): void };

/** Lee el texto de una imagen o PDF dentro del celular, sin internet. Es null donde no existe (pruebas, web, iOS). */
export default requireOptionalNativeModule<Nativo>('LukiaConstancias');
