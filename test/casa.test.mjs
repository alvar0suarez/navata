// Pruebas del presupuesto de la casa: las cifras deben coincidir con la hoja de
// cálculo «Estimación casa Madrid · 250 m² + sótano» (revisión del 6-12-2026).
import { presupuesto, superficies, comprobaciones, huella, costeCalidad } from '../assets/js/casa/calculo.js';
import { estadoInicial, mezclar } from '../assets/js/casa/estado.js';
import { CALIDADES } from '../assets/js/casa/modelo.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const totales = s => presupuesto(s).resumen.map(r => Math.round(r.total));

// ── con las superficies a mano, como en la hoja ──
const hoja = estadoInicial();
hoja.supuestos.superficiesDelPlano = false;
let t = totales(hoja);
ok('total recomendado = hoja', t[0] === 1084033, t[0]);
ok('total contenido = hoja', t[1] === 816095, t[1]);
ok('total alto = hoja', t[2] === 1441840, t[2]);

const r = presupuesto(hoja);
ok('subtotal vivienda = hoja', Math.round(r.subtotales.vivienda[0]) === 614204, r.subtotales.vivienda[0]);
ok('subtotal sótano = hoja', Math.round(r.subtotales.sotano[0]) === 157145, r.subtotales.sotano[0]);
ok('subtotal exterior = hoja', Math.round(r.subtotales.exterior[0]) === 34600, r.subtotales.exterior[0]);
ok('seguridad 3 % = hoja', r.linea.seguridad.importes[0] === 17889, r.linea.seguridad.importes[0]);
ok('jardín con montacoches: 280 m²', r.linea.jardin.cantidad === 280, r.linea.jardin.cantidad);

// ── antes de las decisiones de hoy: sin minimalistas, con rampa y sin baño accesible ──
const antes = estadoInicial();
antes.supuestos.superficiesDelPlano = false;
Object.assign(antes.calidades, { minimalistas: 'no', montacoches: 'no', banoAccesible: 'no' });
t = totales(antes);
ok('recomendado sin las decisiones de hoy = hoja anterior', t[0] === 1046393, t[0]);
ok('la rampa vuelve', presupuesto(antes).linea.rampa.importes[0] === 25000);

// ── calidades ──
const sinBat = estadoInicial();
sinBat.calidades.bateria = 'no';
ok('sin batería queda el inversor', presupuesto(sinBat).linea.inversor.importes[0] === 3500);
const sinSolar = estadoInicial();
sinSolar.calidades.tejaSolar = 'no';
const inv = presupuesto(sinSolar).linea.inversor.importes;
ok('sin teja solar no hay inversor', inv.every(v => v === 0), inv.join('/'));
const opcional = estadoInicial();
opcional.calidades.fancoils = 'opcional';
ok('«Opcional» no suma', presupuesto(opcional).linea.fancoils.importes[0] === 0);

const coste = id => costeCalidad(CALIDADES.find(c => c.id === id), r, 0);
ok('coste del montacoches: diferencia con la rampa y el jardín', coste('montacoches') === 6800, coste('montacoches'));
ok('coste de la batería: 9.000 €', coste('bateria') === 9000, coste('bateria'));
ok('coste de un «No» se sigue viendo', coste('chimenea') === 7000, coste('chimenea'));
ok('lo incluido es texto', typeof coste('aleros') === 'string');

// ── plano de partida ──
const s = estadoInicial();
const sup = superficies(s);
ok('útil sobre rasante del plano = 211 m²', sup.utilSobre === 211, sup.utilSobre);
ok('construida del plano = 249 m²', sup.construida === 249, sup.construida);
ok('sótano del plano ≈ 146 m²', sup.sotano === 146, sup.sotano);
const h = huella(s);
ok('huella 18,2 × 8,1 m', h.largo === 18.2 && h.ancho === 8.1, `${h.largo} × ${h.ancho}`);
const ch = comprobaciones(s, sup);
ok('cumple edificabilidad y ocupación', ch.limites.every(l => l.ok),
  ch.limites.map(l => `${l.id} ${l.valor}/${l.max}`).join(', '));
ok('ninguna estancia se pisa', !ch.avisos.some(a => a.texto.includes('se pisan')));
ok('avisa de los dormitorios estrechos', ch.avisos.filter(a => a.texto.includes('estrecho')).length === 2);
const tp = totales(s);
ok('con el plano, el total apenas cambia', Math.abs(tp[0] - 1084033) < 2000, tp[0]);

// mover una estancia encima de otra salta como aviso
const s2 = estadoInicial();
s2.plano.plantas[1].estancias[2].x = 12;
ok('detecta solapes', comprobaciones(s2).avisos.some(a => a.texto.includes('se pisan')));

// ── guardar y recuperar ──
const m = mezclar({ calidades: { chimenea: 'si' }, supuestos: { parcela: 600 }, pasos: { cedula: { estado: 'hecho' } } });
ok('mezclar respeta lo guardado', m.calidades.chimenea === 'si' && m.supuestos.parcela === 600 && m.pasos.cedula.estado === 'hecho');
ok('mezclar completa lo que falta', m.calidades.aerotermia === 'si' && m.supuestos.vidrio === 80 && m.pasos.geotecnico.estado === 'pendiente');

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
