// nativo.js — lo que cambia cuando la app corre dentro del APK.
//
// El APK lleva un puente (window.NavataNative, android/…/NavataNative.java) con
// tres cosas: la versión instalada, «Guardar como» y descargar e instalar la
// versión nueva. Fuera del APK no existe y todo sigue como en la web.

export const puente = () => globalThis.NavataNative || null;
export const enApk = () => !!(puente() || globalThis.Capacitor?.isNativePlatform?.());

/**
 * Si se puede dictar: en el APK, con el reconocedor de voz del sistema (el WebView de
 * Android no trae el del navegador); fuera, con el de Chrome. Un APK de antes del
 * dictado no tiene `dictar`: entonces no se ofrece (el micro del teclado sigue valiendo).
 */
export function puedeDictar() {
  const p = puente();
  if (p) {
    try { return typeof p.dictar === 'function' && !!p.puedeDictar?.(); } catch { return false; }
  }
  return !!(globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition);
}

let dictando = null;

/** Abre el dictado y devuelve lo que entendió, o null si nada (o si se cancela). */
export function dictar(indicacion = '') {
  if (dictando) return dictando;
  const p = puente();
  if (p && typeof p.dictar === 'function') {
    dictando = new Promise(resolver => {
      // Lo dictado vuelve por aquí: window.__navataDictado(texto | null), desde Java.
      globalThis.__navataDictado = texto => { globalThis.__navataDictado = null; resolver(texto || null); };
      try { p.dictar(String(indicacion)); } catch { globalThis.__navataDictado = null; resolver(null); }
    }).finally(() => { dictando = null; });
    return dictando;
  }
  const Reconocedor = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  if (!Reconocedor) return Promise.resolve(null);
  dictando = new Promise(resolver => {
    let texto = null;
    const rec = new Reconocedor();
    rec.lang = 'es-ES';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = e => {
      texto = Array.from(e.results).map(x => x[0]?.transcript || '').join(' ').trim() || null;
    };
    rec.onerror = () => {};
    rec.onend = () => resolver(texto);
    try { rec.start(); } catch { resolver(null); }
  }).finally(() => { dictando = null; });
  return dictando;
}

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
