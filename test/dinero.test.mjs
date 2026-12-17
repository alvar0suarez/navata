// Pruebas del plan de dinero: los meses, las cuotas de un préstamo, lo que se ahorra
// mes a mes, lo que presta el banco según el sueldo y lo que ya se debe. Los números
// son inventados: no son los de nadie.
import { mesDe, textoMes, nombreMes, cuotaDe, capitalDe, planDe, ahorroEn, capacidadEn, otrasEn, saldoOtras, factorObra, PLAN } from '../assets/js/casa/dinero.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const cerca = (a, b, tol = 1) => Math.abs(a - b) <= tol;

// ── los meses ──
ok('un mes se escribe AAAA-MM y vuelve igual', textoMes(mesDe('2031-07')) === '2031-07' && textoMes(mesDe('2030-12')) === '2030-12');
ok('enero sigue a diciembre', mesDe('2031-01') - mesDe('2030-12') === 1);
ok('lo que no es un mes no vale', mesDe('2031-13') === null && mesDe('julio') === null && mesDe(null) === null && mesDe('2031-7') === null);
ok('con su nombre', nombreMes(mesDe('2031-03')) === 'marzo de 2031');

// ── las cuotas ──
ok('1.000 €/mes al 3 % y 30 años son unos 237.189 €', cerca(capitalDe(1000, 0.03, 30), 237189.38, 0.5), capitalDe(1000, 0.03, 30).toFixed(2));
ok('y al revés', cerca(cuotaDe(237189.38, 0.03, 30), 1000, 0.01));
ok('sin interés, capital entre meses', cerca(cuotaDe(120000, 0, 10), 1000, 1e-9) && cerca(capitalDe(1000, 0, 10), 120000, 1e-9));
ok('sin capital o sin plazo, nada', cuotaDe(0, 0.03, 30) === 0 && capitalDe(500, 0.03, 0) === 0);

// ── el plan ──
ok('sin plan, null: mandan las cifras a mano', planDe({}) === null && planDe({ finanzas: { propios: 1 } }) === null);
ok('apagado, también', planDe({ finanzas: { plan: { activo: false, ahorroMes: 1000 } } }) === null);
const base = { hoy: '2030-01', ahorroHoy: 5000, ahorroMes: 1500, donacion: 100000, colchon: 10000, netoMes: 3000 };
const s = { finanzas: { plan: base } };
const p = planDe(s);
ok('lo que falta, a su valor de partida', p.tipo === PLAN.tipo && p.anios === 30 && p.endeudamiento === 0.35 && p.cancelar === false);
ok('el ahorro empieza el mes siguiente a hoy', p.ahorroDesde === mesDe('2030-02'));
ok('lo absurdo se recorta', planDe({ finanzas: { plan: { ...base, tipo: 3, endeudamiento: -1, anios: 99 } } }).tipo === 0.2
  && planDe({ finanzas: { plan: { ...base, endeudamiento: -1 } } }).endeudamiento === 0
  && planDe({ finanzas: { plan: { ...base, anios: 99 } } }).anios === 40);
ok('sin hoy, el mes en curso', planDe({ finanzas: { plan: { ahorroMes: 1 } } }, mesDe('2031-05')).hoy === mesDe('2031-05'));
ok('lo que no es número, a su valor de partida', planDe({ finanzas: { plan: { ...base, donacion: 'mucha' } } }).donacion === 0);

// ── lo ahorrado ──
ok('el mes de hoy, lo que hay', ahorroEn(p, mesDe('2030-01')) === 5000 && ahorroEn(p, mesDe('2030-02')) === 5000);
ok('un año después, doce meses más', ahorroEn(p, mesDe('2031-02')) === 5000 + 12 * 1500);
const tarde = planDe({ finanzas: { plan: { ...base, ahorroDesde: '2030-07' } } });
ok('si se empieza a ahorrar más tarde, desde entonces', ahorroEn(tarde, mesDe('2031-01')) === 5000 + 6 * 1500);

// ── otros préstamos ──
const conOtro = { ...base, otrasCuotas: 400, otrasSaldo: 4000 };
const q = planDe({ finanzas: { plan: conOtro } });
ok('sin fecha de fin, la del saldo entre la cuota', q.otrasHasta === mesDe('2030-01') + 1 + 10 && q.otrasHastaCalculado);
ok('mientras dura, su cuota; después, nada', otrasEn(q, mesDe('2030-05')) === 400 && otrasEn(q, q.otrasHasta) === 0);
ok('lo que queda por pagar baja con cada cuota y acaba en 0', saldoOtras(q, mesDe('2030-02')) === 4000
  && saldoOtras(q, mesDe('2030-06')) === 2400 && saldoOtras(q, q.otrasHasta) === 0);
ok('cancelado, no hay cuota desde ese mes', otrasEn(q, mesDe('2030-05'), mesDe('2030-04')) === 0);
const q2 = planDe({ finanzas: { plan: { ...conOtro, cuotaAlAhorro: true } } });
ok('si la cuota pasa al ahorro al acabarse, se ahorra más', ahorroEn(q2, q2.otrasHasta + 2) === ahorroEn(q, q.otrasHasta + 2) + 2 * 400);

// ── lo que presta el banco ──
const cap = capacidadEn(p, mesDe('2031-01'));
ok('la cuota que cabe: el 35 % del sueldo', cap.cuotaMax === 1050 && !cap.firme);
ok('pasada a capital', cerca(cap.capital, capitalDe(1050, 0.03, 30), 1));
const capOtro = capacidadEn(q, mesDe('2030-03'));
ok('lo que ya debes resta de la cuota', capOtro.cuotaMax === 650 && capOtro.otras === 400);
ok('y al acabarse, vuelve', capacidadEn(q, q.otrasHasta).cuotaMax === 1050);
ok('con oferta en firme, esa', capacidadEn(planDe({ finanzas: { plan: { ...base, prestamoFirme: 250000 } } }), mesDe('2031-01')).capital === 250000);

// ── lo que sube la obra si se espera ──
const sube = planDe({ finanzas: { plan: { ...base, subidaObra: 0.03 } } });
ok('sin subida, la obra cuesta lo mismo cualquier año', factorObra(p, mesDe('2035-01')) === 1);
ok('con un 3 % al año, un año después un 3 % más', cerca(factorObra(sube, mesDe('2031-01')), 1.03, 1e-9) && factorObra(sube, mesDe('2029-01')) === 1);

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
