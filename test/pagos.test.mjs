// Pruebas de cómo se paga la casa: que los pagos sumen el total, que el banco solo
// preste contra la obra y se guarde lo último, y lo que falta en el peor momento.
import { pagosDe, calendario, finanzasDe, ticksEuros, eurosCorto, FASES, MESES, faseDe, MES_OBRA, llega, primerMes, sobreEn, porAnios, palancas, escalar } from '../assets/js/casa/pagos.js';
import { mesDe, nombreMes, capitalDe } from '../assets/js/casa/dinero.js';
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

// ── con plan de dinero: lo tuyo crece mes a mes y el banco presta lo que cabe en el sueldo ──
const hoy = mesDe('2030-01');
const plan = { hoy: '2030-01', ahorroHoy: 20000, ahorroMes: 1500, donacion: 100000, colchon: 10000, netoMes: 3000, tipo: 0.03, anios: 30, endeudamiento: 0.35 };
const sp = { ...s, finanzas: { propios: 999999, prestamo: 999999, plan } };
const cp = calendario(sp, r, { inicio: hoy + 1, ahora: hoy });
ok('con plan, las cifras a mano no cuentan', cp.propios !== 999999 && cp.prestamo < 999999);
ok('al empezar: lo ahorrado más la donación, sin el colchón', cp.propios === 20000 + 100000 - 10000 && cp.plan.ahorro === 20000);
ok('el banco presta lo que cabe en el 35 % del sueldo', cerca(cp.prestamo, capitalDe(1050, 0.03, 30), 1) && cp.plan.capacidad.cuotaMax === 1050);
ok('el ahorro sigue entrando durante la obra', cp.plan.ahorroObra === 1500 * (cp.meses - 1));
let dado = 0, debidos = 0;
for (const v of cp.banco.slice(0, -1)) { dado += v; debidos += dado * 0.03 / 12; }
ok('y los intereses de lo que ya ha dado el banco se pagan durante la obra', cp.plan.intereses > 0 && cerca(cp.plan.intereses, debidos, 5), `${cp.plan.intereses} / ${Math.round(debidos)}`);
ok('lo tuyo del último mes: lo del principio, más lo ahorrado, menos los intereses', cerca(cp.propiosMes[cp.meses - 1], cp.propios + cp.plan.ahorroObra - cp.plan.intereses, 2));
ok('la cuota de después, la de ese préstamo', cerca(cp.plan.cuota, 1050, 1) && cerca(cp.plan.parteSueldo, 0.35, 0.001));
ok('lo que tienes al final: lo tuyo de ese mes más todo el préstamo', cerca(cp.disponible[cp.meses - 1], cp.propiosMes[cp.meses - 1] + cp.prestamo, 2));
ok('apagado, vuelven las cifras a mano', calendario({ ...sp, finanzas: { ...sp.finanzas, plan: { ...plan, activo: false } } }, r).propios === 999999);

// cuándo llega y cuánto puedes gastar
const total = t.total;
const sobre = sobreEn(sp, r, hoy + 1, { ahora: hoy });
ok('cuánto puedes gastar: menos que la casa de partida, que no llega', sobre > 0 && sobre < total && !llega(sp, r, { inicio: hoy + 1, ahora: hoy }), String(sobre));
ok('con esa casa sí llega, y con un 1 % más no', llega(sp, r, { inicio: hoy + 1, ahora: hoy, escala: sobre / total })
  && !llega(sp, r, { inicio: hoy + 1, ahora: hoy, escala: sobre * 1.01 / total }));
ok('con la casa de partida no llega en 20 años', primerMes(sp, r, { ahora: hoy }) === null);
const rp = escalar(r, 0.4);                                 // una casa que sí llega con este plan
const pm = primerMes(sp, rp, { ahora: hoy });
ok('el primer mes en que llega: ese sí, el anterior no', pm > hoy && llega(sp, rp, { inicio: pm, ahora: hoy }) && !llega(sp, rp, { inicio: pm - 1, ahora: hoy }), pm === null ? 'nunca' : nombreMes(pm));
ok('nunca antes de hoy', primerMes({ ...sp, finanzas: { plan: { ...plan, donacion: 5e6 } } }, r, { ahora: hoy }) === hoy);
ok('si no llega en 20 años, null', primerMes({ ...sp, finanzas: { plan: { ...plan, ahorroMes: 0, netoMes: 0 } } }, r, { ahora: hoy }) === null);
const anios = porAnios(sp, r, { ahora: hoy });
ok('año a año, se puede gastar más', anios.length === 8 && anios.every((x, i) => !i || x.sobre > anios[i - 1].sobre) && nombreMes(anios[0].mes) === 'enero de 2031');
ok('y la casa cuesta lo mismo si no se dice que sube', anios.every(x => cerca(x.coste, total, 1)));
const sube = { ...sp, finanzas: { plan: { ...plan, subidaObra: 0.03 } } };
ok('si la obra sube cada año, esperar la encarece', porAnios(sube, r, { ahora: hoy })[2].coste > total * 1.06);
const pal = palancas(sp, rp, hoy + 1, { ahora: hoy });
const de = id => pal.find(x => x.id === id);
ok('las palancas que tienen sentido con este plan', ['sueldo', 'ahorro', 'tipo', 'endeudamiento', 'barata', 'subida'].every(id => de(id)) && !de('cancelar') && !de('banco'));
ok('ganar o ahorrar más, un tipo más bajo o una casa más barata adelantan la fecha', ['sueldo', 'ahorro', 'tipo', 'endeudamiento', 'barata'].every(id => de(id).mes !== null && de(id).mes < pm),
  pal.map(x => `${x.id} ${x.mes === null ? 'nunca' : nombreMes(x.mes)}`).join(', '));
ok('y las de dinero dejan gastar más', ['sueldo', 'tipo', 'endeudamiento'].every(id => de(id).sobre > sobre));
ok('que la obra suba la retrasa', de('subida').mes === null || de('subida').mes > pm);
const conOtro = { ...sp, finanzas: { plan: { ...plan, otrasCuotas: 300, otrasSaldo: 15000, bancoDice: 300000 } } };
const palOtro = palancas(conOtro, r, hoy + 1, { ahora: hoy });
ok('con otro préstamo vivo, la palanca de cancelarlo, que deja pedir más', palOtro.find(x => x.id === 'cancelar')?.sobre > sobreEn(conOtro, r, hoy + 1, { ahora: hoy }));
ok('y si un banco dijo una cifra, la de esa cifra', palOtro.some(x => x.id === 'banco'));
const cancelado = calendario({ ...conOtro, finanzas: { plan: { ...conOtro.finanzas.plan, cancelar: true } } }, r, { inicio: hoy + 1, ahora: hoy });
ok('cancelarlo se paga con tus ahorros al firmar', cancelado.plan.saldoCancelado > 0
  && cancelado.propiosMes[MES_OBRA] < cancelado.propiosMes[MES_OBRA - 1]);
ok('el presupuesto escalado escala el total', cerca(pagosDe(s, escalar(r, 0.9)).reduce((a, p) => a + p.importe, 0), total * 0.9, 1));

// ── el eje ──
ok('ticks redondos', JSON.stringify(ticksEuros(1090000)) === JSON.stringify([0, 500000, 1000000, 1500000]), JSON.stringify(ticksEuros(1090000)));
ok('ticks con pocos euros', JSON.stringify(ticksEuros(90)) === JSON.stringify([0, 25, 50, 75, 100]), JSON.stringify(ticksEuros(90)));
ok('euros cortos', eurosCorto(1500000) === '1,5 M' && eurosCorto(1000000) === '1 M' && eurosCorto(250000) === '250 mil' && eurosCorto(0) === '0');

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
