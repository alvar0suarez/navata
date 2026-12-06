// terreno.js — tu levantamiento dentro de la casa: el terreno de verdad bajo la casa,
// el vaciado del sótano, los rellenos y las tierras que sobran, con tus cotas.
//
// El levantamiento (Terreno) mide en su marco: x desde el linde izquierdo mirando
// desde la calle, y desde la calle hacia el fondo. El marco de la parcela de la casa
// (parcela.js) es el mismo: u a lo largo de la calle, de izquierda a derecha, y v hacia
// dentro. Así, el punto (u, v) de la casa es el (x, y) del terreno. Las cotas son
// relativas (las de la libreta, con el fondo a 0): lo que importa son las diferencias.
//
// Funciones puras, sin pantalla: se prueban en test/terreno.test.mjs.

import { buildSurface, smoothSurface, sampleSurface, contours, pointInPoly, distToPoly } from '../geom.js';
import { enParcela, huella } from './calculo.js';
import { alturasDe, aUV, deUV } from './volumen.js';
import { parcelaDe, colocar, normativaDe } from './parcela.js';

// Cómo se hace el vaciado, para las cuentas. Orientativo: el geotécnico dirá el talud.
export const TIERRAS = {
  losa: 0.6,           // losa y encachado bajo el suelo del sótano (m)
  holgura: 1.0,        // espacio de trabajo alrededor de los muros (m)
  talud: 1 / 3,        // talud del vaciado: 1 de horizontal por cada 3 de vertical (jabre)
  plataforma: 3.0,     // lo que se allana alrededor de la casa: terraza y caminos (m)
  esponjamiento: 1.25, // la tierra excavada abulta un 25 % más que en el terreno
  camion: 12,          // m³ (ya esponjados) por camión
  subidaSegura: 1.0,   // lo que te dijo el arquitecto municipal que se puede subir sobre la rasante (m)
  subidaMax: 1.5,      // hasta donde se puede probar: de 1 m para arriba, por confirmar (consultas.js)
};

// Desde dónde se sube la casa y se mide su altura. La U3 (UA4) dice «6,50 m sobre
// rasante», pero la cédula no dice cómo se toma la rasante con pendiente: va en la
// consulta al Ayuntamiento. Mientras, la media del terreno bajo la casa. El Avance del
// Plan General de Galapagar mide en el punto medio de cada fachada: «manda la más baja».
export const REFERENCIAS = {
  media: { nombre: 'La media del terreno bajo la casa', supuesto: true },
  calle: { nombre: 'El punto medio de la fachada a la calle' },
  esquinas: { nombre: 'La media de las cuatro esquinas' },
  fachadas: { nombre: 'El punto medio de cada fachada: manda la más baja' },
};
export const referenciaDe = P => (REFERENCIAS[P?.referencia] ? P.referencia : 'media');
const RES = 0.25;      // paso de la rejilla de las cuentas (m)
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;

/**
 * El terreno a partir del proyecto de la app de Terreno. null si no hay cotas
 * suficientes para dibujarlo (tres como mínimo).
 */
export function crearTerreno(proyecto) {
  const pts = (proyecto?.points || []).filter(q => Number.isFinite(q?.x) && Number.isFinite(q?.y) && Number.isFinite(q?.z));
  if (pts.length < 3) return null;
  const borde = Array.isArray(proyecto.boundary) && proyecto.boundary.length >= 3 ? proyecto.boundary : [];
  const st = proyecto.settings || {};
  const surf = buildSurface(pts, borde, { res: st.res || 0.25, power: st.idwPower ?? 2.2, k: 10 });
  if (surf.empty) return null;
  if (surf.method === 'IDW') smoothSurface(surf, 2);
  const x1 = surf.x0 + (surf.nx - 1) * surf.res, y1 = surf.y0 + (surf.ny - 1) * surf.res;

  /** La cota en (u, v); fuera de lo medido, la del borde más cercano (no se inventa pendiente). */
  const cota = (u, v) => {
    const z = sampleSurface(surf, u, v);
    if (Number.isFinite(z)) return z;
    const cu = Math.min(x1, Math.max(surf.x0, u)), cv = Math.min(y1, Math.max(surf.y0, v));
    const z2 = sampleSurface(surf, cu, cv);
    if (Number.isFinite(z2)) return z2;
    // el punto más cercano que sí está medido
    let mejor = null, d = Infinity;
    for (const q of pts) { const dq = (q.x - u) ** 2 + (q.y - v) ** 2; if (dq < d) { d = dq; mejor = q.z; } }
    return mejor;
  };

  const intervalo = st.contourInterval > 0 ? st.contourInterval : 0.1;
  const curvas = contours(surf, intervalo).map(c => ({ nivel: c.level, lineas: c.lines.map(l => l.map(p => [p.x, p.y])) }));
  const zs = pts.map(q => q.z);
  let cache = { clave: null, valor: null };
  let cacheSitio = { clave: null, valor: null };

  return {
    n: pts.length, fecha: proyecto.visitDate || null, metodo: surf.method, intervalo,
    // Para saber si ha cambiado (el 3D se vuelve a levantar solo si cambia algo).
    firma: `${pts.length}:${zs.reduce((t, z) => t + z, 0).toFixed(3)}:${pts.reduce((t, q) => t + q.x * 7 + q.y * 13, 0).toFixed(2)}`,
    zmin: Math.min(...zs), zmax: Math.max(...zs),
    puntos: pts.map(q => ({ u: q.x, v: q.y, z: q.z, nombre: q.label || '' })),
    cota, curvas,
    /** Las tierras de un proyecto de casa (con su caché: se pide en cada presupuesto). */
    tierras(s) {
      const clave = claveTierras(s);
      if (clave !== cache.clave) cache = { clave, valor: tierrasDe(s, cota) };
      return cache.valor;
    },
    /** Dónde poner la casa para que la rasante quede más alta (con su caché). */
    mejorSitio(s) {
      const clave = claveTierras(s);
      if (clave !== cacheSitio.clave) cacheSitio = { clave, valor: mejorSitio(s, cota) };
      return cacheSitio.valor;
    },
  };
}

// Lo que cambia las tierras: dónde va la casa, su caja, la del sótano y la subida.
function claveTierras(s) {
  const P = parcelaDe(s);
  return JSON.stringify([huella(s), huella(s, ['sotano']), P.giro, P.desdeCalle, P.desdeIzquierda, P.subida, referenciaDe(P),
    s.normativa?.retCalle, s.normativa?.retLindero, s.normativa?.retFondo, s.normativa?.muro,
    s.parcela?.catastro?.vertices?.length, s.parcela?.catastro?.entrada]);
}

/** Intersección de dos rectas (punto + dirección). */
function corte(p1, v1, p2, v2) {
  const det = v1[0] * v2[1] - v1[1] * v2[0];
  if (Math.abs(det) < 1e-9) return null;
  const t = ((p2[0] - p1[0]) * v2[1] - (p2[1] - p1[1]) * v2[0]) / det;
  return [p1[0] + v1[0] * t, p1[1] + v1[1] * t];
}

/** Un polígono convexo agrandado d metros por cada lado (da igual su sentido de giro). */
export function agrandar(poli, d) {
  if (!d) return poli.map(p => [p[0], p[1]]);
  const k = poli.length;
  const cx = poli.reduce((t, p) => t + p[0], 0) / k, cy = poli.reduce((t, p) => t + p[1], 0) / k;
  const lineas = poli.map((a, i) => {
    const b = poli[(i + 1) % k];
    const t = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(t[0], t[1]) || 1;
    let n = [t[1] / l, -t[0] / l];
    if (n[0] * ((a[0] + b[0]) / 2 - cx) + n[1] * ((a[1] + b[1]) / 2 - cy) < 0) n = [-n[0], -n[1]];
    return { p: [a[0] + n[0] * d, a[1] + n[1] * d], v: t };
  });
  return lineas.map((l, i) => corte(lineas[(i + k - 1) % k].p, lineas[(i + k - 1) % k].v, l.p, l.v) || l.p);
}
const aObj = p => p.map(([x, y]) => ({ x, y }));
const bb = pol => ({ u0: Math.min(...pol.map(p => p[0])), u1: Math.max(...pol.map(p => p[0])), v0: Math.min(...pol.map(p => p[1])), v1: Math.max(...pol.map(p => p[1])) });

/** Las cotas del terreno natural bajo la casa colocada en `c`, cada `paso` m. */
function bajoLaCasa(c, g, cota, paso = RES) {
  const casaUV = c.esquinas.map(p => aUV(g, p));
  const b = bb(casaUV), obj = aObj(casaUV);
  const out = [];
  for (let u = b.u0 + paso / 2; u < b.u1; u += paso)
    for (let v = b.v0 + paso / 2; v < b.v1; v += paso)
      if (pointInPoly(u, v, obj)) out.push(cota(u, v));
  return out;
}

/**
 * La rasante según cada forma de tomarla (REFERENCIAS), con la casa colocada en `c`:
 * la media bajo la casa, la de las esquinas, el punto medio de cada fachada y el de la
 * que da a la calle. `bajo`: las cotas bajo la casa, si ya se tienen.
 */
export function referenciasEn(c, g, cota, bajo = bajoLaCasa(c, g, cota)) {
  if (!bajo.length) return null;
  const media = bajo.reduce((t, z) => t + z, 0) / bajo.length;
  const esq = c.esquinas.map(p => cota(...aUV(g, p)));
  const porFachada = c.fachadas.map(f => ({
    id: f.id, rumbo: f.rumbo, delante: f.delante,
    z: cota(...aUV(g, [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2])),
  }));
  const calle = porFachada.find(f => f.delante === 'calle');
  return {
    media, esquinas: esq.reduce((t, z) => t + z, 0) / esq.length,
    calle: calle ? calle.z : media,
    fachadas: Math.min(...porFachada.map(f => f.z)),
    porFachada,
  };
}

/**
 * Dónde colocar la casa (sin girarla y sin salirse de los retranqueos) para que la
 * rasante, tomada como diga `s.parcela.referencia`, quede lo más alta posible: cuanto
 * más alta, más se sube la casa sin pasar de lo permitido y menos hay que excavar.
 * Devuelve { desdeCalle, desdeIzquierda, rasante, actual, gana } o null.
 */
export function mejorSitio(s, cota, paso = 0.25) {
  const ep = enParcela(s);
  if (!ep) return null;
  const { g, c } = ep;
  const metodo = referenciaDe(parcelaDe(s));
  const n = normativaDe(s);
  const h = huella(s);
  const de = cc => referenciasEn(cc, g, cota, bajoLaCasa(cc, g, cota, 0.5))?.[metodo];
  const actual = de(c);
  if (!Number.isFinite(actual)) return null;
  const sitios = [];
  // Una rejilla de sitios, con el de ahora dentro: así quedarse en su sitio de lado es posible.
  const rejilla = (desde, hasta, ahora) => {
    const out = [ahora];
    for (let x = desde; x <= hasta + 1e-9; x += paso) out.push(x);
    return out;
  };
  for (const dc of rejilla(n.retCalle, g.fondo - c.hondo, c.v0)) {
    for (const di of rejilla(0, g.frente - c.ancho, c.u0)) {
      const cc = colocar({ ...s, parcela: { ...(s.parcela || {}), desdeCalle: dc, desdeIzquierda: di } }, g, h, n);
      if (cc.cabe) sitios.push({ desdeCalle: r2(dc), desdeIzquierda: r2(di), rasante: de(cc) });
    }
  }
  const tope = Math.max(actual, ...sitios.map(x => x.rasante));
  // Si no se gana ni 2 cm, donde está. Si no, de los sitios a 2 cm del más alto, el que
  // menos se mueve de donde está: no tiene sentido llevarla 5 m por un centímetro.
  const lejos = x => Math.hypot(x.desdeCalle - c.v0, x.desdeIzquierda - c.u0);
  const mejor = tope < actual + 0.02 ? { desdeCalle: c.v0, desdeIzquierda: c.u0, rasante: actual }
    : sitios.filter(x => x.rasante >= tope - 0.02).sort((a, b) => lejos(a) - lejos(b))[0];
  return { ...mejor, rasante: r2(mejor.rasante), actual: r2(actual), gana: r2(mejor.rasante - actual), metodo };
}

/**
 * Lo que se mueve de tierra con la casa donde está: el vaciado del sótano (con su
 * holgura y sus taludes), lo que se rellena (el trasdós de los muros y la plataforma de
 * alrededor de la casa) y lo que sobra o falta. Todo en m³ de terreno sin excavar.
 */
export function tierrasDe(s, cota) {
  const ep = enParcela(s);
  if (!ep) return null;
  const { g, c } = ep;
  const alt = alturasDe(s);
  const P = parcelaDe(s);
  const subida = Math.max(0, Math.min(TIERRAS.subidaMax, Number(P.subida) || 0));
  const parcelaUV = g.pts.map(p => aUV(g, p));
  const casaUV = c.esquinas.map(p => aUV(g, p));
  const hs = huella(s, ['sotano']);
  const sotanoUV = hs.area > 0
    ? [[hs.x0, hs.y0], [hs.x0 + hs.largo, hs.y0], [hs.x0 + hs.largo, hs.y0 + hs.ancho], [hs.x0, hs.y0 + hs.ancho]].map(([x, y]) => aUV(g, c.aLocalPlano(x, y)))
    : casaUV;

  // El terreno natural bajo la casa, y la rasante de la que se sube: la media, o como
  // diga la parcela (REFERENCIAS) mientras el Ayuntamiento no lo aclare.
  const bajo = bajoLaCasa(c, g, cota);
  if (!bajo.length) return null;
  const refs = referenciasEn(c, g, cota, bajo);
  const referencia = referenciaDe(P);
  const rasante = refs[referencia];
  const esquinas = casaUV.map(([u, v]) => ({ u: r2(u), v: r2(v), z: r2(cota(u, v)) }));
  const casaObj = aObj(casaUV);

  const suelo = rasante + subida;                       // el terreno alrededor de la casa, ya allanado
  const fondo = suelo + alt.sotano - TIERRAS.losa;      // el fondo del vaciado
  const fondoPoli = agrandar(sotanoUV, TIERRAS.holgura);
  const fondoObj = aObj(fondoPoli), sotanoObj = aObj(sotanoUV), parcelaObj = aObj(parcelaUV);
  const plataforma = aObj(agrandar(casaUV, TIERRAS.plataforma));
  const hMax = Math.max(0, ...bajo.map(z => z - fondo)) + 0.5;
  const alcance = hMax * TIERRAS.talud;                 // hasta dónde llega el talud por fuera del fondo
  const zona = bb([...agrandar(fondoPoli, alcance), ...agrandar(casaUV, TIERRAS.plataforma)]);

  let excavar = 0, desmonte = 0, trasdos = 0, rellenoPlataforma = 0, area = 0;
  let profMax = 0, profSuma = 0, nFondo = 0, fueraDeParcela = 0;
  let subeMax = 0, bajaMax = 0;                       // cuánto cambia el terreno natural alrededor de la casa
  const celda = RES * RES;
  for (let u = zona.u0 + RES / 2; u < zona.u1; u += RES) {
    for (let v = zona.v0 + RES / 2; v < zona.v1; v += RES) {
      const zt = cota(u, v);
      const enFondo = pointInPoly(u, v, fondoObj);
      const dist = enFondo ? 0 : distToPoly(u, v, fondoObj);
      const zExc = fondo + dist / TIERRAS.talud;        // la cota del vaciado: el fondo, y el talud que sube
      const cava = Math.max(0, zt - zExc);
      const dentroParcela = pointInPoly(u, v, parcelaObj);
      if (cava > 0 && !dentroParcela) { fueraDeParcela += cava * celda; continue; }
      if (!dentroParcela) continue;
      excavar += cava * celda;
      if (enFondo) { profMax = Math.max(profMax, zt - fondo); profSuma += zt - fondo; nFondo++; area += celda; }
      if (pointInPoly(u, v, sotanoObj)) continue;      // ahí va el sótano: no se rellena
      const tras = zt - cava;                          // el terreno después de cavar
      if (pointInPoly(u, v, plataforma)) {
        if (!pointInPoly(u, v, casaObj)) { subeMax = Math.max(subeMax, suelo - zt); bajaMax = Math.max(bajaMax, zt - suelo); }
        const falta = suelo - tras;
        if (falta > 0) { if (cava > 0) trasdos += Math.min(falta, cava) * celda; if (falta > cava) rellenoPlataforma += (falta - Math.max(0, cava)) * celda; }
        else if (cava === 0) desmonte += -falta * celda;   // terreno más alto que la plataforma
      } else if (cava > 0) trasdos += cava * celda;   // fuera de la plataforma, se devuelve el terreno
    }
  }
  const relleno = trasdos + rellenoPlataforma;
  const sobra = excavar + desmonte - relleno;
  const vertedero = Math.max(0, sobra) * TIERRAS.esponjamiento;
  // ¿El vaciado se sale de la parcela? Entonces ese lado no admite talud: entibar o muro pantalla.
  const lados = g.lados.map(l => {
    const a = aUV(g, l.a), b = aUV(g, l.b);
    const holgura = Math.min(...fondoPoli.map(([u, v]) => {
      const t = Math.max(0, Math.min(1, ((u - a[0]) * (b[0] - a[0]) + (v - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)));
      return Math.hypot(u - (a[0] + t * (b[0] - a[0])), v - (a[1] + t * (b[1] - a[1])));
    }));
    return { tipo: l.tipo, holgura: r2(holgura), cabeTalud: holgura >= alcance + 0.3 };
  });
  return {
    rasante: r2(rasante), subida: r2(subida), suelo: r2(suelo), fondo: r2(fondo),
    referencia,
    referencias: { media: r2(refs.media), calle: r2(refs.calle), esquinas: r2(refs.esquinas), fachadas: r2(refs.fachadas),
      porFachada: refs.porFachada.map(f => ({ ...f, z: r2(f.z) })) },
    plantaBaja: r2(suelo + alt.suelo),
    // La cornisa medida desde el terreno ya subido y desde la rasante sin subir.
    cornisa: { desdeSuelo: r2(alt.cornisa), desdeRasante: r2(alt.cornisa + subida) },
    subeMax: r2(subeMax), bajaMax: r2(bajaMax),
    bajoCasa: { min: r2(Math.min(...bajo)), max: r2(Math.max(...bajo)), desnivel: r2(Math.max(...bajo) - Math.min(...bajo)) },
    esquinas,
    excavar: Math.round(excavar), desmonte: Math.round(desmonte),
    trasdos: Math.round(trasdos), rellenoPlataforma: Math.round(rellenoPlataforma), relleno: Math.round(relleno),
    sobra: Math.round(sobra), falta: Math.round(Math.max(0, -sobra)),
    vertedero: Math.round(vertedero), camiones: Math.ceil(vertedero / TIERRAS.camion),
    profundidad: { media: nFondo ? r2(profSuma / nFondo) : 0, max: r2(profMax) },
    areaFondo: Math.round(area), alcanceTalud: r1(alcance),
    lados, fueraDeParcela: Math.round(fueraDeParcela),
  };
}

/**
 * La altura del terreno para el 3D, en metros sobre la plataforma de la casa (donde
 * apoya: y = 0). Dentro de la plataforma, llano; a 1,5 m de ella ya es el terreno de tu
 * levantamiento, y entre medias se funde (un talud suave). Recibe un punto local [x, y].
 * null sin levantamiento o sin parcela.
 */
export function alturaRelativa(s, terreno, transicion = 1.5) {
  if (!terreno) return null;
  const ep = enParcela(s);
  const x = ep && terreno.tierras(s);
  if (!x) return null;
  const { g, c } = ep;
  const plataforma = aObj(agrandar(c.esquinas.map(p => aUV(g, p)), TIERRAS.plataforma));
  return p => {
    const [u, v] = aUV(g, p);
    if (pointInPoly(u, v, plataforma)) return 0;
    const k = Math.min(1, distToPoly(u, v, plataforma) / transicion);
    return (terreno.cota(u, v) - x.suelo) * k;
  };
}

/** Las curvas de nivel, pasadas del marco de la parcela (u, v) a coordenadas locales. */
export function curvasEnLocal(terreno, g) {
  return terreno.curvas.map(c => ({ nivel: c.nivel, lineas: c.lineas.map(l => l.map(([u, v]) => deUV(g, u, v))) }));
}
