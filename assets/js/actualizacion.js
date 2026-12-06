// actualizacion.js — el APK se actualiza encima de sí mismo.
//
// Cada versión nueva se publica en tu repositorio privado (navata-perfil), en una
// Release de etiqueta fija «app-latest» cuyo texto lleva `versionCode=NNN`. La app
// la mira al abrirse, al volver a ella y cada media hora; si hay una más nueva,
// lo dice con un aviso arriba (nunca una ventana) y la descarga sola. El token es
// el mismo que el de tus datos: sin él, no se mira nada.

import { puente, versionInstalada } from './nativo.js';
import { config } from './perfil.js';

export const TAG = 'app-latest';
const MARCA = 'navata.apk.descarga';
const SEIS_HORAS = 6 * 3600 * 1000;

export function leerVersionCode(cuerpo) {
  const m = /versionCode\s*=\s*(\d+)/i.exec(cuerpo || '');
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Lo que dice GitHub de la versión: {estado, instalado, disponible?, a?}, con estado
 * 'nueva' (y en `a` lo que hace falta para bajarla), 'al-dia', 'sin-token' o 'error'.
 * Distinguir «estás al día» de «no se pudo mirar» es lo que permite decírselo bien.
 */
export async function consultarApk({ repo, token, instalado, buscar = fetch }) {
  if (!token) return { estado: 'sin-token', instalado };
  if (!instalado) return { estado: 'error', instalado };
  try {
    const r = await buscar(`https://api.github.com/repos/${repo}/releases/tags/${TAG}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
    });
    if (!r.ok) return { estado: 'error', instalado };
    const release = await r.json();
    const disponible = leerVersionCode(release.body);
    if (disponible === null) return { estado: 'error', instalado };
    if (disponible <= instalado) return { estado: 'al-dia', instalado, disponible };
    const apk = (release.assets || []).find(a => a.name.toLowerCase().endsWith('.apk'));
    if (!apk) return { estado: 'error', instalado, disponible };
    return { estado: 'nueva', instalado, disponible,
      a: { disponible, instalado, assetApiUrl: apk.url, nombre: release.name?.trim() || `build ${disponible}` } };
  } catch {
    return { estado: 'error', instalado };
  }
}

/** La versión nueva, si la hay: { disponible, instalado, assetApiUrl, nombre } o null. */
export async function buscarApk(o) {
  if (!o.instalado || !o.token) return null;
  const r = await consultarApk(o);
  return r.estado === 'nueva' ? r.a : null;
}

/** Se descarga sola, pero no se insiste con la misma versión antes de seis horas. */
export function debeDescargarSola(version, ahora = Date.now(), marca = leerMarca()) {
  return !marca || marca.version !== version || ahora - marca.cuando > SEIS_HORAS;
}
function leerMarca() {
  try { return JSON.parse(localStorage.getItem(MARCA) || 'null'); } catch { return null; }
}

let aviso = null;
let enCurso = null;

function descargar(a, token) {
  try { localStorage.setItem(MARCA, JSON.stringify({ version: a.disponible, cuando: Date.now() })); } catch { /* nada */ }
  try { puente().downloadAndInstall(a.assetApiUrl, token); } catch { /* el aviso sigue ahí */ }
  const b = aviso?.querySelector('button');
  if (b) b.textContent = 'Descargando…';
}

function mostrar(a, token) {
  if (!aviso) {
    aviso = document.createElement('div');
    aviso.id = 'nueva-apk';
    aviso.innerHTML = '<span></span><button class="primary">Actualizar</button>';
    document.body.appendChild(aviso);
  }
  aviso.querySelector('span').textContent = `Hay una versión nueva de Navata (${a.disponible})`;
  aviso.querySelector('button').textContent = 'Actualizar';
  aviso.querySelector('button').onclick = () => descargar(a, token);
}

async function consultarYAvisar() {
  try {
    const { repo, token } = config();
    const r = await consultarApk({ repo, token, instalado: versionInstalada() });
    if (r.estado === 'nueva') {
      mostrar(r.a, token);
      if (debeDescargarSola(r.a.disponible)) { descargar(r.a, token); r.descargando = true; }
    }
    return r;
  } catch {
    return { estado: 'error' };
  }
}

/** Mira si hay versión nueva; si ya se está mirando, devuelve esa misma consulta. */
function mirar() {
  if (!puente()) return Promise.resolve({ estado: 'sin-apk' });
  if (!enCurso) enCurso = consultarYAvisar().finally(() => { enCurso = null; });
  return enCurso;
}

/** Mirar ya (al pegar el token o al tocar «Buscar actualización»): devuelve lo que dice GitHub. */
export const comprobarApk = () => mirar();

/** Lo que se le dice a quien toca «Buscar actualización» dentro del APK. */
export function textoComprobacion(r) {
  if (r?.estado === 'nueva') return r.descargando
    ? `Hay una versión nueva (build ${r.disponible}): se está descargando`
    : `Hay una versión nueva (build ${r.disponible}): toca «Actualizar» arriba`;
  if (r?.estado === 'al-dia') return `Ya tienes la última versión (build ${r.instalado})`;
  if (r?.estado === 'sin-token') return 'Para ver si hay versión nueva, conecta tu repositorio en la casa: Resumen › Tus datos en GitHub';
  return 'No se pudo comprobar: ¿estás sin cobertura?';
}

/** Solo hace algo dentro del APK. */
export function vigilarApk() {
  if (!puente()) return;
  mirar();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') mirar(); });
  setInterval(mirar, 30 * 60 * 1000);
}
