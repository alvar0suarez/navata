// Pruebas del plano como visor: capas, anchos de paso, tabiques con sus puertas,
// ventanas y muebles en el plano, y medir con imán y recto. Con planos inventados.
import { CAPAS, capasDe, anchosDePaso, estadoPaso, tabiquesEnPlano, contornoDe, huecosEnPlano,
  esquinasMueble, imanes, ajustar, alinear, medida, PASO, TABIQUE } from '../assets/js/casa/visor.js';
import { tabiquesDe } from '../assets/js/casa/interior.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const cerca = (a, b, tol = 0.011) => Math.abs(a - b) <= tol;
const E = (id, nombre, tipo, x, y, w, h) => ({ id, nombre, tipo, x, y, w, h });

// ── las capas ──
const def = capasDe(null);
ok('todas las capas tienen un valor', CAPAS.every(c => typeof def[c.id] === 'boolean'));
ok('de partida, los muebles apagados y las cotas encendidas', def.muebles === false && def.cotas === true);
const mias = capasDe({ muebles: true, cotas: false, raro: true, paso: 'sí' });
ok('lo que cambiaste se respeta', mias.muebles === true && mias.cotas === false);
ok('lo que no es una capa o no es sí/no, no', !('raro' in mias) && mias.paso === true);

// ── anchos de paso ──
// Un pasillo de 1,0 m entre dos dormitorios: tabique a cada lado, 0,90 libres.
const planta = [
  E('d1', 'Dormitorio 1', 'dormir', 0, 0, 4, 3),
  E('p', 'Pasillo', 'circulacion', 0, 3, 6, 1),
  E('d2', 'Dormitorio 2', 'dormir', 0, 4, 4, 3),
  E('b', 'Baño', 'bano', 4, 4, 2, 3),
  E('r', 'Recibidor', 'circulacion', 6, 3, 1.6, 1.8),
];
const a = anchosDePaso(planta);
const pas = a.find(x => x.id === 'p');
ok('un pasillo y un recibidor', a.length === 2, a.map(x => x.id).join());
ok('el pasillo va a lo largo de x', pas.eje === 'x');
ok('con tabique a los dos lados, quita 5 cm de cada uno', cerca(pas.libre, 1 - TABIQUE), String(pas.libre));
ok('0,90 m es justo: cumple, pero no es accesible', pas.estado === 'justo');
ok('la cota cruza el pasillo de tabique a tabique', cerca(pas.a[1], 3.05) && cerca(pas.b[1], 3.95) && cerca(pas.a[0], pas.b[0]));
ok('y no va en medio, donde está su nombre', !cerca(pas.a[0], 3, 0.2));
const solo = anchosDePaso([E('p', 'Pasillo', 'circulacion', 0, 0, 5, 1)]);
ok('sin nada al lado (fachada), no quita nada', cerca(solo[0].libre, 1));
const abierto = anchosDePaso([E('p', 'Pasillo', 'circulacion', 0, 3, 5, 1.2), E('s', 'Salón', 'estar', 0, 4.2, 5, 4)]);
ok('junto al salón hay un paso abierto o un tabique con paso: cuenta como tabique', cerca(abierto[0].libre, 1.15));
const dosPasos = anchosDePaso([E('p', 'Pasillo', 'circulacion', 0, 0, 5, 1), E('q', 'Pasillo 2', 'circulacion', 0, 1, 5, 1)]);
ok('entre dos pasillos no hay tabique', dosPasos.every(x => cerca(x.libre, 1)));
ok('un pasillo vertical mide a lo ancho en x', anchosDePaso([E('p', 'Pasillo', 'circulacion', 0, 0, 1.3, 5)])[0].eje === 'y');
ok('estrecho, justo y accesible', estadoPaso(0.85) === 'estrecho' && estadoPaso(0.9) === 'justo' && estadoPaso(1.19) === 'justo' && estadoPaso(1.2) === 'accesible');
ok('los umbrales: 0,90 y 1,20 m, y puertas de 0,80', PASO.minimo === 0.9 && PASO.accesible === 1.2 && PASO.puerta === 0.8);
ok('la escalera no es un pasillo', anchosDePaso([E('e', 'Escalera', 'circulacion', 0, 0, 3, 3)]).length === 0);

// ── tabiques y puertas ──
const tab = tabiquesDe(planta).tabiques;
const tp = tabiquesEnPlano(planta, tab);
ok('un tabique por pared compartida', tp.length === tab.length);
const pd1 = tp.find(t => t.entre.includes('d1') && t.entre.includes('p'));
ok('del pasillo al dormitorio, una puerta', pd1?.puerta?.tipo === 'puerta', pd1?.tipo);
ok('la puerta mide 0,82', cerca(pd1.puerta.ancho, 0.82));
ok('abre hacia el dormitorio, no hacia el pasillo', pd1.puerta.hacia[1] < 0, JSON.stringify(pd1.puerta.hacia));
ok('el tabique se parte donde va la puerta', pd1.tramos.length >= 1 && pd1.tramos.every(([p, q]) => {
  const d0 = Math.hypot(p[0] - pd1.puerta.p0[0], p[1] - pd1.puerta.p0[1]), d1 = Math.hypot(q[0] - pd1.puerta.p1[0], q[1] - pd1.puerta.p1[1]);
  return d0 > 0.01 || d1 > 0.01;
}));
const largoTramos = pd1.tramos.reduce((t, [p, q]) => t + Math.hypot(q[0] - p[0], q[1] - p[1]), 0);
const largoTabique = Math.hypot(tab.find(t => t.entre.includes('d1') && t.entre.includes('p')).b[0] - tab.find(t => t.entre.includes('d1') && t.entre.includes('p')).a[0], 0);
ok('pared más puerta = el tabique entero', cerca(largoTramos + pd1.puerta.ancho, largoTabique), `${largoTramos} + ${pd1.puerta.ancho} / ${largoTabique}`);
const suite = tabiquesEnPlano([E('m', 'Dormitorio principal', 'dormir', 0, 0, 4, 4), E('bp', 'Baño principal', 'bano', 4, 0, 2.5, 3)]);
ok('entre dormitorio y baño, la puerta abre al baño (el pequeño)', suite[0].puerta?.hacia[0] > 0, JSON.stringify(suite[0].puerta?.hacia));

// ── contorno y ventanas ──
const co = contornoDe(planta, 0.3);
ok('el contorno es la caja más el muro', cerca(co.x0, -0.3) && cerca(co.y0, -0.3) && cerca(co.x1, 7.9) && cerca(co.y1, 7.3));
ok('con su largo y su fondo', cerca(co.largo, 8.2) && cerca(co.fondo, 7.6));
ok('sin estancias, no hay contorno', contornoDe([]) === null);
const c = { x0: -0.3, y0: -0.3, L: 8.2, A: 7.6 };
const hs = [
  { f: 0, desde: 1, hasta: 2.4, tipo: 'ventana', planta: 'baja' },
  { f: 1, desde: 2, hasta: 3, tipo: 'ventana', planta: 'baja' },
  { f: 2, desde: 1, hasta: 2, tipo: 'balconera', planta: 'baja' },
  { f: 3, desde: 0.5, hasta: 1.5, tipo: 'puerta', planta: 'baja' },
  { f: 0, desde: 1, hasta: 2, tipo: 'ventana', planta: 'alta' },
];
const vs = huecosEnPlano(hs, c, 'baja', 0.3);
ok('solo las de la planta', vs.length === 4);
ok('fachada 0: a lo largo de x, por el eje del muro', cerca(vs[0].a[0], 0.7) && cerca(vs[0].b[0], 2.1) && cerca(vs[0].a[1], -0.15));
ok('fachada 1: a lo largo de y, en x máxima', cerca(vs[1].a[0], 7.75) && cerca(vs[1].a[1], 1.7) && cerca(vs[1].b[1], 2.7));
ok('fachada 2: de derecha a izquierda', cerca(vs[2].a[0], 6.9) && cerca(vs[2].b[0], 5.9) && cerca(vs[2].a[1], 7.15));
ok('fachada 3: de arriba abajo', cerca(vs[3].a[1], 6.8) && cerca(vs[3].b[1], 5.8) && cerca(vs[3].a[0], -0.15));
ok('cada hueco sabe dónde queda fuera', JSON.stringify(vs.map(v => v.fuera)) === JSON.stringify([[0, -1], [1, 0], [0, 1], [-1, 0]]));
ok('y su ancho', cerca(vs[0].ancho, 1.4));
ok('sin parcela no hay ventanas', huecosEnPlano(hs, null, 'baja').length === 0);

// ── muebles ──
const cama = esquinasMueble({ x: 2, y: 1, w: 1.6, d: 2, giro: 0 });
ok('un mueble sin girar: su caja', JSON.stringify(cama) === JSON.stringify([[1.2, 0], [2.8, 0], [2.8, 2], [1.2, 2]]));
const girada = esquinasMueble({ x: 0, y: 0, w: 2, d: 1, giro: Math.PI / 2 });
ok('girado 90°, el ancho va en y', cerca(Math.abs(girada[0][1] - girada[1][1]), 2) && cerca(Math.abs(girada[1][0] - girada[2][0]), 1));

// ── medir ──
const im = imanes(planta, co);
ok('imanes: las esquinas de cada estancia y del contorno', im.puntos.length === 4 * (planta.length + 1));
const esquina = ajustar([4.1, 3.07], im, 0.25);
ok('cerca de una esquina, se pega a ella', esquina.a === 'esquina' && cerca(esquina.p[0], 4) && cerca(esquina.p[1], 3));
const borde = ajustar([2.0, 2.9], im, 0.25);
ok('cerca de un borde, se pega al borde', borde.a === 'borde' && cerca(borde.p[1], 3) && cerca(borde.p[0], 2));
const libre = ajustar([2.02, 1.53], im, 0.25);
ok('lejos de todo, a la rejilla de 5 cm', libre.a === 'libre' && cerca(libre.p[0], 2) && cerca(libre.p[1], 1.55));
ok('casi en horizontal, se endereza', JSON.stringify(alinear([0, 0], [3, 0.2])) === JSON.stringify([3, 0]));
ok('casi en vertical, también', JSON.stringify(alinear([1, 1], [1.2, 4])) === JSON.stringify([1, 4]));
ok('en diagonal, se queda', JSON.stringify(alinear([0, 0], [2, 2])) === JSON.stringify([2, 2]));
const md = medida([0, 0], [3, 4]);
ok('una medida: largo y lo que avanza en cada eje', md.largo === 5 && md.dx === 3 && md.dy === 4 && md.diagonal);
ok('una medida recta no es diagonal', medida([0, 0], [2.5, 0]).diagonal === false);

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
