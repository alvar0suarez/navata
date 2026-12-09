// editor.js — el editor de estancias, en funciones puras: lo que se puede añadir (con
// su tamaño de costumbre), dónde cabe dentro de la casa sin pisar nada, crecer, encoger,
// mover y llevarla a otra planta. Las cuentas, aquí; los botones, en casa.js.
// Una estancia puede ser de varias piezas (piezas.js): duplicar, moverla, llevarla a otra
// planta o ver con qué se pisa va con todas ellas.
// Pruebas: test/editor.test.mjs.

import { piezasDe, mismaEstancia } from './piezas.js';

// Lo que se añade de un toque. Los nombres cuentan: con ellos sabe la app qué es cada
// estancia (claseDe, en volumen.js) para las ventanas, las reglas y los muebles.
export const PLANTILLAS = [
  { id: 'dormitorio', nombre: 'Dormitorio', tipo: 'dormir', w: 3.2, h: 3.4 },
  { id: 'principal', nombre: 'Dormitorio principal', tipo: 'dormir', w: 4, h: 3.6 },
  { id: 'bano', nombre: 'Baño', tipo: 'bano', w: 2.4, h: 2 },
  { id: 'aseo', nombre: 'Aseo', tipo: 'bano', w: 1.5, h: 1.8 },
  { id: 'vestidor', nombre: 'Vestidor', tipo: 'servicio', w: 2, h: 2 },
  { id: 'despacho', nombre: 'Despacho', tipo: 'estar', w: 3, h: 3.2 },
  { id: 'gimnasio', nombre: 'Gimnasio', tipo: 'estar', w: 4, h: 4 },
  { id: 'sauna', nombre: 'Sauna', tipo: 'servicio', w: 2, h: 2 },
  { id: 'cocina', nombre: 'Cocina', tipo: 'estar', w: 3.6, h: 4 },
  { id: 'salon', nombre: 'Salón', tipo: 'estar', w: 5, h: 6 },
  { id: 'comedor', nombre: 'Comedor', tipo: 'estar', w: 3.4, h: 3.6 },
  { id: 'despensa', nombre: 'Despensa', tipo: 'servicio', w: 1.4, h: 1.8 },
  { id: 'lavanderia', nombre: 'Lavandería', tipo: 'servicio', w: 2.2, h: 2 },
  { id: 'instalaciones', nombre: 'Instalaciones', tipo: 'servicio', w: 2.4, h: 2.2 },
  { id: 'trastero', nombre: 'Trastero', tipo: 'servicio', w: 2, h: 2 },
  { id: 'pasillo', nombre: 'Pasillo', tipo: 'circulacion', w: 4, h: 1.2 },
  { id: 'escalera', nombre: 'Escalera', tipo: 'circulacion', w: 3.2, h: 3.2 },
  { id: 'garaje', nombre: 'Garaje', tipo: 'garaje', w: 5.6, h: 5.4 },
  { id: 'hueco', nombre: 'Doble altura', tipo: 'hueco', w: 4, h: 4 },
  { id: 'otra', nombre: 'Estancia', tipo: 'estar', w: 3, h: 3 },
];

export const MIN = 0.6;                 // lo menos que mide una estancia por un lado (m)
const r2 = v => Math.round(v * 100) / 100;
const pisan = (a, b, tol = 0.01) =>
  a.x < b.x + b.w - tol && b.x < a.x + a.w - tol && a.y < b.y + b.h - tol && b.y < a.y + a.h - tol;

/** La caja de la casa: lo que ocupan las estancias de todas las plantas. */
export function cajaDe(plano) {
  const todas = (plano?.plantas || []).flatMap(p => p.estancias || []);
  if (!todas.length) return { x0: 0, y0: 0, x1: 10, y1: 8 };
  return {
    x0: Math.min(...todas.map(e => e.x)), y0: Math.min(...todas.map(e => e.y)),
    x1: Math.max(...todas.map(e => e.x + e.w)), y1: Math.max(...todas.map(e => e.y + e.h)),
  };
}

/**
 * Dónde cabe una estancia de w × h dentro de la caja sin pisar ninguna de `estancias`:
 * el primer hueco libre, de 10 en 10 cm. Si no hay, en el centro de la caja y con
 * `pisa: true`, para que se vea y se mueva (el plano avisa de lo que se pisa).
 */
export function sitioLibre(estancias, w, h, caja, paso = 0.1) {
  for (let y = caja.y0; y <= caja.y1 - h + 1e-9; y += paso) {
    for (let x = caja.x0; x <= caja.x1 - w + 1e-9; x += paso) {
      const c = { x, y, w, h };
      if (!estancias.some(e => pisan(c, e))) return { x: r2(x), y: r2(y), pisa: false };
    }
  }
  return { x: r2(Math.max(caja.x0, (caja.x0 + caja.x1 - w) / 2)), y: r2(Math.max(caja.y0, (caja.y0 + caja.y1 - h) / 2)), pisa: true };
}

/**
 * Una estancia nueva de una plantilla, en el primer sitio libre de su planta dentro de
 * la casa. Si no cabe entera, se encoge hasta lo que quepa (sin bajar de su mitad).
 */
export function nuevaEstancia(plano, plantaId, plantillaId, id) {
  const t = PLANTILLAS.find(x => x.id === plantillaId) || PLANTILLAS[PLANTILLAS.length - 1];
  const p = plano.plantas.find(x => x.id === plantaId);
  if (!p) return null;
  const caja = cajaDe(plano);
  let w = Math.min(t.w, caja.x1 - caja.x0), h = Math.min(t.h, caja.y1 - caja.y0);
  let sitio = sitioLibre(p.estancias, w, h, caja);
  // Si no cabe, probar más pequeña: mejor una estancia algo justa que una encima de otra.
  for (let k = 0.9; sitio.pisa && k >= 0.5; k -= 0.1) {
    const w2 = Math.max(MIN, r2(t.w * k)), h2 = Math.max(MIN, r2(t.h * k));
    const s2 = sitioLibre(p.estancias, w2, h2, caja);
    if (!s2.pisa) { w = w2; h = h2; sitio = s2; }
  }
  const e = { id, nombre: t.nombre, tipo: t.tipo, x: sitio.x, y: sitio.y, w: r2(w), h: r2(h) };
  p.estancias.push(e);
  return { e, pisa: sitio.pisa };
}

/** Una copia de la estancia (con todas sus piezas), en el primer sitio libre de la misma planta. */
export function duplicar(plano, plantaId, e, id) {
  const p = plano.plantas.find(x => x.id === plantaId);
  if (!p || !e) return null;
  const ps = piezasDe(p.estancias, e.id);
  const x0 = Math.min(...ps.map(q => q.x)), y0 = Math.min(...ps.map(q => q.y));
  const w = Math.max(...ps.map(q => q.x + q.w)) - x0, h = Math.max(...ps.map(q => q.y + q.h)) - y0;
  const sitio = sitioLibre(p.estancias, w, h, cajaDe(plano));
  const nombre = `${ps[0].nombre} (copia)`;
  const copias = ps.map((q, i) => {
    const c = { ...q, id: i ? `${id}-${i}` : id, nombre, x: r2(sitio.x + q.x - x0), y: r2(sitio.y + q.y - y0) };
    if (i) c.de = id; else delete c.de;
    return c;
  });
  p.estancias.push(...copias);
  return { e: copias[0], pisa: sitio.pisa };
}

/** Crecer o encoger por un lado (w o h), en pasos de 10 cm, sin bajar de MIN. */
export function cambiarTam(e, lado, d) {
  if (lado !== 'w' && lado !== 'h') return e;
  e[lado] = r2(Math.max(MIN, e[lado] + d));
  return e;
}

/** Mover en x o en y (con todas sus piezas, si se le da la planta). */
export function mover(e, eje, d, estancias = null) {
  if (eje !== 'x' && eje !== 'y') return e;
  for (const q of estancias ? piezasDe(estancias, e.id) : [e]) q[eje] = r2(q[eje] + d);
  return e;
}

/**
 * Llevar una estancia a otra planta, en el mismo sitio (un baño encima de otro comparte
 * bajantes). Devuelve la estancia, o null si no se puede.
 */
export function aOtraPlanta(plano, id, de, a) {
  if (de === a) return null;
  const pDe = plano.plantas.find(x => x.id === de), pA = plano.plantas.find(x => x.id === a);
  const e = pDe?.estancias.find(x => x.id === id);
  if (!e || !pA) return null;
  const ps = piezasDe(pDe.estancias, e.id);
  pDe.estancias = pDe.estancias.filter(x => !ps.includes(x));
  pA.estancias.push(...ps);
  return ps[0];
}

/** Con qué estancias de su planta se pisa (para decirlo al moverla). */
export function pisadas(p, e) {
  const es = p?.estancias || [];
  const mias = e ? piezasDe(es, e.id) : [];
  const out = [];
  for (const x of es) {
    if (mias.includes(x) || mias.some(m => mismaEstancia(m, x)) || x.tipo === 'hueco' || e.tipo === 'hueco') continue;
    if (mias.some(m => pisan(x, m, 0.05)) && !out.some(o => (o.de || o.id) === (x.de || x.id))) out.push(x.de ? es.find(y => y.id === x.de) || x : x);
  }
  return out;
}
