/** Lo que otra app comparte con LukIA (una constancia) llega como lukia://expo-sharing. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    // `n` cambia cada vez: así la pantalla vuelve a leer si ya estaba abierta
    return new URL(path).hostname === 'expo-sharing' ? `/constancia?n=${Date.now()}` : path;
  } catch {
    return path;
  }
}
