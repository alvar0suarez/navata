// diagnostico.js — cuando algo se ve mal, lo que tiene la app en ese momento, para que
// Claude lo lea sin que el dueño tenga que copiar nada: su nota (lo que ve mal), la
// versión, la pantalla, los últimos errores, el estado de lo que está mirando y una
// captura. Va a su repositorio PRIVADO (perfil/diagnostico/), con el mismo token que
// la sincronización; o se copia para pegarlo en el chat. Nunca lleva tokens ni claves.
//
// Los errores se apuntan desde que arranca la app (vigilarErrores), en este móvil y
// solo los últimos. Pruebas: test/diagnostico.test.mjs.

const LS_ERRORES = 'navata.diag.errores';
const MAX = 40;
const SECRETOS = /(gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-ant-[\w-]{10,})/g;

/** Quita de un texto lo que parezca un token o una clave. */
export const sinSecretos = t => String(t ?? '').replace(SECRETOS, '«oculto»');

function leer() {
  try { const l = JSON.parse(localStorage.getItem(LS_ERRORES) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}
let lista = null;
const guardar = () => { try { localStorage.setItem(LS_ERRORES, JSON.stringify(lista.slice(-MAX))); } catch { /* sin sitio */ } };

/** Apunta un error (o un aviso) con su hora. */
export function apuntar(tipo, texto, pila = '') {
  lista ??= leer();
  lista.push({ t: new Date().toISOString(), tipo, texto: sinSecretos(texto).slice(0, 500), pila: sinSecretos(pila).slice(0, 900) });
  if (lista.length > MAX) lista = lista.slice(-MAX);
  guardar();
}
export const errores = () => [...(lista ??= leer())];
export function borrarErrores() { lista = []; guardar(); }

let vigilando = false;
/** Desde que arranca la app: los errores sin recoger, las promesas rechazadas y los console.error. */
export function vigilarErrores(w = globalThis) {
  if (vigilando || !w?.addEventListener) return;
  vigilando = true;
  w.addEventListener('error', ev => apuntar('error', ev.message || String(ev.error || 'error'), `${ev.filename || ''}:${ev.lineno || ''}\n${ev.error?.stack || ''}`));
  w.addEventListener('unhandledrejection', ev => apuntar('promesa', ev.reason?.message || String(ev.reason), ev.reason?.stack || ''));
  const c = w.console;
  if (c) for (const k of ['error', 'warn']) {
    const orig = c[k].bind(c);
    c[k] = (...args) => {
      try { apuntar(k, args.map(a => (a instanceof Error ? a.message : typeof a === 'string' ? a : JSON.stringify(a))).join(' '), args.find(a => a instanceof Error)?.stack || ''); } catch { /* que no falle por apuntar */ }
      orig(...args);
    };
  }
}

/** Lo que se manda: la nota y lo que se sabe de la app, sin secretos. */
export function informe({ nota = '', version = '', build = '', apk = false, estado = {}, ahora = new Date(), w = globalThis } = {}) {
  const pantalla = w?.innerWidth ? {
    ancho: w.innerWidth, alto: w.innerHeight, dpr: w.devicePixelRatio,
    orientacion: w.screen?.orientation?.type || (w.innerWidth > w.innerHeight ? 'horizontal' : 'vertical'),
  } : null;
  const almacen = {};
  try {
    for (let i = 0; i < (w?.localStorage?.length || 0); i++) {
      const k = w.localStorage.key(i);
      if (/token|clave|perfil$/i.test(k)) { almacen[k] = '«no se manda»'; continue; }
      almacen[k] = `${(w.localStorage.getItem(k) || '').length} caracteres`;
    }
  } catch { /* sin acceso */ }
  return JSON.parse(sinSecretos(JSON.stringify({
    tipo: 'navata-diagnostico', cuando: ahora.toISOString(), nota: String(nota).trim(),
    version, build, apk, navegador: w?.navigator?.userAgent || '', enLinea: w?.navigator?.onLine ?? null,
    pantalla, estado, errores: errores().slice(-25), almacen,
  })));
}

/** El nombre de los ficheros: AAAA-MM-DD-HHMMSS, en hora de aquí. */
export function marca(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Un SVG que se ve solo: el del plano con las reglas de su hoja de estilos dentro. */
export function svgSuelto(svg, css = '') {
  if (!svg) return '';
  const c = svg.cloneNode(true);
  c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const r = svg.getBoundingClientRect?.();
  if (r?.width) { c.setAttribute('width', String(Math.round(r.width))); c.setAttribute('height', String(Math.round(r.height))); }
  const estilo = `<style>:root{--accent:#4aa3df;--accent2:#3fb68b;--warn:#e0a23a;--danger:#e5484d;--txt:#e6edf3;--txt2:#9aa7b4;--line:#2a3441;--panel:#161c24;--panel2:#1d2530;--bg:#0b0f14;--bg2:#11161d}
    svg{background:#0a0e13}${css}</style>`;
  return c.outerHTML.replace(/^<svg([^>]*)>/, `<svg$1>${estilo}`);
}
