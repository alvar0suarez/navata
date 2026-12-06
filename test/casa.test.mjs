// Pruebas del presupuesto de la casa: las cifras deben coincidir con la hoja de
// cálculo «Estimación casa Madrid · 250 m² + sótano» (revisión del 6-12-2026).
import { presupuesto, superficies, comprobaciones, huella, costeCalidad, faldon, areaSolar } from '../assets/js/casa/calculo.js';
import { estadoInicial, mezclar } from '../assets/js/casa/estado.js';
import { CALIDADES, PLANO, PARTIDAS, NORMATIVA } from '../assets/js/casa/modelo.js';
import { NIVELES, DECISIONES, ORDENANZA, IDEA_ESCENARIO } from '../assets/js/casa/explicaciones.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const totales = s => presupuesto(s).resumen.map(r => Math.round(r.total));

// La hoja tenía 98 m² de teja solar y ni huerto ni cuarto de IA, que llegaron con Energía.
// En Contenida dejaba fuera los fancoils y la batería, y ponía la teja CIGS: ahora eso
// se decide en Calidades y en Energía, y el escenario solo cambia el nivel.
const comoHoja = s => {
  s.precios.fancoils = [8000, 0, 12000];
  s.precios.bateria = [600, 0, 900];
  s.precios.tejaSolar = [290, 240, 300];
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
ok('Contenida: una batería más sencilla, no ninguna', cont.linea.bateria.importes[1] === 15 * 450, cont.linea.bateria.importes[1]);
ok('Contenida: fancoils solo en salón y dormitorio principal', cont.linea.fancoils.importes[1] === 4500);
const ceros = PARTIDAS.filter(p => !p.porcentaje && !p.calculada && p.precios.some(v => !(v > 0))).map(p => p.id);
ok('ninguna partida vale 0 € en un escenario: lo que no se quiere se quita en Calidades', ceros.length === 0, ceros.join(', '));
const cigs = estadoInicial();
cigs.energia.solar.tecnologia = 'cigs';
const rc = presupuesto(cigs), rm = presupuesto(estadoInicial());
ok('la teja CIGS cuesta 50 €/m² menos en todos los escenarios',
  [0, 1, 2].every(e => rm.linea.tejaSolar.efectivo[e] - rc.linea.tejaSolar.efectivo[e] === 50), rc.linea.tejaSolar.efectivo.join('/'));

// ── lo que se explica de cada cosa ──
const sinTexto = PARTIDAS.filter(p => !['cont', 'rec', 'alta'].every(k => NIVELES[p.id]?.[k]?.length > 20)).map(p => p.id);
ok('cada partida dice qué compras en los tres escenarios', sinTexto.length === 0, sinTexto.join(', '));
const sobran = Object.keys(NIVELES).filter(id => !PARTIDAS.some(p => p.id === id));
ok('no hay textos de partidas que no existen', sobran.length === 0, sobran.join(', '));
const sinDecision = CALIDADES.filter(c => !DECISIONES[c.id]?.gana || !DECISIONES[c.id]?.pierde).map(c => c.id);
ok('cada calidad dice qué ganas y qué pierdes', sinDecision.length === 0, sinDecision.join(', '));
const deMal = Object.entries(DECISIONES).filter(([, d]) => d.de && !NIVELES[d.de]).map(([id]) => id);
ok('lo que va dentro de otra partida apunta a una que existe', deMal.length === 0, deMal.join(', '));
ok('los tres escenarios tienen su idea', ['cont', 'rec', 'alta'].every(k => IDEA_ESCENARIO[k]?.length > 40));
const ord = ORDENANZA(NORMATIVA);
ok('la ordenanza, punto por punto, con sus cifras', ord.length >= 10 && ord.some(([k, v]) => k === 'Retranqueos' && v.includes('4 m a la calle')),
  ord.find(([k]) => k === 'Retranqueos')?.[1]);

// ── la ordenanza U3 (UA4) ──
const chU3 = comprobaciones(estadoInicial());
ok('ocupación: hasta el 50 %', chU3.limites.find(l => l.id === 'ocupacion').max === 252.5);
const norma = id => chU3.normas.find(x => x.id === id);
ok('plazas: 1,5 por cada 100 m² son 4, y en el garaje caben 2', norma('plazas').nivel === 'aviso'
  && norma('plazas').texto.includes(', 4.') && norma('plazas').texto.includes('caben 2'), norma('plazas').texto);
ok('el sótano que no es garaje podría contar: aviso', norma('sotano').nivel === 'aviso' && norma('sotano').texto.includes('342'), norma('sotano').texto);
ok('tejado a 30°: dentro de 20-45°', norma('cubierta').nivel === 'ok');
const plano15 = estadoInicial(); plano15.energia.solar.inclinacion = 15;
ok('tejado a 15°: fuera de norma', comprobaciones(plano15).normas.find(x => x.id === 'cubierta').nivel === 'mal');
const soloGaraje = estadoInicial();
soloGaraje.plano.plantas[0].estancias = soloGaraje.plano.plantas[0].estancias.filter(e => e.tipo === 'garaje');
ok('un sótano que es todo garaje no cuenta', comprobaciones(soloGaraje).normas.find(x => x.id === 'sotano').nivel === 'ok');

// ── lo guardado antes de la información urbanística ──
const v2 = JSON.parse(JSON.stringify(estadoInicial()));
v2.version = 2;
v2.normativa = { ordenanza: 'U3, por confirmar con la cédula urbanística', edificabilidad: 0.5, ocupacion: 0.30, muro: 0.3, anchoMinDormitorio: 2.5 };
const m3 = mezclar(v2);
ok('la normativa sin tocar pasa a la del Ayuntamiento', m3.normativa.ocupacion === 0.5 && m3.normativa.ordenanza.startsWith('U3 (UA4)')
  && m3.normativa.retCalle === 4 && m3.normativa.altura === 6.5, JSON.stringify(m3.normativa));
v2.normativa.ocupacion = 0.35;
ok('la que cambiaste se respeta', mezclar(v2).normativa.ocupacion === 0.35);
v2.version = 3; v2.normativa.ocupacion = 0.30;
ok('una vez al día, un 30 % es tuyo', mezclar(v2).normativa.ocupacion === 0.30);

// ── frente a una oferta ──
const { compararOferta } = await import('../assets/js/casa/calculo.js');
const conOferta = estadoInicial();
const oferta = { quien: 'Un arquitecto', m2: 250, lineas: [
  { concepto: 'Construcción', importe: 480000, apartado: 'vivienda' }, { concepto: 'IVA', importe: 48000, apartado: 'iva' },
  { concepto: 'Licencias', importe: 20000, apartado: 'licencia' }, { concepto: 'Piscina', importe: 25000, apartado: 'piscina' }] };
const cmp = compararOferta(presupuesto(conOferta), 1, oferta);
ok('la oferta suma sus líneas', cmp.total === 573000, String(cmp.total));
ok('lo que no es un apartado va a «otras cosas»', cmp.filas.find(f => f.id === 'otros').oferta === 25000);
ok('dice lo que la oferta no trae: sótano, exterior e imprevistos', ['sotano', 'exterior', 'contingencia'].every(id => cmp.faltan.some(f => f.id === id)),
  cmp.faltan.map(f => f.id).join(', '));
ok('el m² de casa de cada uno', cmp.m2Casa.oferta === 1920 && cmp.m2Casa.app > 1500, `${cmp.m2Casa.oferta} / ${Math.round(cmp.m2Casa.app)}`);
const todoIncluido = compararOferta(presupuesto(conOferta), 1, { quien: 'Constructora', m2: 200, lineas: [
  { concepto: 'Casa llave en mano', importe: 460000, apartado: 'vivienda', incluye: ['honorarios', 'licencia', 'estudios'] }] });
ok('lo que va dentro de una línea «todo incluido» no falta', !todoIncluido.faltan.some(f => f.id === 'honorarios')
  && todoIncluido.filas.find(f => f.id === 'honorarios').dentro === 'Casa llave en mano');
ok('las ofertas no vienen de partida y se guardan', !('ofertas' in estadoInicial())
  && mezclar({ ...JSON.parse(JSON.stringify(conOferta)), ofertas: [oferta] }).ofertas.length === 1);

// ── lo que esta versión no conoce, se guarda ──
const deMasNueva = mezclar({ ...JSON.parse(JSON.stringify(estadoInicial())), futuro: { algo: 1 }, tipo: 'navata-casa' });
ok('lo que trae una versión más nueva se conserva al cargar', deMasNueva.futuro?.algo === 1 && !('tipo' in deMasNueva));

// ── distribuciones ──
const { distribucionesDe, guardarActual, usarDistribucion, borrarDistribucion } = await import('../assets/js/casa/distribuciones.js');
const { resumenPlano } = await import('../assets/js/casa/calculo.js');
const conDist = estadoInicial();
conDist.plano.nombre = 'La de partida';
const otra = JSON.parse(JSON.stringify(conDist.plano));
otra.plantas.find(p => p.id === 'baja').estancias[0].w += 1;
conDist.distribuciones = [{ id: 'd1', nombre: 'Más ancha', autor: 'Claude', plano: otra }];
const r1 = usarDistribucion(conDist, 'd1');
ok('usar una distribución la pone en uso y guarda la de antes', r1.ahora === 'Más ancha' && conDist.plano.nombre === 'Más ancha'
  && distribucionesDe(conDist).length === 1 && distribucionesDe(conDist)[0].nombre === 'La de partida', JSON.stringify(r1));
usarDistribucion(conDist, distribucionesDe(conDist)[0].id);
ok('y se puede volver: ninguna se pierde', conDist.plano.nombre === 'La de partida' && distribucionesDe(conDist)[0].nombre === 'Más ancha');
const n0 = distribucionesDe(conDist).length;
guardarActual(conDist); guardarActual(conDist);
ok('guardar una copia no la repite si ya está', distribucionesDe(conDist).length === n0 + 1);
borrarDistribucion(conDist, distribucionesDe(conDist).at(-1).id);
ok('borrar quita solo esa', distribucionesDe(conDist).length === n0);
ok('una id que no existe no hace nada', usarDistribucion(conDist, 'nada') === null && conDist.plano.nombre === 'La de partida');
const rp = resumenPlano(estadoInicial(), estadoInicial().plano);
ok('cada distribución con su resumen', rp.util > 200 && rp.construida > 0 && rp.cumple && rp.cabe === null && rp.total > 0, JSON.stringify(rp));
ok('las distribuciones se guardan', mezclar(JSON.parse(JSON.stringify(conDist))).distribuciones.length === n0
  && mezclar({ ...JSON.parse(JSON.stringify(conDist)), distribuciones: [{ plano: {} }] }).distribuciones.length === 0);

// ── quién hace cada paso ──
const { QUIEN } = await import('../assets/js/casa/explicaciones.js');
const { PASOS } = await import('../assets/js/casa/modelo.js');
const sinQuien = PASOS.flatMap(f => f.pasos).filter(p => !['tu', 'empresa', 'medias'].includes(QUIEN[p.id]?.lo) || !QUIEN[p.id].tu || !QUIEN[p.id].coste).map(p => p.id);
ok('cada paso dice quién lo hace y lo que cuesta', sinQuien.length === 0, sinQuien.join(', '));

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
