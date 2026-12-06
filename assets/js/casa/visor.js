// visor.js — lo que pinta el plano de un profesional, sin pantalla: las capas, los
// anchos de paso con su aviso, los tabiques con sus puertas, las ventanas y los
// muebles en el plano, y medir con imán. Coordenadas del plano (x a lo largo, y a lo
// ancho, medidas interiores). Lo pinta plano.js; se prueba en test/visor.test.mjs.

import { tabiquesDe } from './interior.js';
import { claseDe } from './volumen.js';

const r2 = v => Math.round(v * 100) / 100;
export const TABIQUE = 0.1;   // grueso de un tabique (m), el mismo que en el 3D
const TOL = 0.16;             // dos bordes a menos de esto se tocan (como en interior.js)

// ── las capas ──
// `parcela`: necesita saber dónde va la casa (las ventanas salen de sus fachadas).
export const CAPAS = [
  { id: 'nombres', nombre: 'Nombres y m²', defecto: true },
  { id: 'cotas', nombre: 'Cotas', defecto: true },
  { id: 'paso', nombre: 'Anchos de paso', defecto: true },
  { id: 'tabiques', nombre: 'Muros, tabiques y puertas', defecto: true },
  { id: 'ventanas', nombre: 'Ventanas', defecto: true, parcela: true },
  { id: 'muebles', nombre: 'Muebles', defecto: false, parcela: true },
  { id: 'otra', nombre: 'La otra planta', defecto: true },
  { id: 'rejilla', nombre: 'Rejilla de 1 m', defecto: true },
  { id: 'orientacion', nombre: 'Norte y fachadas', defecto: true },
];

/** Las capas encendidas: las de siempre, con lo que se cambió en este móvil. */
export function capasDe(guardadas) {
  const g = guardadas && typeof guardadas === 'object' ? guardadas : {};
  return Object.fromEntries(CAPAS.map(c => [c.id, typeof g[c.id] === 'boolean' ? g[c.id] : c.defecto]));
}

// ── anchos de paso ──
// En la Comunidad de Madrid no hay norma propia de habitabilidad para vivienda nueva:
// se toma la referencia de Madrid capital (pasillos de 0,90 m como poco) y la del
// Código Técnico para un itinerario accesible (1,20 m de paso y puertas de 0,80 m).
export const PASO = { minimo: 0.9, accesible: 1.2, puerta: 0.8 };

export function estadoPaso(libre) {
  if (libre < PASO.minimo - 0.005) return 'estrecho';
  if (libre < PASO.accesible - 0.005) return 'justo';
  return 'accesible';
}

export const TEXTO_PASO = {
  estrecho: 'por debajo de 0,90 m: no se cruzan dos personas y cuesta pasar un mueble',
  justo: 'cumple los 0,90 m; para una silla de ruedas o una mudanza cómoda, 1,20 m',
  accesible: 'cómodo: pasa una silla de ruedas y se cruzan dos personas',
};

/** ¿Hay algo a lo largo de este lado de la estancia que no esté abierto a ella? */
function ladoConTabique(e, es, eje, lado, tab) {
  const y = lado === 0 ? (eje === 'x' ? e.y : e.x) : (eje === 'x' ? e.y + e.h : e.x + e.w);
  return tab.some(t => {
    if (!t.entre.includes(e.id) || t.tipo === 'abierto') return false;
    const fijo = eje === 'x' ? 1 : 0; // la coordenada que no cambia a lo largo del tabique
    return Math.abs(t.a[fijo] - y) < TOL && Math.abs(t.b[fijo] - y) < TOL;
  });
}

/**
 * Lo que queda libre en cada pasillo y recibidor, de tabique a tabique: [{id, nombre,
 * libre, eje, estado, a, b}], con a–b la cota que lo mide, en medio del pasillo.
 */
export function anchosDePaso(estancias, tabiques = tabiquesDe(estancias).tabiques) {
  const out = [];
  for (const e of estancias) {
    const k = claseDe(e);
    if (k !== 'pasillo' && k !== 'recibidor') continue;
    const eje = e.w >= e.h ? 'x' : 'y';   // a lo largo del pasillo
    const ancho = eje === 'x' ? e.h : e.w;
    const t0 = ladoConTabique(e, estancias, eje, 0, tabiques), t1 = ladoConTabique(e, estancias, eje, 1, tabiques);
    const q0 = t0 ? TABIQUE / 2 : 0, q1 = t1 ? TABIQUE / 2 : 0;
    const libre = r2(ancho - q0 - q1);
    // la cota, a un tercio del pasillo: en medio va su nombre
    const m = eje === 'x' ? e.x + e.w * 0.3 : e.y + e.h * 0.3;
    const a = eje === 'x' ? [r2(m), r2(e.y + q0)] : [r2(e.x + q0), r2(m)];
    const b = eje === 'x' ? [r2(m), r2(e.y + e.h - q1)] : [r2(e.x + e.w - q1), r2(m)];
    out.push({ id: e.id, nombre: e.nombre, libre, eje, estado: estadoPaso(libre), a, b });
  }
  return out;
}

// ── tabiques y puertas ──
const DE_PASO = new Set(['pasillo', 'recibidor', 'escalera']);

/**
 * Los tabiques de una planta, listos para pintar: [{tipo, tramos: [[p, q]…], puerta?}],
 * con los trozos de pared (sin el hueco) y, si lo hay, el hueco: {p0, p1, ancho, tipo,
 * hacia} — hacia: el lado al que abre la hoja (a la estancia que no es de paso; entre
 * dos que no lo son, a la más pequeña, que suele ser el baño o el vestidor).
 */
export function tabiquesEnPlano(estancias, tabiques = tabiquesDe(estancias).tabiques) {
  const por = id => estancias.find(e => e.id === id);
  return tabiques.map(t => {
    const L = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]) || 1;
    const v = [(t.b[0] - t.a[0]) / L, (t.b[1] - t.a[1]) / L];
    const en = d => [r2(t.a[0] + v[0] * d), r2(t.a[1] + v[1] * d)];
    if (!t.hueco) return { tipo: t.tipo, entre: t.entre, tramos: [[t.a, t.b]] };
    const [d0, d1] = t.hueco;
    const tramos = [];
    if (d0 > 0.02) tramos.push([t.a, en(d0)]);
    if (L - d1 > 0.02) tramos.push([en(d1), t.b]);
    // hacia dónde abre: la normal del tabique que apunta a la estancia elegida
    const [ea, eb] = t.entre.map(por);
    const ka = claseDe(ea), kb = claseDe(eb);
    let dentro = eb;
    if (DE_PASO.has(kb) && !DE_PASO.has(ka)) dentro = ea;
    else if (!DE_PASO.has(ka) && !DE_PASO.has(kb)) dentro = ea.w * ea.h < eb.w * eb.h ? ea : eb;
    const n = [-v[1], v[0]];
    const centro = [dentro.x + dentro.w / 2, dentro.y + dentro.h / 2];
    const lado = (centro[0] - t.a[0]) * n[0] + (centro[1] - t.a[1]) * n[1] >= 0 ? 1 : -1;
    return {
      tipo: t.tipo, entre: t.entre, tramos,
      puerta: { p0: en(d0), p1: en(d1), ancho: r2(d1 - d0), tipo: t.tipo, hacia: [n[0] * lado, n[1] * lado], a: dentro.id },
    };
  });
}

/** El contorno de una planta: la caja de sus estancias más el muro de fachada. */
export function contornoDe(estancias, muro = 0.3) {
  const es = estancias.filter(e => e.w > 0 && e.h > 0);
  if (!es.length) return null;
  const x0 = Math.min(...es.map(e => e.x)), y0 = Math.min(...es.map(e => e.y));
  const x1 = Math.max(...es.map(e => e.x + e.w)), y1 = Math.max(...es.map(e => e.y + e.h));
  return { x0: r2(x0 - muro), y0: r2(y0 - muro), x1: r2(x1 + muro), y1: r2(y1 + muro), muro,
    largo: r2(x1 - x0 + 2 * muro), fondo: r2(y1 - y0 + 2 * muro) };
}

// ── ventanas ──
/**
 * Las ventanas y la puerta de una planta, en el plano: [{a, b, tipo, f, fuera}], por el
 * eje del muro de fachada; fuera: hacia dónde queda la calle o el jardín.
 * huecos: los de huecosDe(); c: dónde va la casa (enParcela(s).c).
 */
export function huecosEnPlano(huecos, c, planta, muro = 0.3) {
  if (!c || !Array.isArray(huecos)) return [];
  const { x0, y0, L, A } = c;
  const m = muro / 2;
  const sobre = (f, d) => [
    [x0 + d, y0 + m], [x0 + L - m, y0 + d], [x0 + L - d, y0 + A - m], [x0 + m, y0 + A - d],
  ][f].map(r2);
  const fuera = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  return huecos.filter(h => h.planta === planta && h.f >= 0 && h.f <= 3)
    .map(h => ({ a: sobre(h.f, h.desde), b: sobre(h.f, h.hasta), tipo: h.tipo, f: h.f, fuera: fuera[h.f], ancho: r2(h.hasta - h.desde) }));
}

// ── muebles ──
/** Las cuatro esquinas de un mueble de mueblesDe(), en el plano. */
export function esquinasMueble(m) {
  const t = [Math.cos(m.giro), Math.sin(m.giro)], n = [-t[1], t[0]];
  const w = m.w / 2, d = m.d / 2;
  return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [r2(m.x + t[0] * u + n[0] * v), r2(m.y + t[1] * u + n[1] * v)]);
}

// ── medir ──
/** Lo que atrae al dedo al medir: las esquinas y los bordes de las estancias (y del contorno). */
export function imanes(estancias, contorno = null) {
  const puntos = [], bordes = [];
  const caja = (x0, y0, x1, y1) => {
    const p = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    puntos.push(...p);
    for (let i = 0; i < 4; i++) bordes.push([p[i], p[(i + 1) % 4]]);
  };
  for (const e of estancias) caja(e.x, e.y, e.x + e.w, e.y + e.h);
  if (contorno) caja(contorno.x0, contorno.y0, contorno.x1, contorno.y1);
  return { puntos, bordes };
}

/**
 * El punto al que va el dedo: a una esquina si está a menos de `radio`; si no, al borde
 * más cercano; si no, a la rejilla de 5 cm. Devuelve {p, a: 'esquina' | 'borde' | 'libre'}.
 */
export function ajustar(p, im, radio = 0.25) {
  let mejor = null;
  for (const q of im.puntos) {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d <= radio && (!mejor || d < mejor.d)) mejor = { p: [r2(q[0]), r2(q[1])], d, a: 'esquina' };
  }
  if (mejor) return { p: mejor.p, a: mejor.a };
  for (const [a, b] of im.bordes) {
    const v = [b[0] - a[0], b[1] - a[1]];
    const L2 = v[0] * v[0] + v[1] * v[1];
    if (!L2) continue;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / L2));
    const q = [a[0] + v[0] * t, a[1] + v[1] * t];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d <= radio && (!mejor || d < mejor.d)) mejor = { p: [r2(q[0]), r2(q[1])], d, a: 'borde' };
  }
  if (mejor) return { p: mejor.p, a: mejor.a };
  const g = v => r2(Math.round(v / 0.05) * 0.05);
  return { p: [g(p[0]), g(p[1])], a: 'libre' };
}

/**
 * Medir recto: si la línea va casi en horizontal o en vertical (a menos de `grados`),
 * se endereza. Un dedo nunca va recto, y una cota torcida mide lo que no querías.
 */
export function alinear(a, b, grados = 6) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (Math.hypot(dx, dy) < 0.05) return b;
  const ang = Math.abs(Math.atan2(dy, dx)) * 180 / Math.PI;
  if (ang < grados || ang > 180 - grados) return [b[0], a[1]];
  if (Math.abs(ang - 90) < grados) return [a[0], b[1]];
  return b;
}

/** Lo que mide una cota: largo y, si va en diagonal, lo que avanza en cada eje. */
export function medida(a, b) {
  const dx = r2(Math.abs(b[0] - a[0])), dy = r2(Math.abs(b[1] - a[1]));
  return { largo: r2(Math.hypot(b[0] - a[0], b[1] - a[1])), dx, dy, diagonal: dx > 0.02 && dy > 0.02 };
}
