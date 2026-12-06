// nativo.js — lo que cambia cuando la app corre dentro del APK.
//
// El APK lleva un puente (window.NavataNative, android/…/NavataNative.java) con
// tres cosas: la versión instalada, «Guardar como» y descargar e instalar la
// versión nueva. Fuera del APK no existe y todo sigue como en la web.

export const puente = () => globalThis.NavataNative || null;
export const enApk = () => !!(puente() || globalThis.Capacitor?.isNativePlatform?.());

export function versionInstalada() {
  try { return puente()?.versionCode() || 0; } catch { return 0; }
}

/** Bytes → base64 sin pasar por texto: btoa con acentos revienta. */
export function bytesABase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

let esperando = null;

/**
 * Guarda un fichero con el «Guardar como» del sistema. El WebView de Android no
 * descarga blobs: sin esto, exportar funcionaría en el navegador y en el APK no
 * haría nada, sin error. Devuelve true cuando el fichero está ESCRITO.
 */
export async function guardarEnApk(nombre, contenido, mime) {
  const p = puente();
  if (!p) return false;
  const bytes = contenido instanceof Blob
    ? new Uint8Array(await contenido.arrayBuffer())
    : new TextEncoder().encode(String(contenido));
  return new Promise(res => {
    esperando?.(false);
    esperando = res;
    p.guardarFichero(nombre, bytesABase64(bytes), mime || contenido?.type || 'application/octet-stream');
  });
}

globalThis.__navataGuardado = ok => {
  const r = esperando;
  esperando = null;
  r?.(!!ok);
};
