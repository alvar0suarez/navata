// Pruebas de cómo se paga la casa: que los pagos sumen el total, que el banco solo
// preste contra la obra y se guarde lo último, y lo que falta en el peor momento.
import { pagosDe, calendario, finanzasDe, ticksEuros, eurosCorto, FASES, MESES, faseDe } from '../assets/js/casa/pagos.js';
import { presupuesto } from '../assets/js/casa/calculo.js';
import { estadoInicial } from '../assets/js/casa/estado.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const cerca = (a, b, tol = 1) => Math.abs(a - b) <= tol;

const s = estadoInicial();
const r = presupuesto(s);
const t = r.resumen[s.escenario];

// ── los pagos ──
const ps = pagosDe(s, r);
const suma = ps.reduce((a, p) => a + p.importe, 0);
ok('los pagos suman el total del presupuesto', cerca(suma, t.total), `${Math.round(suma)} / ${Math.round(t.total)}`);
ok('la obra con IVA, lo que certifica la constructora', cerca(ps.filter(p => p.obra).reduce((a, p) => a + p.importe, 0), t.conIva));
ok('los honorarios, por fases', cerca(ps.filter(p => p.tipo === 'honorarios').reduce((a, p) => a + p.importe, 0), t.honorarios)
  && ps.some(p => p.concepto === 'Honorarios: anteproyecto' && p.mes === 1));
ok('la licencia, cuando se concede', ps.find(p => p.tipo === 'licencia')?.mes === 6);
ok('ningún pago fuera del calendario', ps.every(p => p.mes >= 0 && p.mes < MESES));
ok('en orden', ps.every((p, i) => !i || ps[i - 1].mes <= p.mes));
ok('nada en negativo ni vacío', ps.every(p => p.importe > 0));
for (const e of [1, 2]) {
  const se = { ...s, escenario: e };
  const re = presupuesto(se);
  ok(`en el escenario ${e} también cuadra`, cerca(pagosDe(se, re).reduce((a, p) => a + p.importe, 0), re.resumen[e].total));
}

// ── las fases ──
ok('las fases van seguidas, sin huecos', FASES.every((f, i) => !i || f.desde <= FASES[i - 1].desde + FASES[i - 1].meses));
ok('el mes 9 es del sótano y el 15 de los acabados', faseDe(9).id === 'sotano' && faseDe(15).id === 'acabados');

// ── lo que pones tú ──
ok('sin datos: sin ahorros, sin préstamo y el 15 % retenido', JSON.stringify(finanzasDe({})) === JSON.stringify({ tope: null, propios: 0, prestamo: 0, retencion: 0.15 }));
ok('lo que no es un número no vale', finanzasDe({ finanzas: { propios: 'mucho', prestamo: -5, retencion: 3 } }).propios === 0
  && finanzasDe({ finanzas: { prestamo: -5 } }).prestamo === 0 && finanzasDe({ finanzas: { retencion: 3 } }).retencion === 0.15);

// ── el calendario ──
const conDinero = { ...s, finanzas: { propios: 150000, prestamo: 400000, tope: 650000 } };
const c = calendario(conDinero, r);
ok('al final has pagado el total', cerca(c.pagado[c.meses - 1], t.total));
ok('lo que tienes al final: tus ahorros más el préstamo', cerca(c.disponible[c.meses - 1], 550000, 2));
ok('te falta la diferencia', cerca(c.final, t.total - 550000, 2) && c.final > 0);
ok('y lo que pasas de tu tope', cerca(c.sobreTope, t.total - 650000, 2));
ok('el banco no da nada antes de la obra', c.banco.slice(0, 8).every(v => v === 0));
ok('el banco da justo el préstamo', cerca(c.banco.reduce((a, b) => a + b, 0), 400000, 2));
ok('y se guarda el 15 % hasta el último mes', c.banco[c.meses - 1] >= 400000 * 0.15 - 1);
ok('el peor momento es cuando más falta, antes de que suelte lo retenido', c.peor.importe === Math.max(...c.falta) && c.peor.mes < c.meses - 1);
ok('y en él falta más que al final', c.peor.importe >= c.final);
ok('lo pagado nunca baja', c.pagado.every((v, i) => !i || v >= c.pagado[i - 1]));
ok('antes del banco, todo sale de tus ahorros', c.antesDelBanco === Math.round(ps.filter(p => p.mes < 8).reduce((a, p) => a + p.importe, 0)));
const mucho = calendario({ ...s, finanzas: { propios: 2e6, prestamo: 0 } }, r);
ok('con ahorros de sobra no falta nada en ningún mes', mucho.falta.every(v => v === 0) && mucho.final < 0);
const prestamoDeMas = calendario({ ...s, finanzas: { propios: 0, prestamo: 5e6 } }, r);
ok('el banco no presta más que la obra', cerca(prestamoDeMas.prestamo, t.conIva) && prestamoDeMas.pedido === 5e6);
const sinNada = calendario(s, r);
ok('sin ahorros ni préstamo te falta todo desde el primer pago', sinNada.falta[0] > 0 && cerca(sinNada.final, t.total));

// ── el eje ──
ok('ticks redondos', JSON.stringify(ticksEuros(1090000)) === JSON.stringify([0, 500000, 1000000, 1500000]), JSON.stringify(ticksEuros(1090000)));
ok('ticks con pocos euros', JSON.stringify(ticksEuros(90)) === JSON.stringify([0, 25, 50, 75, 100]), JSON.stringify(ticksEuros(90)));
ok('euros cortos', eurosCorto(1500000) === '1,5 M' && eurosCorto(1000000) === '1 M' && eurosCorto(250000) === '250 mil' && eurosCorto(0) === '0');

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
