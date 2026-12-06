// La app como si estuviera dentro del APK: un puente nativo falso y GitHub en
// memoria. Abre donde lo dejaste, guarda ficheros con «Guardar como», sincroniza
// con el repositorio privado, trae lo de otro móvil y avisa de la versión nueva.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const OUT = process.env.SHOT_DIR || 'test/screenshots';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const errs = [];
const ok = (n, c, x = '') => console.log((c ? ' ok  ' : 'FAIL ') + n + (x ? ' — ' + x : '')) || (c ? 0 : errs.push(n));
const base = (process.env.APP_URL || 'http://127.0.0.1:8899/index.html').replace(/index\.html$/, '');
const REPO = 'alvar0suarez/navata-perfil';

// ── GitHub en memoria, compartido por los dos «móviles» ──
const ficheros = new Map();
let n = 0;
const de64 = s => Buffer.from(s, 'base64').toString('utf8');
const a64 = s => Buffer.from(s, 'utf8').toString('base64');
async function github(route) {
  const req = route.request();
  const url = new URL(req.url());
  const json = (status, cuerpo) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
  if (!(req.headers().authorization || '').startsWith('Bearer ')) return json(401, {});
  if (url.pathname === `/repos/${REPO}`) return json(200, { full_name: REPO });
  if (url.pathname === `/repos/${REPO}/releases/tags/app-latest`)
    return json(200, { name: 'Navata build 9', body: 'versionCode=9\n', assets: [{ name: 'navata.apk', url: `https://api.github.com/repos/${REPO}/releases/assets/1` }] });
  const m = url.pathname.match(new RegExp(`^/repos/${REPO}/contents/(.+)$`));
  if (!m) return json(404, {});
  const ruta = decodeURIComponent(m[1]);
  if (req.method() === 'GET') {
    const f = ficheros.get(ruta);
    return f ? json(200, { sha: f.sha, size: f.texto.length, content: a64(f.texto) }) : json(404, {});
  }
  const cuerpo = JSON.parse(req.postData());
  if ((ficheros.get(ruta)?.sha) !== cuerpo.sha) return json(409, {});
  const sha = 'sha' + (++n);
  ficheros.set(ruta, { sha, texto: de64(cuerpo.content) });
  return json(201, { content: { sha } });
}

async function movil(nombre) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 870 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => {
    window.__guardados = [];
    window.__instalar = null;
    window.NavataNative = {
      versionCode: () => 5,
      guardarFichero: (nombre, base64, mime) => {
        window.__guardados.push({ nombre, base64, mime });
        setTimeout(() => window.__navataGuardado(true, nombre), 20);
      },
      downloadAndInstall: (url, token) => { window.__instalar = { url, token }; },
    };
  });
  await ctx.route('https://api.github.com/**', github);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(`${nombre} pageerror: ${e.message}`));
  // Los 404 de GitHub son esperados (aún no hay fichero): el navegador los apunta
  // como error, pero la app los maneja.
  p.on('console', m => {
    if (m.type() === 'error' && !(m.location()?.url || '').startsWith('https://api.github.com/'))
      errs.push(`${nombre} console: ${m.text()}`);
  });
  p.on('dialog', d => d.accept());
  return { ctx, p };
}

// ── primer móvil ──
const { ctx: ctx1, p } = await movil('móvil 1');
await p.goto(base + 'index.html', { waitUntil: 'networkidle' });
ok('en el APK abre la casa la primera vez', p.url().endsWith('casa.html'), p.url());
const sw = await p.evaluate(async () => (await navigator.serviceWorker?.getRegistrations?.() || []).length);
ok('sin service worker en el APK', sw === 0, String(sw));

// Guardar copia: por el «Guardar como» nativo, con el proyecto dentro
await p.click('#exportar');
await p.waitForFunction(() => window.__guardados.length > 0);
const g = await p.evaluate(() => window.__guardados[0]);
const copia = JSON.parse(de64(g.base64));
ok('exportar va por el puente nativo', g.nombre.endsWith('.json') && copia.tipo === 'navata-casa', g.nombre);
await p.waitForTimeout(100);
ok('y dice que se ha guardado', (await p.textContent('#toast')).includes('Guardado'));

// Conectar con GitHub y subir
await p.click('[data-view="calidades"]');
await p.click('[data-cal="chimenea"] [data-v="si"]');
await p.click('[data-view="resumen"]');
await p.fill('#sync-token', 'github_pat_prueba');
await p.click('#sync-conectar');
await p.waitForFunction(() => document.querySelector('#sync-estado')?.textContent === 'al día', null, { timeout: 8000 });
const subida = JSON.parse(ficheros.get('perfil/casa.json').texto);
ok('al conectar se suben tus datos', subida.calidades.chimenea === 'si');
ok('el token no viaja dentro del fichero', !ficheros.get('perfil/casa.json').texto.includes('github_pat_prueba'));
await p.screenshot({ path: `${OUT}/apk-sync.png` });

// La versión nueva: aviso arriba y se descarga sola
await p.waitForSelector('#nueva-apk', { timeout: 5000 });
ok('avisa de la versión nueva', (await p.textContent('#nueva-apk')).includes('(9)'));
const inst = await p.evaluate(() => window.__instalar);
ok('y la descarga sola con tu token', inst?.token === 'github_pat_prueba' && inst.url.endsWith('/assets/1'));

// Cambiar algo más se sube solo (pasado el rato de espera)
await p.click('[data-view="pasos"]');
await p.click('[data-paso="cedula"]');
await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await p.waitForFunction(() => true);
await p.waitForTimeout(1500);
ok('al salir de la app se sube lo último', JSON.parse(ficheros.get('perfil/casa.json').texto).pasos.cedula.estado === 'marcha');

// La topografía abre la suya y no salta a la casa
await p.goto(base + 'index.html', { waitUntil: 'networkidle' });
ok('desde la casa se puede ir a la topografía', p.url().endsWith('index.html'));
ok('y se recuerda para la próxima vez', await p.evaluate(() => localStorage.getItem('navata.pagina')) === 'topografia');

// ── segundo móvil, recién instalado: se trae lo de GitHub ──
const { ctx: ctx2, p: p2 } = await movil('móvil 2');
await p2.goto(base + 'casa.html', { waitUntil: 'networkidle' });
await p2.fill('#sync-token', 'github_pat_prueba');
await p2.click('#sync-conectar');
await p2.waitForFunction(() => document.querySelector('#sync-estado')?.textContent === 'al día', null, { timeout: 8000 });
const traido = await p2.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')));
ok('un móvil nuevo se trae tus datos', traido.calidades.chimenea === 'si' && traido.pasos.cedula.estado === 'marcha');
ok('sin pisar GitHub con los valores de partida', JSON.parse(ficheros.get('perfil/casa.json').texto).calidades.chimenea === 'si');

ok('sin errores en la consola', errs.length === 0, errs.join(' | '));
await ctx1.close(); await ctx2.close(); await b.close();
process.exit(errs.length ? 1 : 0);
