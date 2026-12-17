// Página de la casa en un móvil: totales, obra (calidades y partidas), plano,
// energía, pasos y que todo se guarde al recargar.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const OUT = process.env.SHOT_DIR || 'test/screenshots';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const ctx = await b.newContext({ viewport: { width: 412, height: 870 }, deviceScaleFactor: 2, hasTouch: true });
// Un reconocedor de voz de mentira: lo que «dices» llega al momento.
await ctx.addInitScript(() => {
  window.SpeechRecognition = class {
    start() {
      setTimeout(() => {
        this.onresult?.({ results: [[{ transcript: 'y prever el coche como batería' }]] });
        this.onend?.();
      }, 30);
    }
  };
});
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
p.on('dialog', d => d.accept());
const ok = (n, c, x = '') => console.log((c ? ' ok  ' : 'FAIL ') + n + (x ? ' — ' + x : '')) || (c ? 0 : errs.push(n));
const euros = t => Number(t.replace(/[^\d]/g, ''));
// El editor del plano va a pantalla completa: para seguir con lo de debajo, se sale con «Listo»
// (y se descarta lo que proponga la revisión, para que el plano quede como lo dejó la prueba).
const editando = () => p.$eval('.plano-wrap', el => el.classList.contains('editando')).catch(() => false);
const salirDelEditor = async () => {
  if (!(await editando())) return;
  if (await p.$('[data-rev-descartar]')) { await p.click('[data-rev-descartar]'); await p.waitForTimeout(80); }
  if (!(await editando())) return;
  await p.click('#ed-listo');
  await p.waitForTimeout(120);
  if (await p.$('[data-rev-descartar]')) { await p.click('[data-rev-descartar]'); await p.waitForTimeout(80); }
};
const abrirMas = () => p.$eval('[data-exp="mas-estancia"]', d => { d.open = true; });

const base = (process.env.APP_URL || 'http://127.0.0.1:8899/index.html').replace(/index\.html$/, '');
await p.goto(base + 'casa.html', { waitUntil: 'networkidle' });
await p.evaluate(() => localStorage.removeItem('navata.casa.v1'));
await p.reload({ waitUntil: 'networkidle' });

// ── resumen ──
const total0 = euros(await p.textContent('.hero-total'));
ok('total de partida con el plano', total0 === 1100991, total0);
ok('cabecera con el total', (await p.textContent('#sub')).includes('1.100.991 €'));
ok('el resumen trae la energía', (await p.textContent('#resumen')).includes('Lo cubre tu tejado'));
await p.screenshot({ path: `${OUT}/casa-resumen.png`, fullPage: false });

// ── la ordenanza, explicada ──
ok('la normativa dice cuántas plazas hacen falta', (await p.textContent('[data-norma="plazas"]')).includes('caben 2'));
ok('avisa de que el sótano que no es garaje podría contar', await p.$eval('[data-norma="sotano"]', li => li.classList.contains('aviso')));
await p.click('[data-exp="ordenanza"] > summary');
ok('la ordenanza, punto por punto', (await p.textContent('dl.ordenanza')).includes('4 m a la calle'));
ok('la ocupación ya es la del Ayuntamiento', (await p.textContent('#resumen')).includes('50 % de ocupación'));
ok('cada escenario dice qué es', (await p.textContent('.idea-esc')).includes('lujo silencioso'));
await p.$eval('[data-norma="plazas"]', el => el.scrollIntoView({ block: 'center' }));
await p.screenshot({ path: `${OUT}/casa-normativa.png` });

// ── en qué se va el dinero y cómo lo pagas ──
const barras = await p.$$eval('[data-verify="desglose"] .bd', n => n.map(x => x.dataset.bd));
ok('en qué se va el dinero, de más a menos', barras[0] === 'Vivienda sobre rasante' && barras.length >= 10, barras.join(' | '));
ok('sin ahorros ni préstamo, te falta todo', Number(await p.getAttribute('[data-fin-final]', 'data-fin-final')) === total0);
await p.fill('[data-fin="propios"]', '150.000');
await p.dispatchEvent('[data-fin="propios"]', 'change');
await p.fill('[data-fin="prestamo"]', '400000');
await p.dispatchEvent('[data-fin="prestamo"]', 'change');
await p.fill('[data-fin="tope"]', '650.000 €');
await p.dispatchEvent('[data-fin="tope"]', 'change');
const falta = Number(await p.getAttribute('[data-fin-final]', 'data-fin-final'));
ok('con tus ahorros y el préstamo, te falta la diferencia', Math.abs(falta - (total0 - 550000)) <= 2, String(falta));
ok('el peor momento, antes de que el banco suelte lo que retiene', Number(await p.getAttribute('[data-fin-peor]', 'data-fin-peor')) > falta);
ok('dice cuánto pasas de tu tope', (await p.textContent('[data-verify="dinero"]')).includes('Por encima de tu tope'));
ok('la gráfica: lo pagado y lo que tienes, con lo que falta', await p.$('.grafica-pagos .gp-pagado') !== null && await p.$('.grafica-pagos .gp-tienes') !== null
  && (await p.$$('.grafica-pagos .gp-falta')).length > 0);
await p.$eval('.grafica-pagos', el => el.scrollIntoView({ block: 'center' }));
const gp = await p.$eval('.grafica-pagos svg', el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await p.mouse.move(gp.x + gp.w * 0.75, gp.y + gp.h * 0.5);
ok('al tocarla, el mes con sus cifras', await p.isVisible('.gp-tip') && (await p.textContent('.gp-tip')).includes('Pagado'));
await p.screenshot({ path: `${OUT}/casa-pagos.png` });
await p.click('[data-exp="pagos-mes"] > summary');
ok('los pagos, mes a mes', (await p.$$('.pagos-mes .pm')).length >= 10 && (await p.textContent('.pagos-mes')).includes('El banco da'));
await p.waitForTimeout(500);
const conFinanzas = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')).finanzas);
ok('tus números se guardan', conFinanzas.propios === 150000 && conFinanzas.prestamo === 400000 && conFinanzas.tope === 650000, JSON.stringify(conFinanzas));
const anchoRes = await p.$eval('#resumen', el => el.scrollWidth - el.clientWidth);
ok('el resumen cabe a lo ancho', anchoRes <= 1, String(anchoRes));

// ── el plan de dinero: cuándo llega y qué lo acerca (cifras inventadas) ──
const modoDinero = () => p.getAttribute('[data-verify="dinero"]', 'data-modo');
const finalDinero = async () => Number(await p.getAttribute('[data-fin-final]', 'data-fin-final'));
const rellenar = async (k, v) => { await p.fill(`[data-plan="${k}"]`, v); await p.dispatchEvent(`[data-plan="${k}"]`, 'change'); };
const mesMenos = (t, n) => { const [a, m] = t.split('-').map(Number); const i = a * 12 + m - 1 - n; return `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`; };
await p.click('[data-plan-crear]');
ok('con un plan, la tarjeta cambia de modo', await modoDinero() === 'plan');
ok('el plan empieza con tus ahorros de ahora, y abierto', await p.inputValue('[data-plan="ahorroHoy"]') === '150.000' && await p.isVisible('[data-plan="ahorroMes"]'));
await rellenar('ahorroMes', '3.000');
await rellenar('donacion', '50.000');
await rellenar('netoMes', '6.000');
const pronto = await p.getAttribute('[data-fin-pronto]', 'data-fin-pronto');
ok('dice lo más pronto que llega', /^\d{4}-\d{2}$/.test(pronto), pronto);
ok('empezando entonces, no falta', await finalDinero() <= 0, String(await finalDinero()));
const prestaPlan = Number(await p.getAttribute('[data-fin-prestamo]', 'data-fin-prestamo'));
ok('el banco presta lo que cabe en el 35 % del sueldo', Math.abs(prestaPlan - 498085) < 1000, String(prestaPlan));
await rellenar('inicio', mesMenos(pronto, 12));
ok('un año antes, falta', await finalDinero() > 0 || Number(await p.getAttribute('[data-fin-peor]', 'data-fin-peor')) > 0);
await p.click('[data-plan-pronto]');
ok('«lo antes posible» vuelve a la fecha en que llega', await p.inputValue('[data-plan="inicio"]') === pronto && await finalDinero() <= 0);
await p.click('[data-exp="fin-palancas"] > summary');
await p.waitForSelector('[data-verify="fin-palancas"] li');
ok('qué lo acerca: cada palanca con su fecha', (await p.$$('[data-palanca]')).length >= 4
  && (await p.textContent('[data-palanca="ahorro"]')).includes('antes'), (await p.textContent('[data-palanca="ahorro"]')).trim());
await p.click('[data-exp="fin-anios"] > summary');
await p.waitForSelector('[data-verify="fin-anios"] .ft-l');
ok('año a año, lo que puedes gastar', (await p.$$('[data-verify="fin-anios"] .ft-l')).length === 8);
await p.click('[data-exp="fin-casas"] > summary');
await p.waitForSelector('[data-verify="fin-casas"] li');
ok('y cuándo llega cada distribución', (await p.textContent('[data-verify="fin-casas"]')).includes('la que usas'));
await p.$eval('[data-verify="dinero"]', el => el.scrollIntoView({ block: 'start' }));
await p.screenshot({ path: `${OUT}/casa-plan.png` });
await p.waitForTimeout(500);
const planGuardado = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')).finanzas.plan);
ok('el plan se guarda, sin fecha fija', planGuardado.ahorroMes === 3000 && planGuardado.netoMes === 6000 && planGuardado.donacion === 50000
  && !('inicio' in planGuardado), JSON.stringify(planGuardado));
await p.click('[data-plan-apagar]');
ok('se vuelve a las cifras a mano', await modoDinero() === 'mano' && await p.inputValue('[data-fin="propios"]') === '150.000');
await p.click('[data-plan-usar]');
ok('y otra vez al plan, sin perderlo', await modoDinero() === 'plan' && await p.inputValue('[data-plan="ahorroMes"]') === '3.000');
const anchoPlan = await p.$eval('#resumen', el => el.scrollWidth - el.clientWidth);
ok('con el plan, el resumen cabe a lo ancho', anchoPlan <= 1, String(anchoPlan));

// ── obra › calidades: la chimenea suma ──
await p.click('[data-view="obra"]');
ok('Obra abre en Calidades', await p.isVisible('#calidades .seg-sub') && await p.isVisible('[data-cal="chimenea"]'));
await p.click('[data-cal="chimenea"] [data-v="si"]');
await p.waitForTimeout(150);
const total1 = euros(await p.textContent('.fijo b'));
ok('marcar la chimenea sube el total', total1 > total0, `${total0} → ${total1}`);
ok('avisa de cuánto cambia', (await p.textContent('#toast')).includes('Chimenea'));
await p.screenshot({ path: `${OUT}/casa-calidades.png` });
await p.click('[data-cal="chimenea"] [data-v="no"]');

// ── qué compras en cada escenario ──
await p.click('#calidades .seg-esc [data-esc="1"]');
const fancoils = await p.$eval('[data-cal="fancoils"]', el => el.closest('.cal').querySelector('.cal-coste').textContent);
ok('en Contenida los fancoils cuestan algo: ninguna calidad marcada vale 0 €', euros(fancoils) > 0, fancoils);
await p.$eval('[data-exp="cal-fancoils"] > summary', el => el.scrollIntoView({ block: 'center' }));
await p.click('[data-exp="cal-fancoils"] > summary');
const niveles = await p.$$eval('[data-exp="cal-fancoils"] .nivel', n => n.map(x => x.querySelector('b').textContent));
ok('fancoils: qué lleva cada escenario, de menos a más', niveles.join('/') === 'Contenida/Recomendada/Alta', niveles.join('/'));
ok('el escenario elegido se marca', await p.$eval('[data-exp="cal-fancoils"] [data-nivel="cont"]', el => el.classList.contains('on')));
ok('dice qué ganas y qué pierdes', (await p.textContent('[data-exp="cal-fancoils"] .gana-pierde')).includes('Pierdes'));
await p.screenshot({ path: `${OUT}/casa-calidades-niveles.png` });
// Abrir y elegir en el mismo instante: el «toggle» llega después del repintado.
const sigueAbierto = await p.evaluate(() => {
  document.querySelector('[data-exp="cal-vmc"]').open = true;
  document.querySelector('[data-cal="chimenea"] [data-v="opcional"]').click();
  return document.querySelector('[data-exp="cal-vmc"]').open && document.querySelector('[data-exp="cal-fancoils"]').open;
});
ok('elegir otra calidad no cierra lo que tenías abierto', sigueAbierto);
await p.click('[data-cal="chimenea"] [data-v="no"]');
const anchoCal = await p.$eval('#calidades', el => el.scrollWidth - el.clientWidth);
ok('con todo desplegado, nada se sale a lo ancho', anchoCal <= 1, String(anchoCal));
await p.click('#calidades .seg-esc [data-esc="0"]');

// ── lo que dices que no, pero quieres poder poner: notas, dictado y «Dejar preparado» ──
await p.click('[data-cal="bateria"] [data-v="no"]');
await p.waitForSelector('[data-prep="bateria"]');
ok('con la batería en No, se puede dejar preparada', await p.isVisible('[data-preparar="bateria"]'));
ok('y yo la prepararía', (await p.textContent('[data-prep="bateria"]')).includes('Yo: prepárala'));
ok('en Sí no se ofrece preparar nada', !(await p.$('[data-prep="aerotermia"]')));
const sinPrep = euros(await p.textContent('.fijo b'));
await p.$eval('[data-preparar="bateria"]', el => el.scrollIntoView({ block: 'center' }));
await p.click('[data-preparar="bateria"]');
await p.waitForTimeout(150);
const conPrep = euros(await p.textContent('.fijo b'));
ok('dejarla preparada suma al total', conPrep > sinPrep, `${sinPrep} → ${conPrep}`);
ok('avisa de cuánto', (await p.textContent('#toast')).includes('Se deja preparado'));
ok('y sale arriba, en lo que dejas preparado', (await p.textContent('.apuntes-resumen')).includes('Batería'));
await p.$eval('[data-exp="prep-bateria"] > summary', el => el.scrollIntoView({ block: 'center' }));
await p.click('[data-exp="prep-bateria"] > summary');
const prepTxt = await p.textContent('[data-exp="prep-bateria"]');
ok('dice qué se deja hecho, dónde y lo que viene', /Dónde:/.test(prepTxt) && /Lo que viene:/.test(prepTxt) && /sodio/.test(prepTxt));
await p.click('[data-nota-abrir="bateria"]');
ok('«Nota» abre dónde escribir, con el foco puesto', await p.evaluate(() => document.activeElement?.dataset.notaCal === 'bateria'));
await p.fill('[data-nota-cal="bateria"]', 'Dejar el hueco junto al inversor');
await p.click('[data-dictar="bateria"]');
await p.waitForFunction(() => /coche/.test(document.querySelector('[data-nota-cal="bateria"]')?.value || ''), null, { timeout: 3000 });
const nota = await p.inputValue('[data-nota-cal="bateria"]');
ok('lo dictado se añade a la nota, como una frase', nota === 'Dejar el hueco junto al inversor. Y prever el coche como batería.', nota);
await p.screenshot({ path: `${OUT}/casa-calidades-preparar.png` });
await p.click('[data-cal="bateria"] [data-v="si"]');
await p.waitForTimeout(150);
ok('con Sí ya no hay nada que preparar', !(await p.$('[data-preparar="bateria"]')));
ok('pero la nota sigue', (await p.inputValue('[data-nota-cal="bateria"]')).includes('hueco'));
ok('y la preinstalación sale del total', euros(await p.textContent('.fijo b')) !== conPrep);
const anchoPrep = await p.$eval('#calidades', el => el.scrollWidth - el.clientWidth);
ok('notas y preparar caben a lo ancho', anchoPrep <= 1, String(anchoPrep));

// ── lo que pide cada cosa cuando la casa esté hecha ──
const deltaMonta = await p.textContent('[data-mant-delta="montacoches"]');
ok('cada calidad dice cuánto mantenimiento añade', /1\.500 €\/año/.test(deltaMonta), deltaMonta.trim());
await p.click('#calidades .seg-sub [data-ir="mantenimiento"]');
await p.waitForSelector('.mant-resumen');
ok('Obra › Mantenimiento: horas y euros al año', Number(await p.$eval('.mant-resumen', el => el.dataset.mantHoras)) > 20
  && Number(await p.$eval('.mant-resumen', el => el.dataset.mantEuros)) > 1000);
ok('y bajan automatizando', Number(await p.$eval('.mant-resumen', el => el.dataset.mantAuto)) < Number(await p.$eval('.mant-resumen', el => el.dataset.mantHoras)));
ok('lo que conviene decidir ya, en obra', (await p.$$('.mant-decidir li')).length >= 5 && (await p.textContent('.mant-decidir')).includes('autolimpiable'));
ok('las ventanas, con sus tareas', await p.isVisible('[data-mant="vidrios"]'));
await p.click('[data-mant="vidrios"] > summary');
const vidTxt = await p.textContent('[data-mant="vidrios"]');
ok('las correderas minimalistas piden limpiar los carriles', vidTxt.includes('carriles'));
ok('y dice qué cuesta automatizar y cuánto quita', await p.isVisible('[data-mant="vidrios"] [data-auto="robot"]') && /te quita/.test(vidTxt));
ok('el año, mes a mes', (await p.$$('.mant-mes')).length >= 8 && (await p.textContent('#mantenimiento')).includes('Noviembre'));
ok('la pestaña Obra sigue marcada', await p.$eval('[data-view="obra"]', b => b.classList.contains('active')));
await p.screenshot({ path: `${OUT}/casa-mantenimiento.png` });
const anchoMant = await p.$eval('#mantenimiento', el => el.scrollWidth - el.clientWidth);
ok('Mantenimiento cabe a lo ancho', anchoMant <= 1, String(anchoMant));
const eurosConMonta = Number(await p.$eval('.mant-resumen', el => el.dataset.mantEuros));
await p.click('#mantenimiento .seg-sub [data-ir="calidades"]');
await p.click('[data-cal="montacoches"] [data-v="no"]');
await p.click('#calidades .seg-sub [data-ir="mantenimiento"]');
const eurosSinMonta = Number(await p.$eval('.mant-resumen', el => el.dataset.mantEuros));
ok('sin montacoches, el mantenimiento baja su contrato', eurosConMonta - eurosSinMonta >= 1400, `${eurosConMonta} → ${eurosSinMonta}`);
await p.click('#mantenimiento .seg-sub [data-ir="calidades"]');
await p.click('[data-cal="montacoches"] [data-v="si"]');

// ── cuánto material lleva la casa ──
await p.click('#calidades .seg-sub [data-ir="materiales"]');
await p.waitForSelector('[data-verify="materiales"]');
const hormigon = Number(await p.$eval('[data-verify="materiales"]', el => el.dataset.hormigon));
ok('Obra › Materiales: el hormigón del sótano', hormigon > 50 && hormigon < 400, String(hormigon));
ok('lo que hay que pedir: cubas y acero', await p.isVisible('[data-pedir="cubas"]') && await p.isVisible('[data-pedir="acero"]'));
ok('por grupos: tierras, sótano, casa, dentro', await p.evaluate(() => ['tierras', 'sotano', 'envolvente', 'dentro'].every(g => document.querySelector(`[data-mat-grupo="${g}"]`))));
ok('cada línea dice de dónde sale', (await p.textContent('[data-mat="losa"]')).includes('cm de canto'));
ok('sin levantamiento, las tierras van a ojo y lo dice', (await p.textContent('[data-verify="materiales"]')).includes('a ojo'));
await p.screenshot({ path: `${OUT}/casa-materiales.png` });
const anchoMat = await p.$eval('#materiales', el => el.scrollWidth - el.clientWidth);
ok('Materiales cabe a lo ancho', anchoMat <= 1, String(anchoMat));
await p.click('#materiales .seg-sub [data-ir="calidades"]');

// ── plano: elegir y mover una estancia ──
await p.click('[data-view="plano"]');
await p.waitForTimeout(200);
const salas = await p.$$eval('#plano-svg .sala', n => n.length);
ok('dibuja las estancias de la planta baja', salas === 7, salas);
await p.screenshot({ path: `${OUT}/casa-plano.png` });
await p.$eval('[data-id="b3"]', el => el.scrollIntoView({ block: 'center' }));
const caja = await p.$eval('[data-id="b3"] rect', el => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await p.mouse.move(caja.x, caja.y);
await p.mouse.down();
await p.mouse.move(caja.x, caja.y + 30, { steps: 6 });
await p.mouse.up();
await p.waitForTimeout(200);
const xNuevo = await p.$eval('[data-est="x"]', i => Number(i.value));
ok('arrastrar mueve el dormitorio a lo largo', xNuevo > 13, String(xNuevo));
await p.screenshot({ path: `${OUT}/casa-plano-elegida.png` });
await p.fill('[data-est="w"]', '3.6');
await p.dispatchEvent('[data-est="w"]', 'change');
await p.waitForTimeout(150);
ok('el área se actualiza al cambiar la medida', (await p.textContent('#est-area')).startsWith('18'));
ok('elegir una estancia abre el editor a pantalla completa', await editando());
await p.click('#est-ok');
await salirDelEditor();
ok('«Listo» sale del editor', !(await editando()));

// ── el plano como visor: capas, anchos de paso, medir y zoom ──
const svgCaja = () => p.$eval('#plano-svg', el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
ok('dibuja muros, tabiques y puertas', (await p.$$('#plano-svg [data-capa="tabiques"] .tab')).length > 4
  && (await p.$$('#plano-svg .puerta-plano')).length > 0);
ok('cotas de cada estancia y generales', (await p.$$('#plano-svg [data-cota]')).length > 8 && await p.$('#plano-svg [data-cota="largo"]') !== null);
ok('el ancho libre de cada pasillo, con su aviso', (await p.$$('#plano-svg [data-paso]')).length >= 1);
ok('el panel explica los anchos de paso', (await p.textContent('[data-verify="anchos-paso"]')).includes('m libres'));
const estadosPaso = await p.$$eval('#plano-svg [data-paso]', n => n.map(x => x.dataset.estado));
ok('cada ancho dice si es estrecho, justo o accesible', estadosPaso.every(e => ['estrecho', 'justo', 'accesible'].includes(e)), estadosPaso.join());
await p.click('#capas');
ok('las capas se abren', await p.isVisible('#capas-plano'));
ok('sin parcela, ventanas y muebles no se pueden encender', await p.$eval('[data-capa-plano="ventanas"]', i => i.disabled)
  && await p.$eval('[data-capa-plano="muebles"]', i => i.disabled));
await p.click('[data-capa-plano="cotas"]');
ok('apagar las cotas las quita del dibujo', await p.$('#plano-svg [data-capa="cotas"]') === null);
const guardadas = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.plano.capas')));
ok('las capas se guardan en este móvil, no en el proyecto', guardadas.cotas === false);
await p.click('[data-capa-plano="cotas"]');
await p.screenshot({ path: `${OUT}/casa-plano-capas.png` });
await p.click('[data-capas-cerrar]');
ok('y se cierran', !(await p.isVisible('#capas-plano')));
// medir: se pega a los bordes y va recto
await p.click('#medir');
ok('medir: la barra dice cómo', (await p.textContent('#medir-barra')).includes('Toca y arrastra'));
const sv = await svgCaja();
await p.mouse.move(sv.x + sv.w * 0.35, sv.y + sv.h * 0.32);
await p.mouse.down();
await p.mouse.move(sv.x + sv.w * 0.62, sv.y + sv.h * 0.33, { steps: 8 });
await p.mouse.up();
await p.waitForTimeout(100);
ok('una medida en el dibujo', (await p.getAttribute('#plano-svg', 'data-medidas')) === '1');
const largoMedido = Number(await p.getAttribute('#plano-svg [data-medida="0"]', 'data-largo'));
ok('con lo que mide, en metros', largoMedido > 1 && largoMedido < 8, String(largoMedido));
ok('y recta aunque el dedo no lo vaya', !(await p.textContent('#plano-svg [data-medida="0"]')).includes('×'));
ok('medir no mueve estancias', (await p.$$('#plano-svg .sala.sel')).length === 0);
await p.screenshot({ path: `${OUT}/casa-plano-medir.png` });
await p.click('[data-medidas-borrar]');
ok('borrar quita las medidas', (await p.getAttribute('#plano-svg', 'data-medidas')) === '0');
await p.click('[data-medir-fin]');
ok('«Hecho» sale de medir', !(await p.isVisible('#medir-barra')) && !(await p.$eval('#medir', b => b.classList.contains('on'))));
// zoom: con el botón, con la rueda y con dos dedos
await p.click('#ampliar');
ok('el botón amplía el plano', Number(await p.getAttribute('#plano-svg', 'data-zoom')) > 2);
await p.click('#ampliar');
ok('y vuelve a verlo entero', Number(await p.getAttribute('#plano-svg', 'data-zoom')) === 1);
await p.mouse.move(sv.x + sv.w / 2, sv.y + sv.h / 2);
await p.mouse.wheel(0, -400);
await p.waitForTimeout(200);
ok('la rueda amplía', Number(await p.getAttribute('#plano-svg', 'data-zoom')) > 1.3);
await p.click('#ampliar');
const cdp = await ctx.newCDPSession(p);
const cx = sv.x + sv.w / 2, cy = sv.y + sv.h / 2;
const toque = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }] });
await toque('touchStart', 30);
for (const d of [45, 60, 80, 100]) { await toque('touchMove', d); await p.waitForTimeout(16); }
await toque('touchEnd', 0);
await p.waitForTimeout(150);
const zPinza = Number(await p.getAttribute('#plano-svg', 'data-zoom'));
ok('con dos dedos se amplía', zPinza > 2.5, String(zPinza));
ok('y el botón lo marca', await p.$eval('#ampliar', b => b.classList.contains('on')));
await p.screenshot({ path: `${OUT}/casa-plano-zoom.png` });
const vb0 = await p.getAttribute('#plano-svg', 'viewBox');
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sv.x + 8, y: cy, id: 3 }] });
for (const d of [20, 40, 60]) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sv.x + 8 + d, y: cy + d / 2, id: 3 }] }); await p.waitForTimeout(16); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
ok('con zoom, un dedo en el fondo desplaza', (await p.getAttribute('#plano-svg', 'viewBox')) !== vb0);
await p.click('#ampliar');
ok('el botón vuelve a verlo entero', Number(await p.getAttribute('#plano-svg', 'data-zoom')) === 1);
const anchoPlano = await p.$eval('#view-plano', el => el.scrollWidth - el.clientWidth);
ok('el plano cabe a lo ancho', anchoPlano <= 1, String(anchoPlano));

// ── versiones del plano, como en GitHub ──
const abrirVersiones = async () => {
  await p.$eval('[data-exp="versiones"]', d => { d.open = true; d.scrollIntoView({ block: 'center' }); });
};
await abrirVersiones();
const nVersiones = () => p.$$eval('[data-verify="versiones"] .version', n => n.length);
const v0 = await nVersiones();
await p.fill('[data-version-mensaje]', 'Antes de agrandar la cocina');
await p.click('[data-version-guardar]');
await abrirVersiones();
ok('guardar una versión con tu mensaje', (await nVersiones()) === v0 + 1
  && (await p.textContent('[data-verify="versiones"] .version')).includes('Antes de agrandar la cocina'));
ok('la última es «la de ahora»', (await p.textContent('[data-verify="versiones"] .version.actual')).includes('la de ahora'));
await p.click('[data-version-guardar]');
ok('sin cambios no se guarda otra', (await nVersiones()) === v0 + 1);
const elegirB1 = () => p.click('[data-verify="editor"] [data-elegir="b1"]');
await elegirB1();
const anchoAntes = Number(await p.inputValue('[data-est="w"]'));
await p.fill('[data-est="w"]', String(anchoAntes + 1));
await p.dispatchEvent('[data-est="w"]', 'change');
await p.click('#est-ok');
await salirDelEditor();
await abrirVersiones();
await p.click('[data-version-guardar]');
await abrirVersiones();
ok('con un cambio, la versión dice qué cambió', (await p.textContent('[data-verify="versiones"] .version')).includes('→'), await p.textContent('[data-verify="versiones"] .version'));
// comparar: la otra debajo, con lo que cambia en colores
await p.click('[data-verify="versiones"] .version:not(.actual) [data-version-comparar]');
await p.waitForTimeout(100);
ok('comparar pone la otra debajo del plano', await p.$('#plano-svg.comparando [data-capa="version"]') !== null);
ok('con lo que cambia marcado', (await p.$$('#plano-svg [data-dif="cambiada"]')).length >= 1);
ok('y en el panel, línea a línea', (await p.textContent('[data-verify="comparacion"]')).includes('m²'));
await p.$eval('[data-mezcla]', i => { i.value = '100'; i.dispatchEvent(new Event('input', { bubbles: true })); });
ok('la barra pasa de ahora a antes', (await p.$eval('#plano-svg [data-capa="version"]', g => g.style.opacity)) === '1');
await p.screenshot({ path: `${OUT}/casa-plano-comparar.png` });
const salaComparando = await p.$eval('[data-id="b1"] rect', el => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await p.mouse.click(salaComparando.x, salaComparando.y);
ok('comparando, el plano no se edita', !(await p.isVisible('[data-est="w"]')));
await p.click('[data-comparar-fin]');
ok('✕ deja de comparar', await p.$('#plano-svg.comparando') === null && !(await p.isVisible('#comparar-barra')));
// volver a una versión anterior, sin perder la de ahora
const antesDeVolver = await nVersiones();
await abrirVersiones();
await p.click('[data-verify="versiones"] .version:not(.actual) [data-version-volver]');
await p.waitForTimeout(150);
await elegirB1();
ok('volver devuelve el plano de entonces', Number(await p.inputValue('[data-est="w"]')) === anchoAntes);
await p.click('#est-ok');
await salirDelEditor();
await abrirVersiones();
ok('y la vuelta queda en el historial', (await nVersiones()) >= antesDeVolver + 1
  && (await p.textContent('[data-verify="versiones"] .version')).includes('Vuelves a'));
await p.screenshot({ path: `${OUT}/casa-plano-versiones.png` });
await p.waitForTimeout(600);
const guardadoV = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')));
ok('las versiones se guardan con el proyecto', Object.keys(guardadoV.versiones || {}).length === (await nVersiones()), Object.keys(guardadoV.versiones || {}).length);

// ── el editor de estancias: a la vista, añadir de un toque, ± y a otra planta ──
await p.click('[data-planta="baja"]');
ok('las estancias de la planta, a la vista bajo el plano', (await p.$$('[data-verify="editor"] .chip-est')).length === (await p.$$('#plano-svg .sala')).length);
await p.click('[data-verify="editor"] [data-elegir="b5"]'); // la despensa, para hacer sitio
await p.click('#est-del');
await p.click('[data-anadir-abrir]');
ok('«+ Añadir» saca lo que se puede poner de un toque', (await p.$$('[data-plantilla]')).length >= 15
  && await p.isVisible('[data-plantilla="gimnasio"]') && await p.isVisible('[data-plantilla="bano"]'));
await p.screenshot({ path: `${OUT}/casa-editor-anadir.png` });
await p.click('[data-plantilla="aseo"]');
await p.waitForSelector('[data-verify="estancia"]');
ok('el aseo entra en el hueco libre de la casa, elegido y sin pisar nada', (await p.inputValue('[data-est="nombre"]')) === 'Aseo'
  && !(await p.isVisible('#est-pisa')) && (await p.textContent('#toast')).includes('Añadido'));
const medida = k => p.inputValue(`[data-est="${k}"]`).then(Number);
const w0 = await medida('w'), x0 = await medida('x');
await p.click('[data-tam="w"][data-d="0.1"]');
ok('el + del largo la crece 10 cm', Math.abs((await medida('w')) - (w0 + 0.1)) < 1e-9, String(await medida('w')));
await p.click('[data-tam="w"][data-d="-0.1"]');
await abrirMas();
await p.click(`[data-mover="x"][data-d="-0.1"]`);
ok('moverla 10 cm la pega a la de al lado, y lo dice', Math.abs((await medida('x')) - (x0 - 0.1)) < 1e-9
  && await p.isVisible('#est-pisa') && /Se pisa con/.test(await p.textContent('#est-pisa')));
await abrirMas();
await p.click('[data-mover="x"][data-d="0.1"]');
ok('y al volver deja de pisarse', !(await p.isVisible('#est-pisa')));
await p.screenshot({ path: `${OUT}/casa-editor-estancia.png` });
const anchoEd = await p.$eval('#plano-panel', el => el.scrollWidth - el.clientWidth);
ok('el editor cabe a lo ancho', anchoEd <= 1, String(anchoEd));
await abrirMas();
await p.selectOption('[data-est-planta]', 'sotano');
await p.waitForTimeout(100);
ok('se lleva a otra planta, en el mismo sitio, y se va con ella', await p.$eval('[data-planta="sotano"]', b => b.classList.contains('on'))
  && (await p.inputValue('[data-est="nombre"]')) === 'Aseo' && Math.abs((await medida('x')) - x0) < 1e-9);
await p.click('#est-del');
ok('y se quita', !(await p.$$eval('[data-verify="editor"] .chip-est', n => n.map(x => x.textContent))).some(t => t.includes('Aseo')));
await p.click('[data-ed-planta="baja"]');
await p.click('[data-anadir-abrir]');
await p.click('[data-plantilla="gimnasio"]');
await p.waitForSelector('[data-verify="estancia"]');
ok('si no cabe libre, lo dice y queda encima, para moverla', (await p.textContent('#toast')).includes('no cabe libre') && await p.isVisible('#est-pisa'));
await p.click('#est-del');
ok('↶ deshace lo último: el gimnasio vuelve', await p.$eval('#ed-deshacer', b => !b.disabled) && (await p.click('#ed-deshacer'), true)
  && (await p.$$eval('[data-verify="editor"] .chip-est', n => n.map(x => x.textContent))).some(t => t.includes('Gimnasio')));
await p.click('#ed-rehacer');
ok('y ↷ lo rehace', !(await p.$$eval('[data-verify="editor"] .chip-est', n => n.map(x => x.textContent))).some(t => t.includes('Gimnasio')));

// ── el editor a pantalla completa: asas, la calle abajo, la revisión al dar a «Listo» ──
ok('el plano ocupa la pantalla', await p.$eval('.plano-wrap', el => el.getBoundingClientRect().height > 700));
await p.click('[data-verify="editor"] [data-elegir="b3"]');
await p.waitForSelector('#plano-svg .asa');
ok('la estancia elegida, con un asa en cada lado y cada esquina', (await p.$$('#plano-svg .asa')).length === 8);
const anchoAsa = await p.inputValue('[data-est="w"]').then(Number), altoAsa = await p.inputValue('[data-est="h"]').then(Number);
const asaD = await p.$eval('#plano-svg .asa[data-lado="r"] .asa-toque', el => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await p.mouse.move(asaD.x, asaD.y); await p.mouse.down();
await p.mouse.move(asaD.x + 30, asaD.y, { steps: 6 });
ok('mientras se estira, dice a cuánto queda de lo de al lado', (await p.$$('#plano-svg [data-distancia]')).length >= 1);
await p.mouse.up();
await p.waitForTimeout(100);
const tras = [await p.inputValue('[data-est="w"]').then(Number), await p.inputValue('[data-est="h"]').then(Number)];
ok('el asa de un lado estira solo ese lado', (tras[0] !== anchoAsa) !== (tras[1] !== altoAsa), `${anchoAsa}×${altoAsa} → ${tras.join('×')}`);
const vertical0 = await p.$eval('#plano-svg', el => el.classList.contains('vertical'));
await p.click('#ed-girar');
ok('⟳ gira el dibujo (sin parcela no hay calle que poner abajo)', (await p.$eval('#plano-svg', el => el.classList.contains('vertical'))) !== vertical0);
await p.click('#ed-girar');
await p.click('#est-ok');
await p.waitForTimeout(150);
await salirDelEditor();
ok('al salir, el plano vuelve a su sitio', !(await editando()));
// «Listo» con algo pisado: la revisión lo enseña numerado en el dibujo, y se aplica o no
await p.evaluate(() => {
  const c = JSON.parse(localStorage.getItem('navata.casa.v1'));
  const baja = c.plano.plantas.find(x => x.id === 'baja');
  const d = baja.estancias.find(e => e.id === 'b5');
  if (d) d.x = Math.round((d.x - 0.2) * 100) / 100; // la despensa pisa 20 cm el distribuidor
  localStorage.setItem('navata.casa.v1', JSON.stringify(c));
});
await p.reload({ waitUntil: 'networkidle' });
await p.click('[data-view="plano"]');
await p.click('[data-ed-entrar]');
await p.click('#ed-listo');
await p.waitForSelector('[data-verify="revision"]');
ok('«Listo» revisa la casa entera y lo enseña', (await p.textContent('[data-verify="revision"] .hoja-cab')).match(/cambio|retoque|mirar/));
const enBaja = await p.$$('[data-rev-cambio][data-planta-cambio="baja"]');
ok('cada cambio de la planta a la vista, numerado también en el dibujo', enBaja.length > 0 && (await p.$$('#plano-svg [data-cambio]')).length === enBaja.length,
  `${enBaja.length} en la lista, ${(await p.$$('#plano-svg [data-cambio]')).length} en el dibujo`);
const quedanPisadas = /se pisan/.test(await p.textContent('[data-verify="revision"]'));
await p.screenshot({ path: `${OUT}/casa-editor-revision.png` });
await p.click('[data-rev-aplicar]');
await p.waitForTimeout(150);
ok('«Aplicar» lo deja hecho y sale del editor', !(await editando()) && (await p.textContent('#toast')).includes('Aplicado'));
ok('y no queda nada pisado (salvo lo que avisa)', quedanPisadas || (await p.$$('#plano-svg .sala.choca')).length === 0);
// los bocetos, a mano desde el editor
await p.click('[data-ed-entrar]');
await p.click('[data-ed-bocetos]');
ok('los bocetos: el que usas, con sus versiones', await p.isVisible('[data-verify="bocetos"] .boceto.on')
  && /versi/.test(await p.textContent('[data-verify="bocetos"] .boceto.on')) && !(await p.textContent('[data-verify="bocetos"]')).includes('versiónes'));
await p.fill('[data-boceto-nombre]', 'Con el aseo abajo');
await p.click('[data-boceto-guardar]');
ok('guardar el de ahora como boceto nuevo', (await p.textContent('#toast')).includes('Con el aseo abajo'));
await p.click('[data-hoja-cerrar]');
// la IA: sin clave, la pide; con clave, manda el plano y enseña lo que vuelve como una revisión
await p.click('[data-ed-ia]');
ok('la IA pide la clave, que se queda en el móvil', await p.isVisible('[data-ia-clave]') && (await p.textContent('[data-verify="ia"]')).includes('solo en este móvil'));
let pedidaIA = null;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
await p.route('https://api.anthropic.com/**', async route => {
  if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: CORS }); return; }
  pedidaIA = { cabeceras: route.request().headers(), cuerpo: JSON.parse(route.request().postData() || '{}') };
  const plano = JSON.parse(await p.evaluate(() => localStorage.getItem('navata.casa.v1'))).plano;
  const plantas = plano.plantas.map(pl => ({ id: pl.id, estancias: pl.estancias.map(e => ({ id: e.id, nombre: e.nombre, tipo: e.tipo, x: e.x, y: e.y, w: e.w, h: e.h, ...(e.de ? { de: e.de } : {}) })) }));
  const despensa = plantas.find(x => x.id === 'baja').estancias.find(e => /Despensa|Cocina/.test(e.nombre));
  await route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({
    id: 'msg_prueba', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'tool_use',
    content: [{ type: 'tool_use', id: 'toolu_1', name: 'proponer_plano', input: {
      resumen: 'Una propuesta de prueba', plantas,
      cambios: [{ planta: 'baja', estancias: despensa ? [despensa.id] : [], texto: 'Te lo dejo igual: es una prueba' }] } }],
    usage: { input_tokens: 10, output_tokens: 10 } }) });
});
await p.fill('[data-ia-clave]', 'sk-ant-api03-' + 'x'.repeat(40));
await p.click('[data-ia-guardar]');
await p.waitForSelector('[data-verify="revision"][data-origen="ia"]', { timeout: 15000 });
ok('la IA recibe el plano, con la clave en su cabecera', pedidaIA?.cabeceras['x-api-key']?.startsWith('sk-ant-') && JSON.stringify(pedidaIA.cuerpo).includes('proponer_plano'));
ok('y lo que propone sale como una revisión, cambio a cambio', (await p.textContent('[data-verify="revision"]')).includes('Te lo dejo igual'));
ok('la clave no va a tus datos', !(await p.evaluate(() => localStorage.getItem('navata.casa.v1'))).includes('sk-ant-'));
await p.click('[data-rev-descartar]');
await p.unroute('https://api.anthropic.com/**');
await salirDelEditor();
// 🩺 mandar a Claude lo que ves: sin GitHub, se copia
await p.click('#diagnostico');
ok('🩺 abre «Mandar a Claude lo que ves»', await p.isVisible('[data-diag-nota]'));
ok('sin GitHub conectado, enviar no se puede (y se ve)', await p.$eval('[data-diag-enviar]', b => b.disabled && getComputedStyle(b).opacity < 0.8));
await p.click('[data-diag-cerrar]');

// ── obra › partidas: cambiar un precio ──
await p.click('[data-view="obra"]');
ok('Obra vuelve a donde estabas', await p.isVisible('[data-cal="chimenea"]'));
await p.click('#calidades [data-ir="presupuesto"]');
ok('la pestaña Obra sigue marcada en Partidas', await p.$eval('[data-view="obra"]', b => b.classList.contains('active')));
const antes = euros(await p.textContent('#rs-total'));
await p.click('[data-pl="ventanas"] .pl-top');
ok('una partida abierta dice qué compras en cada escenario', (await p.$$('[data-pl="ventanas"] .nivel')).length === 3);
ok('y lo que dice la norma', (await p.textContent('[data-pl="ventanas"] .nota-norma')).includes('aluminio'));
await p.screenshot({ path: `${OUT}/casa-partida-niveles.png` });
await p.click('[data-pl="cocina"] .pl-top');
await p.fill('[data-precio="cocina"][data-k="0"]', '45000');
await p.dispatchEvent('[data-precio="cocina"][data-k="0"]', 'change');
await p.waitForTimeout(150);
const despues = euros(await p.textContent('#rs-total'));
ok('subir la cocina sube el total', despues > antes + 10000, `${antes} → ${despues}`);
await p.screenshot({ path: `${OUT}/casa-presupuesto.png` });

// ── energía ──
await p.click('[data-view="energia"]');
await p.waitForSelector('#energia .hero-total');
const cubre = await p.textContent('#energia .hero-total');
ok('dice cuánto cubre el tejado', /^\d{1,3} %$/.test(cubre.trim()), cubre);
ok('doce meses en el gráfico', (await p.$$('#energia [data-mes]')).length === 12);
ok('cuatro partes en lo que gasta', (await p.$$eval('#energia .leyenda:not(.en-linea) .ley', n => n.length)) === 4);
ok('hay conclusiones', (await p.$$('#energia .conclusiones li')).length >= 4);
const ancho = await p.$eval('#energia', el => el.scrollWidth - el.clientWidth);
ok('nada se sale a lo ancho', ancho <= 1, String(ancho));
await p.screenshot({ path: `${OUT}/casa-energia.png`, fullPage: false });
await p.$eval('#energia [data-mes="11"]', el => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
ok('tocar un mes enseña su detalle', (await p.textContent('#det-mes')).includes('Diciembre'));
await p.click('#energia [data-sec="tejado"] > summary');
await p.fill('[data-e="bateria.kwh"]', '10');
await p.dispatchEvent('[data-e="bateria.kwh"]', 'change');
await p.waitForTimeout(150);
ok('cambiar la batería baja el presupuesto', (await p.textContent('#toast')).includes('Presupuesto: −'), await p.textContent('#toast'));
ok('la sección sigue abierta tras el cambio', await p.$eval('[data-sec="tejado"]', d => d.open));
// Abrir y cambiar en el mismo instante: el evento «toggle» del navegador llega en
// otra tarea, después del repintado. Así falló en CI con el código de antes.
const sigue = await p.evaluate(() => {
  document.querySelector('#energia [data-sec="casa"]').open = true;
  const i = document.querySelector('[data-e="casa.personas"]');
  i.value = '5';
  i.dispatchEvent(new Event('change', { bubbles: true }));
  return document.querySelector('#energia [data-sec="casa"]').open;
});
ok('abrir y cambiar a la vez no cierra la sección', sigue);
ok('y el cambio se ve', (await p.textContent('[data-sec="casa"] .aj-sub')).includes('5 personas'));
await p.fill('[data-e="solar.inclinacion"]', '95');
await p.dispatchEvent('[data-e="solar.inclinacion"]', 'change');
await p.waitForTimeout(100);
ok('un número fuera de rango no se acepta', (await p.inputValue('[data-e="solar.inclinacion"]')) === '30');
await p.click('#energia [data-sec="huerto"] > summary');
const conHuerto = euros(await p.textContent('#sub'));
await p.click('[data-cal-e="huerto"] [data-v="no"]');
await p.waitForTimeout(150);
ok('quitar el huerto en Energía lo quita del presupuesto', euros(await p.textContent('#sub')) < conHuerto);
ok('y ya no gasta', (await p.textContent('#energia [data-sec="huerto"] .aj-sub')).trim() === 'no');
await p.screenshot({ path: `${OUT}/casa-energia-ajustes.png`, fullPage: false });
await p.click('[data-cal-e="huerto"] [data-v="si"]');

// ── pasos ──
await p.click('[data-view="pasos"]');
await p.click('[data-paso="cedula"]');
await p.click('[data-paso="cedula"]');
ok('el paso pasa a hecho', (await p.getAttribute('[data-paso="cedula"]', 'aria-label')) !== null
  && await p.$eval('[data-paso="cedula"]', b => b.closest('.paso').classList.contains('hecho')));
await p.click('[data-abrir="geotecnico"]');
ok('un paso abierto dice quién lo hace y lo que cuesta', (await p.textContent('.quien')).includes('Cuesta'));
await p.screenshot({ path: `${OUT}/casa-pasos.png` });

// ── lo que te ahorras haciéndolo tú ──
const ahorroDeAhora = () => p.$eval('[data-ahorro]', el => ({ total: +el.dataset.ahorro, ya: +el.dataset.ya, porHacer: +el.dataset.porHacer, bonif: +el.dataset.bonif }));
const ah0 = await ahorroDeAhora();
ok('Pasos dice cuánto te ahorras haciéndolo tú', ah0.total > 10000 && (await p.textContent('.ahorro-total')).includes('€'), JSON.stringify(ah0));
ok('la cédula hecha cuenta como ya ahorrado', ah0.ya === 272, String(ah0.ya));
ok('y las bonificaciones de la parte solar', ah0.bonif > 0);
ok('el paso abierto dice lo que te ahorras y de dónde sale', (await p.textContent('[data-paso-id="geotecnico"] .ahorro-paso')).includes('Te ahorras')
  && (await p.textContent('[data-paso-id="geotecnico"] .ahorro-paso')).includes('IVA'));
ok('y cómo se hace, tarea a tarea', (await p.$$('[data-paso-id="geotecnico"] .tarea')).length === 4);
ok('y dónde saber más', (await p.getAttribute('[data-paso-id="geotecnico"] .enlaces-paso a', 'href')).startsWith('https://www.codigotecnico.org/'));
await p.click('[data-paso-id="geotecnico"] .tarea >> nth=1');
ok('marcar una tarea la tacha y pone el paso en marcha', await p.$eval('[data-paso-id="geotecnico"]',
  el => el.classList.contains('marcha') && el.querySelectorAll('.tarea.hecha').length === 1));
await p.click('[data-abrir="geotecnico"]');
ok('el paso cerrado dice cuántas tareas lleva', (await p.textContent('[data-abrir="geotecnico"]')).includes('1/4'));
await p.click('[data-abrir="hipoteca"]');
await p.click('[data-delego="hipoteca"][data-v="1"]');
const ah1 = await ahorroDeAhora();
ok('si la hipoteca la lleva otro, deja de contar en lo que te ahorras', ah1.porHacer === ah0.porHacer - 4000, `${ah0.porHacer} → ${ah1.porHacer}`);
ok('y dice lo que pagarás', (await p.textContent('[data-paso-id="hipoteca"] .ahorro-cifra')).includes('Lo pagarás'));
ok('se dice que es otro el que lo lleva', (await p.textContent('[data-ahorro]')).includes('que haga otro'));
await p.click('[data-gremios] > summary');
ok('llave en mano o por gremios, con números', /gestor de obra[\s\S]*€/.test(await p.textContent('[data-gremios]')));
const anchoPasos = await p.$eval('#pasos', el => el.scrollWidth - el.clientWidth);
ok('Pasos cabe a lo ancho', anchoPasos <= 1, String(anchoPasos));
await p.$eval('[data-ahorro]', el => el.scrollIntoView({ block: 'start' }));
await p.screenshot({ path: `${OUT}/casa-pasos-ahorro.png` });
await p.$eval('[data-paso-id="geotecnico"]', el => el.scrollIntoView({ block: 'start' }));
await p.screenshot({ path: `${OUT}/casa-pasos-tareas.png` });

// ── todo sigue ahí al recargar ──
await p.waitForTimeout(600);
await p.reload({ waitUntil: 'networkidle' });
const guardado = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')));
ok('se guarda el precio', guardado.precios.cocina?.[0] === 45000);
ok('se guarda el paso', guardado.pasos.cedula.estado === 'hecho');
ok('se guardan las tareas hechas', guardado.pasos.geotecnico.tareas?.join() === 'pedir' && guardado.pasos.geotecnico.estado === 'marcha');
ok('y lo que delegas', guardado.pasos.hipoteca.delego === true);
ok('se guarda el plano', guardado.plano.plantas[1].estancias.find(e => e.id === 'b3').w === 3.6);
ok('se guarda la energía', guardado.energia.bateria.kwh === 10 && guardado.calidades.huerto === 'si');
ok('se guardan tus notas y lo que dejas preparado', guardado.apuntes?.bateria?.nota?.includes('coche') && guardado.apuntes.bateria.preparar === true,
  JSON.stringify(guardado.apuntes));

// ── frente a lo que te han ofrecido ──
await p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('navata.casa.v1'));
  s.ofertas = [
    { quien: 'Un arquitecto', corto: 'Arquitecto', fecha: '2026-09-30', m2: 250, lineas: [
      { concepto: 'Construcción', importe: 480000, apartado: 'vivienda' }, { concepto: 'IVA', importe: 48000, apartado: 'iva' }] },
    { quien: 'Una constructora', corto: 'Constructora', m2: 200, lineas: [{ concepto: 'Casa', importe: 460000, apartado: 'vivienda' }] },
  ];
  localStorage.setItem('navata.casa.v1', JSON.stringify(s));
});
await p.reload({ waitUntil: 'networkidle' });
await p.click('[data-view="resumen"]'); // al recargar se vuelve a donde estabas: el resumen hay que pedirlo
ok('el resumen compara con lo que te han ofrecido', await p.isVisible('[data-verify="ofertas"]'));
ok('lo que no trae la oferta se ve', (await p.textContent('[data-apartado="sotano"]')).includes('no viene'));
await p.click('[data-oferta] [data-v="1"]');
ok('se cambia de oferta', (await p.textContent('[data-verify="ofertas"]')).includes('Una constructora'));
const anchoOf = await p.$eval('#resumen', el => el.scrollWidth - el.clientWidth);
ok('la comparación cabe a lo ancho', anchoOf <= 1, String(anchoOf));
await p.$eval('[data-verify="ofertas"]', el => el.scrollIntoView({ block: 'start' }));
await p.screenshot({ path: `${OUT}/casa-ofertas.png` });

// ── lo que sabemos de cada paso (lo escribe Claude en el repositorio privado) ──
await p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('navata.casa.v1'));
  s.expediente = { hipoteca: {
    conclusiones: ['Un banco presta hasta 400.000 € a 30 años.'],
    siguiente: 'Pedir oferta en firme con el proyecto.',
    documentos: [
      { nombre: 'Oferta del banco', fecha: '2026-02-20', donde: 'Correo', enlace: 'https://example.com/oferta' },
      { nombre: 'Enlace raro', enlace: 'javascript:alert(1)' },
    ],
    actualizado: '2026-12-06',
  } };
  localStorage.setItem('navata.casa.v1', JSON.stringify(s));
});
await p.reload({ waitUntil: 'networkidle' });
await p.click('[data-view="pasos"]');
ok('el paso cerrado dice que tiene documentos', (await p.textContent('[data-abrir="hipoteca"]')).includes('📄 2'));
await p.click('[data-abrir="hipoteca"]');
ok('lo que sabemos, con lo siguiente', (await p.textContent('[data-sabemos="hipoteca"]')).includes('Pedir oferta en firme')
  && (await p.textContent('[data-sabemos="hipoteca"]')).includes('400.000'));
ok('el documento con enlace se abre fuera', (await p.getAttribute('[data-sabemos="hipoteca"] .docs a', 'href')) === 'https://example.com/oferta'
  && (await p.getAttribute('[data-sabemos="hipoteca"] .docs a', 'target')) === '_blank');
ok('un enlace que no es https no se pinta como enlace', (await p.$$('[data-sabemos="hipoteca"] .docs a')).length === 1);
ok('la fecha, a la española', (await p.textContent('[data-sabemos="hipoteca"] .docs')).includes('20-2-2026'));
await p.$eval('[data-sabemos="hipoteca"]', el => el.scrollIntoView({ block: 'center' }));
await p.screenshot({ path: `${OUT}/casa-pasos-sabemos.png` });
const guardadoEx = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')));
ok('lo que sabemos sigue guardado al volver a guardar', guardadoEx.expediente?.hipoteca?.conclusiones?.length === 1);

// ── consultas: lo que hay que preguntar fuera, todo junto ──
await p.click('[data-view="pasos"]');
const nCons = +(await p.textContent('#pasos .seg-sub [data-ir="consultas"]')).replace(/\D+/g, '');
ok('Pasos dice cuántas preguntas hay por enviar', nCons >= 14, String(nCons));
await p.click('#pasos .seg-sub [data-ir="consultas"]');
await p.waitForSelector('[data-verify="consultas"]');
ok('Consultas, dentro de Pasos, y el enlace lo dice', p.url().endsWith('casa.html#consultas') && await p.$eval('[data-view="pasos"]', b => b.classList.contains('active')));
ok('una tarjeta por destino: Ayuntamiento, Canal y la eléctrica', (await p.$$('[data-destino]')).length === 3);
const aytoPend = +(await p.getAttribute('[data-destino="ayuntamiento"]', 'data-pendientes'));
await p.click('[data-carta="ayuntamiento"]');
const nCarta = () => p.getAttribute('[data-verify="carta"]', 'data-n').then(Number);
ok('una sola consulta al Ayuntamiento con todas sus preguntas', (await nCarta()) === aytoPend && aytoPend >= 10, String(aytoPend));
const href = await p.getAttribute('[data-correo="ayuntamiento"]', 'href');
ok('se abre en el correo, a Urbanismo, con todo el texto', href.startsWith('mailto:urbanismo@galapagar.es?subject=') && decodeURIComponent(href).includes('Supongo: '));
ok('sin la forma de la parcela, habla de «mi parcela»', (await p.textContent('.carta-texto')).includes('mi parcela'));
await p.$eval('[data-verify="carta"]', el => el.scrollIntoView({ block: 'start' }));
await p.screenshot({ path: `${OUT}/casa-consultas-carta.png` });
await p.click('[data-consulta="subidaMas"] summary');
await p.uncheck('[data-incluir="subidaMas"]');
await p.waitForFunction(n => +document.querySelector('[data-verify="carta"]')?.dataset.n === n, aytoPend - 1);
ok('quitar una pregunta la saca de la consulta', (await nCarta()) === aytoPend - 1);
await p.click('[data-enviada="ayuntamiento"]');
await p.waitForTimeout(100);
ok('«Ya la he enviado»: queda esperando respuesta', (await p.textContent('#toast')).includes('enviadas hoy')
  && +(await p.getAttribute('[data-destino="ayuntamiento"]', 'data-esperando')) === aytoPend - 1
  && +(await p.getAttribute('[data-destino="ayuntamiento"]', 'data-pendientes')) === 1);
ok('y la consulta ya no se ofrece hasta que haga falta recordarla', !(await p.$('[data-carta="ayuntamiento"]'))
  && (await p.textContent('[data-destino="ayuntamiento"]')).includes('esperando respuesta'));
await p.click('[data-consulta="rasante"] summary');
await p.fill('[data-respuesta="rasante"]', 'Desde la media del terreno natural en contacto con la edificación.');
await p.dispatchEvent('[data-respuesta="rasante"]', 'change');
ok('lo que contestan la deja contestada', await p.$eval('[data-consulta="rasante"]', el => el.classList.contains('respondida')));
await p.selectOption('#nc-para', 'ayuntamiento');
await p.fill('#nc-pregunta', '¿Se puede poner una pérgola en el jardín?');
await p.fill('#nc-supuesto', 'Sí, si es desmontable.');
await p.click('#nc-anadir');
ok('tu pregunta entra en la próxima consulta', !!(await p.$('[data-consulta^="p-"]'))
  && +(await p.getAttribute('[data-destino="ayuntamiento"]', 'data-pendientes')) === 2 && !!(await p.$('[data-carta="ayuntamiento"]')));
const anchoCons = await p.$eval('#consultas', el => el.scrollWidth - el.clientWidth);
ok('Consultas cabe a lo ancho', anchoCons <= 1, String(anchoCons));
await p.$eval('[data-verify="consultas"]', el => el.scrollIntoView({ block: 'start' }));
await p.screenshot({ path: `${OUT}/casa-consultas.png` });
await p.waitForTimeout(600);
await p.reload({ waitUntil: 'networkidle' });
const gCons = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')).consultas);
ok('al recargar sigue en Consultas, con lo enviado, lo contestado y lo tuyo', await p.isVisible('[data-verify="consultas"]')
  && gCons.rasante?.respuesta?.includes('media') && gCons.rasante.enviada && gCons.subidaMas?.fuera === true
  && Object.values(gCons).some(c => c.propia && c.pregunta.includes('pérgola')));

// ── una sola app: la misma barra abajo en la casa y en Terreno ──
await p.goto(base + 'casa.html', { waitUntil: 'networkidle' });
ok('la barra de la casa lleva Terreno', (await p.$$('#tabbar .tab')).length === 6 && await p.$('#tabbar a.tab[href="index.html"]') !== null);
await p.click('#tabbar a.tab[href="index.html"]');
await p.waitForURL(/index\.html$/);
await p.waitForSelector('#barra-app');
ok('Terreno abre la topografía, con la misma barra abajo', (await p.$$('#barra-app .tab')).length === 6
  && (await p.textContent('#barra-app .tab.active')).includes('Terreno'));
ok('y sus secciones arriba, como las de Obra', (await p.$$('#tabbar.secciones .tab')).length === 7 && await p.isVisible('#tabbar.secciones [data-view="data"]'));
ok('enlace a la casa desde la topografía', await p.$('a[href="casa.html"]') !== null);
await p.screenshot({ path: `${OUT}/una-sola-app-terreno.png` });
const bajoSecciones = await p.$eval('#tabbar.secciones', el => el.getBoundingClientRect().bottom);
ok('las secciones no se comen el mapa', bajoSecciones < 130, String(bajoSecciones));
await p.click('#barra-app a[href="casa.html#obra"]');
await p.waitForURL(/casa\.html#obra$/);
await p.waitForSelector('#calidades .seg-sub');
ok('desde Terreno se va derecho a Obra', await p.$eval('[data-view="obra"]', b => b.classList.contains('active')));
await p.click('[data-view="pasos"]');
ok('el enlace dice dónde estás', p.url().endsWith('casa.html#pasos'));
await p.reload({ waitUntil: 'networkidle' });
ok('y al recargar vuelves ahí', await p.$eval('[data-view="pasos"]', b => b.classList.contains('active')));

ok('sin errores en la consola', errs.length === 0, errs.join(' | '));
await b.close();
process.exit(errs.length ? 1 : 0);
