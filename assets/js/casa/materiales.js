// materiales.js — cuánto material lleva la casa, sacado del plano, de la parcela y de tu
// terreno: las tierras, el hormigón y el acero del sótano, la envolvente (fachada,
// vidrio, cubierta, aislamiento), lo de dentro (tabiques, puertas, suelos) y lo de
// fuera, y lo que hay que pedir (camiones de tierra, cubas de hormigón, toneladas de
// acero).
//
// Orientativo: el proyecto de ejecución traerá las mediciones de verdad. Esto sirve para
// entender la obra, comprobar presupuestos y ver qué cambia al cambiar el plano. Cada
// línea dice de dónde sale. Funciones puras: se prueban en test/materiales.test.mjs.

import { superficies, huella, enParcela, presupuesto, fmtN } from './calculo.js';
import { volumenDe, alturasDe } from './volumen.js';
import { tabiquesDe } from './interior.js';

// Supuestos de las cuentas (los de una obra normal de este tipo; el calculista dirá los suyos).
export const RATIOS = {
  limpieza: 0.10,      // hormigón de limpieza bajo la losa (m), con 30 cm de más alrededor
  losa: 0.45,          // canto de la losa de cimentación (m)
  muro: 0.30,          // espesor de los muros del sótano (m)
  alturaMuro: 3.30,    // de la losa al techo del sótano (m)
  forjado: 0.30,       // canto del forjado del techo del sótano, losa maciza (m)
  aceroLosa: 90, aceroMuro: 70, aceroForjado: 100,  // kg de acero por m³ de hormigón
  cuba: 7,             // m³ por camión hormigonera
  libre: 2.70,         // altura libre de cada planta, para los tabiques (m)
  puerta: [0.825, 2.03], paso: 2.10,                // hueco de una puerta interior y alto de un paso
};
const r1 = v => Math.round(v * 10) / 10;
const suma = (l, f) => l.reduce((t, x) => t + f(x), 0);

/** El área de un polígono en 3D (los faldones del tejado), por el producto vectorial. */
function area3d(pts) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    x += a[1] * b[2] - a[2] * b[1];
    y += a[2] * b[0] - a[0] * b[2];
    z += a[0] * b[1] - a[1] * b[0];
  }
  return Math.hypot(x, y, z) / 2;
}

/** Los tabiques de una planta: m² de pared, puertas, pasos y barandillas. */
function interiorDe(estancias) {
  const { tabiques } = tabiquesDe(estancias);
  const largo = t => Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]);
  let m2 = 0, puertas = 0, pasos = 0, barandilla = 0;
  for (const t of tabiques) {
    const L = largo(t);
    if (t.tipo === 'barandilla') { barandilla += L; continue; }
    m2 += L * RATIOS.libre;
    if (t.tipo === 'puerta') { puertas++; m2 -= RATIOS.puerta[0] * RATIOS.puerta[1]; }
    if (t.tipo === 'paso' && t.hueco) { pasos++; m2 -= (t.hueco[1] - t.hueco[0]) * RATIOS.paso; }
  }
  return { m2: Math.max(0, m2), puertas, pasos, barandilla };
}

/**
 * Los materiales de la casa: grupos con sus líneas ({ id, que, cant, ud, como }) y lo que
 * hay que pedir. Las tierras salen del presupuesto, que las trae si hay levantamiento.
 */
export function materialesDe(s, r = presupuesto(s)) {
  const t = r.tierras || null;
  const sup = superficies(s);
  const alt = alturasDe(s);
  const grupos = [];
  const linea = (id, que, cant, ud, como) => ({ id, que, cant: r1(cant), ud, como });

  // ── tierras ──
  const tierrasL = t ? [
    linea('vaciado', 'Vaciado del sótano', t.excavar + t.desmonte, 'm³', `del terreno de tu levantamiento al fondo, a ${fmtN(t.profundidad.media, 1)} m de media, con holgura y taludes`),
    linea('trasdos', 'Relleno del trasdós de los muros', t.trasdos, 'm³', 'con la tierra del propio vaciado'),
    linea('plataforma', 'Relleno de la plataforma', t.rellenoPlataforma, 'm³', 'allanar alrededor de la casa a la cota que elijas'),
    t.falta > 0
      ? linea('aporte', 'Tierra que hay que traer', t.falta, 'm³', 'falta para los rellenos')
      : linea('vertedero', 'Tierra a vertedero', t.vertedero, 'm³', `lo que sobra, esponjado un 25 %: ${t.camiones} camiones`),
  ] : [
    linea('vaciado', 'Vaciado del sótano (a ojo)', r.linea.excavacion.cantidad, 'm³', 'sin tu levantamiento: la superficie del sótano × 5,5 m'),
  ];
  grupos.push({ id: 'tierras', nombre: 'Movimiento de tierras', lineas: tierrasL });

  // ── sótano: hormigón, acero, encofrado, impermeabilización ──
  const hs = huella(s, ['sotano']);
  const sotano = [];
  let hormigon = 0, acero = 0;
  if (hs.area > 0) {
    const A = hs.largo * hs.ancho, P = 2 * (hs.largo + hs.ancho);
    const limpieza = (hs.largo + 0.6) * (hs.ancho + 0.6) * RATIOS.limpieza;
    const losa = A * RATIOS.losa;
    const muros = P * RATIOS.alturaMuro * RATIOS.muro;
    const forjado = A * RATIOS.forjado;
    hormigon = losa + muros + forjado;
    acero = losa * RATIOS.aceroLosa + muros * RATIOS.aceroMuro + forjado * RATIOS.aceroForjado;
    sotano.push(
      linea('limpieza', 'Hormigón de limpieza', limpieza, 'm³', `10 cm bajo la losa (${fmtN(hs.largo, 1)} × ${fmtN(hs.ancho, 1)} m y 30 cm más)`),
      linea('losa', 'Hormigón de la losa', losa, 'm³', `${fmtN(A, 1)} m² × ${fmtN(RATIOS.losa * 100)} cm de canto`),
      linea('muros', 'Hormigón de los muros', muros, 'm³', `${fmtN(P, 1)} m de perímetro × ${fmtN(RATIOS.alturaMuro, 1)} m × ${fmtN(RATIOS.muro * 100)} cm`),
      linea('forjado', 'Hormigón del techo del sótano', forjado, 'm³', `losa maciza de ${fmtN(RATIOS.forjado * 100)} cm (la base de la casa prefabricada)`),
      linea('acero', 'Acero (barras)', acero / 1000, 't', `${RATIOS.aceroLosa}, ${RATIOS.aceroMuro} y ${RATIOS.aceroForjado} kg por m³ en losa, muros y forjado`),
      linea('encofrado', 'Encofrado de los muros', 2 * P * RATIOS.alturaMuro, 'm²', 'las dos caras'),
      linea('impermeabilizacion', 'Impermeabilización de los muros', P * RATIOS.alturaMuro, 'm²', 'lámina por fuera, contra el terreno'),
      linea('drenaje', 'Drenaje perimetral', P + 4, 'm', 'tubo dren al pie de los muros, hasta una arqueta'),
    );
    grupos.push({ id: 'sotano', nombre: 'Sótano: estructura e impermeabilización', lineas: sotano });
  }

  // ── la casa: envolvente ──
  const ep = enParcela(s);
  const vol = ep ? volumenDe(s, ep) : null;
  const hc = huella(s);
  const perimetro = 2 * (hc.largo + hc.ancho);
  const pinones = vol ? suma(vol.tejado.pinones, p => p.largo * (p.z1 - p.z0) / 2) : 0;
  const fachadaBruta = perimetro * alt.cornisa + pinones;
  const vidrio = vol ? suma(vol.huecos, h => (h.hasta - h.desde) * (h.z1 - h.z0)) : (s.supuestos.vidrio || 0);
  const cubierta = vol ? suma(vol.tejado.faldones, f => area3d(f.pts)) : hc.area * 1.25;
  const solar = s.calidades?.tejaSolar === 'si' ? Math.min(cubierta, r.linea.tejaSolar?.cantidad || 0) : 0;
  grupos.push({ id: 'envolvente', nombre: 'La casa: fachada, vidrio y cubierta', lineas: [
    linea('construida', 'Superficie construida', sup.construida, 'm²', 'del plano, sobre rasante'),
    linea('fachada', 'Fachada opaca', fachadaBruta - vidrio, 'm²', `${fmtN(perimetro, 1)} m de perímetro × ${fmtN(alt.cornisa, 2)} m${pinones ? ' y los piñones' : ''}, menos el vidrio`),
    linea('vidrio', 'Vidrio (ventanas y ventanales)', vidrio, 'm²', vol ? `${vol.huecos.length} huecos, según lo que hay detrás de cada fachada` : 'el supuesto de Obra (sin la parcela)'),
    linea('cubierta', 'Cubierta', cubierta, 'm²', vol ? 'los dos faldones, con aleros y vuelos' : 'la huella × 1,25 (sin la parcela)'),
    linea('tejaSolar', 'Teja solar', solar, 'm²', 'lo que pones en Energía'),
    linea('teja', 'Teja normal', Math.max(0, cubierta - solar), 'm²', 'el resto de la cubierta'),
    linea('aislamiento', 'Aislamiento de fachada y cubierta', fachadaBruta - vidrio + cubierta, 'm²', 'lo opaco que envuelve la casa'),
  ] });

  // ── dentro ──
  const planta = id => s.plano.plantas.find(p => p.id === id)?.estancias || [];
  const dentro = ['baja', 'alta', 'sotano'].map(id => interiorDe(planta(id)));
  const tab = suma(dentro, d => d.m2), puertas = suma(dentro, d => d.puertas), barandilla = suma(dentro, d => d.barandilla);
  grupos.push({ id: 'dentro', nombre: 'Dentro: tabiques, puertas y suelos', lineas: [
    linea('tabiques', 'Tabiques', tab, 'm²', `entre estancias, de ${fmtN(RATIOS.libre, 2)} m, sin los huecos de paso`),
    linea('puertas', 'Puertas interiores', puertas, 'ud', 'una por cada paso entre estancias que lo pide'),
    linea('barandilla', 'Barandilla de vidrio', barandilla, 'm', 'la pasarela de la doble altura'),
    linea('pavimento', 'Suelo interior', sup.pavimento + sup.utilSotano, 'm²', `${fmtN(sup.pavimento, 1)} m² sobre rasante y ${fmtN(sup.utilSotano, 1)} en el sótano`),
    ...(s.calidades?.aerotermia === 'si' ? [linea('radiante', 'Suelo radiante', sup.pavimento, 'm²', 'toda la superficie útil sobre rasante')] : []),
  ] });

  // ── fuera ──
  if (ep) {
    const g = ep.g;
    const acc = vol.accesos;
    const valla = suma(g.lados, l => l.largo) - suma(acc.cancelas, c => c.u1 - c.u0);
    let camino = 0;
    for (let i = 1; i < acc.camino.length; i++) camino += Math.hypot(acc.camino[i][0] - acc.camino[i - 1][0], acc.camino[i][1] - acc.camino[i - 1][1]) * 1.2;
    grupos.push({ id: 'fuera', nombre: 'Fuera', lineas: [
      linea('valla', 'Valla', valla, 'm', 'el perímetro de la parcela menos las cancelas'),
      linea('cancelas', 'Cancelas', acc.cancelas.length, 'ud', acc.cancelas.map(c => c.tipo === 'coches' ? 'de coches' : 'de personas').join(' y ')),
      linea('camino', 'Camino de losas', camino, 'm²', 'de la cancela a la puerta, 1,2 m de ancho'),
      linea('terraza', 'Terraza y pavimentos', r.linea.terraza.cantidad, 'm²', 'el supuesto del presupuesto'),
      linea('jardin', 'Jardín', r.linea.jardin.cantidad, 'm²', r.linea.jardin.p.origen),
    ] });
  }

  const pedir = [
    ...(t ? [t.falta > 0
      ? { id: 'aporte', que: 'Tierra que traer', cant: Math.ceil(t.falta * 1.25 / 12), ud: 'camiones' }
      : { id: 'camiones', que: 'Camiones de tierra a vertedero', cant: t.camiones, ud: 'camiones' }] : []),
    ...(hormigon ? [{ id: 'cubas', que: 'Cubas de hormigón', cant: Math.ceil(hormigon / RATIOS.cuba), ud: 'cubas', como: `${fmtN(hormigon, 1)} m³, sin el de limpieza` },
      { id: 'acero', que: 'Acero', cant: r1(acero / 1000), ud: 't' }] : []),
  ];
  return { grupos, pedir, hormigon: r1(hormigon), acero: r1(acero / 1000), conTerreno: !!t, conParcela: !!ep };
}
