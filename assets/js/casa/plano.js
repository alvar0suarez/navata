// plano.js — editor del plano por plantas, en SVG.
//
// Toca una estancia para elegirla, arrástrala para moverla y tira del círculo
// de su esquina para cambiar el tamaño. Todo se ajusta a 10 cm.
// En el móvil en vertical, el largo de la casa va de arriba abajo y la fachada
// y = 0 queda a la izquierda; en pantallas anchas, abajo. La flecha del norte es
// la de verdad si el proyecto trae la parcela (Plano › Parcela).
// Por defecto el dibujo entero cabe en pantalla; «ampliar» lo agranda y se
// desplaza con el dedo fuera de las estancias.

import { areaEstancia, solape } from './calculo.js';
import { esc } from '../util.js';

const PASO = 0.1;    // ajuste (m)
const MIN = 0.6;     // lado mínimo de una estancia (m)
const MARGEN = 0.8;  // aire alrededor del dibujo (m)

const r2 = v => Math.round(v * 100) / 100;
const ajusta = v => r2(Math.round(v / PASO) * PASO);
const num = (v, d = 1) => v.toFixed(d).replace('.', ',');

/**
 * @param {SVGSVGElement} svg
 * @param {{estado: () => object, planta: () => string, seleccion: () => (string|null),
 *          alElegir: (id: string|null) => void, alMover: (fin: boolean) => void}} o
 */
export function crearPlano(svg, o) {
  let vertical = null;   // null: decide el ancho de la pantalla
  let ampliado = false;  // false: todo el dibujo cabe en pantalla
  let arr = null;        // arrastre en curso
  let lim = null;        // límites del dibujo, fijos mientras se arrastra

  const esVertical = () => vertical ?? (svg.parentElement.clientWidth < 600);

  function limites() {
    const todas = o.estado().plano.plantas.flatMap(p => p.estancias);
    const xs = todas.flatMap(e => [e.x, e.x + e.w]), ys = todas.flatMap(e => [e.y, e.y + e.h]);
    const X0 = Math.min(0, ...xs) - MARGEN, X1 = Math.max(10, ...xs) + MARGEN;
    const Y0 = Math.min(0, ...ys) - MARGEN, Y1 = Math.max(7.5, ...ys) + MARGEN;
    return { X0, X1, Y0, Y1 };
  }

  // mundo (x a lo largo, y hacia el norte) → pantalla
  function rect(e) {
    const { X0, Y0, Y1 } = lim;
    return esVertical()
      ? { x: e.y - Y0, y: e.x - X0, w: e.h, h: e.w }
      : { x: e.x - X0, y: Y1 - (e.y + e.h), w: e.w, h: e.h };
  }
  const aMundo = (dx, dy) => esVertical() ? { dx: dy, dy: dx } : { dx, dy: -dy };

  function punto(ev) {
    const p = svg.createSVGPoint();
    p.x = ev.clientX; p.y = ev.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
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
    const W = V ? lim.Y1 - lim.Y0 : lim.X1 - lim.X0;
    const H = V ? lim.X1 - lim.X0 : lim.Y1 - lim.Y0;
    svg.setAttribute('viewBox', `0 0 ${r2(W)} ${r2(H)}`);
    svg.classList.toggle('vertical', V);

    let h = `<defs><pattern id="rayado" width="0.4" height="0.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="0.4" class="raya"/></pattern></defs>`;

    // rejilla de 1 m, más marcada cada 5 m
    for (let x = Math.ceil(lim.X0); x <= lim.X1; x++) {
      const r = rect({ x, y: lim.Y0, w: 0, h: lim.Y1 - lim.Y0 });
      h += `<line class="rej${x % 5 ? '' : ' cinco'}" x1="${r.x}" y1="${r.y}" x2="${r.x + r.w}" y2="${r.y + r.h}"/>`;
    }
    for (let y = Math.ceil(lim.Y0); y <= lim.Y1; y++) {
      const r = rect({ x: lim.X0, y, w: lim.X1 - lim.X0, h: 0 });
      h += `<line class="rej${y % 5 ? '' : ' cinco'}" x1="${r.x}" y1="${r.y}" x2="${r.x + r.w}" y2="${r.y + r.h}"/>`;
    }

    // la otra planta, en fantasma, para alinear
    const otra = pid === 'alta' ? 'baja' : pid === 'baja' ? 'alta' : 'baja';
    for (const e of plantas.find(p => p.id === otra)?.estancias || []) {
      const r = rect(e);
      h += `<rect class="fantasma" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`;
    }

    // estancias
    const sel = o.seleccion();
    const es = actual?.estancias || [];
    for (const e of es) {
      const r = rect(e);
      const choca = es.some(f => f !== e && solape(e, f) > 0.01);
      h += `<g class="sala t-${e.tipo}${e.id === sel ? ' sel' : ''}${choca ? ' choca' : ''}" data-id="${e.id}">
        <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"${e.tipo === 'hueco' ? ' fill="url(#rayado)"' : ''}/>
        ${etiqueta(e, r)}</g>`;
    }

    // asa de la estancia elegida: la esquina opuesta al origen
    const se = es.find(e => e.id === sel);
    if (se) {
      const r = rect(se);
      const ax = V ? r.x + r.w : r.x + r.w, ay = V ? r.y + r.h : r.y;
      h += `<circle class="asa" data-asa="${se.id}" cx="${ax}" cy="${ay}" r="0.42"/>`;
    }

    // Con la parcela, hacia dónde mira cada lado de la casa, en el margen.
    const fach = o.fachadas?.();
    if (fach) {
      const xm = (lim.X0 + lim.X1) / 2, ym = (lim.Y0 + lim.Y1) / 2;
      const sitio = [[xm, lim.Y0 + 0.4], [lim.X1 - 0.4, ym], [xm, lim.Y1 - 0.4], [lim.X0 + 0.4, ym]];
      sitio.forEach(([x, y], i) => {
        const q = rect({ x, y, w: 0, h: 0 });
        h += `<text class="rumbo-plano" data-rumbo="${i}" x="${r2(q.x)}" y="${r2(q.y)}">${esc(fach[i])}</text>`;
      });
    }

    // Norte: sin parcela, se supone que la fachada y = 0 mira al sur. Con la parcela,
    // φ es el acimut del eje y del plano: el norte queda φ grados a su izquierda.
    const phi = o.norte?.() ?? 0;
    const n = { x: W - 0.9, y: 0.9, rot: Math.round(((V ? 90 : 0) - phi) * 10) / 10 };
    h += `<g class="norte" transform="translate(${n.x} ${n.y}) rotate(${n.rot})">
      <circle class="norte-fondo" r="0.72"/>
      <path d="M0 -0.55 L0.28 0.3 L0 0.15 L-0.28 0.3 Z"/>
      <text x="0" y="-0.7" transform="rotate(${-n.rot} 0 -0.7)">N</text></g>`;

    svg.innerHTML = h;
  }

  // Tocar fuera de las estancias deja de elegir (con click, para no
  // interferir con el desplazamiento del dibujo).
  // Tras tocar una estancia el dibujo se repinta y el click llega al fondo: se ignora.
  let tocada = 0;
  svg.addEventListener('click', ev => {
    if (Date.now() - tocada < 700) return;
    if (!ev.target.closest?.('[data-id],[data-asa]') && o.seleccion()) o.alElegir(null);
  });
  // En iOS, touch-action no siempre llega a los elementos SVG: se frena aquí el
  // desplazamiento cuando el dedo empieza sobre una estancia.
  svg.addEventListener('touchstart', ev => {
    if (ev.target.closest?.('[data-id],[data-asa]')) ev.preventDefault();
  }, { passive: false });

  svg.addEventListener('pointerdown', ev => {
    const t = ev.target.closest?.('[data-id],[data-asa]');
    if (!t) return;
    const s = o.estado();
    const id = t.dataset.asa || t.dataset.id;
    const e = s.plano.plantas.find(p => p.id === o.planta())?.estancias.find(x => x.id === id);
    if (!e) return;
    ev.preventDefault();
    tocada = Date.now();
    if (o.seleccion() !== id) o.alElegir(id);
    arr = { id, modo: t.dataset.asa ? 'tam' : 'mover', p0: punto(ev), e, x: e.x, y: e.y, w: e.w, h: e.h, movido: false };
    svg.setPointerCapture(ev.pointerId);
  });

  svg.addEventListener('pointermove', ev => {
    if (!arr) return;
    const p = punto(ev);
    const d = aMundo(p.x - arr.p0.x, p.y - arr.p0.y);
    if (!arr.movido && Math.hypot(d.dx, d.dy) < 0.12) return;
    arr.movido = true;
    const e = arr.e;
    if (arr.modo === 'mover') { e.x = ajusta(arr.x + d.dx); e.y = ajusta(arr.y + d.dy); }
    else { e.w = Math.max(MIN, ajusta(arr.w + d.dx)); e.h = Math.max(MIN, ajusta(arr.h + d.dy)); }
    o.alMover(false);
    pintar();
  });

  const soltar = () => {
    if (!arr) return;
    const movido = arr.movido;
    arr = null;
    lim = null;
    if (movido) o.alMover(true);
    pintar();
  };
  svg.addEventListener('pointerup', soltar);
  svg.addEventListener('pointercancel', soltar);

  return {
    pintar,
    girar() { vertical = !esVertical(); lim = null; pintar(); },
    ampliar() {
      ampliado = !ampliado;
      svg.parentElement.classList.toggle('ampliado', ampliado);
      pintar();
      return ampliado;
    },
  };
}
