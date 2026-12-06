// Página de la casa en un móvil: totales, calidades, plano, presupuesto, pasos
// y que todo se guarde al recargar.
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
ok('total de partida con el plano', total0 === 1083327, total0);
ok('cabecera con el total', (await p.textContent('#sub')).includes('1.083.327 €'));
await p.screenshot({ path: `${OUT}/casa-resumen.png`, fullPage: false });

// ── calidades: la chimenea suma ──
await p.click('[data-view="calidades"]');
await p.click('[data-cal="chimenea"] [data-v="si"]');
await p.waitForTimeout(150);
const total1 = euros(await p.textContent('.fijo b'));
ok('marcar la chimenea sube el total', total1 > total0, `${total0} → ${total1}`);
ok('avisa de cuánto cambia', (await p.textContent('#toast')).includes('Chimenea'));
await p.screenshot({ path: `${OUT}/casa-calidades.png` });
await p.click('[data-cal="chimenea"] [data-v="no"]');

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

// ── presupuesto: cambiar un precio ──
await p.click('[data-view="presupuesto"]');
const antes = euros(await p.textContent('#rs-total'));
await p.click('[data-pl="cocina"] .pl-top');
await p.fill('[data-precio="cocina"][data-k="0"]', '45000');
await p.dispatchEvent('[data-precio="cocina"][data-k="0"]', 'change');
await p.waitForTimeout(150);
const despues = euros(await p.textContent('#rs-total'));
ok('subir la cocina sube el total', despues > antes + 10000, `${antes} → ${despues}`);
await p.screenshot({ path: `${OUT}/casa-presupuesto.png` });

// ── pasos ──
await p.click('[data-view="pasos"]');
await p.click('[data-paso="cedula"]');
await p.click('[data-paso="cedula"]');
ok('el paso pasa a hecho', (await p.getAttribute('[data-paso="cedula"]', 'aria-label')) !== null
  && await p.$eval('[data-paso="cedula"]', b => b.closest('.paso').classList.contains('hecho')));
await p.screenshot({ path: `${OUT}/casa-pasos.png` });

// ── todo sigue ahí al recargar ──
await p.waitForTimeout(600);
await p.reload({ waitUntil: 'networkidle' });
const guardado = await p.evaluate(() => JSON.parse(localStorage.getItem('navata.casa.v1')));
ok('se guarda el precio', guardado.precios.cocina?.[0] === 45000);
ok('se guarda el paso', guardado.pasos.cedula.estado === 'hecho');
ok('se guarda el plano', guardado.plano.plantas[1].estancias.find(e => e.id === 'b3').w === 3.6);

// ── la app de topografía enlaza con la casa ──
await p.goto(base + 'index.html', { waitUntil: 'networkidle' });
ok('enlace a la casa desde la topografía', await p.$('a[href="casa.html"]') !== null);

ok('sin errores en la consola', errs.length === 0, errs.join(' | '));
await b.close();
process.exit(errs.length ? 1 : 0);
