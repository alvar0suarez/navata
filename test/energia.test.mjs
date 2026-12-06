// Pruebas de la energía: el sol, el balance hora a hora, la batería, lo que cuesta
// cada parte y las conclusiones. Las cifras de referencia son las de PVGIS para la
// zona (≈1.550-1.650 kWh por kWp a 30° sur con un 14 % de pérdidas).
import { estadoInicial } from '../assets/js/casa/estado.js';
import { presupuesto } from '../assets/js/casa/calculo.js';
import { sol, balance, demanda, energia, BLOQUES } from '../assets/js/casa/energia.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const suma = a => a.reduce((t, v) => t + v, 0);
const cerca = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ── el sol ──
const sur = sol({ inclinacion: 30, orientacion: 0, perdidas: 0.14 });
ok('a 30° sur, entre 1.450 y 1.700 kWh por kWp', sur.anual > 1450 && sur.anual < 1700, Math.round(sur.anual));
ok('julio da más que diciembre', sur.mensual[6] > sur.mensual[11] * 1.4);
ok('de noche no hay sol', sur.porHora.every(d => d[0] === 0 && d[23] === 0 && d[3] === 0));
ok('el día tipo cuadra con el mes', sur.mensual.every((m, i) => cerca(m, suma(sur.porHora[i]) * [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][i])));
const este = sol({ inclinacion: 30, orientacion: -90, perdidas: 0.14 });
const suroeste = sol({ inclinacion: 30, orientacion: 32, perdidas: 0.14 });
ok('al este, bastante menos que al sur', este.anual < sur.anual * 0.9, `${Math.round(este.anual)} frente a ${Math.round(sur.anual)}`);
ok('a 32° al oeste del sur se pierde poco (2-5 %)', suroeste.anual < sur.anual && suroeste.anual > sur.anual * 0.95, Math.round(suroeste.anual));
const pared = sol({ inclinacion: 90, orientacion: 0, perdidas: 0.14 });
ok('en vertical rinde menos en el año, pero más en invierno que en verano', pared.anual < sur.anual * 0.8 && pared.mensual[11] > pared.mensual[6]);
ok('con el sol de la tarde, al oeste produce más tarde', suroeste.porHora[6].indexOf(Math.max(...suroeste.porHora[6])) >= sur.porHora[6].indexOf(Math.max(...sur.porHora[6])));
const sombra = sol({ inclinacion: 30, orientacion: 0, perdidas: 0.14, sombras: 0.1 });
ok('las sombras restan lo que dicen', cerca(sombra.anual, sur.anual * 0.9, 1e-9));

// ── el balance ──
const s = estadoInicial();
const b = balance(s);
const a = b.anual;
ok('lo que gastas es la suma de las partes', cerca(a.consumo, suma(BLOQUES.map(x => a.bloques[x.id])), 1e-9));
ok('no consumes del tejado más de lo que produce', a.consumo - a.importa <= a.produccion + 1e-6);
ok('autosuficiencia y autoconsumo entre 0 y 1', a.autosuficiencia > 0 && a.autosuficiencia < 1 && a.autoconsumo > 0 && a.autoconsumo <= 1,
  `${Math.round(a.autosuficiencia * 100)} % · ${Math.round(a.autoconsumo * 100)} %`);
ok('el tejado de partida: unos 14,9 kWp', Math.abs(b.kWp - 14.89) < 0.05, b.kWp.toFixed(2));
ok('con el tejado se paga menos que sin él', a.neto < a.costeSin && a.ahorro > 0, `${Math.round(a.costeSin)} → ${Math.round(a.neto)} €`);

const sinSol = estadoInicial();
sinSol.calidades.tejaSolar = 'no';
const bs = balance(sinSol).anual;
ok('sin teja solar todo viene de la red', cerca(bs.importa, bs.consumo) && bs.exporta === 0 && bs.produccion === 0);
ok('sin teja solar se paga todo', cerca(bs.neto, bs.costeSin));

const sinBat = balance(s, { sinBateria: true }).anual;
ok('la batería sube lo que te da el tejado', a.autosuficiencia > sinBat.autosuficiencia + 0.05,
  `${Math.round(sinBat.autosuficiencia * 100)} → ${Math.round(a.autosuficiencia * 100)} %`);
const reserva = estadoInicial();
reserva.energia.bateria.reserva = 0.8;
ok('cuanto más reserva para apagones, menos ahorra', balance(reserva).anual.autosuficiencia < a.autosuficiencia);

const virtual = estadoInicial();
virtual.energia.tarifa.bateriaVirtual = true;
const av = balance(virtual).anual;
ok('con batería virtual no se pierde compensación', av.perdido === 0 && av.compensado >= a.compensado);

// ── lo que gasta cada parte ──
const D = demanda(s);
const dia = (t, b, m) => suma(D[t][b][m]);
ok('el despacho solo gasta los laborables', dia('lab', 'casa', 0) > dia('fin', 'casa', 0));
ok('en invierno la casa gasta más que en primavera (calefacción)', dia('lab', 'casa', 0) > dia('lab', 'casa', 4));
const huerto = estadoInicial();
huerto.energia.huerto.hoja = 4;
ok('más huerto, más consumo', balance(huerto).anual.bloques.huerto > a.bloques.huerto);
const noche = estadoInicial();
noche.energia.huerto.horario = 'noche';
ok('luces del huerto de noche: menos autoconsumo', balance(noche).anual.autoconsumo < a.autoconsumo);
const iaMax = balance(s, { iaMax: true }).anual;
ok('el clúster al máximo gasta más', iaMax.bloques.ia > a.bloques.ia * 3);
const noIA = estadoInicial();
noIA.calidades.cuartoIA = 'no';
noIA.calidades.huerto = 'no';
const bn = balance(noIA).anual;
ok('sin cuarto de IA ni huerto, no gastan', bn.bloques.ia === 0 && bn.bloques.huerto === 0);
const sinCoches = balance(s, { sin: 'coches' }).anual;
ok('quitar un bloque quita su consumo', cerca(sinCoches.consumo, a.consumo - a.bloques.coches, 1e-9) && sinCoches.bloques.coches === 0);

// ── todo junto ──
const r = presupuesto(s);
const en = energia(s, r);
ok('la inversión sale del presupuesto, con IVA', cerca(en.dinero.inversion,
  (r.linea.tejaSolar.importes[0] + r.linea.inversor.importes[0] + r.linea.bateria.importes[0]) * 1.1, 1e-9));
ok('el tejado se paga en 8-20 años', en.dinero.retorno > 8 && en.dinero.retorno < 20, en.dinero.retorno?.toFixed(1));
ok('lo que cuesta el huerto es lo que sube la factura', en.huerto.coste > 0 && en.huerto.coste < en.huerto.kwh * 0.4);
ok('el clúster cuesta más de lo que diría la media (gasta de noche)', en.ia.coste > en.ia.kwh * en.costeMedio);
ok('los coches en eléctrico ahorran frente a gasolina', en.coches.ahorro > 1000, Math.round(en.coches.ahorro));
ok('lo que coméis: 4 personas × 15 kg de hoja', en.huerto.comeHoja === 60);
ok('la hoja gasta 10-25 kWh por kilo; el fruto, mucho más', en.huerto.kwhKgHoja > 10 && en.huerto.kwhKgHoja < 25 && en.huerto.kwhKgFruto > en.huerto.kwhKgHoja * 2);
ok('potencia: la de hoy no pasa de la máxima', en.potencia.hoy <= en.potencia.tope);
ok('hay conclusiones y todas dicen algo', en.conclusiones.length >= 4 && en.conclusiones.every(c => c.texto.length > 20));
ok('avisa si se juntan más de 15 kW', en.conclusiones.some(c => c.texto.includes('15 kW')) === (en.potencia.tope > 15));

const ens = energia(sinSol, presupuesto(sinSol));
ok('sin teja solar lo dice', ens.conclusiones.some(c => c.nivel === 'aviso' && c.texto.includes('teja solar')));
ok('sin teja solar no hay inversión ni retorno', ens.dinero.inversion === 0 && ens.dinero.retorno === null);

const grande = estadoInicial();
grande.energia.solar.area = 400;
ok('avisa si pides más teja solar de la que cabe', energia(grande, presupuesto(grande)).conclusiones.some(c => c.texto.includes('faldón sur mide')));

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
