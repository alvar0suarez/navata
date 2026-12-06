// parcela.js — la parcela de verdad, sin pantalla: su forma (del Catastro), dónde
// está la calle, el norte geográfico, los retranqueos, dónde va la casa, qué mira
// cada fachada, hacia dónde mira el faldón de la teja solar y por dónde va el sol
// (y la sombra de la casa) cada día del año.
//
// La forma de la parcela es un dato del dueño, no del código: viaja en su proyecto
// (s.parcela.catastro), que vive en su repositorio privado. Sin ella, la app no
// inventa una parcela: lo dice y sigue con lo demás.
//
// Coordenadas «locales»: metros, x hacia el este y y hacia el norte GEOGRÁFICOS
// (no los de la cuadrícula UTM, que están girados lo que diga la convergencia de
// meridianos), con el origen en el centro de la parcela. Acimut: grados desde el
// norte, en el sentido del reloj. Funciones puras: se prueban en test/parcela.test.mjs.

import { NORMATIVA } from './modelo.js';

const rad = g => g * Math.PI / 180;
const grad = r => r * 180 / Math.PI;
const norm360 = g => ((g % 360) + 360) % 360;
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;

// Lo que decides de la parcela; lo que no tocas sale de aquí.
//  giro: hacia dónde apunta el eje y del plano (de la fachada y = 0 a la de enfrente),
//        en cuartos de vuelta desde «hacia la calle». Con 3, el extremo x = 0 del plano
//        (el salón) queda al fondo, en el jardín, y el otro extremo da a la calle.
//  desdeCalle / desdeIzquierda: dónde va la casa (m). null: al retranqueo de la calle
//        y centrada entre los linderos.
//  cumbrera: 'auto' (la que deja un faldón más de cara al sur), 'larga' o 'corta'.
//  orientarTejado: si la orientación de la teja solar sale de aquí (si no, la de Energía).
//  subida: lo que se sube la planta baja (y el terreno de alrededor) sobre la rasante
//        natural, en metros. Lo que se mueve de tierra sale de terreno.js.
//  referencia: cómo se toma esa rasante con pendiente (REFERENCIAS en terreno.js):
//        'media' mientras el Ayuntamiento no diga otra cosa.
export const PARCELA = {
  giro: 3, desdeCalle: null, desdeIzquierda: null, cumbrera: 'auto', orientarTejado: true, subida: 0, referencia: 'media',
  sol: { mes: 12, dia: 21, hora: 13 },
};
export const LUGAR = { lat: 40.58, lon: -3.99 }; // La Navata, para el sol si no hay otro

export const parcelaDe = s => {
  const p = s.parcela || {};
  return { ...PARCELA, ...p, sol: { ...PARCELA.sol, ...(p.sol || {}) } };
};

const esPunto = v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
export const catastroValido = c => !!c && Array.isArray(c.vertices) && c.vertices.length >= 3
  && c.vertices.every(esPunto) && esPunto(c.entrada);
export const tieneParcela = s => catastroValido(s.parcela?.catastro);
export const normativaDe = s => ({ ...NORMATIVA, ...(s.normativa || {}) });

// ── vectores ──
const resta = (a, b) => [a[0] - b[0], a[1] - b[1]];
const suma2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
const por = (a, k) => [a[0] * k, a[1] * k];
const punto = (a, b) => a[0] * b[0] + a[1] * b[1];
const largo = a => Math.hypot(a[0], a[1]);
const unidad = a => por(a, 1 / largo(a));
export const acimut = v => norm360(grad(Math.atan2(v[0], v[1])));
const dir = az => [Math.sin(rad(az)), Math.cos(rad(az))];
/** Lo que se aparta un acimut del sur: positivo hacia el oeste. */
export const desdeSur = az => ((az - 180 + 540) % 360) - 180;

const VIENTOS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
const NOMBRES = {
  N: 'norte', NNE: 'nor-noreste', NE: 'noreste', ENE: 'este-noreste', E: 'este', ESE: 'este-sureste', SE: 'sureste',
  SSE: 'sur-sureste', S: 'sur', SSO: 'sur-suroeste', SO: 'suroeste', OSO: 'oeste-suroeste', O: 'oeste',
  ONO: 'oeste-noroeste', NO: 'noroeste', NNO: 'nor-noroeste',
};
export const rumbo = az => VIENTOS[Math.round(norm360(az) / 22.5) % 16];
export const rumboLargo = az => NOMBRES[rumbo(az)];

/** El área con signo (positiva si va contra el reloj). */
const areaConSigno = pts => pts.reduce((t, p, i) => {
  const q = pts[(i + 1) % pts.length];
  return t + p[0] * q[1] - q[0] * p[1];
}, 0) / 2;

// ══════════════════ LA PARCELA ══════════════════

/**
 * La parcela en coordenadas locales: vértices, lados (con su largo, hacia dónde
 * mira cada uno y qué es: calle, fondo, lindero izquierdo o derecho) y el marco
 * para colocar la casa: `w` a lo largo de la calle (de izquierda a derecha, mirando
 * desde la calle hacia dentro) y `d` hacia el fondo.
 */
export function geometria(cat) {
  const n = cat.vertices.length;
  const centro = [cat.vertices.reduce((t, p) => t + p[0], 0) / n, cat.vertices.reduce((t, p) => t + p[1], 0) / n];
  const g = rad(cat.convergencia || 0);
  // Acimut verdadero = cuadrícula + convergencia: se gira en el sentido del reloj.
  const aLocal = ([E, N]) => {
    const x = E - centro[0], y = N - centro[1];
    return [x * Math.cos(g) + y * Math.sin(g), -x * Math.sin(g) + y * Math.cos(g)];
  };
  let pts = cat.vertices.map(aLocal);
  if (areaConSigno(pts) < 0) pts = pts.slice().reverse(); // siempre contra el reloj
  const entrada = aLocal(cat.entrada);
  const lados = pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const v = resta(b, a);
    const fuera = unidad([v[1], -v[0]]); // contra el reloj: el exterior queda a la derecha
    const t = Math.max(0, Math.min(1, punto(resta(entrada, a), v) / punto(v, v)));
    const dEntrada = largo(resta(entrada, suma2(a, por(v, t))));
    return { i, a, b, largo: r2(largo(v)), fuera, acimut: acimut(fuera), dEntrada };
  });
  // La calle es el lado más cercano al punto de acceso de la dirección.
  const calle = lados.reduce((m, l) => (l.dEntrada < m.dEntrada ? l : m));
  const d = por(calle.fuera, -1); // hacia dentro
  const izq = [-d[1], d[0]];       // la izquierda de quien entra desde la calle
  for (const l of lados) {
    const c = punto(l.fuera, calle.fuera);
    l.tipo = l === calle ? 'calle' : c < -0.7 ? 'fondo' : punto(l.fuera, izq) > 0 ? 'izquierda' : 'derecha';
  }
  // origen del marco: el extremo izquierdo del lado de la calle
  const [o, p] = punto(calle.a, izq) > punto(calle.b, izq) ? [calle.a, calle.b] : [calle.b, calle.a];
  const w = unidad(resta(p, o));
  const laterales = lados.filter(l => l.tipo === 'izquierda' || l.tipo === 'derecha');
  return {
    pts, lados, calle, d, w, origen: o, entrada, aLocal,
    area: Math.abs(areaConSigno(pts)), frente: calle.largo,
    fondo: laterales.length ? Math.max(...laterales.map(l => l.largo)) : calle.largo,
    vecinas: (cat.vecinas || []).filter(v => esPunto(v.punto)).map(v => ({ ...v, punto: aLocal(v.punto) })),
    lat: Number.isFinite(cat.lat) ? cat.lat : LUGAR.lat,
    lon: Number.isFinite(cat.lon) ? cat.lon : LUGAR.lon,
  };
}

/** Intersección de dos rectas (punto + dirección). */
function corte(p1, v1, p2, v2) {
  const det = v1[0] * v2[1] - v1[1] * v2[0];
  if (Math.abs(det) < 1e-9) return null;
  const t = ((p2[0] - p1[0]) * v2[1] - (p2[1] - p1[1]) * v2[0]) / det;
  return suma2(p1, por(v1, t));
}

/** Lo edificable: la parcela metida hacia dentro lo que pide cada retranqueo. */
export function edificable(g, ret) {
  const lineas = g.lados.map(l => {
    const r = l.tipo === 'calle' ? ret.calle : l.tipo === 'fondo' ? ret.fondo : ret.lindero;
    return { p: suma2(l.a, por(l.fuera, -r)), v: resta(l.b, l.a) };
  });
  const k = lineas.length;
  return lineas.map((l, i) => corte(lineas[(i + k - 1) % k].p, lineas[(i + k - 1) % k].v, l.p, l.v));
}

/** ¿Está el punto dentro del polígono (contra el reloj)? Con una tolerancia en metros. */
export function dentro(pt, poli, tol = 1e-6) {
  return poli.every((a, i) => {
    const b = poli[(i + 1) % poli.length];
    const v = resta(b, a);
    return (v[0] * (pt[1] - a[1]) - v[1] * (pt[0] - a[0])) / largo(v) >= -tol;
  });
}

/** Distancia de un punto a la recta de un lado (positiva hacia dentro). */
const aLado = (pt, l) => -punto(resta(pt, l.a), l.fuera);

// ══════════════════ LA CASA EN LA PARCELA ══════════════════

/**
 * Dónde queda la casa. `h` es la caja de la casa en el plano, con sus muros
 * ({largo, ancho, x0, y0}: lo da huella() en calculo.js).
 * Devuelve las esquinas, cómo pasar un punto del plano a lo local, las cuatro
 * fachadas (hacia dónde miran y qué lado de la parcela tienen delante), lo
 * edificable, si cabe y a cuánto queda de cada lindero.
 */
export function colocar(s, g, h, n = normativaDe(s)) {
  const P = parcelaDe(s);
  const ret = { calle: n.retCalle, lindero: n.retLindero, fondo: n.retFondo };
  const L = h.largo, A = h.ancho, x0 = h.x0 ?? 0, y0 = h.y0 ?? 0;
  const giro = ((Math.round(P.giro) % 4) + 4) % 4;
  const phi = norm360(acimut(g.calle.fuera) + 90 * giro); // acimut del eje y del plano
  const yv = dir(phi), xv = dir(phi + 90);
  // la caja de la casa en el marco de la parcela (u a lo largo de la calle, v hacia dentro)
  const rel = [[0, 0], [L, 0], [L, A], [0, A]].map(([x, y]) => suma2(por(xv, x), por(yv, y)));
  const us = rel.map(p => punto(p, g.w)), vs = rel.map(p => punto(p, g.d));
  const ancho = Math.max(...us) - Math.min(...us), hondo = Math.max(...vs) - Math.min(...vs);
  const u0 = Number.isFinite(P.desdeIzquierda) ? P.desdeIzquierda : (g.frente - ancho) / 2;
  const v0 = Number.isFinite(P.desdeCalle) ? P.desdeCalle : ret.calle;
  const base = suma2(g.origen, suma2(por(g.w, u0 - Math.min(...us)), por(g.d, v0 - Math.min(...vs))));
  const aLocalPlano = (x, y) => suma2(base, suma2(por(xv, x - x0), por(yv, y - y0)));
  const esquinas = [[x0, y0], [x0 + L, y0], [x0 + L, y0 + A], [x0, y0 + A]].map(([x, y]) => aLocalPlano(x, y));

  const ed = edificable(g, ret);
  const fuera = esquinas.filter(c => !dentro(c, ed, 0.01));
  const lindes = {};
  for (const l of g.lados) lindes[l.tipo] = r2(Math.min(lindes[l.tipo] ?? Infinity, ...esquinas.map(c => aLado(c, l))));

  // las cuatro fachadas: abajo (y = 0), derecha (x máx.), arriba (y máx.), izquierda (x = 0)
  const fachada = (id, az, a, b) => {
    const delante = g.lados.reduce((m, l) => (punto(l.fuera, dir(az)) > punto(m.fuera, dir(az)) ? l : m));
    return { id, acimut: az, rumbo: rumbo(az), largo: r2(largo(resta(b, a))), a, b, delante: delante.tipo };
  };
  const [c0, c1, c2, c3] = esquinas;
  const fachadas = [
    fachada('abajo', norm360(phi + 180), c0, c1),
    fachada('derecha', norm360(phi + 90), c1, c2),
    fachada('arriba', phi, c2, c3),
    fachada('izquierda', norm360(phi + 270), c3, c0),
  ];
  return { phi, giro, esquinas, aLocalPlano, fachadas, edificable: ed, cabe: fuera.length === 0, fuera, lindes,
    ancho: r2(ancho), hondo: r2(hondo), u0: r2(u0), v0: r2(v0), x0, y0, L, A };
}

/**
 * Qué fachadas toca una estancia del plano (sus medidas son interiores: la caja
 * de la casa lleva el muro alrededor).
 */
export function fachadasDe(e, c, muro = 0.3, tol = 0.25) {
  const out = [];
  if (e.y - (c.y0 + muro) < tol) out.push(c.fachadas[0]);                // y = 0
  if ((c.x0 + c.L - muro) - (e.x + e.w) < tol) out.push(c.fachadas[1]);  // x máxima
  if ((c.y0 + c.A - muro) - (e.y + e.h) < tol) out.push(c.fachadas[2]);  // y máxima
  if (e.x - (c.x0 + muro) < tol) out.push(c.fachadas[3]);                // x = 0
  return out;
}

// Lo que puede subir, como mucho, un faldón de un solo tramo sobre una casa de
// dos plantas y 6,50 m: más es otra planta de tejado. Por encima, mejor partirlo.
export const SUBIDA_MAX = 4;

/**
 * El tejado y la teja solar. La cumbrera va a lo largo de la casa (los faldones
 * miran a las fachadas de abajo y de arriba) o a lo ancho (miran a los testeros).
 * De cada opción vale el faldón que mira más al sur. `subida`: lo que sube ese
 * faldón desde el alero hasta la cumbrera, con la inclinación y la parte del fondo
 * que cubre (ajustes de Energía). Con 'auto', la que mira más al sur de las que no
 * suben más de SUBIDA_MAX; si ninguna cabe, la que menos sube.
 */
export function tejadoSolar(s, c) {
  const P = parcelaDe(s);
  const so = s.energia?.solar || {};
  const incl = rad(Math.min(70, Math.max(0, so.inclinacion ?? 30)));
  const parte = so.faldon ?? 0.6, alero = so.alero ?? 0.6;
  const opcion = larga => {
    const pares = larga ? [c.fachadas[0], c.fachadas[2]] : [c.fachadas[1], c.fachadas[3]];
    const f = Math.abs(desdeSur(pares[0].acimut)) <= Math.abs(desdeSur(pares[1].acimut)) ? pares[0] : pares[1];
    const fondo = (larga ? c.A : c.L) * parte + alero;
    return { cumbrera: larga ? 'larga' : 'corta', fachada: f, acimut: f.acimut, rumbo: f.rumbo,
      desdeSur: r1(desdeSur(f.acimut)), subida: r1(fondo * Math.tan(incl)) };
  };
  const larga = opcion(true), corta = opcion(false);
  const alSur = (a, b) => (Math.abs(a.desdeSur) <= Math.abs(b.desdeSur) ? a : b);
  const caben = [larga, corta].filter(x => x.subida <= SUBIDA_MAX);
  const mejor = caben.length === 2 ? alSur(larga, corta) : caben.length === 1 ? caben[0]
    : larga.subida <= corta.subida ? larga : corta;
  const auto = P.cumbrera !== 'larga' && P.cumbrera !== 'corta';
  const elegida = P.cumbrera === 'larga' ? larga : P.cumbrera === 'corta' ? corta : mejor;
  // Por qué, si eligió sola y no es la que mira más al sur: porque la otra sube demasiado.
  const motivo = auto && elegida !== alSur(larga, corta) ? 'subida' : 'sur';
  return { ...elegida, larga, corta, auto, motivo };
}

// ══════════════════ EL SOL ══════════════════

/** Desfase de la hora oficial de Madrid con UTC en esa fecha (1 en invierno, 2 en verano). */
export function desfaseMadrid(anio, mes, dia, hora = 12) {
  const ultimoDomingo = m => {
    const d = new Date(Date.UTC(anio, m, 31));
    while (d.getUTCMonth() !== m) d.setUTCDate(d.getUTCDate() - 1);
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.getUTCDate();
  };
  const t = Date.UTC(anio, mes - 1, dia, hora - 1);
  const inicio = Date.UTC(anio, 2, ultimoDomingo(2), 1), fin = Date.UTC(anio, 9, ultimoDomingo(9), 1);
  return t >= inicio && t < fin ? 2 : 1;
}

/** Posición del sol (algoritmo de la NOAA): acimut desde el norte y altura, en grados. */
export function posicionSol(fechaUTC, lat = LUGAR.lat, lon = LUGAR.lon) {
  const jd = fechaUTC.getTime() / 86400000 + 2440587.5;
  const t = (jd - 2451545) / 36525;
  const L0 = norm360(280.46646 + t * (36000.76983 + t * 0.0003032));
  const M = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const C = Math.sin(rad(M)) * (1.914602 - t * (0.004817 + 0.000014 * t))
    + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * t) + Math.sin(rad(3 * M)) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(omega));
  const decl = grad(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda))));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const ecuacion = 4 * grad(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M))
    + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) - 0.5 * y * y * Math.sin(4 * rad(L0))
    - 1.25 * e * e * Math.sin(2 * rad(M)));
  const minutos = fechaUTC.getUTCHours() * 60 + fechaUTC.getUTCMinutes() + fechaUTC.getUTCSeconds() / 60;
  const solar = minutos + ecuacion + 4 * lon;
  const ha = solar / 4 < 0 ? solar / 4 + 180 : solar / 4 - 180;
  const cz = Math.sin(rad(lat)) * Math.sin(rad(decl)) + Math.cos(rad(lat)) * Math.cos(rad(decl)) * Math.cos(rad(ha));
  const zen = grad(Math.acos(Math.max(-1, Math.min(1, cz))));
  const den = Math.cos(rad(lat)) * Math.sin(rad(zen));
  let az;
  if (Math.abs(den) < 1e-9) az = 180;
  else {
    const c = Math.max(-1, Math.min(1, (Math.sin(rad(lat)) * Math.cos(rad(zen)) - Math.sin(rad(decl))) / den));
    az = ha > 0 ? norm360(grad(Math.acos(c)) + 180) : norm360(540 - grad(Math.acos(c)));
  }
  return { acimut: az, altura: 90 - zen, declinacion: decl };
}

/** El sol a una hora oficial de Madrid (hora con decimales). */
export function solA(anio, mes, dia, hora, lat, lon) {
  const h = hora - desfaseMadrid(anio, mes, dia, hora);
  return posicionSol(new Date(Date.UTC(anio, mes - 1, dia) + h * 3600000), lat, lon);
}

/** El recorrido del sol en un día: cada 15 minutos mientras está sobre el horizonte. */
export function recorrido(anio, mes, dia, lat, lon) {
  const out = [];
  for (let m = 4 * 60; m <= 23 * 60; m += 15) {
    const p = solA(anio, mes, dia, m / 60, lat, lon);
    if (p.altura > 0) out.push({ hora: m / 60, ...p });
  }
  return out;
}

/** Horas en que el sol le da de frente a una fachada ese día (sin contar obstáculos). */
export function horasDeSol(az, anio, mes, dia, lat, lon) {
  const r = recorrido(anio, mes, dia, lat, lon).filter(p => p.altura > 2 && Math.abs(((p.acimut - az + 540) % 360) - 180) < 85);
  return r.length / 4;
}

// ══════════════════ SOMBRAS ══════════════════

function envolvente(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cruz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const abajo = [], arriba = [];
  for (const q of p) { while (abajo.length >= 2 && cruz(abajo.at(-2), abajo.at(-1), q) <= 0) abajo.pop(); abajo.push(q); }
  for (const q of p.reverse()) { while (arriba.length >= 2 && cruz(arriba.at(-2), arriba.at(-1), q) <= 0) arriba.pop(); arriba.push(q); }
  return abajo.slice(0, -1).concat(arriba.slice(0, -1));
}

/**
 * La sombra de un prisma (la casa, de `altura` m) sobre suelo llano, con el sol
 * en esa posición. Devuelve el polígono, lo larga que es y hacia dónde va.
 */
export function sombra(esquinas, altura, sol) {
  if (sol.altura <= 0.5) return null;
  const largoSombra = altura / Math.tan(rad(sol.altura));
  const v = por(dir(sol.acimut + 180), largoSombra);
  return { poligono: envolvente(esquinas.concat(esquinas.map(c => suma2(c, v)))), largo: largoSombra,
    acimut: norm360(sol.acimut + 180) };
}

// ══════════════════ EN FRASES ══════════════════

const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const f1 = v => r1(v).toString().replace('.', ',');
const ladoTxt = { calle: 'la calle', fondo: 'el fondo', izquierda: 'el lindero izquierdo', derecha: 'el lindero derecho' };

/**
 * Lo que dice la parcela, en frases: {nivel: 'ok' | 'info' | 'aviso', texto, id}.
 * `produccion`: kWh por kWp al año de cada opción de cumbrera ({larga, corta}), si
 * se sabe (la calcula Energía), para decir cuánto se pierde con la que no mira al sur.
 */
export function conclusionesParcela(s, g, c, t, { anio = 2027, recibidor = null, produccion = null } = {}) {
  const out = [];
  const add = (nivel, texto, id) => out.push({ nivel, texto, id });
  const n = normativaDe(s);
  const calle = g.calle, fondo = g.lados.find(l => l.tipo === 'fondo') || calle;
  add('ok', `La calle está al ${rumboLargo(calle.acimut)} (${Math.round(calle.acimut)}°): por ahí se entra. El fondo, donde queda el jardín, mira al ${rumboLargo(fondo.acimut)}, ${Math.abs(Math.round(desdeSur(fondo.acimut)))}° ${desdeSur(fondo.acimut) >= 0 ? 'al oeste' : 'al este'} del sur.`, 'calle');
  const ed = c.edificable;
  add('info', `${f1(g.frente)} m de frente y ${f1(g.fondo)} m de fondo. Con ${f1(n.retCalle)} m a la calle y ${f1(n.retLindero)} m a los lados y al fondo, quedan unos ${f1(largo(resta(ed[0], ed[1])))} × ${f1(largo(resta(ed[1], ed[2])))} m para construir.`, 'edificable');
  const dist = `a ${f1(c.lindes.calle)} m de la calle, ${f1(c.lindes.izquierda)} y ${f1(c.lindes.derecha)} m de los lados y ${f1(c.lindes.fondo)} m del fondo`;
  if (c.cabe) add('ok', `La casa (${f1(c.ancho)} × ${f1(c.hondo)} m en planta) cabe: ${dist}.`, 'cabe');
  else add('aviso', `La casa (${f1(c.ancho)} × ${f1(c.hondo)} m en planta) se sale de lo que se puede construir: ${dist}. Muévela o gírala.`, 'cabe');

  if (recibidor) {
    const fs = fachadasDe(recibidor, c);
    const aCalle = fs.some(f => f.delante === 'calle');
    add(aCalle ? 'ok' : 'aviso', aCalle
      ? 'El recibidor da a la fachada de la calle: la puerta mira a la calle.'
      : `El recibidor da ${fs.length ? `a la fachada del ${rumboLargo(fs[0].acimut)}, hacia ${ladoTxt[fs[0].delante]}` : 'al interior'}, no a la calle. Para que la puerta mire a la calle, el recibidor tiene que ir en la fachada que da a ella.`, 'puerta');
  }

  const cumb = x => (x.cumbrera === 'larga' ? 'a lo largo de la casa' : 'a lo ancho de la casa');
  const hacia = x => `${rumboLargo(x.acimut)}, ${Math.abs(Math.round(x.desdeSur))}° ${x.desdeSur >= 0 ? 'al oeste' : 'al este'} del sur`;
  add(t.subida > SUBIDA_MAX ? 'aviso' : 'info', `Tejado: con la cumbrera ${cumb(t)}, el faldón de la teja solar mira al ${hacia(t)}, y sube ${f1(t.subida)} m del alero a la cumbrera${t.subida > SUBIDA_MAX ? ': demasiado para una casa de dos plantas; habría que partirlo en varios faldones' : ''}.`, 'tejado');
  const otra = t.cumbrera === 'larga' ? t.corta : t.larga;
  const pierde = produccion?.[t.cumbrera] && produccion?.[otra.cumbrera]
    ? Math.round((1 - produccion[t.cumbrera] / produccion[otra.cumbrera]) * 100) : null;
  const texto = t.motivo === 'subida'
    ? `Con la cumbrera ${cumb(otra)}, el faldón miraría mejor (al ${hacia(otra)}), pero subiría ${f1(otra.subida)} m.`
      + (pierde !== null && pierde > 0 ? ` Así se produce un ${pierde} % menos y el tejado es normal.` : '')
      + ' Un tejado en dientes de sierra, con varios faldones cortos mirando como ese, junta las dos cosas.'
    : `Con la cumbrera ${cumb(otra)}, el faldón miraría al ${hacia(otra)} y subiría ${f1(otra.subida)} m`
      + (pierde !== null && pierde < 0 ? `: produciría un ${-pierde} % menos.` : '.');
  add('info', texto, 'tejado-otra');

  const invierno = solA(anio, 12, 21, 13, g.lat, g.lon), verano = solA(anio, 6, 21, 14, g.lat, g.lon);
  const somb = sombra(c.esquinas, n.altura, invierno);
  if (somb) add('info', `El 21 de diciembre a la 13:00 el sol está a ${Math.round(invierno.altura)}° de altura: la casa, con ${f1(n.altura)} m, da ${f1(somb.largo)} m de sombra hacia el ${rumboLargo(somb.acimut)}. El 21 de junio a las 14:00, a ${Math.round(verano.altura)}°, apenas ${f1(n.altura / Math.tan(rad(verano.altura)))} m.`, 'sombra');
  const sol = c.fachadas.map(fa => ({ fa, inv: horasDeSol(fa.acimut, anio, 12, 21, g.lat, g.lon), ver: horasDeSol(fa.acimut, anio, 6, 21, g.lat, g.lon) }));
  add('info', 'Horas de sol directo en cada fachada, el 21 de diciembre y el 21 de junio: '
    + sol.map(x => `${x.fa.rumbo} ${f1(x.inv)} h y ${f1(x.ver)} h`).join(' · ') + '.', 'horas');
  return out;
}

export { r2, MES };
