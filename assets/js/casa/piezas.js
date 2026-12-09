// piezas.js — estancias que no son un rectángulo: en L, en T, con una entrada estrecha
// que luego se ensancha. Una estancia es su pieza principal (la que tiene el id de la
// estancia) más las que llevan `de: <id de la principal>`. Cada pieza es un rectángulo,
// así que todo lo que sabe de rectángulos (áreas, tabiques, ventanas, muebles, 3D)
// sigue valiendo: entre las piezas de una misma estancia no hay tabique, el nombre y
// los m² van una vez, y se mueven juntas.
//
// También aquí: restar un rectángulo a otro (lo que queda, en el menor número de
// piezas) y recortar una estancia alrededor de otra («el baño se come la esquina del
// dormitorio y el dormitorio queda en L»). Funciones puras; pruebas en test/piezas.test.mjs.

const r2 = v => Math.round(v * 100) / 100;
export const MIN_PIEZA = 0.3; // lo que mide de lado, como poco, un trozo que se queda (m)

/** El id de la estancia a la que pertenece una pieza (el suyo si es la principal). */
export const estanciaDe = e => (e?.de ? e.de : e?.id);
/** Si dos piezas son de la misma estancia. */
export const mismaEstancia = (a, b) => !!a?.id && !!b?.id && estanciaDe(a) === estanciaDe(b);

/** La pieza principal de la estancia a la que pertenece `id` (o la propia, si no hay otra). */
export function principalDe(es, id) {
  const e = es.find(x => x.id === id);
  if (!e) return null;
  return (e.de && es.find(x => x.id === e.de)) || e;
}

/** Todas las piezas de la estancia de `id`, la principal primero. */
export function piezasDe(es, id) {
  const p = principalDe(es, id);
  if (!p) return [];
  return [p, ...es.filter(x => x !== p && x.de === p.id)];
}

/** Las estancias de una planta, una vez cada una: [{e (principal), piezas}]. */
export function estanciasDe(es) {
  const out = [];
  for (const e of es) {
    if (e.de && es.some(x => x.id === e.de)) continue;
    out.push({ e, piezas: piezasDe(es, e.id) });
  }
  return out;
}

export const areaPiezas = ps => r2(ps.reduce((t, p) => t + p.w * p.h, 0));

/** La caja de unas piezas: {x0, y0, x1, y1}. */
export function cajaPiezas(ps) {
  return {
    x0: Math.min(...ps.map(p => p.x)), y0: Math.min(...ps.map(p => p.y)),
    x1: Math.max(...ps.map(p => p.x + p.w)), y1: Math.max(...ps.map(p => p.y + p.h)),
  };
}

/** La pieza más grande de una estancia: ahí van su nombre y sus m². */
export const mayorDe = ps => ps.reduce((m, p) => (p.w * p.h > m.w * m.h ? p : m), ps[0]);

/** Lo que dos rectángulos tienen en común, o null. */
export function interseccion(a, b) {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  return x1 - x0 > 1e-9 && y1 - y0 > 1e-9 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

const rect = (x0, y0, x1, y1) => ({ x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) });

/**
 * Lo que queda de `a` quitándole `b`: hasta cuatro rectángulos. De las dos maneras de
 * partirlo (en bandas a lo largo o a lo ancho) se queda la que deja la pieza más grande
 * más grande, que es la que se lee como «la estancia» y la otra como su entrante.
 * Los trozos de menos de MIN_PIEZA de lado se tiran: no son sitio, son una rendija.
 */
export function restar(a, b, minimo = MIN_PIEZA) {
  const i = interseccion(a, b);
  if (!i) return [rect(a.x, a.y, a.x + a.w, a.y + a.h)];
  const ax1 = a.x + a.w, ay1 = a.y + a.h, ix1 = i.x + i.w, iy1 = i.y + i.h;
  const enX = [ // bandas a lo largo de x: la de y menor y la de y mayor, enteras; los lados, a la altura del corte
    [a.x, a.y, ax1, i.y], [a.x, iy1, ax1, ay1], [a.x, i.y, i.x, iy1], [ix1, i.y, ax1, iy1],
  ];
  const enY = [ // bandas a lo largo de y: la de x menor y la de x mayor, enteras; arriba y abajo, al ancho del corte
    [a.x, a.y, i.x, ay1], [ix1, a.y, ax1, ay1], [i.x, a.y, ix1, i.y], [i.x, iy1, ix1, ay1],
  ];
  const vale = ([x0, y0, x1, y1]) => x1 - x0 >= minimo - 1e-9 && y1 - y0 >= minimo - 1e-9;
  const trozos = l => l.filter(vale).map(q => rect(...q));
  const opciones = [trozos(enX), trozos(enY)];
  const mayor = l => (l.length ? Math.max(...l.map(p => p.w * p.h)) : 0);
  const total = l => l.reduce((t, p) => t + p.w * p.h, 0);
  opciones.sort((p, q) => (mayor(q) - mayor(p)) || (total(q) - total(p)) || (p.length - q.length));
  return opciones[0];
}

/**
 * Recorta la estancia `corta` (todas sus piezas) alrededor de la estancia `queda` (todas
 * las suyas): lo que se pisaban pasa a ser solo de `queda`. La pieza más grande que
 * resulte se queda con el id (y el nombre) de la estancia; las demás, con `de`.
 * Devuelve {piezas, perdido (m²), quitadas: ids que desaparecen} o null si no se pisan.
 * No toca `es`: el que llama pone `piezas` en lugar de las de `corta`.
 */
export function recortar(es, cortaId, quedaId, nuevoId) {
  const corta = piezasDe(es, cortaId), queda = piezasDe(es, quedaId);
  if (!corta.length || !queda.length) return null;
  const principal = corta[0];
  let trozos = corta.map(p => ({ ...p, x: p.x, y: p.y, w: p.w, h: p.h }));
  let tocan = false;
  for (const q of queda) {
    const siguientes = [];
    for (const t of trozos) {
      if (!interseccion(t, q)) { siguientes.push(t); continue; }
      tocan = true;
      for (const r of restar(t, q)) siguientes.push({ ...t, ...r });
    }
    trozos = siguientes;
  }
  if (!tocan) return null;
  const antes = areaPiezas(corta);
  if (!trozos.length) return { piezas: [], perdido: antes, quitadas: corta.map(p => p.id) };
  const mayor = mayorDe(trozos);
  let n = 0;
  const piezas = trozos.map(t => {
    const base = { ...principal, x: t.x, y: t.y, w: t.w, h: t.h };
    delete base.de;
    if (t === mayor) return base;
    return { ...base, id: nuevoId(n++), de: principal.id };
  });
  // la principal, primero
  piezas.sort((p, q) => (p.id === principal.id ? -1 : q.id === principal.id ? 1 : 0));
  return { piezas, perdido: r2(antes - areaPiezas(piezas)), quitadas: corta.map(p => p.id).filter(id => !piezas.some(p => p.id === id)) };
}

/** Pone las piezas nuevas de una estancia en lugar de las viejas, en la lista de su planta. */
export function sustituir(es, id, piezas) {
  const viejas = new Set(piezasDe(es, id).map(p => p.id));
  const i = es.findIndex(x => viejas.has(x.id));
  const resto = es.filter(x => !viejas.has(x.id));
  resto.splice(i < 0 ? resto.length : Math.min(i, resto.length), 0, ...piezas);
  return resto;
}

/** Mueve todas las piezas de una estancia. */
export function moverEstancia(es, id, dx, dy) {
  for (const p of piezasDe(es, id)) { p.x = r2(p.x + dx); p.y = r2(p.y + dy); }
}

/**
 * Una pieza más para una estancia, pegada al lado de `junto` (una de sus piezas) que
 * tenga sitio libre: así se hace una L o se le da una entrada. Devuelve la pieza (aún
 * fuera de la lista) o null. `libre(r)` dice si un rectángulo no pisa nada.
 */
export function piezaNueva(es, juntoId, id, libre, { ancho = 1.2, largo = 1.5 } = {}) {
  const j = es.find(x => x.id === juntoId);
  if (!j) return null;
  const p = principalDe(es, juntoId);
  const lados = [
    { x: j.x + j.w, y: j.y + (j.h - Math.min(ancho, j.h)) / 2, w: largo, h: Math.min(ancho, j.h) },        // x mayor
    { x: j.x - largo, y: j.y + (j.h - Math.min(ancho, j.h)) / 2, w: largo, h: Math.min(ancho, j.h) },      // x menor
    { x: j.x + (j.w - Math.min(ancho, j.w)) / 2, y: j.y + j.h, w: Math.min(ancho, j.w), h: largo },        // y mayor
    { x: j.x + (j.w - Math.min(ancho, j.w)) / 2, y: j.y - largo, w: Math.min(ancho, j.w), h: largo },      // y menor
  ].map(q => ({ ...q, x: r2(q.x), y: r2(q.y), w: r2(q.w), h: r2(q.h) }));
  const sitio = lados.find(q => libre(q)) || lados[0];
  const nueva = { id, nombre: p.nombre, tipo: p.tipo, ...sitio, de: p.id };
  return nueva;
}

/** Quita una pieza (no la principal): si era la principal, la siguiente más grande hereda el id. */
export function quitarPieza(es, piezaId) {
  const e = es.find(x => x.id === piezaId);
  if (!e) return es;
  if (e.de) return es.filter(x => x !== e);
  const otras = es.filter(x => x.de === e.id);
  if (!otras.length) return es.filter(x => x !== e);
  const heredera = mayorDe(otras);
  return es.filter(x => x !== e).map(x => {
    if (x === heredera) { const y = { ...x, id: e.id }; delete y.de; return y; }
    return x.de === e.id ? { ...x } : x;
  });
}
