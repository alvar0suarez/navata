// La casa en su parcela, en un móvil: sin la forma de la parcela lo dice; con
// ella (una inventada: la de verdad es un dato del dueño), dibuja la calle, lo
// edificable, la casa y el sol, se puede girar y mover, el norte del plano es el
// de verdad y Energía orienta la teja solar con lo que sale de aquí.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const OUT = process.env.SHOT_DIR || 'test/screenshots';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
p.on('dialog', d => d.accept());
const ok = (n, c, x = '') => console.log((c ? ' ok  ' : 'FAIL ') + n + (x ? ' — ' + x : '')) || (c ? 0 : errs.push(n));

const base = (process.env.APP_URL || 'http://127.0.0.1:8899/index.html').replace(/index\.html$/, '');
await p.goto(base + 'casa.html', { waitUntil: 'networkidle' });
await p.evaluate(() => localStorage.removeItem('navata.casa.v1'));
await p.reload({ waitUntil: 'networkidle' });

// ── sin la forma de la parcela ──
await p.click('[data-view="plano"]');
await p.click('[data-planta="parcela"]');
ok('sin forma de parcela, lo dice', await p.isVisible('[data-verify="parcela-vacia"]'));
ok('y el chip lo avisa', (await p.textContent('[data-planta="parcela"]')).includes('sin datos'));

// ── con una parcela inventada: 16 × 31,6 m, la calle al nor-noreste ──
await p.evaluate(() => {
  const rad = g => g * Math.PI / 180;
  const o = [Math.sin(rad(30)), Math.cos(rad(30))], w = [o[1], -o[0]];
  const P = (a, b) => [500000 + o[0] * a + w[0] * b, 4500000 + o[1] * a + w[1] * b];
  const s = JSON.parse(localStorage.getItem('navata.casa.v1') || '{}');
  s.tipo = 'navata-casa';
  s.parcela = { catastro: { vertices: [P(15.8, 8), P(15.8, -8), P(-15.8, -8), P(-15.8, 8)], entrada: P(15.9, 0.5),
    vecinas: [{ etiqueta: '12', punto: P(0, 20) }], convergencia: 0, lat: 40.59, lon: -3.98 } };
  localStorage.setItem('navata.casa.v1', JSON.stringify(s));
});
await p.reload({ waitUntil: 'networkidle' });
await p.click('[data-view="plano"]');
await p.click('[data-planta="parcela"]');
await p.waitForSelector('#plano-svg[data-verify="parcela"]');
ok('dibuja la parcela', await p.$('#plano-svg .p-parcela') !== null && await p.$('#plano-svg .p-calle') !== null);
ok('la casa cabe', (await p.getAttribute('#plano-svg', 'data-cabe')) === 'true');
const fachadas = await p.$$eval('#plano-svg .p-fachada', n => n.map(x => x.textContent));
ok('cuatro fachadas con su orientación', fachadas.length === 4 && fachadas.includes('SSO') && fachadas.includes('ESE'), fachadas.join(' '));
ok('la del tejado solar, marcada: ESE, porque al SSO el faldón subiría demasiado', (await p.textContent('#plano-svg .p-fachada.solar')) === 'ESE');
ok('y dice cuánto se pierde', /\d+ % menos/.test(await p.textContent('[data-conc="tejado-otra"]')), await p.textContent('[data-conc="tejado-otra"]'));
ok('dice dónde está la calle', (await p.textContent('[data-conc="calle"]')).includes('nor-noreste'));
ok('avisa de que la puerta no da a la calle', await p.$eval('[data-conc="puerta"]', li => li.classList.contains('aviso')));
ok('dibuja la sombra de la casa', await p.$('#plano-svg .p-sombra') !== null);
await p.screenshot({ path: `${OUT}/casa-parcela.png` });

// mover el sol no repinta el panel (el dedo no pierde la barra)
const barra = await p.$('[data-sol="hora"]');
await p.$eval('[data-sol="hora"]', i => { i.value = '9'; i.dispatchEvent(new Event('input', { bubbles: true })); });
ok('el sol se mueve sin rehacer el panel', await barra.evaluate(i => i.isConnected) && (await p.textContent('#sol-hora')) === '9:00');
await p.selectOption('[data-sol="mes"]', '6');
ok('en junio, sol a otra altura', (await p.textContent('#sol-txt')).includes('°'));

// girar la casa: atravesada no cabe
await p.click('[data-par-girar]');
await p.waitForTimeout(100);
ok('girar la casa la gira', (await p.getAttribute('#plano-svg', 'data-giro')) === '0');
ok('atravesada no cabe, y lo dice', (await p.getAttribute('#plano-svg', 'data-cabe')) === 'false'
  && await p.$eval('[data-conc="cabe"]', li => li.classList.contains('aviso')));
ok('el chip también', (await p.textContent('[data-planta="parcela"]')).includes('no cabe'));
for (let i = 0; i < 3; i++) await p.click('[data-par-girar]');
ok('cuatro giros, vuelta a donde estaba', (await p.getAttribute('#plano-svg', 'data-giro')) === '3');
await p.fill('[data-par="desdeCalle"]', '6');
await p.dispatchEvent('[data-par="desdeCalle"]', 'change');
await p.waitForTimeout(100);
ok('se puede mover hacia el fondo', (await p.textContent('[data-conc="cabe"]')).includes('a 6 m de la calle'));
const ancho = await p.$eval('#plano-panel', el => el.scrollWidth - el.clientWidth);
ok('el panel no se sale a lo ancho en 390 px', ancho <= 1, String(ancho));

// ── el terreno de tu levantamiento, dentro de la casa ──
ok('sin levantamiento, dice que el vaciado va a ojo', await p.isVisible('[data-verify="terreno-vacio"]'));
await p.waitForTimeout(700); // que se guarde lo último (desde la calle: 6 m) antes de recargar
await p.evaluate(async () => {
  const m = await import('./assets/js/libreta.js');
  localStorage.setItem('navata.project.v1', JSON.stringify(m.proyectoDeLibreta()));
});
await p.reload({ waitUntil: 'networkidle' });
await p.click('[data-view="plano"]');
await p.click('[data-planta="parcela"]');
await p.waitForSelector('[data-verify="terreno"]');
ok('las curvas de nivel de tu levantamiento, en la parcela', (await p.$$('#plano-svg [data-verify="curvas"] .p-curva')).length >= 8);
ok('y la cota del terreno en cada esquina de la casa', (await p.$$('#plano-svg .p-cota-terreno')).length === 4);
const ter = () => p.$eval('[data-verify="terreno"]', el => ({ excavar: +el.dataset.excavar, camiones: +el.dataset.camiones, subida: +el.dataset.subida }));
const t0 = await ter();
ok('el vaciado, con tu terreno', t0.excavar > 300 && t0.camiones > 5 && t0.subida === 0, JSON.stringify(t0));
ok('dice el desnivel bajo la casa y si cabe el talud', /desnivel/.test(await p.textContent('[data-verify="terreno"]'))
  && /talud/.test(await p.textContent('[data-verify="terreno"]')));
await p.$eval('[data-verify="terreno"]', el => el.scrollIntoView({ block: 'center' }));
await p.screenshot({ path: `${OUT}/casa-parcela-terreno.png` });

// La rasante, según cómo se mida: la norma no lo dice con pendiente.
const ras = () => p.$eval('[data-verify="terreno"]', el => ({ ref: el.dataset.referencia, rasante: +el.dataset.rasante, excavar: +el.dataset.excavar }));
const r0 = await ras();
ok('la rasante, de partida la media del terreno bajo la casa', r0.ref === 'media' && (await p.$$('input[data-referencia]')).length === 4);
const elegir = async v => {
  await p.$eval(`input[data-referencia][value="${v}"]`, el => el.scrollIntoView({ block: 'center' }));
  await p.check(`input[data-referencia][value="${v}"]`);
};
await elegir('calle');
await p.waitForFunction(() => document.querySelector('[data-verify="terreno"]')?.dataset.referencia === 'calle');
const rc = await ras();
ok('tomada en la fachada a la calle, la casa sale de otra cota y se excava otra cosa', rc.rasante > r0.rasante && rc.excavar < r0.excavar, `${JSON.stringify(r0)} → ${JSON.stringify(rc)}`);
await elegir('media');
await p.waitForFunction(() => document.querySelector('[data-verify="terreno"]')?.dataset.referencia === 'media');

// Dónde queda más alta: un toque la lleva ahí.
const gana = () => p.$eval('[data-verify="mejor-sitio"]', el => +el.dataset.gana);
ok('dice dónde quedaría más alta la rasante', (await gana()) >= 0.02 && /más cerca de la calle/.test(await p.textContent('[data-verify="mejor-sitio"]')));
await p.$eval('[data-par-sitio]', el => el.scrollIntoView({ block: 'center' }));
await p.click('[data-par-sitio]');
await p.waitForFunction(() => document.querySelector('[data-verify="mejor-sitio"]')?.dataset.gana === '0');
const subidaAhi = await ras();
ok('«Ponerla ahí» la mueve, y la rasante sube', +(await p.inputValue('[data-par="desdeCalle"]')) < 6 && subidaAhi.rasante > r0.rasante, `${r0.rasante} → ${subidaAhi.rasante}`);
await p.fill('[data-par="desdeCalle"]', '6');
await p.dispatchEvent('[data-par="desdeCalle"]', 'change');
await p.click('[data-par-centrar]');

// Subir la casa: hasta 1 m, lo que dijo el arquitecto municipal; hasta 1,5 m, por confirmar.
for (let i = 0; i < 10; i++) await p.click('button[data-subida="0.1"]');
const t1 = await ter();
ok('subir la casa 1 m: menos vaciado y menos camiones', t1.subida === 1 && t1.excavar < t0.excavar && t1.camiones < t0.camiones, JSON.stringify(t1));
ok('hasta 1 m es lo que te dijo el arquitecto municipal', (await p.getAttribute('[data-verify="subida-nota"]', 'data-segura')) === '1');
for (let i = 0; i < 5; i++) await p.click('button[data-subida="0.1"]');
const t15 = await ter();
ok('se puede probar hasta 1,5 m: aún menos camiones', t15.subida === 1.5 && t15.camiones <= t1.camiones && t15.excavar < t1.excavar, JSON.stringify(t15));
ok('pero lo dice: por confirmar, va en la consulta', (await p.getAttribute('[data-verify="subida-nota"]', 'data-segura')) === '0'
  && /Por confirmar/.test(await p.textContent('[data-verify="subida-nota"]')));
ok('y de 1,5 m no pasa', await p.$eval('button[data-subida="0.1"]', b => b.disabled) && (await p.textContent('.subida b')).includes('1,50'));
ok('desde la rasante sin subir, la cornisa no cabría: también va en la consulta', /no cabrían/.test(await p.textContent('[data-verify="cornisa"]')));
for (let i = 0; i < 5; i++) await p.click('button[data-subida="-0.1"]');
ok('y se vuelve a 1 m', (await ter()).subida === 1);
await p.click('[data-view="obra"]');
await p.click('#calidades .seg-sub [data-ir="presupuesto"]');
await p.click('[data-pl="excavacion"]');
ok('el vaciado del presupuesto sale de tu levantamiento', (await p.textContent('[data-pl="excavacion"]')).includes('tu levantamiento'));
ok('y subir la casa trae el relleno de la plataforma', !(await p.$eval('[data-pl="plataforma"]', el => el.classList.contains('off'))));
await p.click('#presupuesto .seg-sub [data-ir="materiales"]');
await p.waitForSelector('[data-verify="materiales"][data-terreno="1"]');
ok('los materiales cuentan con tu terreno: camiones a vertedero', await p.isVisible('[data-pedir="camiones"]')
  && (await p.textContent('[data-mat="vaciado"]')).includes('tu levantamiento'));
ok('y con la parcela, el vidrio sale de los huecos de cada fachada', (await p.textContent('[data-mat="vidrio"]')).includes('huecos'));
await p.click('[data-view="plano"]');
await p.click('[data-planta="parcela"]');
for (let i = 0; i < 10; i++) await p.click('button[data-subida="-0.1"]');
ok('y se puede volver a la rasante', (await ter()).subida === 0);

// el norte del plano, el de verdad
await p.click('[data-planta="baja"]');
const rot = await p.$eval('#plano-svg .norte', g => g.getAttribute('transform'));
ok('el norte del plano es el de la parcela', rot.includes('rotate(-210)'), rot);
const lados = await p.$$eval('#plano-svg [data-lado-plano]', n => Object.fromEntries(n.map(x => [x.dataset.donde, x.textContent])));
ok('cada lado de la casa dice qué hay, a cuánto y hacia dónde mira: la calle abajo', /^Calle · a [\d,]+ m · NNE$/.test(lados.abajo || '')
  && /^Jardín · a [\d,]+ m · SSO$/.test(lados.arriba || '') && /^Lindero izquierdo.*ESE$/.test(lados.izquierda || '') && /^Lindero derecho.*ONO$/.test(lados.derecha || ''),
  JSON.stringify(lados));
await p.screenshot({ path: `${OUT}/casa-plano-norte.png` });
// el editor, mirado desde la calle: ⟳ la pone a la izquierda, y se recuerda
await p.click('[data-ed-entrar]');
ok('en el editor, la calle abajo y la puerta rotulada', (await p.$eval('#plano-svg [data-lado-plano][data-donde="abajo"]', el => el.textContent)).startsWith('Calle')
  && await p.$('#plano-svg [data-rotulo="puerta"]') !== null);
await p.click('#ed-girar');
ok('⟳ pone la calle a la izquierda', (await p.$eval('#plano-svg [data-lado-plano][data-donde="izquierda"]', el => el.textContent)).startsWith('Calle')
  && await p.evaluate(() => localStorage.getItem('navata.plano.calle')) === 'izquierda');
ok('girar no es un espejo: el jardín, enfrente', (await p.$eval('#plano-svg [data-lado-plano][data-donde="derecha"]', el => el.textContent)).startsWith('Jardín'));
await p.screenshot({ path: `${OUT}/casa-editor-calle-izquierda.png` });
await p.click('#ed-girar');
ok('y vuelve abajo', await p.evaluate(() => localStorage.getItem('navata.plano.calle')) === 'abajo');
await p.click('#ed-listo');
await p.waitForTimeout(150);
if (await p.$('[data-rev-descartar]')) await p.click('[data-rev-descartar]');
ok('«Listo» sale del editor', !(await p.$eval('.plano-wrap', el => el.classList.contains('editando'))));

// distribuciones: la de ahora y otra guardada; cambiar no pierde ninguna
await p.waitForTimeout(600); // lo último que se cambió, ya guardado
await p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('navata.casa.v1'));
  const otra = JSON.parse(JSON.stringify(s.plano));
  for (const pl of otra.plantas) for (const e of pl.estancias) e.h = Math.round(e.h * 0.9 * 10) / 10;
  s.plano.nombre = 'La mía';
  s.distribuciones = [{ id: 'd-estrecha', nombre: 'Más estrecha', autor: 'Claude', fecha: '2026-12-06', nota: 'Para probar.', plano: otra }];
  localStorage.setItem('navata.casa.v1', JSON.stringify(s));
});
await p.reload({ waitUntil: 'networkidle' });
await p.click('[data-view="plano"]');
await p.click('[data-planta="baja"]');
await p.$eval('[data-exp="distribuciones"] > summary', el => el.scrollIntoView({ block: 'center' }));
await p.click('[data-exp="distribuciones"] > summary');
ok('las distribuciones, con la que usas', (await p.textContent('[data-verify="distribuciones"] summary')).includes('«La mía»'));
ok('cada una dice si cabe y dónde da la puerta', /cabe en la parcela/.test(await p.textContent('[data-dist="d-estrecha"]'))
  && /puerta a /.test(await p.textContent('[data-dist="d-estrecha"]')));
const antesBaja = await p.textContent('[data-planta="baja"] small');
await p.click('[data-dist-usar="d-estrecha"]');
await p.waitForTimeout(150);
ok('usar otra la pone en uso', (await p.textContent('[data-verify="distribuciones"] summary')).includes('«Más estrecha»')
  && (await p.textContent('[data-planta="baja"] small')) !== antesBaja, antesBaja);
ok('el desplegable sigue abierto', await p.$eval('[data-exp="distribuciones"]', d => d.open));
ok('y la de antes queda guardada', (await p.textContent('[data-verify="distribuciones"]')).includes('La mía'));
await p.screenshot({ path: `${OUT}/casa-distribuciones.png` });
const vuelta = await p.$eval('[data-dist]', el => el.dataset.dist);
await p.click(`[data-dist-usar="${vuelta}"]`);
await p.waitForTimeout(150);
ok('se puede volver a la de antes', (await p.textContent('[data-verify="distribuciones"] summary')).includes('«La mía»'));

// con la parcela, el plano sabe dónde van las ventanas y la puerta, y los muebles
ok('con la parcela, las ventanas en su fachada', (await p.$$('#plano-svg .ventana-plano')).length >= 3);
ok('y la puerta de la casa', await p.$('#plano-svg .puerta-casa') !== null);
await p.click('#capas');
ok('ventanas y muebles ya se pueden encender', !(await p.$eval('[data-capa-plano="muebles"]', i => i.disabled)));
await p.click('[data-capa-plano="muebles"]');
await p.click('[data-capas-cerrar]');
ok('los muebles, en el plano', (await p.$$('#plano-svg .mueble')).length >= 5);
await p.screenshot({ path: `${OUT}/casa-plano-muebles.png` });
await p.click('#capas');
await p.click('[data-capa-plano="muebles"]');
await p.click('[data-capas-cerrar]');

// energía: la teja solar mira a donde dice la parcela
await p.click('[data-view="energia"]');
await p.click('#energia [data-sec="tejado"] > summary');
ok('Energía orienta la teja con la parcela', (await p.textContent('[data-verify="orientacion-parcela"]')).includes('60° al este'),
  await p.textContent('[data-verify="orientacion-parcela"]'));
await p.click('[data-orient] [data-v="mano"]');
await p.waitForTimeout(100);
ok('a mano, vuelve el número', (await p.inputValue('[data-e="solar.orientacion"]')) === '-60');

// todo sigue ahí al recargar
await p.waitForTimeout(600);
const guardado = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')));
ok('se guardan las decisiones de la parcela', guardado.parcela.giro === 3 && guardado.parcela.desdeCalle === 6
  && guardado.parcela.orientarTejado === false && guardado.parcela.catastro.vertices.length === 4);

// volver a los valores de partida no borra la forma de la parcela
await p.click('[data-view="resumen"]');
await p.click('#reiniciar');
await p.waitForTimeout(700);
const tras = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1') || 'null'));
ok('al volver a lo de partida, la parcela se queda (sin tus decisiones)', tras?.parcela?.catastro?.vertices?.length === 4 && tras.parcela.giro === undefined);

ok('sin errores en la consola', errs.length === 0, errs.join(' | '));
await b.close();
process.exit(errs.length ? 1 : 0);
