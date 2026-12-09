import { requireOptionalNativeModule } from 'expo';

type Nativo = {
  tienePermiso(): boolean;
  abrirAjustesDeAvisos(): void;
  abrirInfoDeApp(): void;
  abrirAhorroDeBateria(): void;
  ponerApps(paquetes: string[]): void;
  vaciarCola(): string[];
  ultimoAviso(): number;
};

/** Lectura de avisos de Android. Es null donde no existe (pruebas, web, iOS). */
export default requireOptionalNativeModule<Nativo>('LukiaNotificaciones');
