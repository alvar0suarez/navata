// La libreta del 9 de agosto: lo que leen revision.html y la app de medir.
import { polyArea } from '../assets/js/geom.js';
const { LIBRETA, LINEAS, YS, BORDE, VISITA, proyectoDeLibreta, dudosas, nombreCelda } = await import('../assets/js/libreta.js');

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};

const p = proyectoDeLibreta(LIBRETA, '2026-12-06T12:00:00.000Z');
ok('28 cotas, una por celda de la libreta', p.points.length === 28 && p.points.length === LINEAS.length * YS.length);
ok('los ids de siempre (r1…r28), los mismos que descargaba revision.html',
  p.points.every((q, k) => q.id === 'r' + (k + 1)));
ok('cada cota con su nombre de la libreta', p.points[0].label === 'L4·30' && p.points[27].label === 'L1·0', `${p.points[0].label} … ${p.points[27].label}`);
ok('las cotas son las de la libreta', p.points.every((q, k) => q.z === LIBRETA[Math.floor(k / 4)][k % 4]));
ok('el fondo es el cero', p.points.filter(q => q.y === 30).every(q => q.z === 0));
ok('L1 queda a 2,10 m del linde derecho', Math.abs(15.5 - p.points.find(q => q.label === 'L1·0').x - 2.1) < 1e-9);
ok('la parcela es la de siempre: 465 m²', Math.abs(polyArea(p.boundary) - 465) < 1e-9);
ok('la visita es la del 9 de agosto', p.visitDate === VISITA && VISITA === '2026-08-09');
ok('es un proyecto de la app (cuerda, sin pendientes)', p.settings.metodo === 'cuerda' && !p.pending.length && Array.isArray(p.trees));
ok('dice cuáles son las cotas dudosas', dudosas().join(', ') === 'L4·25, L4·20, L4·15, L1·10, L1·5' && p.notes.includes('L4·25'), dudosas().join(', '));
ok('el nombre de una celda', nombreCelda(4, 3) === 'L1·10');

// Lo corregido en revision.html viaja en el fichero; la libreta no se toca.
const Z = LIBRETA.map(f => f.slice());
Z[1][0] = -0.40;
const q = proyectoDeLibreta(Z);
ok('lo corregido en la revisión va en el proyecto', q.points[4].z === -0.40);
ok('y la libreta sigue como estaba', LIBRETA[1][0] === -0.33);
q.boundary[1].x = 99;
ok('cambiar la parcela de un proyecto no cambia la de la libreta', BORDE[1].x === 15.5 && proyectoDeLibreta().boundary[1].x === 15.5);

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
