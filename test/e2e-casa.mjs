// Página de la casa en un móvil: totales, obra (calidades y partidas), plano,
// energía, pasos y que todo se guarde al recargar.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const OUT = process.env.SHOT_DIR || 'test/screenshots';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const ctx = await b.newContext({ viewport: { width: 412, height: 870 }, deviceScaleFactor: 2, hasTouch: true });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
p.on('dialog', d => d.accept());
const ok = (n, c, x = '') => console.log((c ? ' ok  ' : 'FAIL ') + n + (x ? ' — ' + x : '')) || (c ? 0 : errs.push(n));
const euros = t => Number(t.replace(/[^\d]/g, ''));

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
await p.click('#est-ok');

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

// ── la app de topografía enlaza con la casa ──
await p.goto(base + 'index.html', { waitUntil: 'networkidle' });
ok('enlace a la casa desde la topografía', await p.$('a[href="casa.html"]') !== null);

ok('sin errores en la consola', errs.length === 0, errs.join(' | '));
await b.close();
process.exit(errs.length ? 1 : 0);
