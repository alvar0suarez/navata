// interior.js — la casa por dentro, sin pantalla: los tabiques con sus puertas, la
// escalera, los muebles de cada estancia y desde dónde asomarse a cada ventana.
//
// El plano no dibuja tabiques ni puertas ni muebles: se deciden aquí con reglas de
// sentido común, como en un primer tanteo de arquitecto, para poder recorrer la casa:
//   · las piezas de una misma estancia (una L, piezas.js), sin tabique entre ellas;
//   · salón, comedor, cocina y rincones de estar, abiertos entre sí (sin tabique);
//   · pasillo, recibidor y escalera, abiertos entre sí;
//   · la escalera no abre puertas a un cuarto (darían a mitad de un tramo), y la volada
//     queda abierta al salón: sus peldaños salen de la pared de enfrente;
//   · de lo de paso a una estancia, una puerta (o un paso ancho si es de estar);
//   · el dormitorio principal, con puerta a su vestidor y a su baño;
//   · junto al hueco de la doble altura, barandilla si es de paso o de estar (un dormitorio, con su pared);
//   · y si alguna estancia queda sin poder entrar, se le abre una puerta.
// Coordenadas del plano (x a lo largo, y a lo ancho, medidas interiores). Lo pinta
// vista3d.js; se prueba en test/interior.test.mjs.

import { claseDe, huecosDe, alturasDe } from './volumen.js';
import { mismaEstancia, estanciaDe } from './piezas.js';

const r2 = v => Math.round(v * 100) / 100;
const TOL = 0.16;
const ABIERTAS = new Set(['salon', 'comedor', 'cocina', 'lectura', 'estancia']);
const DE_PASO = new Set(['pasillo', 'recibidor', 'escalera']);
const CERRADAS = new Set(['dormitorio', 'principal', 'bano', 'vestidor', 'servicio', 'despacho']);
const volada = e => /volada|abierta/i.test(e.nombre || '');
const PUERTA = 0.82, PASO = 1.2;

/** El trozo de pared que comparten dos estancias, o null: {a, b} (puntos del plano). */
export function paredComun(a, b, min = 0.3) {
  const sy = [Math.max(a.y, b.y), Math.min(a.y + a.h, b.y + b.h)];
  const sx = [Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w)];
  for (const [p, q] of [[a.x + a.w, b.x], [b.x + b.w, a.x]]) {
    if (Math.abs(p - q) < TOL && sy[1] - sy[0] >= min) { const x = r2((p + q) / 2); return { a: [x, r2(sy[0])], b: [x, r2(sy[1])] }; }
  }
  for (const [p, q] of [[a.y + a.h, b.y], [b.y + b.h, a.y]]) {
    if (Math.abs(p - q) < TOL && sx[1] - sx[0] >= min) { const y = r2((p + q) / 2); return { a: [r2(sx[0]), y], b: [r2(sx[1]), y] }; }
  }
  return null;
}

/** Qué hay entre dos estancias: 'abierto', 'paso' (hueco ancho), 'puerta', 'barandilla' o 'muro'. */
export function entreDos(a, b) {
  if (mismaEstancia(a, b)) return 'abierto';
  const ka = claseDe(a), kb = claseDe(b);
  // junto a la doble altura: barandilla si es de paso o de estar; un dormitorio o un baño, con su pared
  if (ka === 'hueco' || kb === 'hueco') {
    const otra = ka === 'hueco' ? kb : ka;
    return DE_PASO.has(otra) || ABIERTAS.has(otra) ? 'barandilla' : 'muro';
  }
  if (ka === 'escalera' || kb === 'escalera') {
    const [esc, otra] = ka === 'escalera' ? [a, kb] : [b, ka];
    if (CERRADAS.has(otra)) return 'muro';
    if (ABIERTAS.has(otra) && volada(esc)) return 'abierto';
  }
  if (ABIERTAS.has(ka) && ABIERTAS.has(kb)) return 'abierto';
  if (DE_PASO.has(ka) && DE_PASO.has(kb)) return 'abierto';
  if ((DE_PASO.has(ka) && ABIERTAS.has(kb)) || (DE_PASO.has(kb) && ABIERTAS.has(ka))) return 'paso';
  if (DE_PASO.has(ka) || DE_PASO.has(kb)) return 'puerta';
  if (ka === 'garaje' || kb === 'garaje') return 'puerta';
  const suite = (x, y) => x === 'principal' && (y === 'vestidor' || y === 'bano');
  if (suite(ka, kb) || suite(kb, ka)) return 'puerta';
  if ((ka === 'vestidor' && kb === 'bano') || (kb === 'vestidor' && ka === 'bano')) return 'puerta';
  return 'muro';
}

/**
 * Los tabiques de una planta: [{tipo, a, b, entre: [id, id], hueco?: [desde, hasta]}],
 * con `hueco` (a lo largo, desde `a`) donde va la puerta o el paso. Y qué estancias
 * quedan a mano desde la entrada (el recibidor o la escalera).
 */
export function tabiquesDe(estancias) {
  const es = estancias.filter(e => e.w > 0.2 && e.h > 0.2);
  const t = [];
  for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
    const p = paredComun(es[i], es[j]);
    if (p) t.push({ tipo: entreDos(es[i], es[j]), ...p, entre: [es[i].id, es[j].id] });
  }
  const largo = x => Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]);
  // Que se pueda entrar en todas: se abre puerta en el tabique más largo con una ya alcanzada
  // (a la escalera, solo si no hay otro).
  const inicio = es.find(e => claseDe(e) === 'recibidor') || es.find(e => claseDe(e) === 'escalera') || es[0];
  const pasa = x => x.tipo !== 'muro' && x.tipo !== 'barandilla';
  const alcanzadas = () => {
    const vistas = new Set(inicio ? [inicio.id] : []);
    let mas = true;
    while (mas) {
      mas = false;
      for (const x of t) if (pasa(x)) {
        const [p, q] = x.entre;
        if (vistas.has(p) !== vistas.has(q)) { vistas.add(p); vistas.add(q); mas = true; }
      }
    }
    return vistas;
  };
  let vistas = alcanzadas();
  for (let n = 0; n < es.length; n++) {
    const fuera = es.filter(e => !vistas.has(e.id) && claseDe(e) !== 'hueco');
    if (!fuera.length) break;
    const candidatos = t.filter(x => x.tipo === 'muro' && largo(x) >= PUERTA + 0.2 && (vistas.has(x.entre[0]) !== vistas.has(x.entre[1])));
    if (!candidatos.length) break;
    const porId = new Map(es.map(e => [e.id, e]));
    const deEscalera = x => (x.entre.some(id => claseDe(porId.get(id)) === 'escalera') ? 1 : 0);
    candidatos.sort((p, q) => deEscalera(p) - deEscalera(q) || largo(q) - largo(p))[0].tipo = 'puerta';
    vistas = alcanzadas();
  }
  for (const x of t) {
    if (x.tipo !== 'puerta' && x.tipo !== 'paso') continue;
    const L = largo(x);
    const w = Math.min(x.tipo === 'paso' ? PASO : PUERTA, L - 0.2);
    // la puerta, en medio; si el tabique es largo, cerca de un extremo (deja pared para muebles)
    const d0 = L > 3 ? 0.3 : (L - w) / 2;
    x.hueco = [r2(d0), r2(d0 + w)];
  }
  return { tabiques: t, accesibles: vistas, inicio: inicio?.id ?? null };
}

// ══════════════════ LA ESCALERA ══════════════════

/**
 * Los peldaños de una escalera que sube `alto` m dentro de su estancia: en U si cabe (dos
 * tramos de ida y vuelta con meseta al fondo), si no, recta. Empieza por el lado de x (o y)
 * menor; `alReves`, por el otro. [{x, y, w, d, z1}] (plano).
 */
export function peldanosDe(e, z0, alto, alReves = false) {
  const n = Math.max(2, Math.round(alto / 0.175));
  const tabica = alto / n;
  const largoX = e.w >= e.h;
  const L = largoX ? e.w : e.h, D = largoX ? e.h : e.w;
  const P = (u, v) => { const w = alReves ? L - u : u; return largoX ? [e.x + w, e.y + v] : [e.x + v, e.y + w]; };
  const out = [];
  const caja = (u0, u1, v0, v1, k) => {
    const [x0, y0] = P(Math.min(u0, u1), Math.min(v0, v1)), [x1, y1] = P(Math.max(u0, u1), Math.max(v0, v1));
    out.push({ x: r2((x0 + x1) / 2), y: r2((y0 + y1) / 2), w: r2(Math.abs(x1 - x0)), d: r2(Math.abs(y1 - y0)), z1: r2(z0 + k * tabica) });
  };
  if (D >= 2 && L >= 2.4) {
    const ancho = (D - 0.1) / 2;
    const n1 = Math.ceil((n - 1) / 2), n2 = n - 1 - n1;
    const meseta = ancho;
    const huella = Math.min(0.3, (L - meseta) / Math.max(1, n1));
    for (let k = 0; k < n1; k++) caja(k * huella, (k + 1) * huella, 0, ancho, k + 1);
    caja(L - meseta, L, 0, D, n1 + 1);
    for (let k = 0; k < n2; k++) caja(L - meseta - k * huella, L - meseta - (k + 1) * huella, D - ancho, D, n1 + 2 + k);
  } else {
    const huella = Math.min(0.3, L / (n - 1));
    for (let k = 0; k < n - 1; k++) caja(k * huella, (k + 1) * huella, 0, Math.min(D, 1.1), k + 1);
  }
  return out;
}

// ══════════════════ LOS MUEBLES ══════════════════

/**
 * Los cuatro lados de una estancia, cada uno con su marco: `o` (esquina de salida),
 * `t` (a lo largo), `n` (hacia dentro), `L` (largo) y `D` (fondo de la estancia).
 * f: la fachada que le corresponde si da afuera (0 y = 0, 1 x máx., 2 y máx., 3 x = 0).
 */
function lados(e) {
  return [
    { id: 'S', f: 0, o: [e.x, e.y], t: [1, 0], n: [0, 1], L: e.w, D: e.h },
    { id: 'E', f: 1, o: [e.x + e.w, e.y], t: [0, 1], n: [-1, 0], L: e.h, D: e.w },
    { id: 'N', f: 2, o: [e.x + e.w, e.y + e.h], t: [-1, 0], n: [0, -1], L: e.w, D: e.h },
    { id: 'W', f: 3, o: [e.x, e.y + e.h], t: [0, -1], n: [1, 0], L: e.h, D: e.w },
  ];
}
const enLado = (l, u, v) => [l.o[0] + l.t[0] * u + l.n[0] * v, l.o[1] + l.t[1] * u + l.n[1] * v];

/**
 * Lo ocupado de cada lado (ventanas y puertas), a lo largo: {S: [{a, b, antepecho, ventana}], …}.
 * `suelo`: la altura del suelo de la planta, para saber qué ventanas son bajas.
 */
function ocupados(e, c, huecos, tabiques, suelo = 0) {
  const out = { S: [], E: [], N: [], W: [] };
  // ventanas: de las coordenadas de fachada a las del lado
  for (const h of huecos.filter(x => x.estancia === e.id)) {
    const desp = { 0: c.x0 - e.x, 1: c.y0 - e.y, 2: -(c.x0 + c.L - e.x - e.w), 3: -(c.y0 + c.A - e.y - e.h) }[h.f];
    out[['S', 'E', 'N', 'W'][h.f]].push({ a: h.desde + desp, b: h.hasta + desp, antepecho: Math.max(0, h.z0 - suelo), ventana: h.tipo !== 'puerta' });
  }
  // puertas y pasos de los tabiques que caen en un lado de la estancia
  for (const x of tabiques) {
    if (!x.entre.includes(e.id) || x.tipo === 'muro' || x.tipo === 'barandilla') continue;
    for (const l of lados(e)) {
      const dentro = p => Math.abs((p[0] - l.o[0]) * l.n[0] + (p[1] - l.o[1]) * l.n[1]) < TOL;
      if (!dentro(x.a) || !dentro(x.b)) continue;
      const ua = (x.a[0] - l.o[0]) * l.t[0] + (x.a[1] - l.o[1]) * l.t[1], ub = (x.b[0] - l.o[0]) * l.t[0] + (x.b[1] - l.o[1]) * l.t[1];
      if (x.tipo === 'abierto') out[l.id].push({ a: Math.min(ua, ub), b: Math.max(ua, ub), antepecho: 0, ventana: false });
      else {
        const s = ua <= ub ? 1 : -1, h = x.hueco;
        const p0 = ua + s * h[0], p1 = ua + s * h[1];
        out[l.id].push({ a: Math.min(p0, p1) - 0.1, b: Math.max(p0, p1) + 0.1, antepecho: 0, ventana: false });
      }
    }
  }
  return out;
}

/** Lo libre de un lado, hasta la altura `alto` (las ventanas altas no estorban a lo bajo). */
function libre(l, ocu, alto = 0.95) {
  const tapa = ocu[l.id].filter(o => o.antepecho < alto + 0.3).sort((p, q) => p.a - q.a);
  const tramos = [];
  let u = 0.05;
  for (const { a, b } of tapa) { if (a - u > 0.3) tramos.push([u, a]); u = Math.max(u, b); }
  if (l.L - 0.05 - u > 0.3) tramos.push([u, l.L - 0.05]);
  return tramos;
}

/**
 * Los muebles de una planta: [{tipo, x, y, w, d, h, z, giro, mat}] (centro en el plano,
 * w a lo largo del lado en que se apoya, d hacia dentro, giro en radianes). Un primer
 * tanteo con medidas reales (cama de 150 × 200, sofá de 240, mesa para seis…).
 */
export function mueblesDe(s, c, planta, { huecos = huecosDe(s, c), tabiques = null } = {}) {
  const alt = alturasDe(s);
  const suelo = { sotano: alt.sotano, baja: alt.suelo, alta: alt.sueloAlta }[planta] ?? 0;
  const est = s.plano.plantas.find(p => p.id === planta)?.estancias || [];
  const tab = tabiques || tabiquesDe(est).tabiques;
  const out = [];
  for (const e of est) {
    if (e.de) continue; // los muebles, en la pieza principal de cada estancia
    const k = claseDe(e);
    const ls = lados(e);
    const ocu = ocupados(e, c, huecos, tab, suelo);
    const poner = (l, u, v, w, d, h, tipo, mat, z0 = 0) => {
      const p = enLado(l, u, v);
      out.push({ tipo, estancia: e.id, x: r2(p[0]), y: r2(p[1]), w: r2(w), d: r2(d), h: r2(h), z: r2(suelo + z0), giro: Math.atan2(l.t[1], l.t[0]), mat });
    };
    // el mejor lado para apoyar algo de ancho w: el que tiene un trozo libre más largo
    const mejor = (w, excluir = []) => {
      let m = null;
      for (const l of ls) {
        if (excluir.includes(l.id)) continue;
        for (const [a, b] of libre(l, ocu)) if (b - a >= w && (!m || b - a > m.b - m.a)) m = { l, a, b };
      }
      return m;
    };
    const ventana = () => {
      let m = null;
      for (const l of ls) for (const o of ocu[l.id]) if (o.ventana && (!m || o.b - o.a > m.b - m.a)) m = { l, a: o.a, b: o.b };
      return m;
    };
    const corto = Math.min(e.w, e.h), area = e.w * e.h;
    if (k === 'dormitorio' || k === 'principal') {
      const ancho = k === 'principal' ? 1.8 : corto >= 2.8 ? 1.5 : 0.9;
      const largoCama = ancho > 1 ? 2.05 : 1.95;
      const m = mejor(ancho + (ancho > 1 ? 0.9 : 0.5)) || mejor(ancho);
      if (m) {
        const u = (m.a + m.b) / 2;
        poner(m.l, u, largoCama / 2, ancho, largoCama, 0.45, 'cama', 'textil');
        poner(m.l, u, 0.05, ancho + 0.1, 0.1, 1.05, 'cabecero', 'madera');
        if (ancho > 1 && m.b - m.a >= ancho + 0.9) for (const sgn of [-1, 1]) poner(m.l, u + sgn * (ancho / 2 + 0.25), 0.22, 0.45, 0.4, 0.5, 'mesilla', 'madera');
        const arm = mejor(1.2, [m.l.id]);
        if (arm && area >= 8.5) poner(arm.l, (arm.a + arm.b) / 2, 0.3, Math.min(2.4, arm.b - arm.a), 0.6, 2.2, 'armario', 'blanco');
      }
    } else if (k === 'salon') {
      const m = mejor(2.5);
      if (m) {
        const u = (m.a + m.b) / 2;
        poner(m.l, u, 0.47, 2.4, 0.95, 0.42, 'sofa', 'textil');
        poner(m.l, u, 0.12, 2.4, 0.24, 0.85, 'respaldo', 'textil');
        poner(m.l, u, 1.55, 1.1, 0.6, 0.4, 'mesa baja', 'madera');
        poner(m.l, u, 1.5, 2.6, 1.8, 0.01, 'alfombra', 'alfombra');
        if (m.l.D > 3.6) poner(m.l, u, m.l.D - 0.25, 1.8, 0.4, 0.5, 'mueble tv', 'madera');
      } else {
        // sin pared libre (todo ventanas o abierto): el sofá en medio, mirando a la ventana grande
        const v = ventana();
        if (v) {
          const u = (v.a + v.b) / 2, dist = Math.min(v.l.D - 0.7, 3.0);
          poner(v.l, u, dist, 2.4, 0.95, 0.42, 'sofa', 'textil');
          poner(v.l, u, dist + 0.36, 2.4, 0.24, 0.85, 'respaldo', 'textil');
          poner(v.l, u, dist - 1.15, 1.1, 0.6, 0.4, 'mesa baja', 'madera');
          poner(v.l, u, dist - 0.85, 2.6, 1.8, 0.01, 'alfombra', 'alfombra');
        }
      }
    } else if (k === 'comedor' || (k === 'cocina' && /comedor/i.test(e.nombre))) {
      const largoX = e.w >= e.h;
      const l = ls[largoX ? 0 : 3];
      const mw = Math.min(2.0, (largoX ? e.w : e.h) - 1.4), md = 0.95;
      if (mw >= 1.2 && corto >= 2.4) {
        const u = l.L / 2, v = l.D / 2;
        poner(l, u, v, mw, md, 0.75, 'mesa', 'madera');
        const sillas = Math.max(2, Math.floor(mw / 0.6));
        for (let i = 0; i < sillas; i++) for (const sgn of [-1, 1]) poner(l, u - mw / 2 + (i + 0.5) * mw / sillas, v + sgn * (md / 2 + 0.25), 0.45, 0.45, 0.47, 'silla', 'textil');
      }
    }
    if (k === 'cocina') {
      const v = ventana();
      const lb = v ? v.l : (mejor(2) || {}).l;
      if (lb) {
        poner(lb, lb.L / 2, 0.31, Math.max(0.6, lb.L - 0.2), 0.62, 0.9, 'encimera', 'blanco');
        const otro = mejor(1.2, [lb.id]);
        if (otro) {
          poner(otro.l, (otro.a + otro.b) / 2, 0.31, otro.b - otro.a, 0.62, 0.9, 'encimera', 'blanco');
          poner(otro.l, otro.b - 0.35, 0.33, 0.65, 0.66, 2.1, 'nevera', 'blanco');
        }
        if (lb.D >= 3.5) poner(lb, lb.L / 2, lb.D / 2 + 0.2, Math.min(1.8, lb.L - 1.6), 0.9, 0.9, 'isla', 'madera');
      }
    } else if (k === 'despacho') {
      const v = ventana();
      const l = v ? v.l : (mejor(1.5) || {}).l;
      if (l) {
        const n = l.L >= 3 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const u = l.L * (i + 0.5) / n;
          poner(l, u, 0.37, Math.min(1.4, l.L / n - 0.2), 0.72, 0.75, 'escritorio', 'madera');
          poner(l, u, 1.05, 0.55, 0.55, 0.9, 'silla', 'textil');
        }
        const b = mejor(1.2, [l.id]);
        if (b) poner(b.l, (b.a + b.b) / 2, 0.18, Math.min(2.4, b.b - b.a), 0.35, 2.0, 'estantería', 'madera');
      }
    } else if (k === 'lectura' || k === 'estancia') {
      const b = mejor(1.2);
      if (b) poner(b.l, (b.a + b.b) / 2, 0.18, Math.min(2.2, b.b - b.a), 0.35, 2.0, 'estantería', 'madera');
      const v = ventana();
      if (v) poner(v.l, (v.a + v.b) / 2, 0.75, 0.85, 0.85, 0.8, 'butaca', 'textil');
    } else if (k === 'bano') {
      const m = mejor(1.6);
      if (m) {
        poner(m.l, m.a + 0.35, 0.33, 0.4, 0.65, 0.42, 'inodoro', 'blanco');
        poner(m.l, Math.min(m.b - 0.5, m.a + 1.3), 0.25, 0.9, 0.5, 0.85, 'lavabo', 'blanco');
      }
      const otra = mejor(0.9, m ? [m.l.id] : []);
      if (otra) poner(otra.l, otra.b - 0.75, 0.47, 1.4, 0.9, 0.06, 'ducha', 'blanco');
    } else if (k === 'vestidor') {
      for (const m of [mejor(1), mejor(1, [mejor(1)?.l.id])].filter(Boolean))
        poner(m.l, (m.a + m.b) / 2, 0.3, m.b - m.a, 0.58, 2.2, 'armario', 'madera');
    } else if (k === 'garaje') {
      const largoX = e.w >= e.h;
      const l = ls[largoX ? 3 : 0];
      const plazas = Math.max(1, Math.min(3, Math.floor((largoX ? e.h : e.w) / 2.6)));
      for (let i = 0; i < plazas; i++) {
        const u = l.L * (i + 0.5) / plazas;
        poner(l, u, Math.min(l.D - 2.4, 2.6), 1.85, 4.6, 1.45, 'coche', 'coche');
      }
    } else if (k === 'servicio') {
      const m = mejor(1);
      if (m) poner(m.l, (m.a + m.b) / 2, 0.3, Math.min(2.4, m.b - m.a), 0.6, /servidor|instalac/i.test(e.nombre) ? 2.0 : 1.9,
        /servidor/i.test(e.nombre) ? 'rack' : /lavander/i.test(e.nombre) ? 'lavadora' : /cultivo|huerto/i.test(e.nombre) ? 'cultivo' : 'estantería',
        /cultivo|huerto/i.test(e.nombre) ? 'verde' : /servidor|instalac/i.test(e.nombre) ? 'oscuro' : 'blanco');
    } else if (k === 'recibidor') {
      const m = mejor(1);
      if (m) poner(m.l, (m.a + m.b) / 2, 0.2, Math.min(1.2, m.b - m.a), 0.35, 0.85, 'mueble', 'madera');
    }
  }
  return out;
}

// ══════════════════ DÓNDE PONERSE ══════════════════

/**
 * Desde dónde mirar en cada estancia: delante de su ventana más grande, a un paso, a la
 * altura de los ojos y mirando afuera. Sin ventana, desde el centro. [{id, nombre, planta,
 * x, y, z, mira: [dx, dy], ventana: bool}] (plano; z desde el terreno).
 */
export function miradoresDe(s, c, huecos = huecosDe(s, c), alt = alturasDe(s)) {
  const out = [];
  const suelo = { sotano: alt.sotano, baja: alt.suelo, alta: alt.sueloAlta };
  for (const p of s.plano.plantas) {
    const { tabiques } = tabiquesDe(p.estancias);
    const desde = out.length;
    for (const e of p.estancias) {
      if (claseDe(e) === 'hueco') continue;
      const z = suelo[p.id] + 1.6;
      const valor = h => (h.hasta - h.desde) * (h.z1 - h.z0) + (claseDe(e) === 'cocina' && c.fachadas[h.f]?.delante === 'calle' ? 100 : 0);
      const hs = huecos.filter(h => h.estancia === e.id && h.tipo !== 'puerta').sort((a, b) => valor(b) - valor(a));
      if (hs.length) {
        const h = hs[0];
        const l = lados(e)[h.f];
        const desp = { 0: c.x0 - e.x, 1: c.y0 - e.y, 2: -(c.x0 + c.L - e.x - e.w), 3: -(c.y0 + c.A - e.y - e.h) }[h.f];
        const u = (h.desde + h.hasta) / 2 + desp;
        const q = enLado(l, Math.min(l.L - 0.3, Math.max(0.3, u)), Math.min(1.3, l.D / 2));
        out.push({ id: e.id, nombre: e.nombre, planta: p.id, x: r2(q[0]), y: r2(q[1]), z: r2(z), mira: [-l.n[0], -l.n[1]], ventana: true });
      } else {
        // sin ventana: recién entrado por su puerta, mirando hacia dentro
        const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
        const t = tabiques.find(x => x.entre.includes(e.id) && x.tipo !== 'muro' && x.tipo !== 'barandilla');
        let q = [cx, cy], mira = e.w >= e.h ? [1, 0] : [0, 1];
        if (t) {
          const L = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]);
          const u = t.hueco ? (t.hueco[0] + t.hueco[1]) / 2 : L / 2;
          const pu = [t.a[0] + (t.b[0] - t.a[0]) * u / L, t.a[1] + (t.b[1] - t.a[1]) * u / L];
          const hacia = [cx - pu[0], cy - pu[1]], n = Math.hypot(...hacia) || 1;
          mira = [hacia[0] / n, hacia[1] / n];
          const paso = Math.min(0.7, n * 0.5);
          q = [pu[0] + mira[0] * paso, pu[1] + mira[1] * paso];
        }
        out.push({ id: e.id, nombre: e.nombre, planta: p.id, x: r2(q[0]), y: r2(q[1]), z: r2(z), mira: mira.map(r2), ventana: false });
      }
    }
    // una estancia en varias piezas (piezas.js), un sitio: el de la ventana o el de su pieza principal
    const deLaPlanta = out.splice(desde);
    const porEstancia = new Map();
    for (const m of deLaPlanta) {
      const id = estanciaDe(p.estancias.find(e => e.id === m.id));
      const ya = porEstancia.get(id);
      if (!ya || (m.ventana && !ya.ventana) || (m.ventana === ya.ventana && m.id === id)) porEstancia.set(id, { ...m, id });
    }
    out.push(...porEstancia.values());
  }
  return out;
}

/**
 * Las paredes con las que se choca al andar por una planta (segmentos del plano):
 * las de fuera (con la puerta de la casa abierta en la baja) y los tabiques, menos sus
 * puertas y pasos. La barandilla también para.
 */
export function paredesDe(c, tabiques, { muro = 0.3, puerta = null } = {}) {
  const { x0, y0, L, A } = c;
  const xi = x0 + muro, xf = x0 + L - muro, yi = y0 + muro, yf = y0 + A - muro;
  const fuera = [
    { f: 0, a: [xi, yi], b: [xf, yi] }, { f: 1, a: [xf, yi], b: [xf, yf] },
    { f: 2, a: [xf, yf], b: [xi, yf] }, { f: 3, a: [xi, yf], b: [xi, yi] },
  ];
  const out = [];
  const corta = (a, b, h0, h1) => {
    const L2 = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = [(b[0] - a[0]) / L2, (b[1] - a[1]) / L2];
    if (h0 > 0.01) out.push([a, [a[0] + t[0] * h0, a[1] + t[1] * h0]]);
    if (L2 - h1 > 0.01) out.push([[a[0] + t[0] * h1, a[1] + t[1] * h1], b]);
  };
  for (const w of fuera) {
    if (puerta && puerta.f === w.f) {
      // la fachada empieza en la esquina de colocar(): el muro interior, `muro` más allá
      const desde = w.f === 0 || w.f === 1 ? puerta.desde - muro : puerta.desde - muro;
      corta(w.a, w.b, desde, desde + (puerta.hasta - puerta.desde));
    } else out.push([w.a, w.b]);
  }
  for (const x of tabiques) {
    if (x.tipo === 'abierto') continue;
    if (x.tipo === 'puerta' || x.tipo === 'paso') corta(x.a, x.b, x.hueco[0], x.hueco[1]);
    else out.push([x.a, x.b]);
  }
  return out.map(([a, b]) => [a.map(r2), b.map(r2)]);
}

/** Saca un punto (radio r) de dentro de las paredes: el paso del que anda, sin atravesarlas. */
export function chocar(p, paredes, r = 0.25) {
  let [x, y] = p;
  for (let it = 0; it < 3; it++) {
    for (const [a, b] of paredes) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2));
      const qx = a[0] + t * dx, qy = a[1] + t * dy;
      const d = Math.hypot(x - qx, y - qy);
      if (d < r && d > 1e-9) { x = qx + (x - qx) * r / d; y = qy + (y - qy) * r / d; }
    }
  }
  return [x, y];
}
