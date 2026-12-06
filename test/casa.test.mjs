// Pruebas del presupuesto de la casa: las cifras deben coincidir con la hoja de
// cálculo «Estimación casa Madrid · 250 m² + sótano» (revisión del 6-12-2026).
import { presupuesto, superficies, comprobaciones, huella, costeCalidad, faldon, areaSolar } from '../assets/js/casa/calculo.js';
import { estadoInicial, mezclar } from '../assets/js/casa/estado.js';
import { CALIDADES, PLANO } from '../assets/js/casa/modelo.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const totales = s => presupuesto(s).resumen.map(r => Math.round(r.total));

// La hoja tenía 98 m² de teja solar y ni huerto ni cuarto de IA, que llegaron con Energía.
const comoHoja = s => {
  s.energia.solar.area = 98;
  s.calidades.huerto = 'no';
  s.calidades.cuartoIA = 'no';
  return s;
};

// ── con las superficies a mano, como en la hoja ──
const hoja = comoHoja(estadoInicial());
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
const antes = comoHoja(estadoInicial());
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
const s = comoHoja(estadoInicial());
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

// ── lo que viene de Energía ──
const d = estadoInicial();
const rd = presupuesto(d);
const f = faldon(d);
ok('el faldón sur sale del plano: 19,4 m × 6,3 m', f.largo === 19.4 && f.inclinado === 6.3, `${f.largo} × ${f.inclinado}`);
ok('teja solar: todo el faldón aprovechable', rd.linea.tejaSolar.cantidad === Math.round(areaSolar(d)) && rd.linea.tejaSolar.cantidad === 104,
  rd.linea.tejaSolar.cantidad);
ok('la batería del presupuesto es la de Energía', rd.linea.bateria.cantidad === 15 && rd.linea.bateria.importes[0] === 9000);
ok('el inversor ya no lleva la batería dentro', rd.linea.inversor.importes.join('/') === '3500/3500/4500', rd.linea.inversor.importes.join('/'));
ok('un cargador por coche', rd.linea.cargadores.cantidad === 2);
d.energia.coches[1].activo = false;
d.energia.bateria.kwh = 10;
d.energia.solar.area = 60;
const rd2 = presupuesto(d);
ok('quitar un coche quita un cargador', rd2.linea.cargadores.cantidad === 1);
ok('cambiar la batería cambia la partida', rd2.linea.bateria.importes[0] === 6000);
ok('teja solar a mano', rd2.linea.tejaSolar.cantidad === 60);
const sinHuerto = comoHoja(estadoInicial());
const conHuerto = estadoInicial();
conHuerto.energia.solar.area = 98;
const dif = presupuesto(conHuerto).subtotales.sotano[0] - presupuesto(sinHuerto).subtotales.sotano[0];
const m2 = conHuerto.energia.huerto.hoja + conHuerto.energia.huerto.fruto;
ok('huerto y cuarto de IA en el sótano', dif === m2 * 350 + 4500 + 6000, dif);
ok('coste del huerto en Calidades: equipos y cuarto', costeCalidad(CALIDADES.find(c => c.id === 'huerto'), presupuesto(conHuerto), 0) === m2 * 350 + 4500);
const cont = presupuesto(estadoInicial());
ok('Contenida: sin batería de momento', cont.linea.bateria.importes[1] === 0 && cont.linea.bateria.importes[0] > 0);

// mover una estancia encima de otra salta como aviso
const s2 = estadoInicial();
s2.plano.plantas[1].estancias[2].x = 12;
ok('detecta solapes', comprobaciones(s2).avisos.some(a => a.texto.includes('se pisan')));

// ── guardar y recuperar ──
const m = mezclar({ calidades: { chimenea: 'si' }, supuestos: { parcela: 600 }, pasos: { cedula: { estado: 'hecho' } } });
ok('mezclar respeta lo guardado', m.calidades.chimenea === 'si' && m.supuestos.parcela === 600 && m.pasos.cedula.estado === 'hecho');
ok('mezclar completa lo que falta', m.calidades.aerotermia === 'si' && m.supuestos.vidrio === 80 && m.pasos.geotecnico.estado === 'pendiente');
ok('mezclar trae la energía de partida', m.energia.casa.personas === 4 && m.energia.coches.length === 2 && m.energia.solar.area === null);

// de antes de Energía (versión 1 de los datos)
const v1 = JSON.parse(JSON.stringify(estadoInicial()));
delete v1.energia; v1.version = 1;
v1.cantidades = { tejaSolar: 120, cargadores: 1 };
v1.precios = { inversor: [12500, 3500, 18000], cocina: [40000, 22000, 55000] };
const plano1 = JSON.parse(JSON.stringify(PLANO));
const s6 = plano1.plantas[0].estancias.findIndex(e => e.id === 's6');
plano1.plantas[0].estancias.splice(s6, 2, { id: 's6', nombre: 'Sala polivalente / gimnasio', tipo: 'estar', x: 11.6, y: 0, w: 5.2, h: 7.5 });
plano1.plantas[0].estancias.find(e => e.id === 's5').nombre = 'Bodega / trastero';
v1.plano = plano1;
const m1 = mezclar(v1);
ok('la teja solar escrita a mano pasa a Energía', m1.energia.solar.area === 120 && m1.cantidades.tejaSolar === undefined);
ok('el precio viejo del inversor (con batería) se olvida', !m1.precios.inversor && m1.precios.cocina[0] === 40000);
ok('el plano de partida sin tocar se cambia por el de ahora (con el cuarto de cultivo)',
  m1.plano.plantas[0].estancias.some(e => e.id === 's7'));
const tocado = JSON.parse(JSON.stringify(v1));
tocado.plano.plantas[1].estancias[0].w = 6.5;
ok('un plano tocado se respeta', mezclar(tocado).plano.plantas[1].estancias[0].w === 6.5
  && !mezclar(tocado).plano.plantas[0].estancias.some(e => e.id === 's7'));

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
