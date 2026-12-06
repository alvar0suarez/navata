// volumen.js — la casa en tres dimensiones, sin pantalla.
//
// De la distribución (estancias por planta) y de la parcela sale lo que hace falta
// para levantar la casa:
//   · las alturas de cada planta, con la cornisa por debajo de lo que permite la ordenanza;
//   · las ventanas y la puerta, según lo que hay detrás de cada trozo de fachada
//     (el plano no dibuja ventanas: se deciden por la estancia, como haría un arquitecto
//     en un primer tanteo);
//   · el tejado de dos faldones con la teja solar;
//   · la valla con sus dos cancelas, el camino a la puerta y el montacoches;
//   · las cotas a cada lindero y desde dónde mirarla.
// Lo pinta vista3d.js con three.js; aquí solo hay números, y se prueban en test/volumen.test.mjs.
//
// Coordenadas: las del plano (x a lo largo de la casa, y a lo ancho; medidas interiores,
// los muros van por fuera) y, para colocarlo todo en la parcela, las locales de
// parcela.js (metros, x al este, y al norte). La altura, z, desde el terreno, que se
// supone llano mientras no haya topografía.

import { normativaDe, parcelaDe, geometria, edificable } from './parcela.js';

const r2 = v => Math.round(v * 100) / 100;
const rad = g => g * Math.PI / 180;
const grad = r => r * 180 / Math.PI;
const sinTildes = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const suma = (a, b) => [a[0] + b[0], a[1] + b[1]];
const resta = (a, b) => [a[0] - b[0], a[1] - b[1]];
const por = (a, k) => [a[0] * k, a[1] * k];
const punto = (a, b) => a[0] * b[0] + a[1] * b[1];

// ══════════════════ ALTURAS ══════════════════

// Planta baja un poco por encima del terreno (que no entre el agua), 2,70 m libres
// en cada planta, forjado de 35 cm, y la cornisa —donde apoya el tejado, lo que mide
// la ordenanza— diez centímetros por debajo del máximo.
export const ALTURA = {
  suelo: 0.30, techoBaja: 3.00, sueloAlta: 3.35, techoAlta: 6.05, cornisa: 6.40,
  sotano: -3.00, zocalo: 0.50,
};

export function alturasDe(s) {
  const max = normativaDe(s).altura;
  const cornisa = Number.isFinite(max) ? Math.min(ALTURA.cornisa, r2(max - 0.1)) : ALTURA.cornisa;
  const techoAlta = Math.min(ALTURA.techoAlta, r2(cornisa - 0.35));
  return { ...ALTURA, cornisa, techoAlta };
}

// ══════════════════ LO QUE HAY DETRÁS DE CADA FACHADA ══════════════════

/** Qué es una estancia, para decidir sus ventanas: por el nombre y, si no dice nada, por el tipo. */
export function claseDe(e) {
  const n = sinTildes(e.nombre);
  if (e.tipo === 'hueco') return 'hueco';
  if (/garaje/.test(n) || e.tipo === 'garaje') return 'garaje';
  if (/salon|cuarto de estar|\bestar\b/.test(n)) return 'salon';
  if (/cocina/.test(n)) return 'cocina';
  if (/comedor/.test(n)) return 'comedor';
  if (/recib|entrada|vestibulo|\bhall\b/.test(n)) return 'recibidor';
  if (/escalera/.test(n)) return 'escalera';
  if (/despacho|estudio|oficina/.test(n)) return 'despacho';
  if (/lectura|biblioteca/.test(n)) return 'lectura';
  if (/vestidor/.test(n)) return 'vestidor';
  if (/despensa|trastero|bodega|instalac|lavander|servidor|tendedero|cultivo/.test(n)) return 'servicio';
  if (e.tipo === 'dormir') return /principal|matrimonio|suite|con (su )?bano/.test(n) ? 'principal' : 'dormitorio';
  if (e.tipo === 'bano') return 'bano';
  if (e.tipo === 'circulacion') return 'pasillo';
  if (e.tipo === 'estar') return 'estancia';
  return 'servicio';
}

/**
 * Los trozos de fachada que toca una estancia: [{f, desde, hasta}], con f el índice de
 * la fachada (0 abajo, y = 0; 1 derecha, x máxima; 2 arriba, y máxima; 3 izquierda,
 * x = 0) y desde/hasta en metros desde su esquina de salida, la `a` de colocar().
 * Mismas tolerancias que fachadasDe() en parcela.js.
 */
export function tramos(e, c, muro = 0.3, tol = 0.25) {
  const { x0, y0, L, A } = c;
  const out = [];
  if (e.y - (y0 + muro) < tol) out.push({ f: 0, desde: e.x - x0, hasta: e.x + e.w - x0 });
  if ((x0 + L - muro) - (e.x + e.w) < tol) out.push({ f: 1, desde: e.y - y0, hasta: e.y + e.h - y0 });
  if ((y0 + A - muro) - (e.y + e.h) < tol) out.push({ f: 2, desde: x0 + L - (e.x + e.w), hasta: x0 + L - e.x });
  if (e.x - (x0 + muro) < tol) out.push({ f: 3, desde: y0 + A - (e.y + e.h), hasta: y0 + A - e.y });
  const largo = f => (f % 2 === 0 ? L : A);
  return out.map(t => ({ f: t.f, desde: r2(Math.max(muro, t.desde)), hasta: r2(Math.min(largo(t.f) - muro, t.hasta)) }))
    .filter(t => t.hasta - t.desde > 0.05);
}

// Por clase: tipo de hueco, ancho, alto y antepecho (m). Lo que no está, no lleva ventana.
const VENTANA = {
  salon: ['balconera', 2.4, 2.5, 0],
  comedor: ['balconera', 2.4, 2.4, 0],
  cocina: ['ventana', 1.8, 1.2, 1.05],
  estancia: ['ventana', 1.6, 1.5, 0.8],
  lectura: ['ventana', 1.4, 1.8, 0.45],
  despacho: ['ventana', 2.0, 1.5, 0.8],
  dormitorio: ['ventana', 1.4, 1.4, 0.9],
  principal: ['balconera', 1.8, 2.3, 0],
  bano: ['ventana', 0.9, 0.7, 1.5],
  pasillo: ['ventana', 0.9, 1.2, 1.0],
  recibidor: ['ventana', 0.5, 2.2, 0.1],
  hueco: ['ventana', 1.8, 1.0, 1.3],
};
const MARGEN = 0.35;   // de la ventana a la esquina de la estancia
const PUERTA = { ancho: 1.0, lateral: 0.45, alto: 2.5 };

/** n ventanas de `ancho` repartidas en [d0, d1]: [[desde, hasta], …]. */
function repartir(d0, d1, ancho) {
  const libre = d1 - d0 - 2 * MARGEN;
  if (libre < Math.min(ancho, 0.6)) return [];
  const a = Math.min(ancho, libre);
  const n = Math.max(1, Math.min(3, Math.floor((libre + 1.2) / (a + 1.2))));
  const hueco = (libre - n * a) / n;
  return Array.from({ length: n }, (_, i) => {
    const x = d0 + MARGEN + hueco / 2 + i * (a + hueco);
    return [r2(x), r2(x + a)];
  });
}

/**
 * Las ventanas y la puerta de la casa: [{f, desde, hasta, z0, z1, tipo, planta, estancia,
 * nombre, clase}], con z desde el terreno. tipo: 'ventana' | 'balconera' | 'cristalera' |
 * 'rasgado' (la escalera, de arriba abajo) | 'puerta' | 'lateral' (el vidrio junto a la puerta).
 * La puerta va en el recibidor, en la fachada de la calle si la toca.
 */
export function huecosDe(s, c, alt = alturasDe(s)) {
  const n = normativaDe(s);
  const muro = n.muro ?? 0.3;
  const est = id => s.plano.plantas.find(p => p.id === id)?.estancias || [];
  const out = [];
  const add = (e, planta, clase, t, tipo, d0, d1, z0, z1) =>
    out.push({ f: t.f, desde: r2(d0), hasta: r2(d1), z0: r2(z0), z1: r2(z1), tipo, planta, estancia: e.id, nombre: e.nombre, clase });

  // La puerta: el recibidor de la planta baja, en la fachada de la calle si da a ella.
  const baja = est('baja');
  const rec = baja.filter(e => claseDe(e) === 'recibidor');
  let puerta = null;
  for (const e of rec) for (const t of tramos(e, c, muro)) {
    const calle = c.fachadas[t.f]?.delante === 'calle';
    if (!puerta || (calle && !puerta.calle)) puerta = { e, t, calle };
  }
  if (puerta) {
    const { e, t } = puerta;
    const largo = t.hasta - t.desde;
    const lat = largo >= PUERTA.ancho + PUERTA.lateral + 0.5 ? PUERTA.lateral : 0;
    const total = PUERTA.ancho + lat;
    const d0 = t.desde + (largo - total) / 2;
    add(e, 'baja', 'recibidor', t, 'puerta', d0, d0 + PUERTA.ancho, alt.suelo, alt.suelo + PUERTA.alto);
    if (lat) add(e, 'baja', 'recibidor', t, 'lateral', d0 + PUERTA.ancho + 0.08, d0 + total, alt.suelo, alt.suelo + PUERTA.alto);
  }

  // El hueco de la doble altura: dónde toca fachada arriba, para subir la cristalera del salón.
  const huecosAltos = est('alta').filter(e => claseDe(e) === 'hueco').flatMap(e => tramos(e, c, muro).map(t => ({ ...t, e })));

  for (const [planta, z] of [['baja', alt.suelo], ['alta', alt.sueloAlta]]) {
    for (const e of est(planta)) {
      const clase = claseDe(e);
      for (const t of tramos(e, c, muro)) {
        if (puerta && puerta.e === e && puerta.t.f === t.f) continue;
        const fa = c.fachadas[t.f];
        if (clase === 'escalera') {
          // Un rasgado de arriba abajo, una sola vez (desde la planta baja).
          if (planta !== 'baja') continue;
          const [[d0, d1] = []] = repartir(t.desde, t.hasta, 0.7);
          if (d0 !== undefined) add(e, planta, clase, t, 'rasgado', d0, d1, alt.suelo + 0.6, alt.techoAlta - 0.35);
          continue;
        }
        if (clase === 'salon' && fa?.delante === 'fondo') {
          // Al jardín: cristalera de lado a lado; donde arriba está el hueco, de doble altura.
          const d0 = t.desde + 0.25, d1 = t.hasta - 0.25;
          const alta = huecosAltos.filter(h => h.f === t.f && h.hasta > d0 && h.desde < d1);
          const cortes = [d0, d1, ...alta.flatMap(h => [Math.max(d0, h.desde + 0.25), Math.min(d1, h.hasta - 0.25)])]
            .sort((a, b) => a - b);
          for (let i = 0; i < cortes.length - 1; i++) {
            const a = cortes[i], b = cortes[i + 1];
            if (b - a < 0.3) continue;
            const doble = alta.some(h => h.desde + 0.25 <= a + 0.01 && h.hasta - 0.25 >= b - 0.01);
            add(e, planta, clase, t, 'cristalera', a, b, z, doble ? alt.techoAlta - 0.25 : z + 2.5);
          }
          continue;
        }
        if (clase === 'hueco') {
          // Lo que ya sube la cristalera del salón no lleva otra ventana encima.
          const bajo = baja.find(b => claseDe(b) === 'salon' && tramos(b, c, muro).some(x => x.f === t.f) && c.fachadas[t.f]?.delante === 'fondo');
          if (bajo) continue;
        }
        const v = VENTANA[clase];
        if (!v) continue;
        const [tipo, ancho, alto, ante] = v;
        for (const [d0, d1] of repartir(t.desde, t.hasta, ancho)) add(e, planta, clase, t, tipo, d0, d1, z + ante, z + ante + alto);
      }
    }
  }
  return out;
}

/** La puerta de la casa (y su vidrio lateral), si hay recibidor. */
export const puertaDe = huecos => {
  const p = huecos.find(h => h.tipo === 'puerta');
  if (!p) return null;
  const l = huecos.find(h => h.tipo === 'lateral' && h.f === p.f);
  return { f: p.f, desde: p.desde, hasta: l ? l.hasta : p.hasta, puerta: p, lateral: l || null };
};

/**
 * Un muro con huecos, en piezas macizas rectangulares: [{x0, x1, z0, z1}]. El muro va
 * de x = 0 a `largo` y de z = 0 a `alto`; los huecos, {x0, x1, z0, z1}.
 */
export function muroConHuecos(largo, alto, huecos) {
  const hs = huecos.map(h => ({ x0: Math.max(0, h.x0), x1: Math.min(largo, h.x1), z0: Math.max(0, h.z0), z1: Math.min(alto, h.z1) }))
    .filter(h => h.x1 - h.x0 > 1e-6 && h.z1 - h.z0 > 1e-6);
  const xs = [...new Set([0, largo, ...hs.flatMap(h => [h.x0, h.x1])])].sort((a, b) => a - b);
  const piezas = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1];
    if (b - a < 1e-6) continue;
    const corta = hs.filter(h => h.x0 <= a + 1e-6 && h.x1 >= b - 1e-6).sort((p, q) => p.z0 - q.z0);
    let z = 0;
    const tiras = [];
    for (const h of corta) {
      if (h.z0 > z + 1e-6) tiras.push([z, h.z0]);
      z = Math.max(z, h.z1);
    }
    if (alto > z + 1e-6) tiras.push([z, alto]);
    // Se junta con la pieza de al lado si tiene las mismas tiras.
    for (const [z0, z1] of tiras) {
      const prev = piezas.find(p => Math.abs(p.x1 - a) < 1e-6 && Math.abs(p.z0 - z0) < 1e-6 && Math.abs(p.z1 - z1) < 1e-6);
      if (prev) prev.x1 = b;
      else piezas.push({ x0: a, x1: b, z0, z1 });
    }
  }
  return piezas.map(p => ({ x0: r2(p.x0), x1: r2(p.x1), z0: r2(p.z0), z1: r2(p.z1) }));
}

// ══════════════════ EL TEJADO ══════════════════

const IDX = { abajo: 0, derecha: 1, arriba: 2, izquierda: 3 };

/**
 * El tejado de dos faldones, con la cumbrera donde dice tejadoSolar(): el faldón de la
 * teja solar cubre la parte del fondo que digan los ajustes de Energía (por defecto, el
 * 60 %) con su inclinación, y el otro baja de la misma cumbrera, algo más empinado.
 * Devuelve los dos faldones (cuatro puntos [x, y, z] en el plano), los piñones (los
 * triángulos de fachada bajo la cumbrera) y las cifras que se enseñan.
 */
export function tejadoDe(s, c, t, alt = alturasDe(s)) {
  const so = s.energia?.solar || {};
  const incl = Math.min(60, Math.max(5, so.inclinacion ?? 30));
  const parte = Math.min(0.9, Math.max(0.1, so.faldon ?? 0.6));
  const alero = Math.max(0, so.alero ?? 0.6);
  const vuelo = 0.3;
  const larga = t.cumbrera === 'larga';
  const fpv = IDX[t.fachada.id];
  const { x0, y0, L, A } = c;
  const ancho = larga ? A : L;
  // La cara del muro bajo el faldón solar y hacia dónde sale.
  const cara = { 0: [y0, -1], 2: [y0 + A, 1], 1: [x0 + L, 1], 3: [x0, -1] }[fpv];
  const run1 = parte * ancho, run2 = ancho - run1;
  const subida = run1 * Math.tan(rad(incl));
  const incl2 = grad(Math.atan(subida / run2));
  const cumbrera = alt.cornisa + subida;
  const pos = cara[0] - cara[1] * run1;                    // la cumbrera, en la coordenada de través
  const otraCara = cara[0] - cara[1] * ancho;
  const zAlero1 = alt.cornisa - alero * Math.tan(rad(incl));
  const zAlero2 = alt.cornisa - alero * Math.tan(rad(incl2));
  const borde1 = cara[0] + cara[1] * alero, borde2 = otraCara - cara[1] * alero;
  // A lo largo de la cumbrera, con el vuelo de los piñones.
  const l0 = (larga ? x0 : y0) - vuelo, l1 = (larga ? x0 + L : y0 + A) + vuelo;
  const P = (traves, a, z) => (larga ? [a, traves, z] : [traves, a, z]);
  const solar = [P(borde1, l0, zAlero1), P(borde1, l1, zAlero1), P(pos, l1, cumbrera), P(pos, l0, cumbrera)];
  const otro = [P(pos, l0, cumbrera), P(pos, l1, cumbrera), P(borde2, l1, zAlero2), P(borde2, l0, zAlero2)];
  // Los piñones: en las fachadas a lo largo de la cumbrera (perpendiculares a ella).
  const pinones = (larga ? [1, 3] : [0, 2]).map(f => {
    const largoF = f % 2 === 0 ? L : A;
    // dónde cae la cumbrera, medido desde la esquina de salida de esa fachada
    const apice = f === 1 ? pos - y0 : f === 3 ? y0 + A - pos : f === 0 ? pos - x0 : x0 + L - pos;
    return { f, largo: r2(largoF), apice: r2(apice), z0: alt.cornisa, z1: r2(cumbrera) };
  });
  return {
    larga, fsolar: fpv, inclinacion: r2(incl), inclinacionOtra: r2(incl2), cornisa: alt.cornisa,
    cumbrera: r2(cumbrera), subida: r2(subida), alero, vuelo, pos: r2(pos),
    faldones: [{ solar: true, pts: solar.map(p => p.map(r2)) }, { solar: false, pts: otro.map(p => p.map(r2)) }],
    pinones,
  };
}

// ══════════════════ LA PARCELA: VALLA, CANCELAS, CAMINO, MONTACOCHES ══════════════════

/** Un punto de una fachada (a lo largo, en m) en coordenadas locales. */
export function enFachada(c, f, a) {
  const fa = c.fachadas[f];
  const v = resta(fa.b, fa.a);
  const L = Math.hypot(v[0], v[1]);
  return suma(fa.a, por(v, a / L));
}

/** Marco de la parcela: u a lo largo de la calle (desde su extremo izquierdo), v hacia dentro. */
export const aUV = (g, p) => { const q = resta(p, g.origen); return [punto(q, g.w), punto(q, g.d)]; };
export const deUV = (g, u, v) => suma(g.origen, suma(por(g.w, u), por(g.d, v)));

const MONTACOCHES = { ancho: 2.7, largo: 5.5 };
const CANCELA = { peatonal: 1.0, coches: 3.6, machon: 0.4 };

/**
 * Lo que va entre la calle y la casa, en el marco de la parcela (u, v): la cancela de
 * personas frente a la puerta, la de coches frente al montacoches (si el garaje está en el
 * sótano y lo llevas), el camino y el montacoches. Y si cabe: el montacoches necesita
 * 5,5 m de fondo delante de la casa.
 */
export function accesosDe(s, g, c, huecos) {
  const frente = g.frente;
  const fondoDelante = c.v0;
  const p = puertaDe(huecos);
  const uPuerta = p ? aUV(g, enFachada(c, p.f, (p.desde + p.hasta) / 2))[0] : c.u0 + c.ancho / 2;
  const sot = s.plano.plantas.find(x => x.id === 'sotano')?.estancias || [];
  const garaje = sot.find(e => claseDe(e) === 'garaje');
  const fCalle = c.fachadas.findIndex(f => f.delante === 'calle');
  let montacoches = null;
  if (garaje && s.calidades?.montacoches === 'si' && fCalle >= 0) {
    const t = tramos(garaje, c, normativaDe(s).muro ?? 0.3).find(x => x.f === fCalle);
    const us = t ? [t.desde, t.hasta].map(a => aUV(g, enFachada(c, fCalle, a))[0]) : [c.u0, c.u0 + c.ancho];
    const centro = Math.min(frente - MONTACOCHES.ancho / 2 - 0.3, Math.max(MONTACOCHES.ancho / 2 + 0.3, (us[0] + us[1]) / 2));
    const v1 = fondoDelante - 0.3, v0 = v1 - MONTACOCHES.largo;
    montacoches = { u0: r2(centro - MONTACOCHES.ancho / 2), u1: r2(centro + MONTACOCHES.ancho / 2), v0: r2(v0), v1: r2(v1),
      cabe: v0 >= 0.2, ancho: MONTACOCHES.ancho, largo: MONTACOCHES.largo };
  }
  const dentro = (u, a) => Math.min(frente - a / 2 - 0.3, Math.max(a / 2 + 0.3, u));
  const coches = montacoches ? dentro((montacoches.u0 + montacoches.u1) / 2, CANCELA.coches) : null;
  let peatonal = dentro(uPuerta, CANCELA.peatonal);
  if (coches !== null) {
    const minimo = (CANCELA.coches + CANCELA.peatonal) / 2 + CANCELA.machon;
    if (Math.abs(peatonal - coches) < minimo) {
      const lado = peatonal >= coches ? 1 : -1;
      peatonal = coches + lado * minimo;
      if (peatonal > frente - 0.8 || peatonal < 0.8) peatonal = coches - lado * minimo;
    }
  }
  const cancelas = [{ tipo: 'peatonal', u0: r2(peatonal - CANCELA.peatonal / 2), u1: r2(peatonal + CANCELA.peatonal / 2) }];
  if (coches !== null) cancelas.push({ tipo: 'coches', u0: r2(coches - CANCELA.coches / 2), u1: r2(coches + CANCELA.coches / 2) });
  // El camino: de la cancela a la puerta, recto si están enfrente; si no, en ele.
  const camino = [[r2(peatonal), 0], [r2(peatonal), r2(Math.max(0.6, fondoDelante - 1.6))], [r2(uPuerta), r2(Math.max(0.6, fondoDelante - 1.6))], [r2(uPuerta), r2(fondoDelante)]]
    .filter((q, i, a) => i === 0 || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.05);
  return { cancelas, camino, montacoches, uPuerta: r2(uPuerta), fondoDelante: r2(fondoDelante), frente: r2(frente) };
}

// ══════════════════ COTAS Y VISTAS ══════════════════

/**
 * Las distancias que importan: de la casa a cada lindero (la menor, desde la esquina más
 * cercana y en perpendicular, como mide la ordenanza), las medidas de la casa y sus alturas.
 */
export function cotasDe(s, g, c, tej) {
  const n = normativaDe(s);
  const minimo = { calle: n.retCalle, fondo: n.retFondo, izquierda: n.retLindero, derecha: n.retLindero };
  const lindes = g.lados.map(l => {
    let mejor = null;
    for (const e of c.esquinas) {
      const d = -punto(resta(e, l.a), l.fuera);
      if (!mejor || d < mejor.d) mejor = { e, d };
    }
    return { tipo: l.tipo, de: mejor.e.map(r2), a: suma(mejor.e, por(l.fuera, mejor.d)).map(r2), largo: r2(mejor.d),
      minimo: minimo[l.tipo], cumple: mejor.d >= minimo[l.tipo] - 0.01 };
  });
  return {
    lindes,
    casa: { ancho: c.ancho, hondo: c.hondo },
    alturas: { cornisa: tej ? tej.cornisa : alturasDe(s).cornisa, cumbrera: tej ? tej.cumbrera : null, maximo: n.altura },
  };
}

/**
 * Desde dónde mirar, en coordenadas locales ([x, y, z] del ojo y del punto al que mira):
 *   calle   — en la acera de enfrente, a la altura de los ojos, como en Street View;
 *   cancela — llegando, delante de la cancela;
 *   jardin  — al fondo del jardín, mirando al salón;
 *   arriba  — desde lo alto, como en una foto aérea;
 *   planta  — desde encima.
 */
export function vistasDe(g, c, acc, alt = ALTURA) {
  const centro = por(c.esquinas.reduce((t, e) => suma(t, e), [0, 0]), 1 / 4);
  const fuera = g.calle.fuera;
  const uC = (acc.cancelas[0].u0 + acc.cancelas[0].u1) / 2;
  const enCalle = deUV(g, uC, 0);
  const fondo = g.lados.find(l => l.tipo === 'fondo') || g.calle;
  const enFondo = deUV(g, c.u0 + c.ancho / 2, aUV(g, por(suma(fondo.a, fondo.b), 0.5))[1] - 1.6);
  const z = (p, h) => [r2(p[0]), r2(p[1]), r2(h)];
  const puerta = deUV(g, acc.uPuerta, acc.fondoDelante);
  return {
    calle: { ojo: z(suma(suma(enCalle, por(fuera, 9.5)), por(g.w, 5)), 1.65), mira: z(centro, 3.2), fov: 62 },
    cancela: { ojo: z(deUV(g, uC, 0.9), 1.65), mira: z(puerta, 2.1), fov: 70 },
    jardin: { ojo: z(enFondo, 1.65), mira: z(centro, 3.4), fov: 66 },
    arriba: { ojo: z(suma(suma(centro, por(fuera, 24)), por(g.w, -17)), 27), mira: z(centro, 2), fov: 45 },
    planta: { ojo: z(suma(centro, por(fuera, 0.5)), 62), mira: z(centro, 0), fov: 40 },
  };
}

/** Todo junto, o null si no hay parcela con la que colocar la casa. */
export function volumenDe(s, ep) {
  if (!ep) return null;
  const { g, c, t } = ep;
  const alt = alturasDe(s);
  const huecos = huecosDe(s, c, alt);
  const tej = tejadoDe(s, c, t, alt);
  const acc = accesosDe(s, g, c, huecos);
  return { g, c, t, alt, huecos, tejado: tej, accesos: acc, cotas: cotasDe(s, g, c, tej), vistas: vistasDe(g, c, acc, alt),
    sol: parcelaDe(s).sol };
}

// ══════════════════ LO QUE SE PUEDE CONSTRUIR AL LADO ══════════════════

/** Quita los vértices casi alineados y los lados muy cortos (el Catastro los trae a veces). */
export function simplificar(pts, grados = 6, minimo = 0.4) {
  let p = pts.slice();
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length];
      const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
      const lu = Math.hypot(...u), lv = Math.hypot(...v);
      if (lu < minimo) continue;
      const giro = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 180 / Math.PI;
      if (lv > 1e-9 && giro < grados) continue;
      out.push(b);
    }
    if (out.length < 3 || out.length === p.length) break;
    p = out;
  }
  return p;
}

/**
 * Dónde se podría construir en una parcela de al lado con la misma ordenanza: su
 * parcela metida los retranqueos (a la calle, la que da a la tuya; a los lados y al
 * fondo), en coordenadas locales, y hasta qué altura. `pts`: sus vértices en locales.
 * null si la parcela no tiene forma de parcela (no se sabe dónde está su calle).
 */
export function envolventeVecina(s, g, pts) {
  const n = normativaDe(s);
  const p = simplificar(pts);
  if (p.length < 3) return null;
  const cx = p.reduce((t, q) => t + q[0], 0) / p.length, cy = p.reduce((t, q) => t + q[1], 0) / p.length;
  // su calle: el lado más cerca de la línea de tu calle
  const l = g.calle, dir = [(l.b[0] - l.a[0]) / l.largo, (l.b[1] - l.a[1]) / l.largo];
  const enCalle = q => { const t = (q[0] - l.a[0]) * dir[0] + (q[1] - l.a[1]) * dir[1]; return [l.a[0] + dir[0] * t, l.a[1] + dir[1] * t]; };
  const centro = [cx, cy];
  const entrada = enCalle(centro);
  const lejos = Math.hypot(entrada[0] - cx, entrada[1] - cy);
  if (lejos > 60) return null;
  try {
    const g2 = geometria({ vertices: p, entrada, convergencia: 0 });
    const ed = edificable(g2, { calle: n.retCalle, lindero: n.retLindero, fondo: n.retFondo });
    if (ed.some(q => !q || !Number.isFinite(q[0]))) return null;
    const vuelta = ed.map(q => [r2(q[0] + cx), r2(q[1] + cy)]);
    return { pts: vuelta, alto: alturasDe(s).cornisa, area: r2(Math.abs(vuelta.reduce((t, q, i) => { const w = vuelta[(i + 1) % vuelta.length]; return t + q[0] * w[1] - w[0] * q[1]; }, 0) / 2)) };
  } catch {
    return null;
  }
}

/** Lo que se sabe de cada parcela de al lado (lo cuenta el dueño): {ref → {estado, nota, etiqueta}}. */
export const ESTADOS_VECINA = {
  parque: { titulo: 'parque', construir: false, texto: 'no se construirá' },
  propietaria: { titulo: 'de la propietaria', construir: true, texto: 'quizá dentro de 15 o 20 años' },
  vendida: { titulo: 'vendida', construir: true, texto: 'se hará una casa' },
  venta: { titulo: 'a la venta', construir: true, texto: 'se podrá construir' },
};
export const vecinosDe = s => Object.fromEntries((Array.isArray(s.parcela?.vecinos) ? s.parcela.vecinos : [])
  .filter(v => v && v.ref && ESTADOS_VECINA[v.estado]).map(v => [v.ref, v]));

