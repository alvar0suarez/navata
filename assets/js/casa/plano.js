// plano.js — el plano por plantas, en SVG: editor y visor.
//
// Toca una estancia para elegirla, arrástrala para moverla y tira del círculo
// de su esquina para cambiar el tamaño. Todo se ajusta a 10 cm.
// En el móvil en vertical, el largo de la casa va de arriba abajo y la fachada
// y = 0 queda a la izquierda; en pantallas anchas, abajo. La flecha del norte es
// la de verdad si el proyecto trae la parcela (Plano › Parcela).
//
// Como visor: capas (cotas, anchos de paso, muros con sus puertas, ventanas,
// muebles…, en visor.js), medir con el dedo (se pega a esquinas y bordes) y zoom
// con dos dedos o la rueda; con zoom, un dedo fuera de las estancias desplaza, y
// dos toques seguidos en el fondo vuelven a verlo entero.

import { areaEstancia, solape } from './calculo.js';
import { esc } from '../util.js';
import { tabiquesDe } from './interior.js';
import { anchosDePaso, tabiquesEnPlano, contornoDe, huecosEnPlano, esquinasMueble, imanes, ajustar, alinear, medida, PASO, TEXTO_PASO } from './visor.js';
import { diferenciasPlanta } from './versiones.js';

const PASO_AJUSTE = 0.1; // ajuste (m)
const MIN = 0.6;         // lado mínimo de una estancia (m)
const MARGEN = 1.3;      // aire alrededor del dibujo (m): ahí van las cotas generales y los rumbos
const ZOOM_MAX = 8;

const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;
const ajusta = v => r2(Math.round(v / PASO_AJUSTE) * PASO_AJUSTE);
const num = (v, d = 1) => v.toFixed(d).replace('.', ',');
const m2 = v => num(v, 2);

/**
 * @param {SVGSVGElement} svg
 * @param {{estado: () => object, planta: () => string, seleccion: () => (string|null),
 *          alElegir: (id: string|null) => void, alMover: (fin: boolean) => void,
 *          capas?: () => object, parcela?: () => ({c, huecos, muebles: (planta) => Array}|null),
 *          activo?: () => boolean, alZoom?: (z: number) => void}} o
 */
export function crearPlano(svg, o) {
  let vertical = null;   // null: decide el ancho de la pantalla
  let ampliado = false;  // la parcela: false, todo el dibujo cabe en pantalla
  let arr = null;        // arrastre de una estancia en curso
  let lim = null;        // límites del dibujo, fijos mientras se arrastra
  let base = { W: 10, H: 10 };
  const zoom = { z: 1, cx: null, cy: null };
  let medir = false;
  let medidas = [];      // [{a, b}] en el plano
  let midiendo = null;   // {a, b, iman}
  const punteros = new Map();
  let pinza = null, pan = null;
  let toqueFondo = { t: 0, x: 0, y: 0 };
  let movidoFondo = false;

  const activo = () => (o.activo ? o.activo() : true);
  const capas = () => (o.capas ? o.capas() : {});
  const esVertical = () => vertical ?? (svg.parentElement.clientWidth < 600);

  function limites() {
    const todas = o.estado().plano.plantas.flatMap(p => p.estancias);
    const xs = todas.flatMap(e => [e.x, e.x + e.w]), ys = todas.flatMap(e => [e.y, e.y + e.h]);
    const X0 = Math.min(0, ...xs) - MARGEN, X1 = Math.max(10, ...xs) + MARGEN;
    const Y0 = Math.min(0, ...ys) - MARGEN, Y1 = Math.max(7.5, ...ys) + MARGEN;
    return { X0, X1, Y0, Y1 };
  }

  // plano (x a lo largo, y hacia el norte) → dibujo
  function rect(e) {
    const { X0, Y0, Y1 } = lim;
    return esVertical()
      ? { x: e.y - Y0, y: e.x - X0, w: e.h, h: e.w }
      : { x: e.x - X0, y: Y1 - (e.y + e.h), w: e.w, h: e.h };
  }
  const pt = (x, y) => (esVertical() ? [r3(y - lim.Y0), r3(x - lim.X0)] : [r3(x - lim.X0), r3(lim.Y1 - y)]);
  const dePt = (px, py) => (esVertical() ? [py + lim.X0, px + lim.Y0] : [px + lim.X0, lim.Y1 - py]);
  const aMundo = (dx, dy) => esVertical() ? { dx: dy, dy: dx } : { dx, dy: -dy };

  function dibujoEn(x, y) {
    const p = svg.createSVGPoint();
    p.x = x; p.y = y;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  const punto = ev => dibujoEn(ev.clientX, ev.clientY);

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

  function etiqueta(e, r) {
    const lado = Math.min(r.w, r.h);
    const fs = Math.max(0.24, Math.min(0.42, lado * 0.2));
    const cabe = Math.max(3, Math.floor(r.w / (fs * 0.56)));
    const nombre = e.nombre.length > cabe ? e.nombre.slice(0, cabe - 1) + '…' : e.nombre;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const area = e.tipo === 'hueco' ? '' :
      `<text class="sala-area" x="${cx}" y="${cy + fs * 0.75}" style="font-size:${fs * 0.85}px">${num(areaEstancia(e))} m²</text>`;
    return `<text class="sala-nombre" x="${cx}" y="${cy - (area ? fs * 0.2 : -fs * 0.3)}" style="font-size:${fs}px">${esc(nombre)}</text>${area}`;
  }

  function pintar() {
    const s = o.estado();
    const pid = o.planta();
    const plantas = s.plano.plantas;
    const actual = plantas.find(p => p.id === pid);
    if (!arr || !lim) lim = limites();
    const V = esVertical();
    base = { W: V ? lim.Y1 - lim.Y0 : lim.X1 - lim.X0, H: V ? lim.X1 - lim.X0 : lim.Y1 - lim.Y0 };
    ponerVista();
    svg.classList.toggle('vertical', V);
    svg.classList.toggle('midiendo', medir);
    const C = capas();
    const k = 1 / zoom.z;  // lo que no es la casa (textos de cotas, medidas) se ve igual con zoom
    const es = actual?.estancias || [];
    const muro = s.normativa?.muro ?? 0.3;
    const contorno = contornoDe(es, muro);
    const ep = (C.ventanas || C.muebles) && pid !== 'sotano' ? o.parcela?.() : null;

    let h = `<defs><pattern id="rayado" width="0.4" height="0.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="0.4" class="raya"/></pattern></defs>`;

    // rejilla de 1 m, más marcada cada 5 m
    if (C.rejilla !== false) {
      h += '<g class="deco capa-rejilla" data-capa="rejilla">';
      for (let x = Math.ceil(lim.X0); x <= lim.X1; x++) h += linea([x, lim.Y0], [x, lim.Y1], `rej${x % 5 ? '' : ' cinco'}`);
      for (let y = Math.ceil(lim.Y0); y <= lim.Y1; y++) h += linea([lim.X0, y], [lim.X1, y], `rej${y % 5 ? '' : ' cinco'}`);
      h += '</g>';
    }

    // la otra planta, en fantasma, para alinear
    if (C.otra !== false) {
      const otra = pid === 'alta' ? 'baja' : pid === 'baja' ? 'alta' : 'baja';
      h += '<g class="deco" data-capa="otra">';
      for (const e of plantas.find(p => p.id === otra)?.estancias || []) {
        const r = rect(e);
        h += `<rect class="fantasma" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`;
      }
      h += '</g>';
    }

    // Comparando con otra versión: la otra debajo, que aparece al mover «Antes ↔ Ahora».
    const cmp = o.comparar?.() || null;
    const otras = cmp ? cmp.plano?.plantas?.find(p => p.id === pid)?.estancias || [] : [];
    const dif = cmp ? diferenciasPlanta(otras, es) : null;
    const mezcla = cmp ? Math.min(1, Math.max(0, cmp.mezcla ?? 0.5)) : 0;
    if (cmp) {
      h += `<g class="deco version-otra" data-capa="version" style="opacity:${r2(mezcla)}">`;
      for (const e of otras) {
        const r = rect(e);
        h += `<g class="t-${e.tipo}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/></g>`;
      }
      h += '</g>';
    }

    // estancias
    const sel = o.seleccion();
    const atenua = cmp ? ` style="opacity:${r2(1 - mezcla * 0.85)}"` : '';
    for (const e of es) {
      const r = rect(e);
      const choca = es.some(f => f !== e && solape(e, f) > 0.01);
      h += `<g class="sala t-${e.tipo}${e.id === sel && !cmp ? ' sel' : ''}${choca ? ' choca' : ''}" data-id="${e.id}"${atenua}>
        <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"${e.tipo === 'hueco' ? ' fill="url(#rayado)"' : ''}/></g>`;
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

    // ventanas y la puerta de la casa
    if (C.ventanas && ep?.c && contorno) {
      h += '<g class="deco" data-capa="ventanas">';
      for (const v of huecosEnPlano(ep.huecos, ep.c, pid, muro)) {
        const n = v.fuera.map(x => x * muro / 2);
        const quad = [[v.a[0] - n[0], v.a[1] - n[1]], [v.b[0] - n[0], v.b[1] - n[1]], [v.b[0] + n[0], v.b[1] + n[1]], [v.a[0] + n[0], v.a[1] + n[1]]];
        if (v.tipo === 'puerta') {
          h += `<g class="puerta-casa" data-hueco="puerta">${poli(quad, 'hueco-muro')}${linea(v.a, [v.a[0] - v.fuera[0] * v.ancho, v.a[1] - v.fuera[1] * v.ancho], 'hoja')}</g>`;
        } else {
          h += `<g class="ventana-plano" data-hueco="${esc(v.tipo)}">${poli(quad, 'hueco-muro')}${linea(v.a, v.b, 'vidrio')}</g>`;
        }
      }
      h += '</g>';
    }

    // muebles
    if (C.muebles && ep?.c) {
      h += '<g class="deco" data-capa="muebles">';
      for (const m of ep.muebles(pid)) h += `<g class="mueble m-${esc(m.tipo)}">${poli(esquinasMueble(m), 'mueble-forma')}</g>`;
      h += '</g>';
    }

    // nombres y m²
    if (C.nombres !== false) {
      h += '<g class="deco" data-capa="nombres">';
      for (const e of es) h += `<g class="sala-texto t-${e.tipo}">${etiqueta(e, rect(e))}</g>`;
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

    // lo que cambia, siempre a la vista al comparar: nuevas en verde, quitadas en rojo,
    // cambiadas en ámbar (con dónde estaban, a trazos)
    if (cmp && dif) {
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

    // asa de la estancia elegida: la esquina opuesta al origen
    const se = cmp ? null : es.find(e => e.id === sel);
    if (se && !medir) {
      const r = rect(se);
      const ax = V ? r.x + r.w : r.x + r.w, ay = V ? r.y + r.h : r.y;
      h += `<circle class="asa" data-asa="${se.id}" cx="${ax}" cy="${ay}" r="${r3(Math.max(0.2, 0.42 * Math.sqrt(k)))}"/>`;
    }

    // Con la parcela, hacia dónde mira cada lado de la casa, en el margen.
    const fach = o.fachadas?.();
    if (fach && C.orientacion !== false) {
      const xm = (lim.X0 + lim.X1) / 2, ym = (lim.Y0 + lim.Y1) / 2;
      const sitio = [[xm, lim.Y0 + 0.22], [lim.X1 - 0.22, ym], [xm, lim.Y1 - 0.22], [lim.X0 + 0.22, ym]];
      sitio.forEach(([x, y], i) => {
        const q = pt(x, y);
        h += `<text class="rumbo-plano deco" data-rumbo="${i}" x="${q[0]}" y="${q[1]}" style="font-size:${r3(0.3 * Math.sqrt(k))}px">${esc(fach[i])}</text>`;
      });
    }

    // Norte: sin parcela, se supone que la fachada y = 0 mira al sur. Con la parcela,
    // φ es el acimut del eje y del plano: el norte queda φ grados a su izquierda.
    if (C.orientacion !== false) {
      const phi = o.norte?.() ?? 0;
      const n = { x: base.W - 0.9, y: 0.9, rot: Math.round(((V ? 90 : 0) - phi) * 10) / 10 };
      h += `<g class="norte deco" transform="translate(${n.x} ${n.y}) rotate(${n.rot})">
        <circle class="norte-fondo" r="0.72"/>
        <path d="M0 -0.55 L0.28 0.3 L0 0.15 L-0.28 0.3 Z"/>
        <text x="0" y="-0.7" transform="rotate(${-n.rot} 0 -0.7)">N</text></g>`;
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

  // ── tocar, arrastrar, medir, desplazar y ampliar ──
  // Tocar fuera de las estancias deja de elegir (con click, para no
  // interferir con el desplazamiento del dibujo).
  // Tras tocar una estancia el dibujo se repinta y el click llega al fondo: se ignora.
  let tocada = 0;
  svg.addEventListener('click', ev => {
    if (!activo() || medir) return;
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
    Object.assign(arr.e, { x: arr.x, y: arr.y, w: arr.w, h: arr.h });
    const movido = arr.movido;
    arr = null; lim = null;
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
    // Comparando, el plano solo se mira: un dedo desplaza (con zoom) y no se edita.
    const t = o.comparar?.() ? null : ev.target.closest?.('[data-id],[data-asa]');
    const id = t ? t.dataset.asa || t.dataset.id : null;
    // Con zoom, casi todo lo que se ve son estancias: un dedo desplaza salvo sobre la
    // elegida (o su asa), que se mueve. Tocar otra sin desplazarse la elige.
    const fija = t && (t.dataset.asa || id === o.seleccion());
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
      if (zoom.z > 1) { ev.preventDefault(); pan = { ancla: punto(ev), x: ev.clientX, y: ev.clientY, sala: id }; }
      return;
    }
    const s = o.estado();
    const e = s.plano.plantas.find(p => p.id === o.planta())?.estancias.find(x => x.id === id);
    if (!e) return;
    ev.preventDefault();
    tocada = Date.now();
    // Se elige al soltar o al empezar a moverla, no al apoyar el dedo: si llega un
    // segundo dedo es para el zoom, y no tiene que quedar elegida.
    arr = { id, modo: t.dataset.asa ? 'tam' : 'mover', p0: punto(ev), e, x: e.x, y: e.y, w: e.w, h: e.h, movido: false, elegir: o.seleccion() !== id };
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
    const d = aMundo(p.x - arr.p0.x, p.y - arr.p0.y);
    if (!arr.movido && Math.hypot(d.dx, d.dy) < 0.12) return;
    if (!arr.movido && arr.elegir) {
      // Elegirla cambia el panel de abajo, y con él el tamaño del dibujo: se sigue
      // desde donde está el dedo con la escala nueva.
      arr.elegir = false;
      o.alElegir(arr.id);
      arr.p0 = punto(ev);
      return;
    }
    arr.movido = true;
    const e = arr.e;
    if (arr.modo === 'mover') { e.x = ajusta(arr.x + d.dx); e.y = ajusta(arr.y + d.dy); }
    else { e.w = Math.max(MIN, ajusta(arr.w + d.dx)); e.h = Math.max(MIN, ajusta(arr.h + d.dy)); }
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
      const sala = pan.sala;
      pan = null;
      if (sala && !movidoFondo && ev.type === 'pointerup') { tocada = Date.now(); o.alElegir(sala); }
      return;
    }
    if (!arr) return;
    const { movido, elegir, id } = arr;
    arr = null;
    lim = null;
    if (movido) o.alMover(true);
    if (elegir && ev.type === 'pointerup') { tocada = Date.now(); o.alElegir(id); return; }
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
    girar() { vertical = !esVertical(); lim = null; zoom.z = 1; o.alZoom?.(1); pintar(); },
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
    vertical: () => esVertical(),
    medir(on = !medir) { medir = on; midiendo = null; if (on) o.alElegir?.(null); pintar(); return medir; },
    midiendo: () => medir,
    borrarMedidas() { medidas = []; o.alMedir?.(0); pintar(); },
    medidas: () => medidas.map(x => ({ ...x, ...medida(x.a, x.b) })),
  };
}

export { TEXTO_PASO, PASO };
