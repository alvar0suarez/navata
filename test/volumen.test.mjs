// Pruebas de la casa en 3D sin pantalla: ventanas y puerta según lo que hay detrás de
// cada fachada, el muro con sus huecos, el tejado, las cancelas y el montacoches, las
// cotas, las vistas, las reglas de diseño y la lectura del Catastro. Con una parcela
// y unos planos inventados (los de verdad son datos del dueño).
import { readFileSync, readdirSync } from 'node:fs';
import { tramos, huecosDe, muroConHuecos, tejadoDe, alturasDe, accesosDe, cotasDe, vistasDe, volumenDe, claseDe,
  puertaDe, aUV } from '../assets/js/casa/volumen.js';
import { patronesDe, juntas, deseosDe } from '../assets/js/casa/patrones.js';
import { leerEdificios, leerParcelas, recuadro, urlsEntorno, traerEntorno, ortofoto, arbolesDe, tieneEntorno } from '../assets/js/casa/entorno.js';
import { enParcela } from '../assets/js/casa/calculo.js';
import { estadoInicial, mezclar } from '../assets/js/casa/estado.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const cerca = (a, b, tol) => Math.abs(a - b) <= tol;

// La parcela inventada de parcela.test.mjs: 16 × 31,6 m, la calle al nor-noreste (30°).
const rad = g => g * Math.PI / 180;
const o = [Math.sin(rad(30)), Math.cos(rad(30))], w = [o[1], -o[0]];
const P = (a, b) => [500000 + o[0] * a + w[0] * b, 4500000 + o[1] * a + w[1] * b];
const CAT = { refcat: 'PRUEBA', vertices: [P(15.8, 8), P(15.8, -8), P(-15.8, -8), P(-15.8, 8)], entrada: P(15.9, 0.5),
  vecinas: [{ etiqueta: '12', punto: P(0, 20) }], convergencia: 0, lat: 40.59, lon: -3.98 };

// Un plano de 12 × 8 m: la cocina en el lateral, lejos de la calle (x máxima).
const E = (id, nombre, tipo, x, y, w_, h) => ({ id, nombre, tipo, x, y, w: w_, h });
const planoA = () => ({ plantas: [
  { id: 'sotano', nombre: 'Sótano', estancias: [E('s1', 'Garaje', 'garaje', 5, 0, 7, 6)] },
  { id: 'baja', nombre: 'Planta baja', estancias: [
    E('b1', 'Salón', 'estar', 0, 0, 4, 8), E('b2', 'Comedor', 'estar', 4, 0, 3, 4), E('b3', 'Cocina', 'estar', 4, 4, 3, 4),
    E('b4', 'Dormitorio', 'dormir', 7, 0, 3, 4), E('b5', 'Pasillo', 'circulacion', 7, 4, 3, 1), E('b6', 'Baño', 'bano', 7, 5, 3, 3),
    E('b7', 'Despacho', 'estar', 10, 0, 2, 3), E('b8', 'Recibidor', 'circulacion', 10, 3, 2, 2), E('b9', 'Escalera', 'circulacion', 10, 5, 2, 3)] },
  { id: 'alta', nombre: 'Planta alta', estancias: [
    E('a1', 'Hueco del salón', 'hueco', 0, 0, 4, 4), E('a2', 'Dormitorio principal', 'dormir', 0, 4, 4, 4),
    E('a3', 'Pasillo', 'circulacion', 4, 4, 6, 1), E('a4', 'Baño', 'bano', 4, 5, 3, 3), E('a5', 'Dormitorio 2', 'dormir', 4, 0, 3, 4),
    E('a6', 'Dormitorio 3', 'dormir', 7, 0, 3, 4), E('a7', 'Vestidor', 'servicio', 7, 5, 3, 3), E('a8', 'Escalera', 'circulacion', 10, 5, 2, 3),
    E('a9', 'Estudio', 'estar', 10, 0, 2, 4.9)] },
] });
// El mismo, con la cocina en la esquina de la calle y el despacho donde estaba ella.
const planoB = () => {
  const p = planoA();
  const baja = p.plantas[1].estancias;
  Object.assign(baja.find(e => e.id === 'b3'), { nombre: 'Despacho' });
  Object.assign(baja.find(e => e.id === 'b7'), { nombre: 'Cocina' });
  return p;
};
const proyecto = (plano, extra = {}) => {
  const s = estadoInicial();
  s.plano = plano;
  s.parcela = { catastro: JSON.parse(JSON.stringify(CAT)), desdeCalle: 6, ...extra };
  s.calidades.montacoches = 'si';
  return s;
};

// ── qué es cada estancia ──
ok('las clases salen del nombre', claseDe({ nombre: 'Salón (doble altura)', tipo: 'estar' }) === 'salon'
  && claseDe({ nombre: 'Cocina-comedor', tipo: 'estar' }) === 'cocina' && claseDe({ nombre: 'Recibidor', tipo: 'circulacion' }) === 'recibidor'
  && claseDe({ nombre: 'Dormitorio principal', tipo: 'dormir' }) === 'principal' && claseDe({ nombre: 'Hueco', tipo: 'hueco' }) === 'hueco'
  && claseDe({ nombre: 'Cuarto de cultivo (huerto)', tipo: 'servicio' }) === 'servicio');

// ── trozos de fachada ──
const sA = proyecto(planoA());
const epA = enParcela(sA);
const { c } = epA;
const salon = planoA().plantas[1].estancias[0];
const ts = tramos(salon, c);
ok('el salón toca tres fachadas (no la de la calle)', ts.map(t => t.f).sort().join() === '0,2,3', JSON.stringify(ts));
ok('y cada trozo mide lo que la estancia', ts.every(t => cerca(t.hasta - t.desde, t.f === 3 ? 8 : 4, 0.01)), JSON.stringify(ts));
ok('la x máxima es la fachada de la calle', c.fachadas[1].delante === 'calle');

// ── ventanas y puerta ──
const alt = alturasDe(sA);
const hA = huecosDe(sA, c, alt);
const puertas = hA.filter(h => h.tipo === 'puerta');
ok('una sola puerta, en el recibidor y a la calle', puertas.length === 1 && puertas[0].estancia === 'b8' && c.fachadas[puertas[0].f].delante === 'calle');
const crist = hA.filter(h => h.tipo === 'cristalera');
ok('el salón abre al jardín con una cristalera', crist.length >= 1 && crist.every(h => c.fachadas[h.f].delante === 'fondo'));
ok('de doble altura donde arriba está el hueco', crist.some(h => h.z1 > alt.sueloAlta + 1) && crist.some(h => h.z1 < alt.techoBaja),
  crist.map(h => `${h.desde}-${h.hasta}:${h.z1}`).join(' '));
const ras = hA.filter(h => h.tipo === 'rasgado');
ok('la escalera, un rasgado por fachada y no uno por planta', ras.length === tramos(planoA().plantas[1].estancias[8], c).length && ras.every(h => h.z1 > alt.sueloAlta));
ok('el sótano no tiene ventanas', !hA.some(h => h.planta === 'sotano'));
ok('el vestidor tampoco', !hA.some(h => h.estancia === 'a7'));
ok('el baño, ventana alta', hA.filter(h => h.estancia === 'b6').every(h => h.z0 - alt.suelo >= 1.4));
const largoF = f => (f % 2 === 0 ? c.L : c.A);
ok('todo hueco cabe en su fachada y entre el suelo y la cornisa', hA.every(h => h.desde >= 0.29 && h.hasta <= largoF(h.f) - 0.29 && h.z0 >= alt.suelo - 0.01 && h.z1 <= alt.cornisa));
const pisan = hA.some((a, i) => hA.some((b, j) => j > i && a.f === b.f && a.desde < b.hasta - 0.01 && b.desde < a.hasta - 0.01 && a.z0 < b.z1 - 0.01 && b.z0 < a.z1 - 0.01));
ok('ningún hueco pisa a otro', !pisan);
const pu = puertaDe(hA);
ok('la puerta con su vidrio lateral si cabe', pu && pu.hasta - pu.desde >= 1.0);

// ── el muro con sus huecos ──
const piezas = muroConHuecos(10, 3, [{ x0: 2, x1: 4, z0: 1, z1: 2 }, { x0: 6, x1: 7, z0: 0, z1: 2.5 }]);
const area = piezas.reduce((t, p) => t + (p.x1 - p.x0) * (p.z1 - p.z0), 0);
ok('lo macizo es el muro menos los huecos', cerca(area, 30 - 2 - 2.5, 1e-9), String(area));
ok('sin solapes ni salidas', piezas.every(p => p.x0 >= 0 && p.x1 <= 10 && p.z0 >= 0 && p.z1 <= 3));
ok('un hueco que se sale del muro se recorta', cerca(muroConHuecos(4, 3, [{ x0: -1, x1: 1, z0: 0, z1: 4 }]).reduce((t, p) => t + (p.x1 - p.x0) * (p.z1 - p.z0), 0), 9, 1e-9));

// ── alturas y tejado ──
ok('la cornisa, por debajo del máximo de la ordenanza', alt.cornisa <= 6.5 - 0.1 + 1e-9 && alt.cornisa > alt.techoAlta);
const bajo = alturasDe({ ...sA, normativa: { ...sA.normativa, altura: 6 } });
ok('con una ordenanza más baja, baja la cornisa', cerca(bajo.cornisa, 5.9, 1e-9) && bajo.techoAlta < bajo.cornisa);
const tej = tejadoDe(sA, c, epA.t, alt);
ok('la teja solar, a la inclinación de Energía', tej.inclinacion === 30);
ok('el otro faldón, más empinado, de la misma cumbrera', cerca(tej.inclinacionOtra, Math.atan(Math.tan(rad(30)) * 0.6 / 0.4) * 180 / Math.PI, 0.02), String(tej.inclinacionOtra));
const ancho = tej.larga ? c.A : c.L;
ok('la cumbrera, sobre la cornisa lo que sube el faldón', cerca(tej.cumbrera, alt.cornisa + 0.6 * ancho * Math.tan(rad(30)), 0.02));
ok('el faldón solar mira donde dice tejadoSolar', ['abajo', 'derecha', 'arriba', 'izquierda'][tej.fsolar] === epA.t.fachada.id);
ok('dos piñones bajo la cumbrera', tej.pinones.length === 2 && tej.pinones.every(p => p.apice > 0 && p.apice < p.largo));
ok('los aleros quedan por debajo de la cornisa', tej.faldones.every(f => f.pts.some(p => p[2] < alt.cornisa)));

// ── la entrada: cancelas, camino y montacoches ──
const acc = accesosDe(sA, epA.g, c, hA);
const [pe, co] = [acc.cancelas.find(x => x.tipo === 'peatonal'), acc.cancelas.find(x => x.tipo === 'coches')];
ok('dos cancelas: la de personas y la de coches', !!pe && !!co);
ok('no se pisan (y queda machón entre las dos)', pe.u1 + 0.39 <= co.u0 || co.u1 + 0.39 <= pe.u0, JSON.stringify(acc.cancelas));
ok('caben en el frente', acc.cancelas.every(x => x.u0 >= 0 && x.u1 <= acc.frente));
ok('con 6 m delante, el montacoches cabe', acc.montacoches?.cabe === true);
const sCerca = proyecto(planoA(), { desdeCalle: 4 });
const epC = enParcela(sCerca);
ok('con 4 m, no cabe y se dice', accesosDe(sCerca, epC.g, epC.c, huecosDe(sCerca, epC.c)).montacoches?.cabe === false);
ok('el camino va de la cancela a la puerta', cerca(acc.camino[0][1], 0, 1e-9) && cerca(acc.camino.at(-1)[0], acc.uPuerta, 0.01) && cerca(acc.camino.at(-1)[1], acc.fondoDelante, 0.01));
const sinMC = proyecto(planoA()); sinMC.calidades.montacoches = 'no';
ok('sin montacoches, una sola cancela', accesosDe(sinMC, epA.g, c, hA).cancelas.length === 1);

// ── cotas y vistas ──
const cot = cotasDe(sA, epA.g, c, tej);
ok('las cotas a los linderos son las de colocar()', cot.lindes.every(l => cerca(l.largo, c.lindes[l.tipo], 0.01)), JSON.stringify(cot.lindes.map(l => [l.tipo, l.largo])));
ok('y dicen si cumplen el retranqueo', cot.lindes.every(l => l.cumple));
const vis = vistasDe(epA.g, c, acc);
ok('desde la calle se mira desde fuera de la parcela', aUV(epA.g, vis.calle.ojo)[1] < -2);
ok('desde el jardín, dentro y detrás de la casa', aUV(epA.g, vis.jardin.ojo)[1] > c.v0 + c.hondo);
ok('a la altura de los ojos', vis.calle.ojo[2] === 1.65 && vis.jardin.ojo[2] === 1.65);
ok('sin parcela no hay volumen', volumenDe(estadoInicial(), enParcela(estadoInicial())) === null);

// ── reglas de diseño ──
const pa = Object.fromEntries(patronesDe(sA, volumenDe(sA, epA)).map(x => [x.id, x]));
ok('con la cocina en el lateral, desde ella no se ve la entrada', pa['ver-entrada'].cumple === false, pa['ver-entrada'].texto);
const sB = proyecto(planoB());
const pb = Object.fromEntries(patronesDe(sB, volumenDe(sB, enParcela(sB))).map(x => [x.id, x]));
ok('con la cocina en la esquina de la calle, sí', pb['ver-entrada'].cumple === true && pb['ver-entrada'].texto.includes('cocina'), pb['ver-entrada'].texto);
ok('la puerta da a la calle', pa['puerta-calle'].cumple === true);
ok('el salón da al jardín y tiene sol en invierno', pa['salon-jardin'].cumple === true && pa['salon-sol'].cumple === true, pa['salon-sol'].texto);
ok('la cocina junto al comedor (A sí, B no)', pa['cocina-comedor'].cumple === true && pb['cocina-comedor'].cumple === false);
ok('baño en cada planta con dormitorios', pa['bano-planta'].cumple === true);
ok('todo lo que se vive tiene ventana', pa.luz.cumple === true);
const sOscuro = proyecto(planoA());
sOscuro.plano.plantas[1].estancias.push(E('bx', 'Dormitorio interior', 'dormir', 7, 4.2, 2, 0.6));
ok('un dormitorio sin fachada se dice', patronesDe(sOscuro, volumenDe(sOscuro, enParcela(sOscuro))).find(x => x.id === 'luz').texto.includes('Dormitorio interior'));
ok('la escalera junto a la entrada', pa['escalera-entrada'].cumple === true);
ok('sin parcela, lo de la entrada no se sabe', patronesDe(estadoInicial(), null).find(x => x.id === 'ver-entrada').cumple === null);
// ver la puerta desde dentro, pasos para robots, vivir en una planta, el ascensor
ok('desde la cocina se ve la puerta: da al pasillo de la entrada (A) o a la entrada (B)', pa['ver-puerta'].cumple === true
  && pa['ver-puerta'].texto.includes('al pasillo de la entrada') && pb['ver-puerta'].cumple === true && pb['ver-puerta'].texto.includes('a la entrada'), pa['ver-puerta'].texto);
const pLejos = planoA();
Object.assign(pLejos.plantas[1].estancias.find(e => e.id === 'b3'), { nombre: 'Estudio' });
Object.assign(pLejos.plantas[1].estancias.find(e => e.id === 'b2'), { nombre: 'Cocina' });
const sLejos = proyecto(pLejos);
ok('con la cocina sin dar a la entrada ni a su pasillo, no', patronesDe(sLejos, volumenDe(sLejos, enParcela(sLejos))).find(x => x.id === 'ver-puerta').cumple === false);
ok('pasillos de 1 m: justos para robots y sillas, y dice cuáles', pa['paso-robot'].cumple === false
  && pa['paso-robot'].texto.includes('Pasillo de abajo (0,90 m)') && pa['paso-robot'].texto.includes('Pasillo de arriba'), pa['paso-robot'].texto);
const pAncho = planoA();
pAncho.plantas[1].estancias.find(e => e.id === 'b5').h = 1.3;
pAncho.plantas[2].estancias.find(e => e.id === 'a3').h = 1.3;
const sAncho = proyecto(pAncho);
ok('con 1,30 m (1,20 libres), sí', patronesDe(sAncho, volumenDe(sAncho, enParcela(sAncho))).find(x => x.id === 'paso-robot').cumple === true);
ok('abajo dormitorio y baño: se puede vivir en una planta', pa['una-planta'].cumple === true);
const pSinDorm = planoA();
pSinDorm.plantas[1].estancias = pSinDorm.plantas[1].estancias.filter(e => e.id !== 'b4');
const una = patronesDe(proyecto(pSinDorm), null).find(x => x.id === 'una-planta');
ok('sin dormitorio abajo, no, y dice qué falta', una.cumple === false && una.texto.includes('un dormitorio'), una.texto);
ok('sin hueco de ascensor, se dice dónde dejarlo preparado', pa.ascensor.cumple === false && pa.ascensor.texto.includes('Calidades'));
const sAsc = proyecto(planoA()); sAsc.apuntes = { ascensor: { preparar: true } };
ok('con el hueco preparado, sí', patronesDe(sAsc, null).find(x => x.id === 'ascensor').cumple === true);
ok('dos estancias que comparten pared', juntas({ x: 0, y: 0, w: 3, h: 4 }, { x: 3, y: 1, w: 2, h: 2 }) && !juntas({ x: 0, y: 0, w: 3, h: 4 }, { x: 3.5, y: 0, w: 2, h: 4 }));
ok('los deseos sin texto no cuentan', deseosDe({ deseos: [{ id: '1', texto: 'Ver la entrada' }, { id: '2', texto: '  ' }, null] }).length === 1);

// ── el Catastro ──
const GML_BU = `<?xml version="1.0" encoding="UTF-8"?><wfs:FeatureCollection xmlns:wfs="x" xmlns:gml="y" xmlns:bu-ext2d="z" xmlns:bu-core2d="k">
<wfs:member><bu-ext2d:BuildingPart gml:id="ES.SDGC.BU.1_part1"><bu-core2d:inspireId><base:Identifier><base:localId>1_part1</base:localId></base:Identifier></bu-core2d:inspireId>
<bu-ext2d:geometry><gml:Surface><gml:patches><gml:PolygonPatch><gml:exterior><gml:LinearRing>
<gml:posList srsDimension="2" count="5">500010.00 4500010.00 500020.00 4500010.00 500020.00 4500020.00 500010.00 4500020.00 500010.00 4500010.00</gml:posList>
</gml:LinearRing></gml:exterior></gml:PolygonPatch></gml:patches></gml:Surface></bu-ext2d:geometry>
<bu-ext2d:numberOfFloorsAboveGround>2</bu-ext2d:numberOfFloorsAboveGround><bu-ext2d:numberOfFloorsBelowGround>1</bu-ext2d:numberOfFloorsBelowGround></bu-ext2d:BuildingPart></wfs:member>
<wfs:member><bu-ext2d:BuildingPart gml:id="ES.SDGC.BU.1_part2"><gml:exterior><gml:LinearRing><gml:pos>500030 4500030</gml:pos><gml:pos>500034 4500030</gml:pos><gml:pos>500034 4500034</gml:pos></gml:LinearRing></gml:exterior>
<bu-ext2d:numberOfFloorsAboveGround>0</bu-ext2d:numberOfFloorsAboveGround></bu-ext2d:BuildingPart></wfs:member></wfs:FeatureCollection>`;
const eds = leerEdificios(GML_BU);
ok('lee cada parte de edificio, con sus plantas', eds.length === 2 && eds[0].p === 2 && eds[0].b === 1 && eds[1].p === 0, JSON.stringify(eds.map(e => [e.p, e.b, e.pts.length])));
ok('sin el punto repetido del final, y en metros UTM', eds[0].pts.length === 4 && eds[0].pts[1][0] === 500020);
ok('también con gml:pos sueltos', eds[1].pts.length === 3);
const GML_CP = `<wfs:FeatureCollection><wfs:member><cp:CadastralParcel gml:id="ES.SDGC.CP.123"><cp:areaValue uom="m2">505</cp:areaValue>
<gml:exterior><gml:LinearRing><gml:posList>1 2 3 4 5 6 1 2</gml:posList></gml:LinearRing></gml:exterior>
<cp:nationalCadastralReference>1234567VK1964S</cp:nationalCadastralReference></cp:CadastralParcel></wfs:member></wfs:FeatureCollection>`;
const pcs = leerParcelas(GML_CP);
ok('lee las parcelas con su referencia y su área', pcs.length === 1 && pcs[0].ref === '1234567VK1964S' && pcs[0].area === 505 && pcs[0].pts.length === 3);
let lanza = null;
try { leerEdificios('<ows:ExceptionReport><ows:Exception><ows:ExceptionText>BBOX demasiado grande</ows:ExceptionText></ows:Exception></ows:ExceptionReport>'); } catch (e) { lanza = e.message; }
ok('un error del Catastro se dice con sus palabras', lanza === 'BBOX demasiado grande', String(lanza));
const rb = recuadro(CAT, 100);
ok('el recuadro, alrededor del centro de la parcela', cerca((rb[0] + rb[2]) / 2, 500000, 1) && rb[2] - rb[0] === 200);
ok('las direcciones piden edificios y parcelas por recuadro en UTM 30', /wfsBU.*BU\.BUILDINGPART.*EPSG::25830/.test(urlsEntorno(rb).edificios) && /wfsCP.*CADASTRALPARCEL/.test(urlsEntorno(rb).parcelas));
const pedidas = [];
const ent = await traerEntorno(CAT, async url => { pedidas.push(url); return url.includes('wfsBU') ? GML_BU : GML_CP; }, new Date('2026-12-06T12:00:00Z'));
ok('traer el entorno junta edificios y parcelas', ent.edificios.length === 2 && ent.parcelas.length === 1 && ent.fecha === '2026-12-06' && pedidas.length === 2);
ok('con eso, hay entorno', tieneEntorno({ entorno: ent }) && !tieneEntorno({}));
let vacio = null;
try { await traerEntorno(CAT, async () => '<wfs:FeatureCollection/>'); } catch (e) { vacio = e.message; }
ok('si no llega nada, lo dice', /no devolvió nada/.test(String(vacio)));

// ── la foto aérea y los árboles ──
const cache = new Map();
const almacen = { open: async () => ({ match: async u => cache.get(u), put: async (u, r) => { cache.set(u, r); } }) };
let veces = 0;
const jpg = new Blob([new Uint8Array(5000)], { type: 'image/jpeg' });
const f1 = await ortofoto(CAT, { pedir: async () => { veces++; return jpg; }, cachear: almacen });
const f2 = await ortofoto(CAT, { pedir: async () => { veces++; return jpg; }, cachear: almacen });
ok('la foto aérea se pide una vez y se guarda en el teléfono', veces === 1 && f1.blob.size === 5000 && f2.blob.size === 5000);
let corta = null;
try { await ortofoto({ ...CAT, vertices: CAT.vertices.map(p => [p[0] + 1000, p[1]]) }, { pedir: async () => new Blob(['<html>error</html>'], { type: 'text/html' }), cachear: almacen }); } catch (e) { corta = e.message; }
ok('una página de error no pasa por foto', /no devolvió una foto/.test(String(corta)));
const arb = arbolesDe({ parcela: { arboles: [{ e: 1, n: 2, alto: 12, tipo: 'pino' }, { e: 'x', n: 2 }, { e: 1, n: 2, alto: 900, tipo: 'baobab' }] } });
ok('árboles: los que tienen sitio, con medidas razonables', arb.length === 2 && arb[0].copa > 0 && arb[1].alto === 40 && arb[1].tipo === 'frondoso');

// ── se guarda lo nuevo ──
const conTodo = proyecto(planoA());
conTodo.deseos = [{ id: 'd1', texto: 'Ver la entrada desde la cocina', fecha: '2026-12-06' }];
conTodo.parcela.arboles = [{ e: 500010, n: 4500010, alto: 14, copa: 8, tipo: 'pino' }];
conTodo.parcela.catastro.entorno = ent;
const vuelta = mezclar(JSON.parse(JSON.stringify(conTodo)));
ok('los deseos, los árboles y el entorno sobreviven a guardar y cargar', deseosDe(vuelta).length === 1 && vuelta.parcela.arboles.length === 1
  && vuelta.parcela.catastro.entorno.edificios.length === 2);

// ── three.js: el fichero lleva todo lo que usa la vista ──
const vista = readdirSync('assets/js/casa').filter(f => f.endsWith('.js')).map(f => readFileSync('assets/js/casa/' + f, 'utf8'))
  .filter(t => t.includes('three-navata.js')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const usados = [...new Set([...vista.matchAll(/\bT\.([A-Za-z_]\w*)/g)].map(m => m[1]))];
const vendor = readFileSync('assets/vendor/three-navata.js', 'utf8');
const exportados = new Set([...vendor.matchAll(/\bas ([A-Za-z_]\w*)\b/g)].map(m => m[1]));
const faltan = usados.filter(n => !exportados.has(n));
ok('three-navata.js exporta todo lo que usa la vista 3D (si no: node scripts/three.mjs)', !faltan.length, faltan.join(', '));

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
