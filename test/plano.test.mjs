// Pruebas del plano visto desde la calle: la transformación del plano al dibujo con
// cualquier fachada abajo (sin espejos), y qué fachada va abajo según la calle.
import { transformacion, fachadaAbajo, LADO_TXT } from '../assets/js/casa/plano.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const lim = { X0: -1.5, X1: 15.2, Y0: -1.5, Y1: 10.2 };
const cerca = (a, b) => Math.abs(a - b) < 1e-9;

for (let f = 0; f < 4; f++) {
  const t = transformacion(f, lim);
  const ida = [[0, 0], [3.2, 1.1], [13.7, 8.7]].every(([x, y]) => { const [px, py] = t.pt(x, y); const [a, b] = t.de(px, py); return cerca(a, x) && cerca(b, y); });
  ok(`fachada ${f} abajo: ir y volver da el mismo punto`, ida);
  const o = t.pt(0, 0), ex = t.pt(1, 0), ey = t.pt(0, 1);
  const vx = [ex[0] - o[0], ex[1] - o[1]], vy = [ey[0] - o[0], ey[1] - o[1]];
  ok(`fachada ${f} abajo: es un giro, no un espejo`, cerca(vx[0] * vy[1] - vx[1] * vy[0], -1));
  const dentro = [[lim.X0, lim.Y0], [lim.X1, lim.Y1]].every(([x, y]) => { const [px, py] = t.pt(x, y); return px >= -1e-9 && py >= -1e-9 && px <= t.W + 1e-9 && py <= t.H + 1e-9; });
  ok(`fachada ${f} abajo: el dibujo cabe en su caja`, dentro);
  // la fachada f, abajo: su punto medio es lo más bajo del dibujo
  const medio = [[(lim.X0 + lim.X1) / 2, 0], [13.7, 4], [7, 8.7], [0, 4]][f];
  const [, py] = t.pt(...medio);
  const otros = [[7, 0], [13.7, 4], [7, 8.7], [0, 4]].filter((_, i) => i !== f).map(p => t.pt(...p)[1]);
  ok(`fachada ${f} abajo: queda abajo`, otros.every(v => v < py), JSON.stringify({ py, otros }));
  const [sdx, sdy] = t.d(1, 0); // un paso a la derecha en el dibujo
  const [a, b] = t.pt(sdx, sdy), [c, d] = t.pt(0, 0);
  ok(`fachada ${f} abajo: un paso de pantalla vuelve a ser ese paso`, cerca(a - c, 1) && cerca(b - d, 0));
}
ok('con la fachada 1 abajo, la 0 a la izquierda y la 3 arriba', JSON.stringify(transformacion(1, lim).lados) === JSON.stringify({ abajo: 1, arriba: 3, izquierda: 0, derecha: 2 }));

// ── qué va abajo: la calle (o, girado, el lindero derecho: la calle queda a la izquierda) ──
const fach = [{ delante: 'izquierda' }, { delante: 'calle' }, { delante: 'derecha' }, { delante: 'fondo' }];
ok('la calle, abajo', fachadaAbajo(fach) === 1);
ok('girado: abajo el lindero derecho, y la calle a la izquierda', fachadaAbajo(fach, true) === 2
  && transformacion(2, lim).lados.izquierda === 1);
ok('mirando desde la calle, el lindero izquierdo queda a la izquierda', transformacion(fachadaAbajo(fach), lim).lados.izquierda === 0);
ok('sin parcela, nada', fachadaAbajo(null) === null);
ok('cada lado con su nombre', LADO_TXT.calle === 'Calle' && LADO_TXT.fondo === 'Jardín');

if (fails) { console.log(`\n${fails} fallos`); process.exit(1); }
console.log('\ntodo bien');
