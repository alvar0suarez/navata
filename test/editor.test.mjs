// El editor de estancias: lo que se añade de un toque cae dentro de la casa y sin pisar
// nada, crecer y mover de 10 en 10 cm, y llevarla a otra planta en el mismo sitio.
import { PLANTILLAS, cajaDe, sitioLibre, nuevaEstancia, duplicar, cambiarTam, mover, aOtraPlanta, pisadas, MIN } from '../assets/js/casa/editor.js';
import { claseDe } from '../assets/js/casa/volumen.js';
import { TIPOS } from '../assets/js/casa/modelo.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const e = (id, nombre, tipo, x, y, w, h) => ({ id, nombre, tipo, x, y, w, h });
const pisan = (a, b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
const plano = () => ({ plantas: [
  { id: 'sotano', nombre: 'Sótano', estancias: [e('s1', 'Garaje', 'garaje', 0, 0, 10, 8)] },
  { id: 'baja', nombre: 'Planta baja', estancias: [e('b1', 'Salón', 'estar', 0, 0, 5, 8), e('b2', 'Cocina', 'estar', 5, 0, 5, 4)] },
  { id: 'alta', nombre: 'Planta alta', estancias: [] },
] });

// ── las plantillas ──
ok('dormitorios, baños, gimnasio, despensa… de un toque', ['dormitorio', 'bano', 'aseo', 'gimnasio', 'sauna', 'despacho', 'vestidor', 'despensa', 'escalera']
  .every(id => PLANTILLAS.some(t => t.id === id)));
ok('cada una con un tipo que existe y medidas de verdad', PLANTILLAS.every(t => TIPOS[t.tipo] && t.w >= MIN && t.h >= MIN));
ok('y con un nombre que la app entiende', claseDe(PLANTILLAS.find(t => t.id === 'bano')) === 'bano'
  && claseDe(PLANTILLAS.find(t => t.id === 'principal')) === 'principal' && claseDe(PLANTILLAS.find(t => t.id === 'despensa')) === 'servicio');

// ── dónde cabe ──
const P = plano();
const caja = cajaDe(P);
ok('la caja de la casa: lo que ocupan todas las plantas', caja.x0 === 0 && caja.y0 === 0 && caja.x1 === 10 && caja.y1 === 8);
const libre = sitioLibre(P.plantas[1].estancias, 3, 3, caja);
ok('el primer hueco libre, dentro de la casa', !libre.pisa && libre.x >= 5 && libre.y >= 4 && libre.x + 3 <= 10 && libre.y + 3 <= 8, JSON.stringify(libre));
ok('si no cabe, en el centro y lo dice', sitioLibre(P.plantas[1].estancias, 6, 6, caja).pisa === true);

// ── añadir ──
const r1 = nuevaEstancia(P, 'baja', 'bano', 'n1');
ok('un baño nuevo: dentro de la casa, sin pisar nada', r1 && !r1.pisa && r1.e.nombre === 'Baño' && r1.e.tipo === 'bano'
  && !P.plantas[1].estancias.filter(x => x !== r1.e).some(x => pisan(x, r1.e)) && r1.e.x + r1.e.w <= 10 && r1.e.y + r1.e.h <= 8, JSON.stringify(r1.e));
const r2 = nuevaEstancia(P, 'baja', 'gimnasio', 'n2');
ok('si entero no cabe, más justo antes que encima de otro', r2 && !r2.pisa && r2.e.w < 4 && r2.e.w >= 2, JSON.stringify(r2.e));
const r3 = nuevaEstancia(P, 'sotano', 'sauna', 'n3');
ok('en una planta llena, encima y avisando', r3.pisa === true && pisadas(P.plantas[0], r3.e).length === 1);
const r4 = nuevaEstancia(P, 'alta', 'principal', 'n4');
ok('en una planta vacía, en la esquina de la casa', !r4.pisa && r4.e.x === 0 && r4.e.y === 0 && r4.e.w === 4);
ok('una planta que no existe, nada', nuevaEstancia(P, 'atico', 'bano', 'n5') === null);

// ── duplicar, crecer, mover ──
const d = duplicar(P, 'alta', r4.e, 'n6');
ok('la copia, al lado y sin pisar', !d.pisa && d.e.nombre === 'Dormitorio principal (copia)' && !pisan(d.e, r4.e));
cambiarTam(r4.e, 'w', 0.1);
ok('crecer 10 cm', r4.e.w === 4.1);
cambiarTam(r4.e, 'h', -10);
ok('y encoger, sin bajar de lo mínimo', r4.e.h === MIN);
mover(r4.e, 'x', -0.1); mover(r4.e, 'y', 0.3);
ok('mover en x y en y, redondeado', r4.e.x === -0.1 && r4.e.y === 0.3);
ok('un lado que no existe no toca nada', cambiarTam(r4.e, 'z', 1).w === 4.1 && mover(r4.e, 'z', 1).x === -0.1);

// ── a otra planta ──
const b = P.plantas[1].estancias.find(x => x.id === 'n1');
const antes = { x: b.x, y: b.y };
ok('a otra planta, en el mismo sitio', aOtraPlanta(P, 'n1', 'baja', 'alta') === b && P.plantas[2].estancias.includes(b)
  && !P.plantas[1].estancias.includes(b) && b.x === antes.x && b.y === antes.y);
ok('a la misma, o una que no existe, no', aOtraPlanta(P, 'n1', 'alta', 'alta') === null && aOtraPlanta(P, 'n1', 'alta', 'atico') === null);

// ── lo que se pisa ──
const pasarela = e('x', 'Pasarela', 'circulacion', 1, 1, 2, 2);
ok('una doble altura no se pisa con nada', pisadas({ estancias: [e('h', 'Hueco', 'hueco', 0, 0, 5, 5), pasarela] }, pasarela).length === 0);
ok('tocarse no es pisarse', pisadas({ estancias: [e('a', 'A', 'estar', 0, 0, 2, 2)] }, e('b', 'B', 'estar', 2, 0, 2, 2)).length === 0);

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
