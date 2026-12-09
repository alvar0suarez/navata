// plano.js — el plano por plantas, en SVG: editor y visor.
//
// Siempre visto desde la calle: con la parcela, la fachada de la calle queda abajo (o a
// la izquierda, si se gira) y cada lado dice qué tiene delante (la calle, el jardín, el
// lindero de cada lado) y a cuánto está; la puerta de casa va marcada. El norte, en
// pequeño, para el sol. Sin parcela, el largo de la casa va de arriba abajo en el móvil.
//
// Editar: toca una estancia para elegirla (todas sus piezas, si es en L) y arrástrala;
// cada lado de la pieza elegida tiene su asa para estirarlo y cada esquina la suya. Al
// mover o estirar, se pega a los bordes de las demás estancias, a los de la planta de
// abajo o arriba (para que los muros caigan unos sobre otros) y, si no, a 10 cm; las
// guías marcan a qué se ha pegado y las cotas dicen a cuánto queda de lo de alrededor.
//
// Visor: capas (cotas, anchos de paso, muros con sus puertas, ventanas, muebles…, en
// visor.js), medir con el dedo (se pega a esquinas y bordes) y zoom con dos dedos o la
// rueda; con zoom, un dedo fuera de las estancias desplaza, y dos toques seguidos en el
// fondo vuelven a verlo entero. Revisión (ajuste.js, ia.js): lo propuesto encima de lo
// de ahora, con cada cambio numerado donde pasa.

import { areaEstancia, solape } from './calculo.js';
import { esc } from '../util.js';
import { tabiquesDe } from './interior.js';
import { anchosDePaso, tabiquesEnPlano, contornoDe, huecosEnPlano, esquinasMueble, imanes, ajustar, alinear, medida, PASO, TEXTO_PASO } from './visor.js';
import { diferenciasPlanta } from './versiones.js';
import { estanciaDe, mismaEstancia, piezasDe, mayorDe, areaPiezas, cajaPiezas } from './piezas.js';

const PASO_AJUSTE = 0.1; // ajuste (m)
const MIN = 0.6;         // lado mínimo de una estancia (m)
const MARGEN = 1.5;      // aire alrededor del dibujo (m): ahí van las cotas generales y qué hay a cada lado
const ZOOM_MAX = 8;
const IMAN_PX = 11;      // a cuántos píxeles de un borde se pega lo que mueves

const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;
const ajusta = v => r2(Math.round(v / PASO_AJUSTE) * PASO_AJUSTE);
const num = (v, d = 1) => v.toFixed(d).replace('.', ',');
const m2 = v => num(v, 2);
export const LADO_TXT = { calle: 'Calle', fondo: 'Jardín', izquierda: 'Lindero izquierdo', derecha: 'Lindero derecho' };

/**
 * Cómo se pasa del plano (x a lo largo, y a lo ancho) al dibujo (x a la derecha, y hacia
 * abajo) con la fachada `f` abajo (0: y = 0; 1: x máxima; 2: y máxima; 3: x = 0). Siempre
 * un giro, nunca un espejo: lo que en la parcela está a la izquierda de quien entra desde
 * la calle queda a la izquierda en el dibujo. Pura; se prueba en test/plano.test.mjs.
 */
export function transformacion(f, { X0, X1, Y0, Y1 }) {
  const T = [
    { pt: (x, y) => [x - X0, Y1 - y], de: (px, py) => [px + X0, Y1 - py], d: (dx, dy) => [dx, -dy], W: X1 - X0, H: Y1 - Y0 },
    { pt: (x, y) => [y - Y0, x - X0], de: (px, py) => [py + X0, px + Y0], d: (dx, dy) => [dy, dx], W: Y1 - Y0, H: X1 - X0 },
    { pt: (x, y) => [X1 - x, y - Y0], de: (px, py) => [X1 - px, py + Y0], d: (dx, dy) => [-dx, dy], W: X1 - X0, H: Y1 - Y0 },
    { pt: (x, y) => [Y1 - y, X1 - x], de: (px, py) => [X1 - py, Y1 - px], d: (dx, dy) => [-dy, -dx], W: Y1 - Y0, H: X1 - X0 },
  ][((f % 4) + 4) % 4];
  // qué fachada queda en cada lado del dibujo
  const lados = { abajo: f, arriba: (f + 2) % 4, izquierda: (f + 3) % 4, derecha: (f + 1) % 4 };
  return { ...T, f, lados };
}

/** La fachada que va abajo: la de la calle (o, con la calle a la izquierda, la del lindero derecho). */
export function fachadaAbajo(fachadas, calleIzquierda = false) {
  if (!Array.isArray(fachadas)) return null;
  const quiere = calleIzquierda ? 'derecha' : 'calle';
  const i = fachadas.findIndex(x => x?.delante === quiere);
  return i >= 0 ? i : null;
}

/**
 * @param {SVGSVGElement} svg
 * @param {{estado: () => object, planta: () => string, seleccion: () => (string|null),
 *          alElegir: (id: string|null) => void, alMover: (fin: boolean) => void,
 *          antesDeMover?: () => void, capas?: () => object,
 *          parcela?: () => ({c, huecos, muebles: (planta) => Array}|null),
 *          fachadas?: () => (Array|null), lindes?: () => (object|null), norte?: () => (number|null),
 *          calleIzquierda?: () => boolean, alGirar?: (izq: boolean) => void,
 *          revision?: () => ({plano, cambios, elegido}|null), alTocarCambio?: (n: number) => void,
 *          editando?: () => boolean, activo?: () => boolean, alZoom?: (z: number) => void}} o
 */
export function crearPlano(svg, o) {
  let vertical = null;   // sin parcela: null, lo decide el ancho de la pantalla
  let calleIzq = o.calleIzquierda?.() ?? false;
  let ampliado = false;  // la parcela: false, todo el dibujo cabe en pantalla
  let arr = null;        // arrastre de una estancia (o de un asa) en curso
  let lim = null;        // límites del dibujo, fijos mientras se arrastra
  let tr = null;         // la transformación en uso
  let base = { W: 10, H: 10 };
  const zoom = { z: 1, cx: null, cy: null };
  let medir = false;
  let medidas = [];      // [{a, b}] en el plano
  let midiendo = null;   // {a, b, iman}
  let piezaActiva = null; // la pieza de la estancia elegida que tiene las asas
  let guias = [];         // [{eje: 'x'|'y', v, otra}] a lo que se ha pegado
  const punteros = new Map();
  let pinza = null, pan = null;
  let toqueFondo = { t: 0, x: 0, y: 0 };
  let movidoFondo = false;

  const activo = () => (o.activo ? o.activo() : true);
  const capas = () => (o.capas ? o.capas() : {});
  const esVertical = () => vertical ?? (svg.parentElement.clientWidth < 600);
  const enRevision = () => !!o.revision?.();
  const fAbajo = () => fachadaAbajo(o.fachadas?.(), calleIzq) ?? (esVertical() ? 1 : 0);

  function limites() {
    const todas = o.estado().plano.plantas.flatMap(p => p.estancias);
    const rev = o.revision?.();
    const mas = rev ? rev.plano.plantas.flatMap(p => p.estancias) : [];
    const xs = [...todas, ...mas].flatMap(e => [e.x, e.x + e.w]), ys = [...todas, ...mas].flatMap(e => [e.y, e.y + e.h]);
    const X0 = Math.min(0, ...xs) - MARGEN, X1 = Math.max(10, ...xs) + MARGEN;
    const Y0 = Math.min(0, ...ys) - MARGEN, Y1 = Math.max(7.5, ...ys) + MARGEN;
    return { X0, X1, Y0, Y1 };
  }

  // plano (x a lo largo, y a lo ancho) → dibujo
  const pt = (x, y) => tr.pt(x, y).map(r3);
  const dePt = (px, py) => tr.de(px, py);
  const aMundo = (dx, dy) => { const [a, b] = tr.d(dx, dy); return { dx: a, dy: b }; };
  function rect(e) {
    const a = pt(e.x, e.y), b = pt(e.x + e.w, e.y + e.h);
    return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) };
  }
  /** Del rectángulo del dibujo al del plano. */
  function rectPlano(r) {
    const a = dePt(r.x, r.y), b = dePt(r.x + r.w, r.y + r.h);
    return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) };
  }

  function dibujoEn(x, y) {
    const p = svg.createSVGPoint();
    p.x = x; p.y = y;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  const punto = ev => dibujoEn(ev.clientX, ev.clientY);
  /** Cuántos metros del dibujo hay en un píxel de la pantalla. */
  const metroPorPx = () => {
    const vb = svg.viewBox.baseVal, w = svg.clientWidth || 1, h = svg.clientHeight || 1;
    return vb && vb.width ? Math.max(vb.width / w, vb.height / h) : 0.02;
  };

  // ── la vista: lo que se ve del dibujo ──
  function ponerVista() {
    const { W, H } = base;
    if (zoom.z <= 1.001) {
      zoom.z = 1; zoom.cx = W / 2; zoom.cy = H / 2;
      svg.setAttribute('viewBox', `0 0 ${r3(W)} ${r3(H)}`);
      return;
    }
    const w = W / zoom.z, h = H / zoom.z;
    zoom.cx = Math.min(Math.max(zoom.cx ?? W / 2, w / 2), W - w / 2);
    zoom.cy = Math.min(Math.max(zoom.cy ?? H / 2, h / 2), H - h / 2);
    svg.setAttribute('viewBox', `${r3(zoom.cx - w / 2)} ${r3(zoom.cy - h / 2)} ${r3(w)} ${r3(h)}`);
  }
  /** Deja el punto del dibujo `d` debajo del punto de la pantalla (cx, cy). */
  function anclar(d, cx, cy) {
    ponerVista();
    const q = dibujoEn(cx, cy);
    zoom.cx += d.x - q.x; zoom.cy += d.y - q.y;
    ponerVista();
  }
  function ponerZoom(z, d, cx, cy) {
    zoom.z = Math.min(ZOOM_MAX, Math.max(1, z));
    anclar(d, cx, cy);
    svg.dataset.zoom = r2(zoom.z);
    o.alZoom?.(zoom.z);
  }

  // ── piezas del dibujo ──
  const linea = (p, q, cls, extra = '') => {
    const A = pt(...p), B = pt(...q);
    return `<line class="${cls}" x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}"${extra}/>`;
  };
  const poli = (ps, cls, cerrado = true) => `<${cerrado ? 'polygon' : 'polyline'} class="${cls}" points="${ps.map(p => pt(...p).join(',')).join(' ')}"/>`;

  /** Una cota de a a b (plano) con su texto (en medio, o en `pos` de 0 a 1); k: escala según el zoom. */
  function cota(a, b, texto, cls, k, dataset = '', pos = 0.5) {
    const A = pt(...a), B = pt(...b);
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1;
    const n = [-dy / L * 0.11 * k, dx / L * 0.11 * k];
    const tick = P => `<line x1="${r3(P[0] - n[0])}" y1="${r3(P[1] - n[1])}" x2="${r3(P[0] + n[0])}" y2="${r3(P[1] + n[1])}"/>`;
    const fs = r3(0.26 * k);
    // el texto, a lo largo de la cota y nunca boca abajo, como en un plano de verdad
    let ang = Math.atan2(dy, dx) * 180 / Math.PI;
    if (ang > 90) ang -= 180; else if (ang <= -90) ang += 180;
    const tx = r3(A[0] + dx * pos), ty = r3(A[1] + dy * pos);
    return `<g class="cota ${cls}"${dataset} style="stroke-width:${r3(0.025 * k)}px"><line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}"/>${tick(A)}${tick(B)}
      <text x="${tx}" y="${ty}"${Math.abs(ang) > 0.5 ? ` transform="rotate(${r2(ang)} ${tx} ${ty})"` : ''} style="font-size:${fs}px;stroke-width:${r3(fs * 0.3)}px">${esc(texto)}</text></g>`;
  }

  function etiqueta(e, r, area = areaEstancia(e)) {
    const lado = Math.min(r.w, r.h);
    const fs = Math.max(0.24, Math.min(0.42, lado * 0.2));
    const cabe = Math.max(3, Math.floor(r.w / (fs * 0.56)));
    const nombre = e.nombre.length > cabe ? e.nombre.slice(0, cabe - 1) + '…' : e.nombre;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const txtArea = e.tipo === 'hueco' ? '' :
      `<text class="sala-area" x="${cx}" y="${cy + fs * 0.75}" style="font-size:${fs * 0.85}px">${num(area)} m²</text>`;
    return `<text class="sala-nombre" x="${cx}" y="${cy - (txtArea ? fs * 0.2 : -fs * 0.3)}" style="font-size:${fs}px">${esc(nombre)}</text>${txtArea}`;
  }

  /** El borde de fuera de una estancia en varias piezas: sin las líneas entre ellas. */
  function bordeDe(ps) {
    const segs = [];
    for (const p of ps) {
      const lados = [
        { eje: 'y', v: p.y, a: p.x, b: p.x + p.w }, { eje: 'y', v: p.y + p.h, a: p.x, b: p.x + p.w },
        { eje: 'x', v: p.x, a: p.y, b: p.y + p.h }, { eje: 'x', v: p.x + p.w, a: p.y, b: p.y + p.h },
      ];
      for (const l of lados) {
        let tramos = [[l.a, l.b]];
        for (const q of ps) {
          if (q === p) continue;
          const tapa = l.eje === 'y'
            ? (Math.abs(q.y - l.v) < 0.01 || Math.abs(q.y + q.h - l.v) < 0.01) ? [q.x, q.x + q.w] : null
            : (Math.abs(q.x - l.v) < 0.01 || Math.abs(q.x + q.w - l.v) < 0.01) ? [q.y, q.y + q.h] : null;
          if (!tapa) continue;
          tramos = tramos.flatMap(([a, b]) => {
            const c = Math.max(a, tapa[0]), d = Math.min(b, tapa[1]);
            if (d <= c + 1e-6) return [[a, b]];
            return [[a, c], [d, b]].filter(([x, y]) => y - x > 0.01);
          });
        }
        for (const [a, b] of tramos) segs.push(l.eje === 'y' ? [[a, l.v], [b, l.v]] : [[l.v, a], [l.v, b]]);
      }
    }
    return segs;
  }

  /** Las estancias de la planta en uso (o las propuestas, en una revisión). */
  const estanciasEn = (s, pid) => {
    const rev = o.revision?.();
    if (rev) return rev.plano.plantas.find(p => p.id === pid)?.estancias || [];
    return s.plano.plantas.find(p => p.id === pid)?.estancias || [];
  };

  function pintar() {
    const s = o.estado();
    const pid = o.planta();
    const plantas = s.plano.plantas;
    if (!arr || !lim) lim = limites();
    tr = transformacion(fAbajo(), lim);
    base = { W: tr.W, H: tr.H };
    ponerVista();
    const rev = o.revision?.() || null;
    svg.classList.toggle('vertical', tr.H > tr.W);
    svg.classList.toggle('midiendo', medir);
    svg.classList.toggle('revisando', !!rev);
    svg.classList.toggle('editando', !!o.editando?.());
    svg.classList.toggle('moviendo', !!arr);
    svg.dataset.abajo = String(tr.f);
    const fach = o.fachadas?.() || null;
    svg.dataset.calle = fach ? (calleIzq ? 'izquierda' : 'abajo') : '';
    const C = capas();
    const k = 1 / zoom.z;  // lo que no es la casa (textos de cotas, medidas) se ve igual con zoom
    const actuales = plantas.find(p => p.id === pid)?.estancias || [];
    const es = estanciasEn(s, pid);
    const muro = s.normativa?.muro ?? 0.3;
    const contorno = contornoDe(es, muro);
    const ep = ((C.ventanas || C.muebles) && pid !== 'sotano') || pid === 'baja' ? o.parcela?.() : null;

    let h = `<defs><pattern id="rayado" width="0.4" height="0.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="0.4" class="raya"/></pattern></defs>`;

    // rejilla de 1 m, más marcada cada 5 m
    if (C.rejilla !== false) {
      h += '<g class="deco capa-rejilla" data-capa="rejilla">';
      for (let x = Math.ceil(lim.X0); x <= lim.X1; x++) h += linea([x, lim.Y0], [x, lim.Y1], `rej${x % 5 ? '' : ' cinco'}`);
      for (let y = Math.ceil(lim.Y0); y <= lim.Y1; y++) h += linea([lim.X0, y], [lim.X1, y], `rej${y % 5 ? '' : ' cinco'}`);
      h += '</g>';
    }

    // la otra planta, en fantasma, para alinear: sus muros se ven y lo que mueves se pega a ellos
    if (C.otra !== false) {
      const otra = pid === 'alta' ? 'baja' : pid === 'baja' ? 'alta' : 'baja';
      h += '<g class="deco" data-capa="otra">';
      for (const e of plantas.find(p => p.id === otra)?.estancias || []) {
        const r = rect(e);
        h += `<rect class="fantasma${e.tipo === 'hueco' ? ' hueco' : ''}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`;
      }
      h += '</g>';
    }

    // Comparando con otra versión: la otra debajo, que aparece al mover «Antes ↔ Ahora».
    // En una revisión, lo de ahora debajo y lo propuesto encima.
    const cmp = rev ? null : (o.comparar?.() || null);
    const otras = rev ? actuales : cmp ? cmp.plano?.plantas?.find(p => p.id === pid)?.estancias || [] : [];
    const dif = rev || cmp ? diferenciasPlanta(otras, es) : null;
    const mezcla = cmp ? Math.min(1, Math.max(0, cmp.mezcla ?? 0.5)) : 0;
    if (cmp) {
      h += `<g class="deco version-otra" data-capa="version" style="opacity:${r2(mezcla)}">`;
      for (const e of otras) {
        const r = rect(e);
        h += `<g class="t-${e.tipo}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/></g>`;
      }
      h += '</g>';
    }

    // estancias: cada pieza, con la estancia a la que pertenece; las de varias piezas, sin línea entre ellas
    const sel = rev || cmp ? null : o.seleccion();
    const atenua = cmp ? ` style="opacity:${r2(1 - mezcla * 0.85)}"` : '';
    const choca = new Set();
    for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
      if (!mismaEstancia(es[i], es[j]) && solape(es[i], es[j]) > 0.01) { choca.add(es[i].id); choca.add(es[j].id); }
    }
    const varias = new Set(es.filter(e => e.de).map(e => e.de));
    for (const e of es) {
      const r = rect(e);
      const est = estanciaDe(e);
      const compuesta = varias.has(est);
      h += `<g class="sala t-${e.tipo}${est === sel ? ' sel' : ''}${choca.has(e.id) ? ' choca' : ''}${compuesta ? ' pieza' : ''}${e.id === piezaActiva && est === sel ? ' activa' : ''}" data-id="${e.id}" data-estancia="${esc(est)}"${atenua}>
        <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"${e.tipo === 'hueco' ? ' fill="url(#rayado)"' : ''}/></g>`;
    }
    for (const id of varias) {
      const ps = piezasDe(es, id);
      if (ps.length < 2) continue;
      h += `<g class="borde-pieza${id === sel ? ' sel' : ''}${ps.some(p => choca.has(p.id)) ? ' choca' : ''}" data-borde="${esc(id)}">${bordeDe(ps).map(([a, b]) => linea(a, b, '')).join('')}</g>`;
    }

    // muros de fachada, tabiques y puertas
    const tab = C.tabiques || C.paso ? tabiquesDe(es).tabiques : [];
    if (C.tabiques && contorno) {
      const { x0, y0, x1, y1 } = contorno;
      const caja = (a, b, c, d) => {
        const p = [[a, b], [c, b], [c, d], [a, d]].map(q => pt(...q));
        return `M${p.map(q => q.join(' ')).join(' L')} Z`;
      };
      h += `<g class="deco" data-capa="tabiques"><path class="muro-fachada" fill-rule="evenodd" d="${caja(x0, y0, x1, y1)} ${caja(x0 + muro, y0 + muro, x1 - muro, y1 - muro)}"/>`;
      for (const t of tabiquesEnPlano(es, tab)) {
        if (t.tipo === 'abierto') continue;
        const cls = t.tipo === 'barandilla' ? 'tab barandilla' : 'tab';
        for (const [p, q] of t.tramos) h += linea(p, q, cls);
        const pu = t.puerta;
        if (pu && pu.tipo === 'puerta') {
          const v = [(pu.p1[0] - pu.p0[0]) / pu.ancho, (pu.p1[1] - pu.p0[1]) / pu.ancho];
          const arco = Array.from({ length: 9 }, (_, i) => {
            const a = (i / 8) * Math.PI / 2;
            return [pu.p0[0] + pu.ancho * (Math.cos(a) * v[0] + Math.sin(a) * pu.hacia[0]), pu.p0[1] + pu.ancho * (Math.cos(a) * v[1] + Math.sin(a) * pu.hacia[1])];
          });
          h += `<g class="puerta-plano" data-puerta="${esc(t.entre.join('-'))}" data-ancho="${pu.ancho}">${linea(pu.p0, arco[8], 'hoja')}${poli(arco, 'giro', false)}</g>`;
        }
      }
      h += '</g>';
    }

    // ventanas y la puerta de la casa; la puerta, siempre, con su rótulo: es por donde te sitúas
    if (ep?.c && contorno) {
      h += '<g class="deco" data-capa="ventanas">';
      for (const v of huecosEnPlano(ep.huecos, ep.c, pid, muro)) {
        const n = v.fuera.map(x => x * muro / 2);
        const quad = [[v.a[0] - n[0], v.a[1] - n[1]], [v.b[0] - n[0], v.b[1] - n[1]], [v.b[0] + n[0], v.b[1] + n[1]], [v.a[0] + n[0], v.a[1] + n[1]]];
        if (v.tipo === 'puerta') {
          // el rótulo, por dentro, junto a la puerta: por fuera chocaría con lo que hay a ese lado
          const c = [(v.a[0] + v.b[0]) / 2 - v.fuera[0] * (v.ancho + 0.35), (v.a[1] + v.b[1]) / 2 - v.fuera[1] * (v.ancho + 0.35)];
          const q = pt(...c);
          h += `<g class="puerta-casa" data-hueco="puerta">${poli(quad, 'hueco-muro')}${linea(v.a, [v.a[0] - v.fuera[0] * v.ancho, v.a[1] - v.fuera[1] * v.ancho], 'hoja')}
            <text class="rotulo-puerta" data-rotulo="puerta" x="${q[0]}" y="${q[1]}" style="font-size:${r3(0.28 * Math.sqrt(k))}px">Puerta</text></g>`;
        } else if (C.ventanas) {
          h += `<g class="ventana-plano" data-hueco="${esc(v.tipo)}">${poli(quad, 'hueco-muro')}${linea(v.a, v.b, 'vidrio')}</g>`;
        }
      }
      h += '</g>';
    }

    // muebles
    if (C.muebles && ep?.c && !rev) {
      h += '<g class="deco" data-capa="muebles">';
      for (const m of ep.muebles(pid)) h += `<g class="mueble m-${esc(m.tipo)}">${poli(esquinasMueble(m), 'mueble-forma')}</g>`;
      h += '</g>';
    }

    // nombres y m²: una vez por estancia, en su pieza más grande
    if (C.nombres !== false) {
      h += '<g class="deco" data-capa="nombres">';
      const vistas = new Set();
      for (const e of es) {
        const id = estanciaDe(e);
        if (vistas.has(id)) continue;
        vistas.add(id);
        const ps = piezasDe(es, e.id);
        const mayor = mayorDe(ps);
        h += `<g class="sala-texto t-${e.tipo}">${etiqueta({ ...mayor, nombre: ps[0].nombre }, rect(mayor), areaPiezas(ps))}</g>`;
      }
      h += '</g>';
    }

    // cotas: las de cada estancia, por dentro, y las generales, por fuera
    if (C.cotas && es.length) {
      h += '<g class="deco" data-capa="cotas">';
      const d = 0.32 * k;
      for (const e of es) {
        if (e.tipo === 'hueco') continue;
        if (e.w >= 0.9) h += cota([e.x, e.y + e.h - d], [e.x + e.w, e.y + e.h - d], m2(e.w), 'interior', k, ` data-cota="${e.id}-x"`, 0.25);
        if (e.h >= 0.9) h += cota([e.x + d, e.y], [e.x + d, e.y + e.h], m2(e.h), 'interior', k, ` data-cota="${e.id}-y"`, 0.25);
      }
      if (contorno) {
        const f = 0.4;
        h += cota([contorno.x0, contorno.y0 - f], [contorno.x1, contorno.y0 - f], `${m2(contorno.largo)} m`, 'general', k, ' data-cota="largo"');
        h += cota([contorno.x0 - f, contorno.y0], [contorno.x0 - f, contorno.y1], `${m2(contorno.fondo)} m`, 'general', k, ' data-cota="fondo"');
      }
      h += '</g>';
    }

    // anchos de paso: lo libre de cada pasillo, y las puertas que se quedan cortas
    if (C.paso) {
      h += '<g class="deco" data-capa="paso">';
      for (const a of anchosDePaso(es, tab)) {
        h += cota(a.a, a.b, `${m2(a.libre)} m`, `paso paso-${a.estado}`, k, ` data-paso="${a.id}" data-libre="${a.libre}" data-estado="${a.estado}"`);
      }
      for (const t of tabiquesEnPlano(es, tab)) {
        const pu = t.puerta;
        if (!pu || pu.tipo !== 'puerta' || pu.ancho >= PASO.puerta) continue;
        const c = [(pu.p0[0] + pu.p1[0]) / 2, (pu.p0[1] + pu.p1[1]) / 2];
        const q = pt(...c);
        h += `<text class="puerta-corta" data-puerta-corta="${pu.ancho}" x="${q[0]}" y="${q[1]}" style="font-size:${r3(0.24 * k)}px;stroke-width:${r3(0.07 * k)}px">${m2(pu.ancho)}</text>`;
      }
      h += '</g>';
    }

    // lo que cambia, siempre a la vista al comparar o al revisar: nuevas en verde, quitadas en
    // rojo, cambiadas en ámbar (con dónde estaban, a trazos)
    if (dif) {
      const caja = (e, cls, extra = '') => { const r = rect(e); return `<rect class="${cls}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"${extra}/>`; };
      h += '<g class="deco diferencias" data-capa="diferencias">';
      if (mezcla > 0.5) for (const e of otras) h += `<g class="sala-texto t-${e.tipo}" style="opacity:${r2((mezcla - 0.5) * 2)}">${etiqueta(e, rect(e))}</g>`;
      for (const e of dif.nuevas) h += caja(e, 'dif-nueva', ` data-dif="nueva" data-dif-id="${esc(e.id)}"`);
      for (const e of dif.quitadas) h += caja(e, 'dif-quitada', ` data-dif="quitada" data-dif-id="${esc(e.id)}"`);
      for (const c of dif.cambiadas) {
        if (c.movida > 0.005 || c.tam) h += caja(c.antes, 'dif-antes');
        h += caja(c.ahora, 'dif-cambiada', ` data-dif="cambiada" data-dif-id="${esc(c.ahora.id)}"`);
      }
      h += '</g>';
    }

    // revisión: cada cambio, con su número, donde pasa
    if (rev) {
      h += '<g class="deco cambios" data-capa="cambios">';
      const fs = r3(0.34 * Math.sqrt(k));
      const puestos = [];
      const piezasCon = id => (es.some(e => e.id === id) ? piezasDe(es, id) : piezasDe(actuales, id));
      for (const c of rev.cambios.filter(x => x.planta === pid)) {
        const ps = c.ids.flatMap(piezasCon);
        if (!ps.length && !c.zona) continue;
        let q;
        if (c.zona) q = pt(c.zona.x + c.zona.w / 2, c.zona.y + c.zona.h / 2); // donde pasa
        else {
          // en la esquina de arriba a la izquierda (como se ve) de la primera: su nombre va en el centro
          const p0 = piezasCon(c.ids[0]);
          const b = cajaPiezas(p0.length ? p0 : ps);
          const v = [[b.x0, b.y0], [b.x1, b.y1]].map(x => pt(...x));
          const [x0, x1] = [Math.min(v[0][0], v[1][0]), Math.max(v[0][0], v[1][0])];
          const [y0, y1] = [Math.min(v[0][1], v[1][1]), Math.max(v[0][1], v[1][1])];
          q = [x1 - x0 > fs * 3.4 ? x0 + fs * 1.6 : (x0 + x1) / 2, y1 - y0 > fs * 3.4 ? y0 + fs * 1.6 : (y0 + y1) / 2];
        }
        // que no caigan dos números en el mismo sitio
        while (puestos.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < fs * 2.2)) q = [q[0] + fs * 2.4, q[1]];
        puestos.push(q);
        const cls = `cambio${c.aplicado ? '' : ' aviso'}${rev.elegido === c.n ? ' elegido' : ''}`;
        if (rev.elegido === c.n) for (const p of c.zona ? [c.zona] : ps) { const r = rect(p); h += `<rect class="cambio-marco" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`; }
        h += `<g class="${cls}" data-cambio="${c.n}"><circle cx="${q[0]}" cy="${q[1]}" r="${fs * 1.05}"/>
          <text x="${q[0]}" y="${r3(q[1] + fs * 0.36)}" style="font-size:${fs}px">${c.n}</text></g>`;
      }
      h += '</g>';
    }

    // la estancia elegida: un asa en cada lado y en cada esquina de su pieza activa
    const se = rev || cmp ? null : (es.find(e => e.id === piezaActiva && estanciaDe(e) === sel) || es.find(e => e.id === sel));
    if (se && !medir && sel) {
      if (piezaActiva !== se.id) piezaActiva = se.id;
      const r = rect(se);
      const ra = r3(Math.max(0.13, 0.2 * Math.sqrt(k))), rh = r3(Math.max(0.36, 0.55 * Math.sqrt(k)));
      const asas = [
        ['l', r.x, r.y + r.h / 2], ['r', r.x + r.w, r.y + r.h / 2], ['t', r.x + r.w / 2, r.y], ['b', r.x + r.w / 2, r.y + r.h],
        ['lt', r.x, r.y], ['rt', r.x + r.w, r.y], ['lb', r.x, r.y + r.h], ['rb', r.x + r.w, r.y + r.h],
      ];
      h += '<g class="asas">';
      for (const [lado, x, y] of asas) {
        const esquina = lado.length === 2;
        const forma = esquina ? `<circle class="asa-ver" cx="${x}" cy="${y}" r="${ra}"/>`
          : (lado === 'l' || lado === 'r')
            ? `<rect class="asa-ver lado" x="${r3(x - ra * 0.55)}" y="${r3(y - ra * 1.8)}" width="${r3(ra * 1.1)}" height="${r3(ra * 3.6)}" rx="${r3(ra * 0.5)}"/>`
            : `<rect class="asa-ver lado" x="${r3(x - ra * 1.8)}" y="${r3(y - ra * 0.55)}" width="${r3(ra * 3.6)}" height="${r3(ra * 1.1)}" rx="${r3(ra * 0.5)}"/>`;
        h += `<g class="asa${esquina ? ' esquina' : ''}" data-asa="${se.id}" data-lado="${lado}"><circle class="asa-toque" cx="${x}" cy="${y}" r="${rh}"/>${forma}</g>`;
      }
      h += '</g>';
    }

    // al mover o estirar: a qué se ha pegado (guías) y a cuánto queda de lo de alrededor
    if (arr?.movido) {
      h += '<g class="deco" data-capa="guias">';
      for (const g of guias) {
        const [a, b] = g.eje === 'x' ? [[g.v, lim.Y0], [g.v, lim.Y1]] : [[lim.X0, g.v], [lim.X1, g.v]];
        h += linea(a, b, `guia${g.otra ? ' otra' : ''}`, ` data-guia="${g.eje}"`);
      }
      h += '</g>';
      h += distancias(es, k);
    }

    // Qué hay a cada lado de la casa (con la parcela): la calle, el jardín y los linderos, y a cuánto.
    if (fach && C.orientacion !== false) {
      const lindes = o.lindes?.() || {};
      const fs = r3(0.3 * Math.sqrt(k));
      const sitio = {
        abajo: [base.W / 2, base.H - 0.35, 0], arriba: [base.W / 2, 0.55, 0],
        izquierda: [0.45, base.H / 2, -90], derecha: [base.W - 0.45, base.H / 2, 90],
      };
      for (const [donde, [x, y, giro]] of Object.entries(sitio)) {
        const f = fach[tr.lados[donde]];
        if (!f) continue;
        const d = lindes[f.delante];
        const txt = `${LADO_TXT[f.delante] || f.rumbo}${Number.isFinite(d) ? ` · a ${num(d, 2)} m` : ''} · ${f.rumbo}`;
        h += `<text class="rumbo-plano deco lado-${esc(f.delante)}" data-lado-plano="${esc(f.delante)}" data-donde="${donde}" x="${r3(x)}" y="${r3(y)}"${giro ? ` transform="rotate(${giro} ${r3(x)} ${r3(y)})"` : ''} style="font-size:${fs}px">${esc(txt)}</text>`;
      }
    }

    // Norte, en pequeño: con la parcela, el de verdad; sin ella, se supone que la fachada y = 0 mira al sur.
    if (C.orientacion !== false) {
      const phi = o.norte?.() ?? 0;
      // el eje y del plano apunta al acimut phi; en el dibujo, hacia donde lleva un paso de +y
      const p0 = tr.pt(0, 0), p1 = tr.pt(0, 1);
      const angY = Math.atan2(p1[0] - p0[0], -(p1[1] - p0[1])) * 180 / Math.PI; // desde «arriba», a derechas
      const rot = Math.round((angY - phi) * 10) / 10;
      const n = { x: base.W - 0.75, y: 0.75 };
      h += `<g class="norte deco" transform="translate(${n.x} ${n.y}) rotate(${rot}) scale(0.62)">
        <circle class="norte-fondo" r="0.72"/>
        <path d="M0 -0.55 L0.28 0.3 L0 0.15 L-0.28 0.3 Z"/>
        <text x="0" y="-0.7" transform="rotate(${-rot} 0 -0.7)">N</text></g>`;
    }

    // lo que has medido
    const todas = midiendo ? [...medidas, midiendo] : medidas;
    if (todas.length) {
      h += '<g class="deco" data-capa="medidas">';
      todas.forEach((x, i) => {
        const md = medida(x.a, x.b);
        const texto = md.diagonal ? `${m2(md.largo)} m (${m2(md.dx)} × ${m2(md.dy)})` : `${m2(md.largo)} m`;
        h += cota(x.a, x.b, texto, `medida${x === midiendo ? ' viva' : ''}`, k, ` data-medida="${i}" data-largo="${md.largo}"`);
      });
      if (midiendo?.iman && midiendo.iman !== 'libre') {
        const q = pt(...midiendo.b);
        h += `<circle class="iman" cx="${q[0]}" cy="${q[1]}" r="${r3(0.12 * k)}"/>`;
      }
      h += '</g>';
    }

    svg.innerHTML = h;
    svg.classList.toggle('comparando', !!cmp);
    svg.dataset.zoom = r2(zoom.z);
    svg.dataset.medidas = String(medidas.length);
  }

  /** A cuánto queda la estancia que mueves de lo que tiene a cada lado (o de la fachada). */
  function distancias(es, k) {
    if (!arr) return '';
    const mias = piezasDe(es, arr.id);
    if (!mias.length) return '';
    const b = cajaPiezas(mias);
    const otras = es.filter(e => !mias.includes(e));
    const fuera = o.envolvente?.() || (otras.length ? cajaPiezas(otras) : null);
    let h = '<g class="deco" data-capa="distancias">';
    const cy = (b.y0 + b.y1) / 2, cx = (b.x0 + b.x1) / 2;
    const cruza = (e, eje) => (eje === 'x' ? Math.min(e.y + e.h, b.y1) - Math.max(e.y, b.y0) : Math.min(e.x + e.w, b.x1) - Math.max(e.x, b.x0)) > 0.05;
    const lados = [
      { eje: 'x', desde: b.x0, signo: -1, en: cy }, { eje: 'x', desde: b.x1, signo: 1, en: cy },
      { eje: 'y', desde: b.y0, signo: -1, en: cx }, { eje: 'y', desde: b.y1, signo: 1, en: cx },
    ];
    for (const l of lados) {
      let mejor = null;
      for (const e of otras) {
        if (!cruza(e, l.eje)) continue;
        const borde = l.eje === 'x' ? (l.signo < 0 ? e.x + e.w : e.x) : (l.signo < 0 ? e.y + e.h : e.y);
        const d = (borde - l.desde) * l.signo;
        if (d >= -0.005 && (mejor === null || d < mejor.d)) mejor = { d, borde };
      }
      if (!mejor && fuera) {
        const borde = l.eje === 'x' ? (l.signo < 0 ? fuera.x0 : fuera.x1) : (l.signo < 0 ? fuera.y0 : fuera.y1);
        const d = (borde - l.desde) * l.signo;
        if (d > 0.005) mejor = { d, borde, fachada: true };
      }
      if (!mejor || mejor.d < 0.015 || mejor.d > 6) continue;
      const a = l.eje === 'x' ? [l.desde, l.en] : [l.en, l.desde];
      const bb = l.eje === 'x' ? [mejor.borde, l.en] : [l.en, mejor.borde];
      h += cota(a, bb, `${m2(mejor.d)}`, `distancia${mejor.fachada ? ' fachada' : ''}`, k, ` data-distancia="${l.eje}${l.signo > 0 ? '+' : '-'}" data-valor="${r2(mejor.d)}"`);
    }
    return h + '</g>';
  }

  // ── imanes: a qué se pega lo que mueves ──
  function bordesPara(idEstancia) {
    const s = o.estado();
    const pid = o.planta();
    const es = s.plano.plantas.find(p => p.id === pid)?.estancias || [];
    const otra = s.plano.plantas.find(p => p.id === (pid === 'baja' ? 'alta' : 'baja'))?.estancias || [];
    const xs = [], ys = [];
    for (const e of es) {
      if (estanciaDe(e) === idEstancia) continue;
      xs.push({ v: e.x }, { v: e.x + e.w }); ys.push({ v: e.y }, { v: e.y + e.h });
    }
    for (const e of otra) { xs.push({ v: e.x, otra: true }, { v: e.x + e.w, otra: true }); ys.push({ v: e.y, otra: true }, { v: e.y + e.h, otra: true }); }
    return { xs, ys };
  }
  /** El desplazamiento que pega alguno de `bordes` (de lo que se mueve) a un borde de `cand`, o null. */
  function pegar(bordes, cand, umbral) {
    let mejor = null;
    for (const b of bordes) for (const c of cand) {
      const d = c.v - b;
      if (Math.abs(d) <= umbral && (!mejor || Math.abs(d) < Math.abs(mejor.d) || (Math.abs(d) === Math.abs(mejor.d) && !c.otra && mejor.otra))) mejor = { d, v: c.v, otra: !!c.otra };
    }
    return mejor;
  }

  // ── tocar, arrastrar, medir, desplazar y ampliar ──
  // Tocar fuera de las estancias deja de elegir (con click, para no
  // interferir con el desplazamiento del dibujo).
  // Tras tocar una estancia el dibujo se repinta y el click llega al fondo: se ignora.
  let tocada = 0;
  svg.addEventListener('click', ev => {
    if (!activo() || medir) return;
    const c = ev.target.closest?.('[data-cambio]');
    if (c && enRevision()) { o.alTocarCambio?.(Number(c.dataset.cambio)); return; }
    if (Date.now() - tocada < 700 || movidoFondo) return;
    if (!ev.target.closest?.('[data-id],[data-asa]') && o.seleccion()) o.alElegir(null);
  });
  // En iOS, touch-action no siempre llega a los elementos SVG: se frena aquí el
  // desplazamiento cuando el dedo empieza sobre una estancia.
  svg.addEventListener('touchstart', ev => {
    if (!activo()) return;
    if (ev.target.closest?.('[data-id],[data-asa]') || medir || zoom.z > 1 || ev.touches.length > 1) ev.preventDefault();
  }, { passive: false });

  const imanesAhora = () => {
    const s = o.estado();
    const es = s.plano.plantas.find(p => p.id === o.planta())?.estancias || [];
    return imanes(es, contornoDe(es, s.normativa?.muro ?? 0.3));
  };
  const enPlano = ev => { const d = punto(ev); return dePt(d.x, d.y); };
  const radioIman = () => 0.3 / Math.sqrt(zoom.z);

  function empezarPinza() {
    const [p, q] = [...punteros.values()];
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    pinza = { d0: Math.hypot(p.x - q.x, p.y - q.y) || 1, z0: zoom.z, ancla: dibujoEn(mx, my) };
  }
  function cancelarArrastre() {
    if (!arr) return;
    for (const [p, c] of arr.copias) Object.assign(p, c);
    const movido = arr.movido;
    arr = null; lim = null; guias = [];
    if (movido) o.alMover(true);
  }

  svg.addEventListener('pointerdown', ev => {
    if (!activo()) return;
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    try { svg.setPointerCapture(ev.pointerId); } catch { /* el puntero ya no está */ }
    if (punteros.size === 2) {
      cancelarArrastre();
      midiendo = null; pan = null;
      empezarPinza();
      ev.preventDefault();
      pintar();
      return;
    }
    if (punteros.size > 2) return;
    movidoFondo = false;
    if (medir) {
      ev.preventDefault();
      const a = ajustar(enPlano(ev), imanesAhora(), radioIman());
      midiendo = { a: a.p, b: a.p, iman: a.a };
      pintar();
      return;
    }
    // Comparando o revisando, el plano solo se mira: un dedo desplaza (con zoom) y no se edita.
    const t = o.comparar?.() || enRevision() ? null : ev.target.closest?.('[data-id],[data-asa]');
    const id = t ? t.dataset.asa || t.dataset.id : null;
    const s = o.estado();
    const es = s.plano.plantas.find(p => p.id === o.planta())?.estancias || [];
    const pieza = id ? es.find(x => x.id === id) : null;
    const estancia = pieza ? estanciaDe(pieza) : null;
    // Con zoom, casi todo lo que se ve son estancias: un dedo desplaza salvo sobre la
    // elegida (o sus asas), que se mueve. Tocar otra sin desplazarse la elige.
    const fija = t && (t.dataset.asa || estancia === o.seleccion());
    if (!t || (zoom.z > 1 && !fija)) {
      if (!t) {
        // fondo: dos toques seguidos vuelven a verlo entero
        const ahora = Date.now();
        if (ahora - toqueFondo.t < 320 && Math.hypot(ev.clientX - toqueFondo.x, ev.clientY - toqueFondo.y) < 24 && zoom.z > 1) {
          zoom.z = 1; ponerVista(); o.alZoom?.(1); pintar();
          toqueFondo = { t: 0, x: 0, y: 0 };
          return;
        }
        toqueFondo = { t: ahora, x: ev.clientX, y: ev.clientY };
      }
      if (zoom.z > 1) { ev.preventDefault(); pan = { ancla: punto(ev), x: ev.clientX, y: ev.clientY, sala: estancia, pieza: id }; }
      return;
    }
    if (!pieza) return;
    ev.preventDefault();
    tocada = Date.now();
    const ps = piezasDe(es, pieza.id);
    // Se elige al soltar o al empezar a moverla, no al apoyar el dedo: si llega un
    // segundo dedo es para el zoom, y no tiene que quedar elegida.
    arr = {
      id: estancia, pieza: pieza.id, modo: t.dataset.asa ? 'tam' : 'mover', lado: t.dataset.lado || null,
      p0: punto(ev), r0: rect(pieza), copias: ps.map(p => [p, { x: p.x, y: p.y, w: p.w, h: p.h }]),
      movido: false, elegir: o.seleccion() !== estancia, antes: false,
    };
    if (!t.dataset.asa) piezaActiva = pieza.id;
  });

  svg.addEventListener('pointermove', ev => {
    if (!activo() || !punteros.has(ev.pointerId)) return;
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinza && punteros.size >= 2) {
      const [p, q] = [...punteros.values()];
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      ponerZoom(pinza.z0 * d / pinza.d0, pinza.ancla, (p.x + q.x) / 2, (p.y + q.y) / 2);
      return;
    }
    if (midiendo) {
      const b = ajustar(enPlano(ev), imanesAhora(), radioIman());
      midiendo.b = b.a === 'esquina' ? b.p : alinear(midiendo.a, b.p);
      midiendo.iman = b.a;
      pintar();
      return;
    }
    if (pan) {
      if (Math.hypot(ev.clientX - pan.x, ev.clientY - pan.y) > 6) movidoFondo = true;
      anclar(pan.ancla, ev.clientX, ev.clientY);
      return;
    }
    if (!arr) return;
    const p = punto(ev);
    const dd = { x: p.x - arr.p0.x, y: p.y - arr.p0.y };
    if (!arr.movido && Math.hypot(dd.x, dd.y) < 0.12) return;
    if (!arr.movido && arr.elegir) {
      // Elegirla cambia lo de abajo, y con ello el tamaño del dibujo: se sigue
      // desde donde está el dedo con la escala nueva.
      arr.elegir = false;
      piezaActiva = arr.pieza;
      o.alElegir(arr.id);
      arr.p0 = punto(ev);
      arr.r0 = rect(arr.copias.find(([q]) => q.id === arr.pieza)[0]);
      return;
    }
    if (!arr.antes) { arr.antes = true; o.antesDeMover?.(); }
    arr.movido = true;
    const umbral = IMAN_PX * metroPorPx();
    const { xs, ys } = bordesPara(arr.id);
    guias = [];
    if (arr.modo === 'mover') {
      const d = aMundo(dd.x, dd.y);
      const orig = arr.copias.map(([, c]) => c);
      const bx = orig.flatMap(c => [c.x + d.dx, c.x + c.w + d.dx]), by = orig.flatMap(c => [c.y + d.dy, c.y + c.h + d.dy]);
      const px = pegar(bx, xs, umbral), py = pegar(by, ys, umbral);
      const principal = orig[0];
      const dx = px ? d.dx + px.d : ajusta(principal.x + d.dx) - principal.x;
      const dy = py ? d.dy + py.d : ajusta(principal.y + d.dy) - principal.y;
      if (px) guias.push({ eje: 'x', v: px.v, otra: px.otra });
      if (py) guias.push({ eje: 'y', v: py.v, otra: py.otra });
      for (const [q, c] of arr.copias) { q.x = r2(c.x + dx); q.y = r2(c.y + dy); }
    } else {
      // estirar: los lados del dibujo que se mueven, y de ahí los del plano
      const L = arr.lado, r = { ...arr.r0 };
      if (L.includes('l')) { r.x += dd.x; r.w -= dd.x; }
      if (L.includes('r')) r.w += dd.x;
      if (L.includes('t')) { r.y += dd.y; r.h -= dd.y; }
      if (L.includes('b')) r.h += dd.y;
      const [q, c] = arr.copias.find(([x]) => x.id === arr.pieza);
      const n = rectPlano({ x: r.x, y: r.y, w: Math.max(0.01, r.w), h: Math.max(0.01, r.h) });
      let x0 = n.x, x1 = n.x + n.w, y0 = n.y, y1 = n.y + n.h;
      const mueve = { x0: Math.abs(x0 - c.x) > 0.002, x1: Math.abs(x1 - (c.x + c.w)) > 0.002, y0: Math.abs(y0 - c.y) > 0.002, y1: Math.abs(y1 - (c.y + c.h)) > 0.002 };
      const ajustarLado = (v, cand, eje) => {
        const pg = pegar([v], cand, umbral);
        if (pg) { guias.push({ eje, v: pg.v, otra: pg.otra }); return pg.v; }
        return ajusta(v);
      };
      if (mueve.x0) x0 = Math.min(ajustarLado(x0, xs, 'x'), c.x + c.w - MIN); else x0 = c.x;
      if (mueve.x1) x1 = Math.max(ajustarLado(x1, xs, 'x'), x0 + MIN); else x1 = c.x + c.w;
      if (mueve.y0) y0 = Math.min(ajustarLado(y0, ys, 'y'), c.y + c.h - MIN); else y0 = c.y;
      if (mueve.y1) y1 = Math.max(ajustarLado(y1, ys, 'y'), y0 + MIN); else y1 = c.y + c.h;
      Object.assign(q, { x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) });
    }
    o.alMover(false);
    pintar();
  });

  const soltar = ev => {
    if (!activo()) { punteros.clear(); return; }
    punteros.delete(ev.pointerId);
    if (pinza) {
      if (punteros.size < 2) {
        pinza = null;
        const [p] = [...punteros.values()];
        pan = p && zoom.z > 1 ? { ancla: dibujoEn(p.x, p.y), x: p.x, y: p.y } : null;
        movidoFondo = true;
        pintar();
      }
      return;
    }
    if (midiendo) {
      if (ev.type === 'pointerup' && medida(midiendo.a, midiendo.b).largo >= 0.05) medidas.push({ a: midiendo.a, b: midiendo.b });
      midiendo = null;
      o.alMedir?.(medidas.length);
      pintar();
      return;
    }
    if (pan) {
      const { sala, pieza } = pan;
      pan = null;
      if (sala && !movidoFondo && ev.type === 'pointerup') { tocada = Date.now(); piezaActiva = pieza; o.alElegir(sala); }
      return;
    }
    if (!arr) return;
    const { movido, elegir, id, pieza } = arr;
    arr = null;
    lim = null;
    guias = [];
    if (movido) o.alMover(true);
    if (elegir && ev.type === 'pointerup') { tocada = Date.now(); piezaActiva = pieza; o.alElegir(id); return; }
    pintar();
  };
  svg.addEventListener('pointerup', soltar);
  svg.addEventListener('pointercancel', soltar);

  svg.addEventListener('wheel', ev => {
    if (!activo()) return;
    ev.preventDefault();
    ponerZoom(zoom.z * Math.exp(-ev.deltaY * 0.0015), punto(ev), ev.clientX, ev.clientY);
    clearTimeout(svg._repinta);
    svg._repinta = setTimeout(pintar, 120);
  }, { passive: false });

  return {
    pintar,
    /** Con la parcela, la calle abajo o a la izquierda; sin ella, el largo de arriba abajo o de lado. */
    girar() {
      if (o.fachadas?.()) { calleIzq = !calleIzq; o.alGirar?.(calleIzq); } else vertical = !esVertical();
      lim = null; zoom.z = 1; o.alZoom?.(1); pintar();
      return calleIzq;
    },
    calleIzquierda: () => calleIzq,
    /** La parcela: el dibujo entero o más grande, desplazándose con el dedo. */
    ampliar(on = !ampliado) {
      ampliado = on;
      svg.parentElement.classList.toggle('ampliado', ampliado);
      pintar();
      return ampliado;
    },
    /** La casa: de verlo entero a 2,5 aumentos en el centro, y vuelta. */
    alternarZoom() {
      const r = svg.getBoundingClientRect();
      const centro = dibujoEn(r.left + r.width / 2, r.top + r.height / 2);
      if (zoom.z > 1) zoom.z = 1; else zoom.z = 2.5;
      zoom.cx = centro.x; zoom.cy = centro.y;
      ponerVista();
      o.alZoom?.(zoom.z);
      pintar();
      return zoom.z > 1;
    },
    zoom: () => zoom.z,
    /** En vertical, el largo (x) va de arriba abajo y el fondo (y) de izquierda a derecha. */
    vertical: () => (tr ? tr.H > tr.W : esVertical()),
    /** Hacia dónde va en el dibujo un paso de +x o de +y del plano: [dx, dy] de pantalla. */
    ejes() {
      if (!tr) { lim = limites(); tr = transformacion(fAbajo(), lim); }
      const inv = (dx, dy) => {
        // la inversa de tr.d: qué paso de pantalla da (dx, dy) en el plano
        for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [a, b] = tr.d(sx, sy);
          if (Math.abs(a - dx) < 1e-9 && Math.abs(b - dy) < 1e-9) return [sx, sy];
        }
        return [0, 0];
      };
      return { x: inv(1, 0), y: inv(0, 1), lados: tr.lados };
    },
    piezaActiva: () => piezaActiva,
    elegirPieza(id) { piezaActiva = id; pintar(); },
    medir(on = !medir) { medir = on; midiendo = null; if (on) o.alElegir?.(null); pintar(); return medir; },
    midiendo: () => medir,
    borrarMedidas() { medidas = []; o.alMedir?.(0); pintar(); },
    medidas: () => medidas.map(x => ({ ...x, ...medida(x.a, x.b) })),
    rehacerLimites() { lim = null; },
  };
}

export { TEXTO_PASO, PASO };
