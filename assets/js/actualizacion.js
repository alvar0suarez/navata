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

/** La versión nueva, si la hay: { disponible, instalado, assetApiUrl, nombre } o null. */
export async function buscarApk({ repo, token, instalado, buscar = fetch }) {
  if (!instalado || !token) return null;
  try {
    const r = await buscar(`https://api.github.com/repos/${repo}/releases/tags/${TAG}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
    });
    if (!r.ok) return null;
    const release = await r.json();
    const disponible = leerVersionCode(release.body);
    if (disponible === null || disponible <= instalado) return null;
    const apk = (release.assets || []).find(a => a.name.toLowerCase().endsWith('.apk'));
    if (!apk) return null;
    return { disponible, instalado, assetApiUrl: apk.url, nombre: release.name?.trim() || `build ${disponible}` };
  } catch {
    return null;
  }
}

/** Se descarga sola, pero no se insiste con la misma versión antes de seis horas. */
export function debeDescargarSola(version, ahora = Date.now(), marca = leerMarca()) {
  return !marca || marca.version !== version || ahora - marca.cuando > SEIS_HORAS;
}
function leerMarca() {
  try { return JSON.parse(localStorage.getItem(MARCA) || 'null'); } catch { return null; }
}

let aviso = null;
let mirando = false;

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

async function mirar() {
  if (mirando || !puente()) return;
  const { repo, token } = config();
  if (!token) return;
  mirando = true;
  try {
    const a = await buscarApk({ repo, token, instalado: versionInstalada() });
    if (!a) return;
    mostrar(a, token);
    if (debeDescargarSola(a.disponible)) descargar(a, token);
  } finally {
    mirando = false;
  }
}

/** Mirar ya (por ejemplo, nada más pegar el token). */
export const comprobarApk = () => mirar();

/** Solo hace algo dentro del APK. */
export function vigilarApk() {
  if (!puente()) return;
  mirar();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') mirar(); });
  setInterval(mirar, 30 * 60 * 1000);
}
