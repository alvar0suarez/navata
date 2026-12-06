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
let retrasoPut = 0, subiendo = 0; // una subida lenta, para cambiar algo mientras va
const enGitHub = () => JSON.parse(ficheros.get('perfil/casa.json').texto);
const hasta = async (cond, ms = 5000) => { for (let t = 0; t < ms && !cond(); t += 50) await new Promise(r => setTimeout(r, 50)); return cond(); };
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
  if (retrasoPut) { subiendo++; await new Promise(r => setTimeout(r, retrasoPut)); subiendo--; }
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
      // El dictado del sistema (RecognizerIntent): contesta por window.__navataDictado.
      puedeDictar: () => true,
      dictar: indicacion => { window.__dictado = indicacion; setTimeout(() => window.__navataDictado?.('hueco para la batería en el sótano'), 20); },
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
await p.click('[data-view="obra"]');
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

// A partir de aquí GitHub tarda en guardar: lo que se suba después del dictado va despacio.
retrasoPut = 800;

// Dictar una nota con el reconocedor del sistema (el WebView no trae el del navegador)
await p.click('[data-view="obra"]');
await p.$eval('[data-dictar="bateria"]', el => el.scrollIntoView({ block: 'center' }));
await p.click('[data-dictar="bateria"]');
await p.waitForFunction(() => /sótano/.test(document.querySelector('[data-nota-cal="bateria"]')?.value || ''), null, { timeout: 3000 });
ok('se dicta con el reconocedor de Android', (await p.inputValue('[data-nota-cal="bateria"]')) === 'Hueco para la batería en el sótano.'
  && (await p.evaluate(() => window.__dictado)).includes('Batería'));

// Lo que cambias con una subida en marcha también se sube al salir. Antes esperaba
// 20 s a la siguiente, y con la app en segundo plano nada espera: se quedaba aquí.
// (Lo cazó CI: la sincronización de los 1,2 s del arranque caía justo después del dictado.)
await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
ok('al volver a la app se sincroniza', await hasta(() => subiendo > 0, 3000));
await p.click('[data-view="pasos"]');
await p.click('[data-paso="cedula"]');
await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
retrasoPut = 0;
ok('al salir de la app se sube lo último, aunque hubiera otra subida en marcha',
  await hasta(() => enGitHub().pasos.cedula.estado === 'marcha'), enGitHub().pasos.cedula.estado);
ok('y tu nota dictada también', enGitHub().apuntes?.bateria?.nota === 'Hueco para la batería en el sótano.');

// La topografía abre la suya y no salta a la casa
await p.goto(base + 'index.html', { waitUntil: 'networkidle' });
ok('desde la casa se puede ir a la topografía', p.url().endsWith('index.html'));
ok('y se recuerda para la próxima vez', await p.evaluate(() => localStorage.getItem('navata.pagina')) === 'topografia');

// «Buscar actualización» en Datos: en el APK no hay service worker, así que mira la
// Release del APK. Antes decía «Sin service worker: recarga la página» y nada más.
await p.click('[data-view="data"]');
ok('Datos enseña el build instalado', (await p.textContent('#d-version')).includes('build 5'), await p.textContent('#d-version'));
const dichoTras = async () => {
  await p.click('#d-check-update');
  await p.waitForFunction(() => /build|cobertura|GitHub/.test(document.querySelector('#toast')?.textContent || ''), null, { timeout: 5000 });
  return p.textContent('#toast');
};
let dicho = await dichoTras();
ok('el botón mira la versión del APK', /versión nueva \(build 9\)/.test(dicho) && !/service worker/i.test(dicho), dicho);
await p.screenshot({ path: `${OUT}/apk-buscar-actualizacion.png` });
await p.evaluate(() => { window.NavataNative.versionCode = () => 9; });
dicho = await dichoTras();
ok('y si ya la tienes, lo dice', /última versión \(build 9\)/.test(dicho), dicho);
await p.evaluate(() => { window.NavataNative.versionCode = () => 5; });

// Tu levantamiento del 9 de agosto. El APK guarda aparte de la web y la libreta solo
// vivía en revision.html: la topografía salía con la parcela y 0 cotas.
ok('la topografía empieza sin cotas', /· 0 cotas/.test(await p.textContent('#project-sub')), await p.textContent('#project-sub'));
ok('la lista vacía ofrece cargarlo', await p.evaluate(() => !!document.querySelector('#pt-list [data-libreta]')));
await p.click('#d-libreta');
await p.waitForFunction(() => /28 cotas/.test(document.querySelector('#project-sub')?.textContent || ''), null, { timeout: 4000 });
ok('un toque carga tu levantamiento', /9 de agosto: 28 cotas/.test(await p.textContent('#toast')), await p.textContent('#toast'));
await p.screenshot({ path: `${OUT}/apk-levantamiento.png` });
await p.waitForTimeout(700); // se guarda a los 400 ms
await p.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
});
for (let i = 0; i < 50 && !ficheros.has('perfil/topografia.json'); i++) await p.waitForTimeout(100);
await p.evaluate(() => { delete document.visibilityState; });
const subida1 = ficheros.get('perfil/topografia.json');
ok('al salir de la app va a tu repositorio', subida1 && JSON.parse(subida1.texto).points.length === 28);

// Con algo medido ya no se carga a ciegas: se ofrece como un fichero (combinar o sustituir)
await p.click('[data-view="data"]');
await p.click('#d-libreta');
await p.waitForSelector('#modal:not(.hidden) #imp-merge', { timeout: 3000 });
ok('con cotas ya medidas, pregunta antes', await p.isVisible('#imp-replace'));
await p.click('#imp-merge');
await p.waitForFunction(() => /Combinado/.test(document.querySelector('#toast')?.textContent || ''), null, { timeout: 3000 });
ok('y combinar no duplica nada', /0 cotas nuevas, 28 ya estaban/.test(await p.textContent('#toast')), await p.textContent('#toast'));

// ── segundo móvil, recién instalado: se trae lo de GitHub ──
const { ctx: ctx2, p: p2 } = await movil('móvil 2');
await p2.goto(base + 'casa.html', { waitUntil: 'networkidle' });
await p2.fill('#sync-token', 'github_pat_prueba');
await p2.click('#sync-conectar');
await p2.waitForFunction(() => document.querySelector('#sync-estado')?.textContent === 'al día', null, { timeout: 8000 });
const traido = await p2.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')));
ok('un móvil nuevo se trae tus datos', traido.calidades.chimenea === 'si' && traido.pasos.cedula.estado === 'marcha');
ok('sin pisar GitHub con los valores de partida', JSON.parse(ficheros.get('perfil/casa.json').texto).calidades.chimenea === 'si');
const topo2 = await p2.evaluate(() => JSON.parse(localStorage.getItem('navata.project.v1') || 'null'));
ok('y también tu levantamiento', topo2?.points?.length === 28, String(topo2?.points?.length));

ok('sin errores en la consola', errs.length === 0, errs.join(' | '));
await ctx1.close(); await ctx2.close(); await b.close();
process.exit(errs.length ? 1 : 0);
