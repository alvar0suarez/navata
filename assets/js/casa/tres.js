// tres.js — piezas de three.js que comparten la vista 3D y el recorrido por dentro:
// texturas dibujadas (sin ficheros), cajas con las UV en metros, juntar mallas por
// material y letreros que siempre miran a la cámara.

import * as T from '../../vendor/three-navata.js';

export function azar(semilla) {
  let s = semilla >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
export function lienzo(w, h, pintar) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  pintar(c.getContext('2d'), w, h);
  return c;
}
/** Una textura que se repite cada `metros` (las UV van en metros). */
export function textura(c, mx, my = mx) {
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(1 / mx, 1 / my);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function ruido(ctx, w, h, base, amp, n, semilla, tam = 2) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  const r = azar(semilla);
  for (let i = 0; i < n; i++) {
    const v = (r() - 0.5) * amp;
    ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    ctx.fillRect(r() * w, r() * h, tam + r() * tam, tam + r() * tam);
  }
}

export const L2T = (p, z = 0) => new T.Vector3(p[0], z, -p[1]);   // local [x este, y norte] + z → three

/** Una caja con las UV en metros (y desplazadas, para que la textura siga de una pieza a otra). */
export function caja(w, h, d, u0 = 0, v0 = 0) {
  const g = new T.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const tam = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i;
    uv.setXY(k, uv.getX(k) * tam[f][0] + (f >= 4 ? u0 : 0), uv.getY(k) * tam[f][1] + (f >= 4 || f < 2 ? v0 : 0));
  }
  return g.toNonIndexed();
}

/** Junta geometrías por material en una sola malla cada una. */
export class Cubos {
  constructor() { this.m = new Map(); }
  add(mat, g) { if (!g) return; if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(g); }
  mallas({ sombra = true, recibe = true } = {}) {
    const out = [];
    for (const [mat, gs] of this.m) {
      const g = gs.length === 1 ? gs[0] : T.mergeGeometries(gs.map(x => (x.index ? x.toNonIndexed() : x)), false);
      if (!g) continue;
      const malla = new T.Mesh(g, mat);
      malla.castShadow = sombra; malla.receiveShadow = recibe;
      out.push(malla);
    }
    return out;
  }
}

/** Un letrero que siempre mira a la cámara y mide lo mismo en pantalla. */
export function letrero(texto, { tam = 0.045, fondo = 'rgba(14,19,25,.82)', color = '#fff', borde = null, encima = true } = {}) {
  const c = lienzo(8, 8, () => {});
  const ctx = c.getContext('2d');
  const fuente = '600 40px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.font = fuente;
  const w = Math.ceil(ctx.measureText(texto).width) + 36, h = 60;
  c.width = w; c.height = h;
  ctx.font = fuente;
  ctx.fillStyle = fondo;
  ctx.beginPath(); ctx.roundRect(0, 0, w, h, 18); ctx.fill();
  if (borde) { ctx.strokeStyle = borde; ctx.lineWidth = 4; ctx.stroke(); }
  ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(texto, 18, h / 2 + 1);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: !encima, depthWrite: false, sizeAttenuation: false, transparent: true }));
  sp.scale.set(tam * w / h, tam, 1);
  sp.renderOrder = 20;
  return sp;
}

