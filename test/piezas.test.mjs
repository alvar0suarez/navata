// Pruebas de las estancias en varias piezas (en L, con entrada) y de recortar una con otra.
import { estanciaDe, mismaEstancia, principalDe, piezasDe, estanciasDe, areaPiezas, cajaPiezas, mayorDe,
  interseccion, restar, recortar, sustituir, moverEstancia, piezaNueva, quitarPieza } from '../assets/js/casa/piezas.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const E = (id, nombre, tipo, x, y, w, h, de) => ({ id, nombre, tipo, x, y, w, h, ...(de ? { de } : {}) });
const area = l => Math.round(l.reduce((t, p) => t + p.w * p.h, 0) * 100) / 100;

// ── de qué estancia es cada pieza ──
const es = [E('d', 'Dormitorio', 'dormir', 0, 0, 4, 3), E('d2', 'Dormitorio', 'dormir', 4, 2, 1.5, 1, 'd'), E('b', 'Baño', 'bano', 4, 0, 1.5, 2)];
ok('una pieza es de su estancia', estanciaDe(es[1]) === 'd' && estanciaDe(es[0]) === 'd' && mismaEstancia(es[0], es[1]) && !mismaEstancia(es[0], es[2]));
ok('la principal de una pieza', principalDe(es, 'd2') === es[0] && principalDe(es, 'd') === es[0]);
ok('las piezas de una estancia, la principal primero', piezasDe(es, 'd2').map(p => p.id).join() === 'd,d2');
ok('cada estancia una vez', estanciasDe(es).map(x => `${x.e.id}:${x.piezas.length}`).join() === 'd:2,b:1');
ok('su área es la de sus piezas', areaPiezas(piezasDe(es, 'd')) === 13.5);
ok('su caja', JSON.stringify(cajaPiezas(piezasDe(es, 'd'))) === JSON.stringify({ x0: 0, y0: 0, x1: 5.5, y1: 3 }));
ok('la mayor, donde va el nombre', mayorDe(piezasDe(es, 'd')).id === 'd');
ok('una pieza sin su principal es una estancia', estanciasDe([E('x', 'Pasillo', 'circulacion', 0, 0, 1, 3, 'nadie')]).length === 1);

// ── restar ──
ok('lo común de dos', JSON.stringify(interseccion({ x: 0, y: 0, w: 4, h: 3 }, { x: 3, y: 2, w: 2, h: 2 })) === JSON.stringify({ x: 3, y: 2, w: 1, h: 1 }));
ok('sin pisarse, nada', interseccion({ x: 0, y: 0, w: 1, h: 1 }, { x: 1, y: 0, w: 1, h: 1 }) === null);
const esquina = restar({ x: 0, y: 0, w: 4, h: 3 }, { x: 2.5, y: 1.5, w: 2, h: 2 });
ok('quitar una esquina deja una L de dos piezas', esquina.length === 2 && area(esquina) === 9.75, JSON.stringify(esquina));
ok('y la mayor, lo más grande posible', Math.max(...esquina.map(p => p.w * p.h)) === 7.5, JSON.stringify(esquina));
const borde = restar({ x: 0, y: 0, w: 4, h: 3 }, { x: 3, y: -1, w: 2, h: 5 });
ok('quitar un lado entero deja un rectángulo', borde.length === 1 && JSON.stringify(borde[0]) === JSON.stringify({ x: 0, y: 0, w: 3, h: 3 }));
const medio = restar({ x: 0, y: 0, w: 6, h: 4 }, { x: 2, y: 1, w: 2, h: 2 });
ok('un agujero en medio, en cuatro', medio.length === 4 && area(medio) === 20);
ok('lo que queda de menos de 30 cm se tira', restar({ x: 0, y: 0, w: 4, h: 3 }, { x: 0.2, y: -1, w: 5, h: 5 }).length === 0);

// ── recortar una estancia alrededor de otra: el baño en la esquina del dormitorio ──
let n = 0;
const nuevo = () => `p${++n}`;
const planta = [E('dorm', 'Dormitorio', 'dormir', 0.8, 5.5, 6.4, 2.7), E('bano', 'Baño', 'bano', 5, 5.9, 2.1, 2.5)];
const rc = recortar(planta, 'dorm', 'bano', nuevo);
ok('el dormitorio queda en L alrededor del baño', rc && rc.piezas.length === 2 && rc.piezas[0].id === 'dorm' && rc.piezas[1].de === 'dorm', JSON.stringify(rc?.piezas));
ok('y pierde lo que pisaba el baño (y la rendija de 10 cm que sobraba)', rc && Math.abs(rc.perdido - Math.round((6.4 * 2.7 - area(rc.piezas)) * 100) / 100) < 1e-9 && rc.perdido >= 2.1 * 2.3 - 1e-9, String(rc?.perdido));
ok('ninguna pieza pisa el baño', rc.piezas.every(p => !interseccion(p, planta[1])));
ok('las piezas llevan su nombre y su tipo', rc.piezas.every(p => p.nombre === 'Dormitorio' && p.tipo === 'dormir'));
const puesto = sustituir(planta, 'dorm', rc.piezas);
ok('sustituir deja la estancia en su sitio de la lista', puesto.length === 3 && puesto[0].id === 'dorm' && puesto[2].id === 'bano');
ok('sin pisarse, no hay recorte', recortar([E('a', 'A', 'estar', 0, 0, 2, 2), E('b', 'B', 'estar', 2, 0, 2, 2)], 'a', 'b', nuevo) === null);
const comido = recortar([E('a', 'Aseo', 'bano', 1, 1, 1, 1), E('s', 'Salón', 'estar', 0, 0, 4, 4)], 'a', 's', nuevo);
ok('si se la comen entera, desaparece', comido.piezas.length === 0 && comido.quitadas.join() === 'a');

// ── moverla entera, darle una pieza, quitarla ──
const l = sustituir(planta, 'dorm', rc.piezas).map(x => ({ ...x }));
moverEstancia(l, 'dorm', 0.5, -0.5);
ok('moverla mueve todas sus piezas', l.filter(x => x.id === 'dorm' || x.de === 'dorm').every((x, i) => Math.abs(x.x - (rc.piezas[i].x + 0.5)) < 1e-9));
const libre = r => !l.some(x => interseccion(x, r));
const pz = piezaNueva(l, 'bano', 'nueva', libre);
ok('una pieza nueva, pegada y libre', pz && pz.de === 'bano' && libre(pz) && pz.nombre === 'Baño', JSON.stringify(pz));
const sinPrincipal = quitarPieza(sustituir(planta, 'dorm', rc.piezas), 'dorm');
ok('quitar la principal: la otra pieza hereda la estancia', sinPrincipal.some(x => x.id === 'dorm' && !x.de) && sinPrincipal.length === 2);
const sinPieza = quitarPieza(sustituir(planta, 'dorm', rc.piezas), rc.piezas[1].id);
ok('quitar una pieza deja la principal', sinPieza.length === 2 && sinPieza[0].id === 'dorm');

if (fails) { console.log(`\n${fails} fallos`); process.exit(1); }
console.log('\ntodo bien');
