// La casa en 3D, en un móvil: se levanta en su parcela (una inventada), con su puerta a la
// calle, sus dos cancelas y su tejado; se mira desde la calle, la cancela, el jardín y
// arriba; el sol se mueve; se hace una foto; las casas de alrededor llegan del Catastro y
// la foto aérea del IGN (las dos fingidas aquí: la prueba no sale a internet). Y en el
// plano, las reglas de cómo se vive la casa, tus deseos y tus notas.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
const OUT = process.env.SHOT_DIR || 'test/screenshots';
mkdirSync(OUT, { recursive: true });
// WebGL sin tarjeta gráfica: SwiftShader.
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, acceptDownloads: true });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
p.on('dialog', d => d.accept());
const ok = (n, c, x = '') => console.log((c ? ' ok  ' : 'FAIL ') + n + (x ? ' — ' + x : '')) || (c ? 0 : errs.push(n));
const ds = () => p.evaluate(() => ({ ...document.querySelector('#plano-3d').dataset }));

// El Catastro y el IGN, fingidos.
const rad = g => g * Math.PI / 180;
const o = [Math.sin(rad(30)), Math.cos(rad(30))], w = [o[1], -o[0]];
const P = (a, c) => [500000 + o[0] * a + w[0] * c, 4500000 + o[1] * a + w[1] * c];
const anillo = pts => pts.concat([pts[0]]).map(q => q.join(' ')).join(' ');
const casaVecina = [P(2, 12), P(2, 22), P(-10, 22), P(-10, 12)];
const GML_BU = `<wfs:FeatureCollection><wfs:member><bu-ext2d:BuildingPart gml:id="a"><gml:exterior><gml:LinearRing><gml:posList>${anillo(casaVecina)}</gml:posList></gml:LinearRing></gml:exterior>
<bu-ext2d:numberOfFloorsAboveGround>2</bu-ext2d:numberOfFloorsAboveGround></bu-ext2d:BuildingPart></wfs:member></wfs:FeatureCollection>`;
const GML_CP = `<wfs:FeatureCollection><wfs:member><cp:CadastralParcel><cp:nationalCadastralReference>VECINA1</cp:nationalCadastralReference>
<gml:exterior><gml:LinearRing><gml:posList>${anillo([P(15.8, 24), P(15.8, 8), P(-15.8, 8), P(-15.8, 24)])}</gml:posList></gml:LinearRing></gml:exterior></cp:CadastralParcel></wfs:member></wfs:FeatureCollection>`;
let pedidasCatastro = 0, pedidasIgn = 0;
const base = (process.env.APP_URL || 'http://127.0.0.1:8899/index.html').replace(/index\.html$/, '');
await p.goto(base + 'casa.html', { waitUntil: 'networkidle' });
// Una foto aérea fingida: prado claro y cuatro copas verde oscuro.
const jpg = Buffer.from((await p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#b6ac94'; x.fillRect(0, 0, 512, 512);
  x.fillStyle = '#304828';
  for (const [cx, cy, r] of [[80, 90, 12], [420, 120, 16], [380, 420, 10], [120, 400, 14]]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
  return c.toDataURL('image/jpeg', 0.95);
})).split(',')[1], 'base64');
await ctx.route('**/ovc.catastro.meh.es/**', r => { pedidasCatastro++; r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'text/xml' }, body: r.request().url().includes('wfsBU') ? GML_BU : GML_CP }); });
await ctx.route('**/www.ign.es/**', r => { pedidasIgn++; r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/jpeg' }, body: jpg }); });

// La parcela inventada de las otras pruebas, con la casa a 6 m de la calle y un pino delante.
await p.evaluate(({ v, e, arbol }) => {
  localStorage.removeItem('navata.casa.v1');
  const s = { tipo: 'navata-casa', calidades: { montacoches: 'si', unidadExterior: 'si' } };
  s.parcela = { catastro: { refcat: 'PRUEBA', vertices: v, entrada: e, vecinas: [{ etiqueta: '12', area: 505, punto: arbol }], convergencia: 0, lat: 40.59, lon: -3.98 },
    desdeCalle: 6, vecinos: [{ ref: 'VECINA1', etiqueta: '12', estado: 'vendida', nota: 'Vendida: casa nueva.' }], arboles: [{ e: arbol[0], n: arbol[1], alto: 14, copa: 9, tipo: 'pino' }, { e: arbol[0] + 6, n: arbol[1], alto: 7, tipo: 'encina' }] };
  localStorage.setItem('navata.casa.v1', JSON.stringify(s));
}, { v: [P(15.8, 8), P(15.8, -8), P(-15.8, -8), P(-15.8, 8)], e: P(15.9, 0.5), arbol: P(20, 4) });
await p.reload({ waitUntil: 'networkidle' });

// ── la casa en 3D ──
await p.click('[data-view="plano"]');
ok('la ficha del 3D, junto a la de la parcela', (await p.textContent('[data-planta="3d"]')).includes('en su sitio'));
await p.click('[data-planta="3d"]');
await p.waitForSelector('#plano-3d[data-listo="1"]', { timeout: 60000 });
await p.waitForFunction(() => +document.querySelector('#plano-3d').dataset.pintado > 0, null, { timeout: 60000 });
let d = await ds();
ok('se levanta la casa, con sus ventanas', +d.huecos >= 10, d.huecos);
ok('con dos cancelas (personas y coches)', d.cancelas === '2');
ok('y la puerta en la fachada de la calle', d.puerta !== '');
ok('el plano 2D se esconde', await p.$eval('#plano-svg', el => el.hidden));
ok('con los árboles que se saben', d.arboles === '2', d.arboles);
await p.waitForFunction(() => document.querySelector('#plano-3d').dataset.ortofoto === '1', null, { timeout: 30000 });
ok('la foto aérea del IGN, en el suelo, pedida una vez', pedidasIgn === 1, String(pedidasIgn));
const panelTxt = await p.textContent('[data-verify="v3-panel"]');
ok('el panel dice las distancias a cada lindero', /6,00 m de la calle/.test(panelTxt) && /mínimo 4/.test(panelTxt), panelTxt.slice(0, 160));
ok('y la cornisa con el máximo de la ordenanza', /Cornisa a 6,40 m \(máximo 6,50\)/.test(panelTxt));
ok('y si desde la cocina o el salón se ve la entrada', /cancela/.test(panelTxt));
await p.screenshot({ path: `${OUT}/casa-3d-calle.png` });

// vistas
for (const v of ['cancela', 'jardin', 'arriba', 'planta', 'calle']) {
  await p.click(`[data-v3-vista="${v}"]`);
  await p.waitForTimeout(900);
  ok(`vista ${v}`, (await ds()).vista === v);
}
await p.click('[data-v3-vista="arriba"]');
await p.waitForTimeout(900);
await p.click('[data-v3-capa="cotas"]');
await p.waitForTimeout(300);
ok('las distancias se encienden', await p.$eval('[data-v3-capa="cotas"]', x => x.classList.contains('on')));
await p.screenshot({ path: `${OUT}/casa-3d-arriba.png` });

// el sol
const solAntes = (await ds()).sol;
await p.$eval('[data-v3-hora]', i => { i.value = '18'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await p.click('[data-v3-dia="6-21"]');
await p.waitForTimeout(200);
d = await ds();
ok('el sol cambia con el día y la hora', d.sol !== solAntes && /21 de junio, 18:00/.test(await p.textContent('[data-v3-hora-txt]')), `${solAntes} → ${d.sol}`);
// de noche: luz de luna y las ventanas encendidas, no una pantalla negra
await p.$eval('[data-v3-hora]', i => { i.value = '22'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await p.waitForTimeout(400);
ok('a las 22:00 es de noche', (await ds()).noche === '1' && /de noche/.test(await p.textContent('[data-v3-hora-txt]')));
const fotoNoche = await p.locator('#plano-3d').screenshot({ path: `${OUT}/casa-3d-noche.png` });
ok('y la casa se ve (no se queda en negro)', fotoNoche.length > 40000, `${fotoNoche.length} B`);
await p.$eval('[data-v3-hora]', i => { i.value = '18'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await p.waitForTimeout(200);

// la foto
const [descarga] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click('[data-v3-foto]')]);
const ruta = `${OUT}/casa-3d-foto.jpg`;
await descarga.saveAs(ruta);
ok('la foto se descarga, con lo que se ve (no en blanco)', statSync(ruta).size > 40000 && descarga.suggestedFilename().startsWith('Navata 3D'), `${statSync(ruta).size} B, ${descarga.suggestedFilename()}`);
ok('es un JPEG', readFileSync(ruta).subarray(0, 2).toString('hex') === 'ffd8');

// las casas de alrededor, del Catastro
await p.click('[data-v3-entorno]');
await p.waitForFunction(() => +document.querySelector('#plano-3d').dataset.vecinos > 0, null, { timeout: 20000 });
ok('las casas de alrededor llegan del Catastro, y en la vendida, lo que se podría construir', pedidasCatastro === 2 && (await ds()).vecinos === '2', (await ds()).vecinos);
await p.waitForFunction(() => +document.querySelector('#plano-3d').dataset.arbolesFoto > 0, null, { timeout: 20000 });
ok('los árboles de alrededor, estimados de la foto aérea', +(await ds()).arbolesFoto >= 3, (await ds()).arbolesFoto);
// se guarda poco después (cada cambio espera un momento antes de escribirse): se espera a que esté
await p.waitForFunction(() => JSON.parse(localStorage.getItem('navata.casa.v1'))?.parcela?.catastro?.entorno?.arboles?.lista?.length > 0, null, { timeout: 10000 }).catch(() => {});
const arbolesGuardados = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1'))?.parcela?.catastro?.entorno?.arboles);
ok('y se guardan en el proyecto, con su fuente', arbolesGuardados?.lista?.length >= 3 && /foto aérea/.test(arbolesGuardados.fuente));
await p.waitForTimeout(600);
const ent = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')).parcela.catastro.entorno);
ok('y se guardan en el proyecto (viajan a tu repositorio)', ent?.edificios?.length === 1 && ent.parcelas.length === 1 && ent.edificios[0].p === 2);
ok('el panel lo dice', /edificios con sus plantas/.test(await p.textContent('[data-verify="v3-panel"]')));
await p.click('[data-v3-vista="calle"]');
await p.waitForTimeout(900);
await p.screenshot({ path: `${OUT}/casa-3d-vecinos.png` });

// ── por dentro ──
await p.click('[data-v3-entrar]');
await p.waitForTimeout(500);
let dd = await ds();
const recibidor = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')).plano.plantas.find(x => x.id === 'baja').estancias.find(e => /recib/i.test(e.nombre)).id);
ok('se entra por la puerta, al recibidor', dd.modo === 'dentro' && dd.estancia === recibidor && dd.donde.startsWith('baja:'), `${dd.modo} ${dd.estancia} ${dd.donde}`);
ok('y el panel cambia: plantas y estancias', await p.$('[data-v3-planta="alta"]') !== null && (await p.$$('[data-v3-ir]')).length >= 5);
const antes = dd.donde;
await p.keyboard.down('w'); await p.waitForTimeout(1200); await p.keyboard.up('w');
await p.waitForTimeout(200);
ok('se anda', (await ds()).donde !== antes, `${antes} → ${(await ds()).donde}`);
const conVentana = await p.$eval('[data-v3-ir]', () => [...document.querySelectorAll('[data-v3-ir]')].find(x => x.textContent.includes('🪟')).dataset.v3Ir);
await p.click(`[data-v3-ir="${conVentana}"]`);
await p.waitForTimeout(400);
ok('tocar una estancia lleva a asomarse a su ventana', (await ds()).estancia === conVentana);
await p.screenshot({ path: `${OUT}/casa-3d-dentro.png` });
await p.click('[data-v3-planta="alta"]');
await p.waitForTimeout(400);
ok('se sube a la planta alta', (await ds()).donde.startsWith('alta:'));
await p.click('[data-v3-salir]');
await p.waitForTimeout(400);
ok('y se sale de la casa', (await ds()).modo === 'fuera' && await p.$('[data-v3-entrar]') !== null);

// ampliar: más casa en la pantalla
await p.click('#ampliar');
ok('ampliar quita el panel', await p.$eval('.plano-wrap', el => el.classList.contains('v3-grande')) && !(await p.isVisible('#plano-panel')));
await p.click('#ampliar');
const ancho = await p.$eval('#plano-panel', el => el.scrollWidth - el.clientWidth);
ok('el panel del 3D no se sale a lo ancho en 390 px', ancho <= 1, String(ancho));

// volver al plano para el 3D
await p.click('[data-planta="baja"]');
ok('al volver al plano, el 3D se esconde', await p.$eval('#plano-3d', el => el.hidden) && !(await p.$eval('#plano-svg', el => el.hidden)));
const pintadas = +(await ds()).pintado;
await p.waitForTimeout(500);
ok('y deja de pintar', +(await ds()).pintado === pintadas);

// ── cómo se vive la casa: reglas, deseos y notas ──
await p.$eval('[data-exp="patrones"] > summary', el => el.scrollIntoView({ block: 'center' }));
await p.click('[data-exp="patrones"] > summary');
const resumen = await p.textContent('[data-exp="patrones"] > summary');
ok('las reglas de diseño, con cuántas se cumplen', /\d+ de \d+ reglas/.test(resumen), resumen);
ok('entre ellas, ver la entrada desde la cocina o el salón', await p.$('[data-patron="ver-entrada"]') !== null);
await p.fill('[data-deseo-nuevo]', 'Desde la cocina, ver quién llega');
await p.press('[data-deseo-nuevo]', 'Enter');
await p.waitForTimeout(600);
let s = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')));
ok('un deseo se apunta y se guarda', s.deseos?.length === 1 && s.deseos[0].texto === 'Desde la cocina, ver quién llega');
ok('y se ve en la lista', (await p.textContent('.deseos')).includes('ver quién llega'));
await p.$eval('[data-exp="distribuciones"] > summary', el => el.scrollIntoView({ block: 'center' }));
await p.click('[data-exp="distribuciones"] > summary');
await p.fill('[data-dist-nota]', 'El dormitorio de abajo, más grande');
await p.dispatchEvent('[data-dist-nota]', 'change');
await p.waitForTimeout(600);
s = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')));
ok('la nota de la distribución se guarda', s.plano.nota === 'El dormitorio de abajo, más grande');
await p.screenshot({ path: `${OUT}/casa-reglas.png` });

// ── con tu levantamiento, la casa sobre el terreno de verdad ──
await p.click('[data-planta="3d"]');
await p.waitForSelector('#plano-3d[data-listo="1"]', { timeout: 60000 });
ok('sin levantamiento, el suelo es llano', (await ds()).relieve === '0');
await p.evaluate(async () => {
  const m = await import('./assets/js/libreta.js');
  localStorage.setItem('navata.project.v1', JSON.stringify(m.proyectoDeLibreta()));
});
await p.waitForTimeout(700);
await p.reload({ waitUntil: 'networkidle' });
await p.click('[data-view="plano"]');
await p.click('[data-planta="3d"]');
await p.waitForSelector('#plano-3d[data-listo="1"]', { timeout: 60000 });
await p.waitForFunction(() => +document.querySelector('#plano-3d').dataset.pintado > 0, null, { timeout: 60000 });
ok('con tu levantamiento, la casa apoya en el terreno de verdad', (await ds()).relieve === '1');
await p.click('[data-v3-vista="jardin"]');
await p.waitForTimeout(1200);
await p.screenshot({ path: `${OUT}/casa-3d-terreno.png` });
await p.click('[data-v3-vista="cancela"]');
await p.waitForTimeout(1200);
await p.screenshot({ path: `${OUT}/casa-3d-terreno-cancela.png` });

ok('sin errores en la consola', errs.length === 0, errs.join(' | '));
await b.close();
process.exit(errs.length ? 1 : 0);
