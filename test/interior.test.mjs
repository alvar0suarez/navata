// Pruebas de la casa por dentro (tabiques y puertas, escalera, muebles, dónde asomarse,
// chocar con las paredes), de los árboles sacados de la foto aérea y de lo que se podría
// construir en la parcela de al lado. Con una parcela y unos planos inventados.
import { entreDos, tabiquesDe, peldanosDe, mueblesDe, miradoresDe, paredesDe, chocar, paredComun } from '../assets/js/casa/interior.js';
import { huecosDe, alturasDe, envolventeVecina, simplificar, vecinosDe, puertaDe } from '../assets/js/casa/volumen.js';
import { arbolesDeFoto } from '../assets/js/casa/arboleda.js';
import { enParcela } from '../assets/js/casa/calculo.js';
import { estadoInicial } from '../assets/js/casa/estado.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const cerca = (a, b, tol) => Math.abs(a - b) <= tol;

const rad = g => g * Math.PI / 180;
const o = [Math.sin(rad(30)), Math.cos(rad(30))], w = [o[1], -o[0]];
const P = (a, b) => [500000 + o[0] * a + w[0] * b, 4500000 + o[1] * a + w[1] * b];
const CAT = { refcat: 'PRUEBA', vertices: [P(15.8, 8), P(15.8, -8), P(-15.8, -8), P(-15.8, 8)], entrada: P(15.9, 0.5), convergencia: 0, lat: 40.59, lon: -3.98 };
const E = (id, nombre, tipo, x, y, w_, h) => ({ id, nombre, tipo, x, y, w: w_, h });
const plano = () => ({ plantas: [
  { id: 'sotano', nombre: 'Sótano', estancias: [E('s1', 'Garaje', 'garaje', 5, 0, 7, 6), E('s2', 'Escalera', 'circulacion', 10, 6, 2, 2), E('s3', 'Bodega', 'servicio', 0, 0, 5, 8)] },
  { id: 'baja', nombre: 'Planta baja', estancias: [
    E('b1', 'Salón', 'estar', 0, 0, 4, 8), E('b2', 'Comedor', 'estar', 4, 0, 3, 4), E('b3', 'Cocina', 'estar', 10, 0, 2, 3),
    E('b4', 'Dormitorio', 'dormir', 7, 0, 3, 4), E('b5', 'Pasillo', 'circulacion', 4, 4, 6, 1), E('b6', 'Baño', 'bano', 7, 5, 3, 3),
    E('b7', 'Estudio', 'estar', 4, 5, 3, 3), E('b8', 'Recibidor', 'circulacion', 10, 3, 2, 2), E('b9', 'Escalera', 'circulacion', 10, 5, 2, 3)] },
  { id: 'alta', nombre: 'Planta alta', estancias: [
    E('a1', 'Hueco del salón', 'hueco', 0, 0, 4, 4), E('a2', 'Dormitorio principal', 'dormir', 0, 4, 4, 4),
    E('a3', 'Pasillo', 'circulacion', 4, 4, 6, 1), E('a4', 'Baño principal', 'bano', 4, 5, 3, 3), E('a5', 'Dormitorio 2', 'dormir', 4, 0, 3, 4),
    E('a6', 'Dormitorio 3', 'dormir', 7, 0, 3, 4), E('a7', 'Vestidor', 'servicio', 7, 5, 3, 3), E('a8', 'Escalera', 'circulacion', 10, 5, 2, 3),
    E('a9', 'Despacho', 'estar', 10, 0, 2, 4.9)] },
] });
const proyecto = () => {
  const s = estadoInicial();
  s.plano = plano();
  s.parcela = { catastro: JSON.parse(JSON.stringify(CAT)), desdeCalle: 6 };
  return s;
};
const s = proyecto();
const { g, c } = enParcela(s);
const hs = huecosDe(s, c);
const est = id => s.plano.plantas.find(p => p.id === id).estancias;
const de = (id, planta) => est(planta).find(e => e.id === id);

// ── qué hay entre dos estancias ──
const k = (a, b) => entreDos({ nombre: a[0], tipo: a[1] }, { nombre: b[0], tipo: b[1] });
ok('salón y comedor, abiertos', k(['Salón', 'estar'], ['Comedor', 'estar']) === 'abierto');
ok('del pasillo a un dormitorio, puerta', k(['Pasillo', 'circulacion'], ['Dormitorio', 'dormir']) === 'puerta');
ok('del pasillo al salón, un paso ancho', k(['Pasillo', 'circulacion'], ['Salón', 'estar']) === 'paso');
ok('junto a la doble altura, barandilla si es de paso', k(['Hueco', 'hueco'], ['Pasillo', 'circulacion']) === 'barandilla');
ok('pero un dormitorio lleva su pared', k(['Hueco', 'hueco'], ['Dormitorio principal', 'dormir']) === 'muro');
ok('el principal, con puerta a su vestidor y a su baño', k(['Dormitorio principal', 'dormir'], ['Vestidor', 'servicio']) === 'puerta'
  && k(['Dormitorio principal', 'dormir'], ['Baño', 'bano']) === 'puerta');
ok('entre dos dormitorios, pared', k(['Dormitorio 2', 'dormir'], ['Dormitorio 3', 'dormir']) === 'muro');
ok('la escalera no abre puerta a un cuarto (daría a mitad de un tramo)', k(['Escalera', 'circulacion'], ['Dormitorio', 'dormir']) === 'muro'
  && k(['Escalera', 'circulacion'], ['Baño', 'bano']) === 'muro' && k(['Escalera', 'circulacion'], ['Despensa', 'servicio']) === 'muro');
ok('pero sí al garaje y al recibidor', k(['Escalera', 'circulacion'], ['Garaje', 'garaje']) === 'puerta' && k(['Escalera', 'circulacion'], ['Recibidor', 'circulacion']) === 'abierto');
ok('la volada, abierta al salón; la de siempre, con su paso', k(['Escalera (volada)', 'circulacion'], ['Salón', 'estar']) === 'abierto'
  && k(['Escalera', 'circulacion'], ['Salón', 'estar']) === 'paso');
ok('un dormitorio «con baño», con puerta a su baño; uno cualquiera, no', k(['Dormitorio con baño', 'dormir'], ['Baño', 'bano']) === 'puerta'
  && k(['Dormitorio 2', 'dormir'], ['Baño', 'bano']) === 'muro');
{
  // el baño junto a la escalera entra por el dormitorio, no por la escalera
  const t1 = tabiquesDe([E('r', 'Recibidor', 'circulacion', 0, 0, 2, 2), E('d', 'Dormitorio con baño', 'dormir', 2, 0, 3, 3),
    E('e', 'Escalera', 'circulacion', 0, 2, 2, 4), E('b', 'Baño', 'bano', 2, 3, 3, 3)]);
  const del = id => t1.tabiques.filter(x => x.entre.includes(id) && x.tipo !== 'muro').map(x => x.entre.find(y => y !== id)).sort().join();
  ok('el baño junto a la escalera, solo con puerta a su dormitorio', t1.accesibles.size === 4 && del('b') === 'd', del('b'));
  // si un cuarto solo se puede abrir a la escalera o a otro, mejor al otro aunque la pared sea más corta
  const t2 = tabiquesDe([E('e', 'Escalera', 'circulacion', 0, 0, 2, 5), E('g', 'Gimnasio', 'estar', 2, 0, 3, 2), E('s', 'Sauna', 'servicio', 2, 2, 2, 3)]);
  const puertaSauna = t2.tabiques.find(x => x.entre.includes('s') && x.tipo === 'puerta');
  ok('la sauna, por el gimnasio y no por la escalera', t2.accesibles.size === 3 && puertaSauna?.entre.includes('g'), JSON.stringify(puertaSauna?.entre));
}
ok('la pared común de dos estancias', JSON.stringify(paredComun(E('a', '', 'estar', 0, 0, 3, 4), E('b', '', 'estar', 3, 1, 2, 2))) === JSON.stringify({ a: [3, 1], b: [3, 3] }));

// ── tabiques: se puede entrar en todo ──
const tb = tabiquesDe(est('baja'));
ok('en la baja se entra por el recibidor y se llega a todo', tb.inicio === 'b8' && tb.accesibles.size === est('baja').length, `${tb.accesibles.size}/${est('baja').length}`);
const ta = tabiquesDe(est('alta'));
ok('arriba, a todo menos al hueco', ta.accesibles.size === est('alta').length - 1 && !ta.accesibles.has('a1'));
ok('las puertas caben en su pared', [...tb.tabiques, ...ta.tabiques].filter(x => x.hueco).every(x => x.hueco[0] >= 0 && x.hueco[1] <= Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) + 1e-9));
const encerrado = [E('r', 'Recibidor', 'circulacion', 0, 0, 2, 2), E('d1', 'Dormitorio', 'dormir', 2, 0, 3, 3), E('d2', 'Dormitorio 2', 'dormir', 5, 0, 3, 3)];
const te = tabiquesDe(encerrado);
ok('un dormitorio que solo da a otro recibe una puerta', te.accesibles.size === 3 && te.tabiques.some(x => x.entre.includes('d2') && x.tipo === 'puerta'));

// ── la escalera ──
const alt = alturasDe(s);
const esc = de('b9', 'baja');
const st = peldanosDe(esc, alt.suelo, alt.sueloAlta - alt.suelo);
ok('la escalera sube hasta el piso de arriba', cerca(Math.max(...st.map(x => x.z1)), alt.sueloAlta, 0.02), String(Math.max(...st.map(x => x.z1))));
{
  const recta = E('x', 'Escalera (volada)', 'circulacion', 0, 0, 6, 1);
  const ida = peldanosDe(recta, 0, 3), vuelta = peldanosDe(recta, 0, 3, true);
  ok('al revés, arranca del otro lado', ida[0].x < 1 && vuelta[0].x > 5 && cerca(ida.at(-1).z1, vuelta.at(-1).z1, 1e-9), `${ida[0].x} → ${vuelta[0].x}`);
}
ok('con tabicas de menos de 18 cm', st.every((x, i) => i === 0 || x.z1 - st[i - 1].z1 < 0.19));
ok('y dentro de su estancia', st.every(x => x.x - x.w / 2 >= esc.x - 0.01 && x.x + x.w / 2 <= esc.x + esc.w + 0.01 && x.y - x.d / 2 >= esc.y - 0.01 && x.y + x.d / 2 <= esc.y + esc.h + 0.01));

// ── muebles ──
const mb = mueblesDe(s, c, 'baja', { huecos: hs }), ma = mueblesDe(s, c, 'alta', { huecos: hs }), ms = mueblesDe(s, c, 'sotano', { huecos: hs });
const dentroDe = (m, planta) => {
  const e = de(m.estancia, planta);
  const r = Math.hypot(m.w, m.d) / 2;
  return m.x >= e.x - 0.05 && m.x <= e.x + e.w + 0.05 && m.y >= e.y - 0.05 && m.y <= e.y + e.h + 0.05 && r < Math.hypot(e.w, e.h);
};
ok('cada mueble, dentro de su estancia', [...mb.map(m => dentroDe(m, 'baja')), ...ma.map(m => dentroDe(m, 'alta')), ...ms.map(m => dentroDe(m, 'sotano'))].every(Boolean));
ok('una cama en cada dormitorio', ['a2', 'a5', 'a6'].every(id => ma.some(m => m.estancia === id && m.tipo === 'cama')) && mb.some(m => m.estancia === 'b4' && m.tipo === 'cama'));
ok('la del principal, de 180', ma.find(m => m.estancia === 'a2' && m.tipo === 'cama').w === 1.8);
ok('mesa y sillas en el comedor', mb.some(m => m.estancia === 'b2' && m.tipo === 'mesa') && mb.filter(m => m.estancia === 'b2' && m.tipo === 'silla').length >= 4);
ok('encimera en la cocina y coches en el garaje', mb.some(m => m.estancia === 'b3' && m.tipo === 'encimera') && ms.filter(m => m.tipo === 'coche').length === 2);
ok('el salón tiene sofá aunque todo sean ventanas', mb.some(m => m.estancia === 'b1' && m.tipo === 'sofa'));
ok('los muebles van al suelo de su planta', ma.every(m => m.z >= alt.sueloAlta - 0.01) && mb.every(m => m.z >= alt.suelo - 0.01));

// ── dónde asomarse ──
const mi = miradoresDe(s, c, hs, alt);
ok('un sitio para cada estancia (menos el hueco)', mi.length === s.plano.plantas.flatMap(p => p.estancias).filter(e => e.tipo !== 'hueco').length);
ok('delante de su ventana, a la altura de los ojos', mi.filter(m => m.ventana).every(m => cerca(m.z, (m.planta === 'alta' ? alt.sueloAlta : alt.suelo) + 1.6, 0.01)));
const enSu = m => { const e = de(m.id, m.planta); return m.x > e.x && m.x < e.x + e.w && m.y > e.y && m.y < e.y + e.h; };
ok('y dentro de la estancia', mi.every(enSu));
const cocina = mi.find(m => m.id === 'b3');
ok('desde la cocina se mira a la calle (x máxima), a la entrada', cocina.ventana && cocina.mira[0] > 0.9, JSON.stringify(cocina.mira));
const garaje = mi.find(m => m.id === 's1');
ok('sin ventana, desde la puerta mirando hacia dentro', !garaje.ventana && enSu(garaje));

// ── andar: las paredes paran ──
const pared = [[[0, 0], [10, 0]]];
const [x1, y1] = chocar([5, 0.1], pared, 0.25);
ok('no se atraviesa una pared', cerca(y1, 0.25, 1e-6) && cerca(x1, 5, 1e-6));
ok('lejos de las paredes, nada cambia', JSON.stringify(chocar([5, 3], pared)) === JSON.stringify([5, 3]));
const pp = paredesDe(c, tb.tabiques, { puerta: puertaDe(hs) });
const conPuerta = tb.tabiques.find(x => x.tipo === 'puerta');
const L = Math.hypot(conPuerta.b[0] - conPuerta.a[0], conPuerta.b[1] - conPuerta.a[1]);
const mid = (conPuerta.hueco[0] + conPuerta.hueco[1]) / 2;
const enHueco = [conPuerta.a[0] + (conPuerta.b[0] - conPuerta.a[0]) * mid / L, conPuerta.a[1] + (conPuerta.b[1] - conPuerta.a[1]) * mid / L];
ok('por una puerta sí se pasa', Math.hypot(...chocar(enHueco, pp, 0.2).map((v, i) => v - enHueco[i])) < 1e-6);
ok('las paredes de fuera también paran (salvo la puerta de casa)', pp.length > tb.tabiques.filter(x => x.tipo !== 'abierto').length);

// ── árboles de la foto aérea ──
const N = 200, img = new Uint8ClampedArray(N * N * 4);
const discos = [[50, 50, 8], [140, 60, 10], [100, 150, 6]];   // píxeles: x, y, radio (0,5 m por píxel)
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const k4 = (y * N + x) * 4;
  const arbol = discos.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) <= r);
  img.set(arbol ? [48, 72, 40, 255] : [182, 172, 148, 255], k4);
}
const b = [1000, 2000, 1100, 2100];   // 100 m en 200 px: 0,5 m por píxel
const arb = arbolesDeFoto(img, N, N, b);
ok('encuentra los tres árboles', arb.length === 3, JSON.stringify(arb));
const esperado = discos.map(([cx, cy, r]) => ({ e: b[0] + cx * 0.5, n: b[3] - cy * 0.5, r: r * 0.5 }));
ok('cada uno donde está su copa', esperado.every(t => arb.some(a => Math.hypot(a.e - t.e, a.n - t.n) < 1.2)));
ok('con el radio de su copa', esperado.every(t => arb.some(a => Math.hypot(a.e - t.e, a.n - t.n) < 1.2 && cerca(a.r, t.r, 1.2))), arb.map(a => a.r).join(' '));
ok('y una altura razonable', arb.every(a => a.h >= 4 && a.h <= 18));
ok('lo que se descarta (dentro de un edificio) no sale', arbolesDeFoto(img, N, N, b, { fuera: (e, n) => e < 1040 }).length === 2);
const prado = new Uint8ClampedArray(N * N * 4).fill(160);
ok('en un prado sin árboles, ninguno', arbolesDeFoto(prado, N, N, b).length === 0);

// ── lo que se podría construir al lado ──
ok('simplificar quita los vértices en línea', simplificar([[0, 0], [5, 0.01], [10, 0], [10, 10], [0, 10]]).length === 4);
const al = [P(15.8, -8), P(15.8, -24), P(-15.8, -24), P(-15.8, -8)].map(q => g.aLocal(q));
const env = envolventeVecina(s, g, al);
ok('en la de al lado, lo de la ordenanza: 10 × 24,6 m hasta la cornisa', env && cerca(env.area, 10 * 24.6, 0.5) && env.alto === alt.cornisa, JSON.stringify(env && env.area));
ok('lejos de la calle no se sabe dónde está su calle', envolventeVecina(s, g, al.map(q => [q[0] - 300, q[1] - 300])) === null);
const sv = { parcela: { vecinos: [{ ref: 'A', estado: 'parque' }, { ref: 'B', estado: 'raro' }, { estado: 'venta' }] } };
ok('de los vecinos, solo los que tienen referencia y estado conocido', Object.keys(vecinosDe(sv)).join() === 'A');

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
