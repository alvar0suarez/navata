// vista3d.js — la casa en 3D, en su parcela, con three.js.
//
// Todo sale de volumen.js (las ventanas, la puerta, el tejado, la valla, las cotas y las
// vistas); aquí solo se levanta y se pinta: muros con sus huecos, carpinterías, la
// entrada con su marquesina y su piedra, el tejado con la teja solar, la valla de piedra
// y barrotes con sus dos cancelas, el camino, el montacoches, la calle y, si se han traído
// del Catastro, las casas de alrededor. El sol es el de verdad para el día y la hora, con
// sus sombras. Y se puede hacer una foto de lo que se ve.
//
// three.js va en un solo fichero, assets/vendor/three-navata.js, con solo lo que se usa
// aquí (lo genera scripts/three.mjs leyendo los «T.algo» de este fichero). Se carga
// cuando se abre el 3D, no antes: pesa más que el resto de la app junta.

import * as T from '../../vendor/three-navata.js';
import { azar, lienzo, textura, ruido, L2T, caja, Cubos, letrero } from './tres.js';
import { enParcela, terrenoPuesto } from './calculo.js';
import { alturaRelativa } from './terreno.js';
import { volumenDe, muroConHuecos, puertaDe, enFachada, deUV, aUV, claseDe, envolventeVecina, vecinosDe, ESTADOS_VECINA } from './volumen.js';
import { arbolesDeFoto } from './arboleda.js';
import { solA, rumboLargo, MES } from './parcela.js';
import { patronesDe } from './patrones.js';
import { traerEntorno, pedirTexto, tieneEntorno, ortofoto, arbolesDe } from './entorno.js';
import { esc } from '../util.js';
import { levantarDentro, crearPaseo } from './recorrido.js';

const f1 = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
const f2 = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
const hhmm = h => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

export const VISTAS = [
  { id: 'calle', nombre: 'Calle' }, { id: 'cancela', nombre: 'Cancela' }, { id: 'jardin', nombre: 'Jardín' },
  { id: 'arriba', nombre: 'Arriba' }, { id: 'planta', nombre: 'Planta' },
];
const CAPAS = [
  { id: 'tejado', nombre: 'Tejado' }, { id: 'cotas', nombre: 'Distancias' },
  { id: 'valla', nombre: 'Valla' }, { id: 'vecinos', nombre: 'Alrededor' }, { id: 'foto', nombre: 'Foto aérea' },
];
const DIAS = [{ id: '12-21', nombre: '21 dic', mes: 12, dia: 21 }, { id: '3-21', nombre: '21 mar', mes: 3, dia: 21 },
  { id: '6-21', nombre: '21 jun', mes: 6, dia: 21 }];

// ══════════════════ TEXTURAS (dibujadas, sin ficheros) ══════════════════


function texturas() {
  const tx = {};
  tx.revoco = textura(lienzo(256, 256, (c, w, h) => ruido(c, w, h, '#f1ece3', 0.07, 5000, 1, 1.5)), 2);
  // Granito en sillares de 60 × 30 cm con su junta.
  tx.granito = textura(lienzo(512, 256, (c, w, h) => {
    ruido(c, w, h, '#a9a6a0', 0.22, 26000, 2, 1.2);
    const r = azar(3);
    for (let f = 0; f < 4; f++) {
      const off = f % 2 ? 64 : 0;
      for (let x = -off; x < w; x += 128) {
        c.fillStyle = `rgba(${r() > 0.5 ? '255,250,240' : '40,40,45'},${r() * 0.12})`;
        c.fillRect(x + 2, f * 64 + 2, 124, 60);
      }
      c.fillStyle = 'rgba(60,58,55,.55)'; c.fillRect(0, f * 64, w, 2);
      for (let x = -off; x < w; x += 128) c.fillRect(x, f * 64, 2, 64);
    }
  }), 2.4, 1.2);
  // Teja plana cerámica, gris pizarra: hiladas de 33 cm, juntas a matacán.
  tx.teja = textura(lienzo(256, 256, (c, w, h) => {
    ruido(c, w, h, '#4a4d52', 0.12, 4000, 4, 2);
    for (let f = 0; f < 3; f++) {
      const y = f * h / 3, off = f % 2 ? 32 : 0;
      const g = c.createLinearGradient(0, y, 0, y + h / 3);
      g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(0.12, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(255,255,255,.06)');
      c.fillStyle = g; c.fillRect(0, y, w, h / 3);
      c.fillStyle = 'rgba(0,0,0,.4)';
      for (let x = off; x < w; x += 64) c.fillRect(x, y, 2, h / 3);
    }
  }), 1);
  // La teja solar: plana, casi negra, con las células.
  tx.solar = textura(lienzo(256, 256, (c, w, h) => {
    c.fillStyle = '#141b26'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) {
      const g = c.createLinearGradient(x, y, x + 30, y + 30);
      g.addColorStop(0, '#1f2b3d'); g.addColorStop(1, '#121924');
      c.fillStyle = g; c.fillRect(x + 1, y + 1, 30, 30);
    }
    c.fillStyle = 'rgba(160,175,190,.35)';
    for (let y = 0; y < h; y += 128) c.fillRect(0, y, w, 2);
    for (let x = 0; x < w; x += 128) c.fillRect(x, 0, 2, h);
  }), 1.2, 1.2);
  tx.cesped = textura(lienzo(256, 256, (c, w, h) => ruido(c, w, h, '#6f8a4a', 0.2, 9000, 5, 2)), 3);
  tx.campo = textura(lienzo(256, 256, (c, w, h) => ruido(c, w, h, '#8b8a63', 0.1, 6000, 6, 4)), 9);
  tx.asfalto = textura(lienzo(256, 256, (c, w, h) => ruido(c, w, h, '#3c3b3a', 0.14, 9000, 7, 1.5)), 3);
  tx.acera = textura(lienzo(256, 256, (c, w, h) => {
    ruido(c, w, h, '#a8a296', 0.1, 4000, 8, 1.5);
    c.fillStyle = 'rgba(70,66,60,.18)';
    for (let i = 0; i < w; i += 64) { c.fillRect(i, 0, 1.5, h); c.fillRect(0, i, w, 1.5); }
  }), 1.2);
  // Losas de granito del camino.
  tx.losas = textura(lienzo(256, 256, (c, w, h) => {
    ruido(c, w, h, '#b3aea6', 0.2, 8000, 9, 1.2);
    c.fillStyle = 'rgba(55,52,48,.6)';
    for (let y = 0; y < h; y += 85) c.fillRect(0, y, w, 3);
    for (let y = 0, f = 0; y < h; y += 85, f++) for (let x = f % 2 ? 64 : 0; x < w; x += 128) c.fillRect(x, y, 3, 85);
  }), 1.2);
  tx.madera = textura(lienzo(128, 512, (c, w, h) => {
    c.fillStyle = '#8a5d38'; c.fillRect(0, 0, w, h);
    const r = azar(10);
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = `rgba(${r() > 0.5 ? '60,35,18' : '170,120,75'},${0.15 + r() * 0.25})`;
      c.lineWidth = 0.5 + r() * 2;
      const x = r() * w;
      c.beginPath(); c.moveTo(x, 0);
      for (let y = 0; y <= h; y += 32) c.lineTo(x + Math.sin(y / 60 + i) * 3, y);
      c.stroke();
    }
  }), 0.6, 2.4);
  tx.chapa = textura(lienzo(128, 128, (c, w, h) => {
    ruido(c, w, h, '#5d6166', 0.12, 1500, 11, 1);
    c.strokeStyle = 'rgba(200,205,210,.35)'; c.lineWidth = 2;
    for (let i = 0; i < w; i += 16) for (let j = 0; j < h; j += 16) {
      c.beginPath(); c.moveTo(i + 3, j + 12); c.lineTo(i + 12, j + 3); c.stroke();
    }
  }), 0.4);
  tx.malla = (() => {
    const t = textura(lienzo(64, 64, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.strokeStyle = 'rgba(46,70,46,1)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke();
    }), 0.06);
    return t;
  })();
  return tx;
}

// ══════════════════ GEOMETRÍA ══════════════════

/** El marco de una fachada: a lo largo (ex), arriba (ey) y hacia fuera (ez). */
function marco(c, f) {
  const fa = c.fachadas[f];
  const largo = Math.hypot(fa.b[0] - fa.a[0], fa.b[1] - fa.a[1]);
  const t = [(fa.b[0] - fa.a[0]) / largo, (fa.b[1] - fa.a[1]) / largo];
  const ex = new T.Vector3(t[0], 0, -t[1]), ey = new T.Vector3(0, 1, 0);
  const ez = new T.Vector3().crossVectors(ex, ey);
  const o = L2T(fa.a);
  const en = (a, z, out = 0) => o.clone().addScaledVector(ex, a).addScaledVector(ey, z).addScaledVector(ez, out);
  const rot = new T.Matrix4().makeBasis(ex, ey, ez);
  return { fa, largo, ex, ey, ez, en, rot };
}

/** Una caja en el marco de una fachada: [a0, a1] a lo largo, [z0, z1] de alto, [o0, o1] hacia fuera. */
function cajaEn(m, a0, a1, z0, z1, o0, o1) {
  const g = caja(a1 - a0, z1 - z0, o1 - o0, a0, z0);
  g.applyMatrix4(m.rot.clone().setPosition(m.en((a0 + a1) / 2, (z0 + z1) / 2, (o0 + o1) / 2)));
  return g;
}

/** Un prisma convexo a partir de sus caras (listas de vértices), con las caras hacia fuera. */
function prisma(caras, uvDe) {
  const centro = new T.Vector3();
  let n = 0;
  for (const c of caras) for (const v of c) { centro.add(v); n++; }
  centro.multiplyScalar(1 / n);
  const pos = [], uvs = [];
  for (const c of caras) {
    let vs = c;
    const nrm = new T.Vector3().crossVectors(vs[1].clone().sub(vs[0]), vs[2].clone().sub(vs[0]));
    const fc = vs.reduce((t, v) => t.add(v), new T.Vector3()).multiplyScalar(1 / vs.length);
    if (nrm.dot(fc.sub(centro)) < 0) vs = vs.slice().reverse();
    for (let i = 1; i < vs.length - 1; i++) for (const v of [vs[0], vs[i], vs[i + 1]]) {
      pos.push(v.x, v.y, v.z);
      const uv = uvDe(v);
      uvs.push(uv[0], uv[1]);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/** Una losa (un faldón) de grosor `e` bajo los cuatro puntos de arriba. */
function losa(top, e) {
  const bot = top.map(v => v.clone().add(new T.Vector3(0, -e, 0)));
  const u = top[1].clone().sub(top[0]).normalize(), v = top[3].clone().sub(top[0]).normalize();
  const uvDe = p => { const d = p.clone().sub(top[0]); return [d.dot(u), d.dot(v)]; };
  const caras = [top, bot, ...top.map((_, i) => [top[i], top[(i + 1) % 4], bot[(i + 1) % 4], bot[i]])];
  return prisma(caras, uvDe);
}

/** Polígono plano (local) a la altura z, para el suelo. */
function suelo(pts, z, uv = 1) {
  const sh = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])));
  const g = new T.ShapeGeometry(sh);
  g.rotateX(-Math.PI / 2);
  g.translate(0, z, 0);
  if (uv !== 1) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * uv, a.getY(i) * uv); }
  return g;
}

/**
 * El suelo de la parcela con el relieve de tu levantamiento: una malla tendida de la
 * esquina izquierda de la calle a las del fondo (la parcela tiene cuatro lados), con la
 * altura de cada punto. Devuelve la geometría y la cota más baja (para la foto aérea).
 */
function sueloConRelieve(g, altura, paso = 0.5) {
  const esq = g.pts.map(p => ({ p, uv: aUV(g, p) })).sort((a, b) => a.uv[1] - b.uv[1]);
  const [A, B] = esq.slice(0, 2).sort((a, b) => a.uv[0] - b.uv[0]).map(x => x.p);
  const [D, C] = esq.slice(2).sort((a, b) => a.uv[0] - b.uv[0]).map(x => x.p);
  const nx = Math.max(2, Math.ceil(g.frente / paso)), ny = Math.max(2, Math.ceil(g.fondo / paso));
  const pos = [], uvs = [], idx = [];
  let min = Infinity;
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const a = i / nx, b = j / ny;
      const p = [0, 1].map(k => (1 - a) * (1 - b) * A[k] + a * (1 - b) * B[k] + a * b * C[k] + (1 - a) * b * D[k]);
      const y = altura(p) + 0.005;
      if (y < min) min = y;
      const v = L2T(p, y);
      pos.push(v.x, v.y, v.z);
      uvs.push(p[0], p[1]);
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // que mire hacia arriba: el sentido de giro depende de cómo esté la parcela
  if (geo.attributes.normal.getY(0) < 0) {
    geo.setIndex(idx.map((_, k) => idx[k - (k % 3) + 2 - (k % 3)]));
    geo.computeVertexNormals();
  }
  return { geo, min };
}

/** [a, b] en trozos de como mucho `max` metros: la valla baja escalonada con el terreno. */
const trozos = (a, b, max = 2) => {
  const n = Math.max(1, Math.ceil((b - a) / max));
  return Array.from({ length: n }, (_, i) => [a + (b - a) * i / n, a + (b - a) * (i + 1) / n]);
};

/** Un trozo recto entre dos puntos locales, de ancho w, de z0 a z1 (calles, aceras, caminos, muretes). */
function tira(p, q, w, z0, z1) {
  const d = [q[0] - p[0], q[1] - p[1]];
  const L = Math.hypot(d[0], d[1]);
  const g = caja(L, z1 - z0, w, 0, z0);
  const ex = new T.Vector3(d[0] / L, 0, -d[1] / L), ey = new T.Vector3(0, 1, 0);
  const ez = new T.Vector3().crossVectors(ex, ey);
  const m = new T.Matrix4().makeBasis(ex, ey, ez).setPosition(L2T([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], (z0 + z1) / 2));
  g.applyMatrix4(m);
  return g;
}

/** Una línea de cota entre dos puntos locales (a la altura z), con sus remates. */
function cota(p, q, z, mat) {
  const d = [q[0] - p[0], q[1] - p[1]];
  const L = Math.hypot(d[0], d[1]) || 1;
  const n = [-d[1] / L * 0.35, d[0] / L * 0.35];
  const pts = [L2T(p, z), L2T(q, z), L2T([p[0] - n[0], p[1] - n[1]], z), L2T([p[0] + n[0], p[1] + n[1]], z),
    L2T([q[0] - n[0], q[1] - n[1]], z), L2T([q[0] + n[0], q[1] + n[1]], z)];
  const g = new T.BufferGeometry().setFromPoints(pts);
  const l = new T.LineSegments(g, mat);
  l.renderOrder = 15;
  return l;
}

// ══════════════════ LA ESCENA ══════════════════

function materiales(tx) {
  const M = (o) => new T.MeshStandardMaterial(o);
  return {
    revoco: M({ map: tx.revoco, roughness: 0.92, envMapIntensity: 0.55 }),
    granito: M({ map: tx.granito, roughness: 0.78, envMapIntensity: 0.55 }),
    carpinteria: M({ color: 0x2a2e33, roughness: 0.45, metalness: 0.5 }),
    vidrio: new T.MeshStandardMaterial({ color: 0x8fa9bb, roughness: 0.03, metalness: 0.15, envMapIntensity: 1.6, transparent: true, opacity: 0.32, depthWrite: false }),
    madera: M({ map: tx.madera, roughness: 0.62 }),
    teja: M({ map: tx.teja, roughness: 0.78 }),
    solar: M({ map: tx.solar, roughness: 0.22, metalness: 0.55, envMapIntensity: 1.2 }),
    cumbrera: M({ color: 0x2c2f33, roughness: 0.6, metalness: 0.2 }),
    cesped: M({ map: tx.cesped, roughness: 1, envMapIntensity: 0.35 }),
    campo: M({ map: tx.campo, roughness: 1, envMapIntensity: 0.25 }),
    asfalto: M({ map: tx.asfalto, roughness: 0.95, envMapIntensity: 0.2 }),
    acera: M({ map: tx.acera, roughness: 0.9, envMapIntensity: 0.3 }),
    losas: M({ map: tx.losas, roughness: 0.85, envMapIntensity: 0.35 }),
    chapa: M({ map: tx.chapa, roughness: 0.6, metalness: 0.25, envMapIntensity: 0.35 }),
    malla: new T.MeshStandardMaterial({ map: tx.malla, transparent: true, alphaTest: 0.35, side: T.DoubleSide, roughness: 0.8 }),
    vecinoMuro: M({ color: 0xdcd5c8, roughness: 0.95 }),
    vecinoTejado: M({ color: 0x9c5a43, roughness: 0.9 }),
    vecinoBajo: M({ color: 0xc9c6bf, roughness: 0.95 }),
    unidad: M({ color: 0xe9ebec, roughness: 0.6, metalness: 0.2 }),
    tronco: M({ color: 0x5b4636, roughness: 1 }),
    hoja: {
      pino: M({ color: 0x3f5b34, roughness: 0.95, flatShading: true }),
      'pino-pinonero': M({ color: 0x48653a, roughness: 0.95, flatShading: true }),
      encina: M({ color: 0x4b5a38, roughness: 0.95, flatShading: true }),
      roble: M({ color: 0x5f7a3d, roughness: 0.95, flatShading: true }),
      frondoso: M({ color: 0x5c7d44, roughness: 0.95, flatShading: true }),
      cipres: M({ color: 0x2f4a2f, roughness: 0.95, flatShading: true }),
      seto: M({ color: 0x3d5e36, roughness: 0.95, flatShading: true }),
    },
    cota: new T.LineBasicMaterial({ color: 0xffc94d }),
    retranqueo: new T.LineDashedMaterial({ color: 0xffffff, dashSize: 0.6, gapSize: 0.4, transparent: true, opacity: 0.7 }),
    linde: new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }),
    envolvente: new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false, roughness: 1, side: T.DoubleSide }),
    envolventeBorde: new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }),
    amarillo: new T.LineBasicMaterial({ color: 0xf2c230 }),
  };
}

/** Levanta la escena entera de un proyecto. Devuelve los grupos por capa. */
function levantar(s, vol, mat) {
  const raiz = new T.Group();
  const capas = { tejado: new T.Group(), cotas: new T.Group(), valla: new T.Group(), vecinos: new T.Group() };
  const calle = new T.Group();
  raiz.add(calle);
  const deCalle = new Cubos();
  for (const k in capas) raiz.add(capas[k]);
  const { g, c, alt, huecos, tejado: tej, accesos: acc, cotas } = vol;
  const muro = s.normativa?.muro ?? 0.3;
  const casa = new Cubos(), techo = new Cubos(), fuera = new Cubos(), valla = new Cubos();
  // El relieve de tu levantamiento (terreno.js): la casa apoya en su plataforma, a y = 0,
  // y lo demás (la valla, el camino, la calle) va a la altura del terreno en su sitio.
  const altura = alturaRelativa(s, terrenoPuesto());
  const relieve = altura && g.pts.length === 4 ? sueloConRelieve(g, altura) : null;
  const h = p => (relieve ? altura(p) : 0);
  const enterrar = relieve ? 0.3 : 0;   // con relieve, los muretes bajan un poco: que no floten

  // ── el suelo: alrededor, la parcela y la calle ──
  const campo = new T.PlaneGeometry(900, 900);
  campo.rotateX(-Math.PI / 2);
  { const a = campo.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * 900, a.getY(i) * 900); }
  const mCampo = new T.Mesh(campo, mat.campo);
  mCampo.position.y = -0.02; mCampo.receiveShadow = true;
  raiz.add(mCampo);
  const parcela = new T.Mesh(relieve ? relieve.geo : suelo(g.pts, 0.005), mat.cesped);
  parcela.receiveShadow = true;
  raiz.add(parcela);
  {
    const l = g.calle, t = [(l.b[0] - l.a[0]) / l.largo, (l.b[1] - l.a[1]) / l.largo], n = l.fuera;
    const p0 = [l.a[0] - t[0] * 70, l.a[1] - t[1] * 70], p1 = [l.b[0] + t[0] * 70, l.b[1] + t[1] * 70];
    const off = (p, k) => [p[0] + n[0] * k, p[1] + n[1] * k];
    const hc = h([(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]);   // la calle, a la altura del terreno en su borde
    deCalle.add(mat.acera, tira(off(p0, 0.8), off(p1, 0.8), 1.6, hc - 0.02 - enterrar, hc + 0.14));
    deCalle.add(mat.asfalto, tira(off(p0, 4.8), off(p1, 4.8), 6.4, hc - 0.02 - enterrar, hc + 0.01));
    deCalle.add(mat.acera, tira(off(p0, 8.8), off(p1, 8.8), 1.6, hc - 0.02 - enterrar, hc + 0.14));
  }

  // ── la casa: zócalo, muros con sus huecos, carpinterías, la entrada ──
  const huecosF = f => huecos.filter(h => h.f === f);
  const puerta = puertaDe(huecos);
  for (let f = 0; f < 4; f++) {
    const m = marco(c, f);
    const L = m.largo;
    const corta = f % 2 === 1 ? muro : 0;   // las fachadas 1 y 3 van entre las otras dos
    const hs = huecosF(f).map(h => ({ x0: h.desde - corta, x1: h.hasta - corta, z0: h.z0, z1: h.z1 }));
    // La entrada lleva piedra alrededor: el revoco se corta ahí.
    let piedra = null;
    if (puerta && puerta.f === f) piedra = { a0: Math.max(corta + 0.05, puerta.desde - 0.75), a1: Math.min(L - corta - 0.05, puerta.hasta + 0.75), z1: alt.techoBaja + 0.3 };
    for (const p of muroConHuecos(L - 2 * corta, alt.cornisa, hs)) casa.add(mat.revoco, cajaEn(m, p.x0 + corta, p.x1 + corta, p.z0, p.z1, -muro, 0));
    // zócalo de granito
    casa.add(mat.granito, cajaEn(m, f % 2 ? 0 : -0.03, f % 2 ? L : L + 0.03, 0, alt.zocalo, 0, 0.03));
    if (piedra) {
      const hp = huecosF(f).filter(h => h.tipo === 'puerta' || h.tipo === 'lateral').map(h => ({ x0: h.desde - piedra.a0, x1: h.hasta - piedra.a0, z0: h.z0, z1: h.z1 }));
      for (const p of muroConHuecos(piedra.a1 - piedra.a0, piedra.z1, hp)) casa.add(mat.granito, cajaEn(m, p.x0 + piedra.a0, p.x1 + piedra.a0, p.z0, p.z1, 0, 0.045));
    }
    // carpinterías y vidrios
    for (const h of huecosF(f)) {
      const a0 = h.desde, a1 = h.hasta, z0 = h.z0, z1 = h.z1, k = 0.06;
      const o0 = -0.2, o1 = -0.12;
      if (h.tipo === 'puerta') {
        casa.add(mat.carpinteria, cajaEn(m, a0, a0 + k, z0, z1, o0, o1));
        casa.add(mat.carpinteria, cajaEn(m, a1 - k, a1, z0, z1, o0, o1));
        casa.add(mat.carpinteria, cajaEn(m, a0, a1, z1 - k, z1, o0, o1));
        casa.add(mat.madera, cajaEn(m, a0 + k, a1 - k, z0, z1 - k, -0.22, -0.17));
        casa.add(mat.carpinteria, cajaEn(m, a1 - k - 0.16, a1 - k - 0.12, z0 + 0.55, z0 + 1.95, -0.17, -0.11)); // tirador
        continue;
      }
      casa.add(mat.vidrio, cajaEn(m, a0, a1, z0, z1, -0.165, -0.155));
      casa.add(mat.carpinteria, cajaEn(m, a0, a0 + k, z0, z1, o0, o1));
      casa.add(mat.carpinteria, cajaEn(m, a1 - k, a1, z0, z1, o0, o1));
      casa.add(mat.carpinteria, cajaEn(m, a0, a1, z1 - k, z1, o0, o1));
      casa.add(mat.carpinteria, cajaEn(m, a0, a1, z0, z0 + k, o0, o1));
      // parteluces: las hojas
      const hojas = h.tipo === 'cristalera' ? Math.max(1, Math.round((a1 - a0) / 1.6)) : h.tipo === 'rasgado' ? 1 : (a1 - a0) > 1.3 ? 2 : 1;
      for (let i = 1; i < hojas; i++) {
        const x = a0 + (a1 - a0) * i / hojas;
        casa.add(mat.carpinteria, cajaEn(m, x - k / 2, x + k / 2, z0, z1, o0, o1));
      }
      if (z1 - z0 > 3.5) { // la doble altura: un travesaño a la altura del forjado
        casa.add(mat.carpinteria, cajaEn(m, a0, a1, alt.sueloAlta - 0.05, alt.sueloAlta + 0.03, o0, o1));
      }
      if (z0 > alt.suelo + 0.1) casa.add(mat.granito, cajaEn(m, a0 - 0.05, a1 + 0.05, z0 - 0.05, z0, -0.16, 0.05));
    }
    // la entrada: marquesina, número y descansillo
    if (puerta && puerta.f === f) {
      const a0 = puerta.desde - 0.55, a1 = puerta.hasta + 0.55;
      casa.add(mat.carpinteria, cajaEn(m, a0, a1, alt.suelo + 2.78, alt.suelo + 2.92, 0, 1.35));
      casa.add(mat.granito, cajaEn(m, a0 + 0.1, a1 - 0.1, 0, alt.suelo - 0.01, 0, 1.5));
      casa.add(mat.granito, cajaEn(m, a0 + 0.1, a1 - 0.1, 0, alt.suelo / 2, 1.5, 1.85));
      const num = letrero('13', { tam: 1, fondo: 'rgba(0,0,0,0)', color: '#1b1f24' });
      const tex = num.material.map;
      const plano = new T.Mesh(new T.PlaneGeometry(0.34 * tex.image.width / tex.image.height, 0.34),
        new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, metalness: 0.6 }));
      plano.position.copy(m.en(puerta.hasta + 0.38, alt.suelo + 1.75, 0.05));
      plano.quaternion.setFromRotationMatrix(m.rot);
      raiz.add(plano);
    }
  }
  // Los forjados vistos desde fuera: el suelo de la planta baja.
  {
    const pts = c.esquinas;
    const g0 = suelo(pts, alt.suelo - 0.02);
    casa.add(mat.granito, g0);
  }

  // ── el tejado ──
  const pl = (p) => { const q = c.aLocalPlano(p[0], p[1]); return L2T(q, p[2]); };
  for (const fa of tej.faldones) techo.add(fa.solar ? mat.solar : mat.teja, losa(fa.pts.map(pl), 0.22));
  {
    const a = tej.faldones[0].pts[2], b = tej.faldones[0].pts[3];
    const A = pl(a), B = pl(b);
    const d = B.clone().sub(A), L = d.length();
    const g0 = caja(L, 0.12, 0.3);
    const ex = d.normalize(), ey = new T.Vector3(0, 1, 0), ez = new T.Vector3().crossVectors(ex, ey);
    g0.applyMatrix4(new T.Matrix4().makeBasis(ex, ey, ez).setPosition(A.clone().add(B).multiplyScalar(0.5).add(new T.Vector3(0, 0.02, 0))));
    techo.add(mat.cumbrera, g0);
  }
  for (const p of tej.pinones) {
    const m = marco(c, p.f);
    const sh = new T.Shape([new T.Vector2(0, p.z0), new T.Vector2(p.largo, p.z0), new T.Vector2(p.apice, p.z1)]);
    const g0 = new T.ExtrudeGeometry(sh, { depth: muro, bevelEnabled: false });
    g0.applyMatrix4(m.rot.clone().setPosition(m.en(0, 0, -muro)));
    casa.add(mat.revoco, g0);
  }

  // ── la parcela: valla, cancelas, camino, montacoches ──
  const cancelasEn = acc.cancelas.map(x => ({ ...x, a: deUV(g, x.u0, 0), b: deUV(g, x.u1, 0) }));
  for (const l of g.lados) {
    const t = [(l.b[0] - l.a[0]) / l.largo, (l.b[1] - l.a[1]) / l.largo];
    const den = [-l.fuera[0], -l.fuera[1]];
    const en = (a, k) => [l.a[0] + t[0] * a + den[0] * k, l.a[1] + t[1] * a + den[1] * k];
    // los huecos de las cancelas, a lo largo de este lado
    const cortes = l.tipo === 'calle'
      ? cancelasEn.map(x => [x.a, x.b].map(p => (p[0] - l.a[0]) * t[0] + (p[1] - l.a[1]) * t[1]).sort((p, q) => p - q))
      : [];
    let tramosV = [[0, l.largo]];
    for (const [c0, c1] of cortes) tramosV = tramosV.flatMap(([a, b]) => (c1 <= a || c0 >= b ? [[a, b]] : [[a, c0], [c1, b]].filter(([p, q]) => q - p > 0.05)));
    for (const [a, b] of tramosV) {
      // a trozos: con relieve, cada uno a la altura del terreno en su sitio (sin relieve, uno solo)
      for (const [a1, b1] of relieve ? trozos(a, b) : [[a, b]]) {
        const hz = h(en((a1 + b1) / 2, 0.17));
        valla.add(mat.granito, tira(en(a1, 0.17), en(b1, 0.17), 0.34, hz - enterrar, hz + 0.8));
        if (l.tipo === 'calle') {
          valla.add(mat.carpinteria, tira(en(a1, 0.17), en(b1, 0.17), 0.04, hz + 1.96, hz + 2.0));
          for (let x = a1 + 0.06; x < b1 - 0.03; x += 0.11) valla.add(mat.carpinteria, tira(en(x - 0.012, 0.17), en(x + 0.012, 0.17), 0.025, hz + 0.8, hz + 1.97));
        }
      }
    }
    if (l.tipo !== 'calle') {
      const p = en(0, 0.17), q = en(l.largo, 0.17);
      const malla = new T.PlaneGeometry(l.largo, 1.2);
      const a = malla.attributes.uv;
      for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * l.largo, a.getY(i) * 1.2);
      const ex = new T.Vector3(t[0], 0, -t[1]), ey = new T.Vector3(0, 1, 0), ez = new T.Vector3().crossVectors(ex, ey);
      // la malla sigue la altura media del terreno a lo largo del lado
      const hm = relieve ? [0.1, 0.3, 0.5, 0.7, 0.9].reduce((t, k) => t + h(en(l.largo * k, 0.17)), 0) / 5 : 0;
      malla.applyMatrix4(new T.Matrix4().makeBasis(ex, ey, ez).setPosition(L2T([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], 1.4 + hm)));
      const mm = new T.Mesh(malla, mat.malla);
      mm.castShadow = true;
      capas.valla.add(mm);
    } else {
      // machones de piedra y las hojas de las cancelas, de barrotes como la valla
      for (const x of cancelasEn) {
        const [c0, c1] = [x.a, x.b].map(p => (p[0] - l.a[0]) * t[0] + (p[1] - l.a[1]) * t[1]).sort((p, q) => p - q);
        const hz = h(en((c0 + c1) / 2, 0.2));
        for (const cc of [c0 - 0.22, c1 + 0.22]) valla.add(mat.granito, tira(en(cc - 0.22, 0.2), en(cc + 0.22, 0.2), 0.44, hz - enterrar, hz + 2.15));
        valla.add(mat.carpinteria, tira(en(c0, 0.22), en(c1, 0.22), 0.05, hz + 1.92, hz + 2.0));
        valla.add(mat.carpinteria, tira(en(c0, 0.22), en(c1, 0.22), 0.05, hz + 0.06, hz + 0.14));
        for (let k = c0 + 0.06; k < c1 - 0.03; k += 0.11) valla.add(mat.carpinteria, tira(en(k - 0.012, 0.22), en(k + 0.012, 0.22), 0.025, hz + 0.06, hz + 1.95));
        if (x.tipo === 'peatonal') { // buzón y videoportero en el machón
          valla.add(mat.carpinteria, tira(en(c1 + 0.08, -0.01), en(c1 + 0.36, -0.01), 0.04, hz + 1.1, hz + 1.5));
        }
      }
    }
  }
  // el camino, de la cancela a la puerta
  const cam = acc.camino.map(([u, v]) => deUV(g, u, v));
  for (let i = 0; i < cam.length - 1; i++) {
    const p = cam[i], q = cam[i + 1];
    const d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(d[0], d[1]);
    const e = [d[0] / L * 0.6, d[1] / L * 0.6];
    const hz = h([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
    fuera.add(mat.losas, tira([p[0] - e[0], p[1] - e[1]], [q[0] + e[0], q[1] + e[1]], 1.2, hz - enterrar / 3, hz + 0.04));
  }
  if (acc.montacoches) {
    const mc = acc.montacoches;
    const pts = [deUV(g, mc.u0, mc.v0), deUV(g, mc.u1, mc.v0), deUV(g, mc.u1, mc.v1), deUV(g, mc.u0, mc.v1)];
    const hmc = h(deUV(g, (mc.u0 + mc.u1) / 2, (mc.v0 + mc.v1) / 2));
    fuera.add(mat.chapa, tira(deUV(g, (mc.u0 + mc.u1) / 2, mc.v0), deUV(g, (mc.u0 + mc.u1) / 2, mc.v1), mc.ancho, hmc - enterrar, hmc + 0.035));
    const borde = new T.LineLoop(new T.BufferGeometry().setFromPoints(pts.map(p => L2T(p, hmc + 0.04))), mat.amarillo);
    raiz.add(borde);
    // de la cancela de coches al montacoches, losas
    const cc = acc.cancelas.find(x => x.tipo === 'coches');
    if (cc && mc.v0 > 0.25) {
      const hl = h(deUV(g, (cc.u0 + cc.u1) / 2, mc.v0 / 2));
      fuera.add(mat.losas, tira(deUV(g, (cc.u0 + cc.u1) / 2, 0), deUV(g, (cc.u0 + cc.u1) / 2, mc.v0), cc.u1 - cc.u0, hl - enterrar / 3, hl + 0.03));
    }
  }
  // la unidad exterior de la aerotermia, junto a la fachada que no da a la calle ni al jardín
  if (s.calidades?.unidadExterior === 'si' && s.calidades?.aerotermia !== 'no') {
    const fLat = c.fachadas.findIndex(f => f.delante === 'derecha' || f.delante === 'izquierda');
    if (fLat >= 0) {
      const m = marco(c, fLat);
      casa.add(mat.unidad, cajaEn(m, m.largo - 3.2, m.largo - 2.1, 0.05, 1.0, 0.05, 0.45));
    }
  }

  // ── lo de alrededor ──
  const cat = s.parcela?.catastro;
  const dentroDe = (p, poli) => {
    let dentro = false;
    for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
      const a = poli[i], b = poli[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) dentro = !dentro;
    }
    return dentro;
  };
  let vecinos = 0;
  if (tieneEntorno(cat)) {
    const vb = new Cubos();
    for (const e of cat.entorno.edificios || []) {
      const pts = e.pts.map(p => g.aLocal(p));
      const cx = pts.reduce((t, p) => t + p[0], 0) / pts.length, cy = pts.reduce((t, p) => t + p[1], 0) / pts.length;
      if (dentroDe([cx, cy], g.pts) || Math.hypot(cx, cy) > 130) continue;
      const alto = e.p > 0 ? e.p * 3 + 0.3 : 0.25;
      const sh = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])));
      const geo = new T.ExtrudeGeometry(sh, { depth: alto, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      if (e.p > 0) {
        const malla = new T.Mesh(geo, [mat.vecinoTejado, mat.vecinoMuro]);
        malla.castShadow = true; malla.receiveShadow = true;
        capas.vecinos.add(malla);
        vecinos++;
      } else vb.add(mat.vecinoBajo, geo);
    }
    for (const x of vb.mallas({ sombra: false })) capas.vecinos.add(x);
    // las lindes de las parcelas de alrededor, como murete bajo (sin repetir las compartidas)
    const vistas = new Set();
    const lindes = [];
    for (const p of cat.entorno.parcelas || []) {
      const pts = p.pts.map(q => g.aLocal(q));
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const k = [a, b].map(q => q.map(v => Math.round(v * 2) / 2).join(',')).sort().join('|');
        if (vistas.has(k) || Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3) continue;
        vistas.add(k);
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (Math.hypot(m[0], m[1]) > 130 || g.lados.some(l => Math.abs(-((m[0] - l.a[0]) * l.fuera[0] + (m[1] - l.a[1]) * l.fuera[1])) < 0.3 && dentroDe([m[0] - l.fuera[0] * 0.5, m[1] - l.fuera[1] * 0.5], g.pts))) continue;
        lindes.push(L2T(a, 0.06), L2T(b, 0.06));
      }
    }
    if (lindes.length) capas.vecinos.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(lindes), mat.linde));
    // Lo que se sabe de cada parcela de al lado: qué es y, si se va a construir, dónde se podría
    const ve = vecinosDe(s);
    for (const p of cat.entorno.parcelas || []) {
      const v = ve[p.ref];
      if (!v) continue;
      const pts = p.pts.map(q => g.aLocal(q));
      const est = ESTADOS_VECINA[v.estado];
      const cx = pts.reduce((t, q) => t + q[0], 0) / pts.length, cy = pts.reduce((t, q) => t + q[1], 0) / pts.length;
      const sp = letrero(`${v.etiqueta ? v.etiqueta + ': ' : ''}${est.titulo} · ${est.texto}`, { tam: 0.034, fondo: est.construir ? 'rgba(14,19,25,.78)' : 'rgba(40,90,40,.85)', encima: false });
      sp.position.copy(L2T([cx, cy], est.construir ? 8.2 : 4));
      capas.vecinos.add(sp);
      if (!est.construir) continue;
      const env = envolventeVecina(s, g, pts);
      if (!env) continue;
      const sh = new T.Shape(env.pts.map(q => new T.Vector2(q[0], q[1])));
      const geo = new T.ExtrudeGeometry(sh, { depth: env.alto, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const malla = new T.Mesh(geo, mat.envolvente);
      malla.renderOrder = 5;
      capas.vecinos.add(malla);
      const borde = new T.LineSegments(new T.EdgesGeometry(geo), mat.envolventeBorde);
      capas.vecinos.add(borde);
      vecinos++;
    }
  }
  // Los árboles que se saben (Street View, la topografía o puestos a mano).
  const casaPoli = c.esquinas.map(e => e.slice());
  const cercaDeCasa = q => dentroDe(q, casaPoli) || casaPoli.some((e, i) => {
    const f = casaPoli[(i + 1) % 4], d = [f[0] - e[0], f[1] - e[1]], L2 = d[0] * d[0] + d[1] * d[1];
    const t = Math.max(0, Math.min(1, ((q[0] - e[0]) * d[0] + (q[1] - e[1]) * d[1]) / L2));
    return Math.hypot(q[0] - e[0] - t * d[0], q[1] - e[1] - t * d[1]) < 1.2;
  });
  const deFoto = (cat?.entorno?.arboles?.lista || []).map(a => ({ e: a.e, n: a.n, alto: a.h, copa: 2 * a.r, tipo: a.tipo === 'pino' ? 'pino' : 'frondoso' }));
  const arboles = [...arbolesDe(s), ...deFoto].filter(a => !cercaDeCasa(g.aLocal([a.e, a.n])));
  if (arboles.length) {
    const hojas = new Cubos(), troncos = new Cubos();
    const bola = (rx, ry, rz, x, y, z) => { const b = new T.SphereGeometry(1, 9, 7); b.scale(rx, ry, rz); b.translate(x, y, z); return b; };
    for (const a of arboles) {
      const p = L2T(g.aLocal([a.e, a.n]));
      const r = a.copa / 2, h = a.alto;
      const fuste = { pino: 0.62, 'pino-pinonero': 0.58, cipres: 0.12, seto: 0 }[a.tipo] ?? 0.36;
      if (fuste) {
        const t0 = new T.CylinderGeometry(Math.max(0.1, h * 0.012), Math.max(0.14, h * 0.02), h * fuste + 0.4, 7);
        t0.translate(p.x, (h * fuste + 0.4) / 2, p.z);
        troncos.add(mat.tronco, t0);
      }
      const m = mat.hoja[a.tipo];
      if (a.tipo === 'cipres') { const c0 = new T.ConeGeometry(r, h * 0.92, 8); c0.translate(p.x, h * 0.08 + h * 0.46, p.z); hojas.add(m, c0); }
      else if (a.tipo === 'seto') hojas.add(m, bola(r, h / 2, 0.6, p.x, h / 2, p.z));
      else if (a.tipo === 'pino' || a.tipo === 'pino-pinonero') {
        const ry = h * (a.tipo === 'pino' ? 0.22 : 0.16);
        hojas.add(m, bola(r, ry, r, p.x, h - ry, p.z));
        hojas.add(m, bola(r * 0.7, ry * 0.8, r * 0.75, p.x + r * 0.25, h - ry * 1.9, p.z - r * 0.15));
      } else {
        const ry = h * 0.36;
        hojas.add(m, bola(r, ry, r, p.x, h - ry, p.z));
        hojas.add(m, bola(r * 0.72, ry * 0.75, r * 0.7, p.x - r * 0.3, h - ry * 1.15, p.z + r * 0.25));
      }
    }
    for (const x of [...hojas.mallas(), ...troncos.mallas()]) capas.vecinos.add(x);
  }

  // Los números de las parcelas vecinas que se saben, como en el Catastro.
  for (const v of g.vecinas) {
    const sp = letrero(`${v.etiqueta}${v.area ? ` · ${v.area} m²` : ''}`, { tam: 0.032, fondo: 'rgba(255,255,255,.78)', color: '#1d2a36', encima: false });
    sp.position.copy(L2T(v.punto, 2.2));
    capas.cotas.add(sp);
  }

  // ── cotas: a los linderos, la casa y sus alturas ──
  for (const l of cotas.lindes) {
    capas.cotas.add(cota(l.de, l.a, 0.12, mat.cota));
    const sp = letrero(`${f2(l.largo)} m`, { tam: 0.04, borde: l.cumple ? null : '#ff6b6b', encima: false });
    sp.position.copy(L2T([(l.de[0] + l.a[0]) / 2, (l.de[1] + l.a[1]) / 2], 1.1));
    capas.cotas.add(sp);
  }
  {
    const ed = c.edificable;
    const lin = new T.LineLoop(new T.BufferGeometry().setFromPoints(ed.map(p => L2T(p, 0.06 + Math.max(0, h(p))))), mat.retranqueo);
    lin.computeLineDistances();
    capas.cotas.add(lin);
    // las alturas, en la esquina que se ve desde la calle
    const ojo = vol.vistas.calle.ojo;
    const esq = c.esquinas.slice().sort((a, b) => Math.hypot(a[0] - ojo[0], a[1] - ojo[1]) - Math.hypot(b[0] - ojo[0], b[1] - ojo[1]))[0];
    const sube = new T.BufferGeometry().setFromPoints([L2T(esq, 0), L2T(esq, tej.cumbrera)]);
    capas.cotas.add(new T.LineSegments(sube, mat.cota));
    const s1 = letrero(`cornisa ${f2(tej.cornisa)} m`, { tam: 0.036, encima: false });
    s1.position.copy(L2T(esq, tej.cornisa));
    const s2 = letrero(`cumbrera ${f2(tej.cumbrera)} m`, { tam: 0.036, encima: false });
    s2.position.copy(L2T(esq, tej.cumbrera + 0.4));
    capas.cotas.add(s1, s2);
    if (acc.montacoches) {
      const mc = acc.montacoches;
      const sp = letrero(`montacoches ${f1(mc.ancho)} × ${f1(mc.largo)} m`, { tam: 0.032, borde: mc.cabe ? null : '#ff6b6b', encima: false });
      sp.position.copy(L2T(deUV(g, (mc.u0 + mc.u1) / 2, (mc.v0 + mc.v1) / 2), 0.5));
      capas.cotas.add(sp);
    }
  }

  for (const x of casa.mallas()) raiz.add(x);
  for (const x of techo.mallas()) capas.tejado.add(x);
  for (const x of fuera.mallas({ sombra: false })) raiz.add(x);
  for (const x of deCalle.mallas({ sombra: false })) calle.add(x);
  for (const x of valla.mallas()) capas.valla.add(x);
  return { raiz, capas, calle, vecinos, arboles: arboles.length, arbolesFoto: deFoto.length,
    relieve: !!relieve, minY: relieve ? relieve.min : null };
}

// ══════════════════ LA VISTA ══════════════════

/**
 * @param {{contenedor: HTMLElement, panel: HTMLElement, estado: () => object,
 *          cambiar: (fn: (s: object) => void) => void, toast: (t: string, ms?: number) => void,
 *          guardarFoto: (nombre: string, blob: Blob) => Promise<boolean>}} o
 */
export function crearVista3d(o) {
  const { contenedor, panel } = o;
  const hoy = new Date();
  const ver = {
    vista: 'calle', capas: { tejado: true, cotas: false, valla: true, vecinos: true, foto: true },
    mes: hoy.getMonth() + 1, dia: hoy.getDate(), hora: Math.min(19, Math.max(9, hoy.getHours() || 13)),
    auto: true, // la hora la puso la app: si a esa hora es de noche, se abre a mediodía
  };
  let renderer = null, scene, camera, controles, sky, skyEnv, pmrem, sol, hemi, env = null;
  let tx = null, mat = null, obra = null, clave = '', vol = null, activo = false, raf = 0, sucio = true;
  let anim = null, fotos = 0, trayendo = false, intentoEntorno = false;
  let aerea = null, aereaClave = '', pidiendoAerea = false; // la foto aérea del IGN, en el suelo
  let aereaImg = null, aereaRecuadro = null;
  let dentro = null, paseo = null, luzDentro = null, ultimo = 0;  // la casa por dentro y andar por ella
  let plantaPaseo = 'baja';

  function montar() {
    if (renderer) return true;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    } catch {
      contenedor.innerHTML = '<p class="v3-aviso">Este móvil no puede pintar en 3D (sin WebGL).</p>';
      return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.62;
    renderer.outputColorSpace = T.SRGBColorSpace;
    contenedor.innerHTML = '';
    contenedor.append(renderer.domElement);
    const brujula = document.createElement('div');
    brujula.className = 'v3-norte';
    brujula.innerHTML = '<span>N</span><i></i>';
    contenedor.append(brujula);
    scene = new T.Scene();
    scene.fog = new T.Fog(0xc9d2da, 160, 650);
    camera = new T.PerspectiveCamera(60, 1, 0.1, 2600);
    controles = new T.OrbitControls(camera, renderer.domElement);
    controles.enableDamping = true;
    controles.dampingFactor = 0.09;
    controles.maxPolarAngle = Math.PI / 2 - 0.02;
    controles.minDistance = 1.2;
    controles.maxDistance = 260;
    controles.screenSpacePanning = true;
    controles.addEventListener('start', () => { anim = null; ver.vista = 'libre'; marcarVista(); });
    sky = new T.Sky();
    sky.scale.setScalar(2000);
    scene.add(sky);
    skyEnv = new T.Sky();
    skyEnv.scale.setScalar(1000);
    pmrem = new T.PMREMGenerator(renderer);
    sol = new T.DirectionalLight(0xffffff, 3);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.03;
    const sc = sol.shadow.camera;
    sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 1; sc.far = 260;
    scene.add(sol, sol.target);
    hemi = new T.HemisphereLight(0xd6e6ff, 0x7d6f55, 0.7);
    scene.add(hemi);
    tx = texturas();
    mat = materiales(tx);
    new ResizeObserver(() => { medir(); }).observe(contenedor);
    medir();
    return true;
  }

  function medir() {
    if (!renderer) return;
    const w = Math.max(50, contenedor.clientWidth), h = Math.max(50, contenedor.clientHeight);
    renderer.setSize(w, h, true);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    sucio = true;
  }

  /** Lo que cambia la escena: si es lo mismo que la última vez, no se levanta otra vez. */
  function claveDe(s) {
    return JSON.stringify([s.plano, s.parcela, s.energia?.solar, s.calidades?.montacoches, s.calidades?.unidadExterior, s.normativa,
      terrenoPuesto()?.firma || null]);
  }

  function construir() {
    const s = o.estado();
    const k = claveDe(s);
    if (k === clave && obra) return;
    clave = k;
    if (obra) { scene.remove(obra.raiz); obra.raiz.traverse(x => { x.geometry?.dispose?.(); if (x.isSprite) { x.material.map?.dispose(); x.material.dispose(); } }); obra = null; }
    vol = volumenDe(s, enParcela(s));
    contenedor.dataset.verify = 'vista3d';
    contenedor.dataset.modo ??= 'fuera';
    if (!vol) { contenedor.dataset.listo = '0'; return; }
    obra = levantar(s, vol, mat);
    // por dentro: tabiques, muebles, escalera… (se ven también por las ventanas)
    dentro = levantarDentro(s, vol);
    obra.raiz.add(dentro.grupo);
    obra.capas.tejado.add(dentro.techoAlto);
    scene.add(obra.raiz);
    if (paseo) paseo.rehacer(dentro);
    else paseo = crearPaseo({ contenedor, camera, controles, dentro, avisar: y => { plantaPaseo = y.planta; marcarPaseo(y); } });
    aplicarCapas();
    ponerAerea();
    // los árboles se estiman cuando ya hay foto y edificios (lo que llegue antes, espera)
    if (aereaImg) setTimeout(() => estimarArboles(aereaImg, aereaRecuadro), 0);
    const centro = L2T(vol.c.esquinas.reduce((t, e) => [t[0] + e[0] / 4, t[1] + e[1] / 4], [0, 0]), 0);
    sol.target.position.copy(centro);
    Object.assign(contenedor.dataset, {
      huecos: vol.huecos.length, cancelas: vol.accesos.cancelas.length, cumbrera: vol.tejado.cumbrera, relieve: obra.relieve ? '1' : '0',
      puerta: puertaDe(vol.huecos)?.f ?? '', vecinos: obra.vecinos, arboles: obra.arboles, arbolesFoto: obra.arbolesFoto, listo: '1',
    });
    ponerSol();
    if (!camera.userData.colocada) { irA(ver.vista, false); camera.userData.colocada = true; }
    sucio = true;
  }

  function aplicarCapas() {
    if (!obra) return;
    for (const k in obra.capas) obra.capas[k].visible = !!ver.capas[k];
    // Con la foto aérea, la calle es la de la foto: la dibujada se quita.
    const conFoto = !!(aerea && ver.capas.foto);
    if (aerea) aerea.visible = !!ver.capas.foto;
    obra.calle.visible = !conFoto;
    sucio = true;
  }

  /**
   * Los árboles de alrededor, estimados de la foto aérea (arboleda.js): una vez por foto. Se
   * guardan con lo del Catastro, en el proyecto: así se ven también en tus fotos y en el repositorio.
   */
  function estimarArboles(img, b) {
    const s = o.estado();
    const cat = s.parcela?.catastro;
    if (!cat?.entorno || (cat.entorno.arboles && cat.entorno.arboles.recuadro?.join() === b.join())) return;
    try {
      const px = 640;
      const cv = document.createElement('canvas');
      cv.width = cv.height = px;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, px, px);
      const datos = ctx.getImageData(0, 0, px, px).data;
      const enEdificio = (e, n) => (cat.entorno.edificios || []).some(x => {
        let d = false;
        const q = x.pts;
        for (let i = 0, j = q.length - 1; i < q.length; j = i++)
          if ((q[i][1] > n) !== (q[j][1] > n) && e < (q[j][0] - q[i][0]) * (n - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) d = !d;
        return d;
      });
      const lista = arbolesDeFoto(datos, px, px, b, { fuera: enEdificio });
      o.cambiar(x => {
        const c2 = x.parcela.catastro;
        x.parcela = { ...x.parcela, catastro: { ...c2, entorno: { ...c2.entorno, arboles: { fecha: new Date().toISOString().slice(0, 10), recuadro: b,
          fuente: 'Estimados de la foto aérea del IGN (PNOA)', lista } } } };
      });
    } catch { /* sin árboles: la foto sigue en el suelo */ }
  }

  /** La foto aérea del IGN en el suelo, si se puede traer (se guarda en el teléfono). */
  async function ponerAerea() {
    const cat = o.estado().parcela?.catastro;
    if (!cat || !vol || !ver.capas.foto || pidiendoAerea) return;
    const k = JSON.stringify(cat.vertices);
    if (aerea && aereaClave === k) return;
    pidiendoAerea = true;
    contenedor.dataset.ortofoto = 'cargando';
    try {
      const { blob, recuadro: b } = await ortofoto(cat);
      const img = new Image();
      img.src = URL.createObjectURL(blob);
      await img.decode();
      const tex = new T.Texture(img);
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      // con relieve, la foto va por debajo de lo más bajo de la parcela, que no la tape
      const yFoto = obra?.minY != null ? Math.min(-0.008, obra.minY - 0.05) : -0.008;
      const vs = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(p => L2T(vol.g.aLocal(p), yFoto));
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute([vs[0], vs[1], vs[2], vs[0], vs[2], vs[3]].flatMap(v => [v.x, v.y, v.z]), 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
      geo.computeVertexNormals();
      if (aerea) { scene.remove(aerea); aerea.geometry.dispose(); aerea.material.map?.dispose(); aerea.material.dispose(); }
      aerea = new T.Mesh(geo, new T.MeshStandardMaterial({ map: tex, roughness: 1, side: T.DoubleSide }));
      aerea.receiveShadow = true;
      aereaClave = k;
      scene.add(aerea);
      aereaImg = img; aereaRecuadro = b;
      contenedor.dataset.ortofoto = '1';
      aplicarCapas();
      pintarPanel();
      estimarArboles(img, b);
    } catch {
      contenedor.dataset.ortofoto = '0';
    } finally {
      pidiendoAerea = false;
    }
  }

  function ponerSol() {
    if (!vol) return;
    const anio = new Date().getFullYear();
    let p = solA(anio, ver.mes, ver.dia, ver.hora, vol.g.lat, vol.g.lon);
    if (ver.auto && p.altura < 4) { ver.hora = 13; ver.auto = false; p = solA(anio, ver.mes, ver.dia, ver.hora, vol.g.lat, vol.g.lon); }
    const alt = p.altura * Math.PI / 180, az = p.acimut * Math.PI / 180;
    const dir = new T.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
    for (const s of [sky, skyEnv]) {
      const u = s.material.uniforms;
      u.sunPosition.value.copy(dir);
      u.turbidity.value = 3.5; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
      if (u.cloudCoverage) { u.cloudCoverage.value = 0.22; u.cloudDensity.value = 0.35; }
    }
    skyEnv.material.uniforms.showSunDisc && (skyEnv.material.uniforms.showSunDisc.value = 0);
    const arriba = p.altura > 0;
    // De noche, la luna y el cielo azul oscuro, con las ventanas encendidas: que la casa se vea.
    // (Solo con el sol, de noche todo era negro.)
    const noche = !arriba;
    const penumbra = Math.max(0, Math.min(1, (p.altura + 6) / 6)); // crepúsculo: de -6° a 0°
    sky.visible = !noche;
    // (el three.js de la app no exporta Color: se saca del de una luz)
    scene.background = noche ? hemi.color.clone().setRGB(0.05 + 0.1 * penumbra, 0.09 + 0.12 * penumbra, 0.17 + 0.16 * penumbra) : null;
    sol.visible = true;
    if (noche) {
      // la luna, alta y del lado contrario al sol
      const la = 38 * Math.PI / 180, lz = az + Math.PI;
      const dl = new T.Vector3(Math.sin(lz) * Math.cos(la), Math.sin(la), -Math.cos(lz) * Math.cos(la));
      sol.position.copy(sol.target.position).addScaledVector(dl, 120);
      sol.color.setRGB(0.68, 0.76, 1);
      sol.intensity = 0.55 + 0.4 * penumbra;
      hemi.color.setRGB(0.5, 0.6, 0.85); hemi.groundColor.setRGB(0.18, 0.2, 0.25);
      hemi.intensity = 0.6 + 0.3 * penumbra;
    } else {
      sol.position.copy(sol.target.position).addScaledVector(dir, 120);
      const calido = Math.max(0, Math.min(1, (p.altura - 4) / 30));
      sol.color.setRGB(1, 0.78 + 0.2 * calido, 0.58 + 0.38 * calido);
      sol.intensity = 1.2 + 2.4 * Math.min(1, p.altura / 25);
      hemi.color.setHex(0xd6e6ff); hemi.groundColor.setHex(0x7d6f55);
      hemi.intensity = 0.45 + 0.35 * Math.min(1, p.altura / 30);
    }
    if (mat?.vidrio) {
      mat.vidrio.emissive.setRGB(noche ? 1 : 0, noche ? 0.78 : 0, noche ? 0.48 : 0);
      mat.vidrio.emissiveIntensity = noche ? 0.9 : 0;
      mat.vidrio.opacity = noche ? 0.82 : 0.32;
      mat.vidrio.needsUpdate = true;
    }
    contenedor.dataset.noche = noche ? '1' : '0';
    // el reflejo de los vidrios: el mismo cielo, sin el disco del sol
    const cielo = new T.Scene();
    cielo.add(skyEnv);
    const nuevo = pmrem.fromScene(cielo, 0.02).texture;
    env?.dispose();
    env = nuevo;
    scene.environment = env;
    contenedor.dataset.sol = `${Math.round(p.altura)}`;
    sucio = true;
    return p;
  }

  function irA(id, animado = true) {
    if (!vol) return;
    const v = vol.vistas[id];
    if (!v) return;
    ver.vista = id;
    const destino = { pos: new T.Vector3(v.ojo[0], v.ojo[2], -v.ojo[1]), mira: new T.Vector3(v.mira[0], v.mira[2], -v.mira[1]), fov: v.fov };
    if (!animado) {
      camera.position.copy(destino.pos); controles.target.copy(destino.mira); camera.fov = destino.fov;
      camera.updateProjectionMatrix(); controles.update(); sucio = true;
    } else {
      anim = { t0: performance.now(), d: 750, de: { pos: camera.position.clone(), mira: controles.target.clone(), fov: camera.fov }, a: destino };
    }
    contenedor.dataset.vista = id;
    marcarVista();
  }

  function animar(t) {
    if (!anim) return false;
    let k = Math.min(1, (t - anim.t0) / anim.d);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    camera.position.lerpVectors(anim.de.pos, anim.a.pos, e);
    controles.target.lerpVectors(anim.de.mira, anim.a.mira, e);
    camera.fov = anim.de.fov + (anim.a.fov - anim.de.fov) * e;
    camera.updateProjectionMatrix();
    if (k >= 1) anim = null;
    return true;
  }

  function brujula() {
    const b = contenedor.querySelector('.v3-norte i');
    if (!b) return;
    const d = controles.target.clone().sub(camera.position);
    if (paseo?.activo()) camera.getWorldDirection(d);
    const az = Math.atan2(d.x, -d.z) * 180 / Math.PI;
    const vertical = Math.abs(d.y) > 0.98 * d.length();
    b.parentElement.style.transform = `rotate(${vertical ? 0 : -az}deg)`;
  }

  function bucle(t) {
    if (!activo) return;
    raf = requestAnimationFrame(bucle);
    const ahora = t || performance.now();
    const dt = Math.min(0.1, (ahora - (ultimo || ahora)) / 1000);
    ultimo = ahora;
    const movido = animar(ahora);
    const cambio = paseo?.activo() ? paseo.paso(dt) : controles.update();
    if (movido || cambio || sucio) {
      renderer.render(scene, camera);
      brujula();
      sucio = false;
      contenedor.dataset.pintado = String((+contenedor.dataset.pintado || 0) + 1);
    }
  }

  async function foto() {
    if (!vol) return;
    const w0 = contenedor.clientWidth, h0 = contenedor.clientHeight, pr = renderer.getPixelRatio();
    const W = 2400, H = Math.round(W * h0 / Math.max(1, w0));
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const blob = await new Promise(res => renderer.domElement.toBlob(res, 'image/jpeg', 0.92));
    renderer.setPixelRatio(pr);
    medir();
    renderer.render(scene, camera);
    if (!blob) { o.toast('No se pudo hacer la foto'); return; }
    const d = new Date();
    const nombre = `Navata 3D ${ver.vista} ${d.toISOString().slice(0, 10)} ${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.jpg`;
    fotos++;
    contenedor.dataset.fotos = String(fotos);
    const ok = await o.guardarFoto(nombre, blob);
    if (ok) o.toast('Foto guardada');
  }

  /** Lo que se ve, para el diagnóstico (diagnostico.js): un JPEG de `ancho` px, sin guardarlo. */
  async function captura(ancho = 1200) {
    if (!renderer || !vol) return null;
    const w0 = contenedor.clientWidth, h0 = contenedor.clientHeight, pr = renderer.getPixelRatio();
    const W = ancho, H = Math.round(W * h0 / Math.max(1, w0));
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const blob = await new Promise(res => renderer.domElement.toBlob(res, 'image/jpeg', 0.85));
    renderer.setPixelRatio(pr);
    medir();
    renderer.render(scene, camera);
    return blob;
  }

  async function traer(manual) {
    const s = o.estado();
    const cat = s.parcela?.catastro;
    if (!cat || trayendo) return;
    trayendo = true;
    pintarPanel();
    try {
      const ent = await traerEntorno(cat, pedirTexto);
      o.cambiar(x => { x.parcela = { ...x.parcela, catastro: { ...x.parcela.catastro, entorno: ent } }; });
      const n = ent.edificios.filter(e => e.p > 0).length, m = ent.parcelas.length;
      o.toast(`Del Catastro: ${n} edificio${n === 1 ? '' : 's'} y ${m} parcela${m === 1 ? '' : 's'} alrededor`, 3500);
    } catch (e) {
      if (manual) o.toast(`No se pudieron traer: ${e.message || e}`, 4500);
    } finally {
      trayendo = false;
      construir();
      pintarPanel();
    }
  }

  /** Entrar en la casa: por la puerta, o a asomarse a la ventana de una estancia. */
  function entrarEn(idEstancia = null) {
    if (!dentro) return;
    const ms = dentro.miradores;
    const mi = idEstancia ? ms.find(m => m.id === idEstancia)
      : ms.find(m => m.planta === 'baja' && claseDe(o.estado().plano.plantas.find(p => p.id === 'baja').estancias.find(e => e.id === m.id) || {}) === 'recibidor') || ms.find(m => m.planta === 'baja');
    if (!mi) return;
    if (!paseo.activo()) {
      luzDentro ??= new T.AmbientLight(0xfff4e6, 0.45);
      scene.add(luzDentro);
      renderer.toneMappingExposure = 0.75;
    }
    anim = null;
    obra?.raiz.traverse(x => { if (x.isSprite) x.visible = false; });
    paseo.entrar(mi);
    contenedor.dataset.estancia = mi.id;
    sucio = true;
    pintarPanel();
  }
  function salirDeCasa() {
    if (!paseo?.activo()) return;
    paseo.salir();
    obra?.raiz.traverse(x => { if (x.isSprite) x.visible = true; });
    if (luzDentro) scene.remove(luzDentro);
    renderer.toneMappingExposure = 0.62;
    sucio = true;
    pintarPanel();
  }
  function marcarPaseo(y) {
    const s = o.estado();
    const e = s.plano.plantas.find(p => p.id === y.planta)?.estancias.find(x => y.x >= x.x && y.x <= x.x + x.w && y.y >= x.y && y.y <= x.y + x.h);
    contenedor.dataset.estancia = e?.id ?? '';
    const txt = panel.querySelector('[data-v3-aqui]');
    if (txt) txt.textContent = e ? e.nombre : 'Fuera';
  }

  function marcarVista() {
    for (const b of panel.querySelectorAll('[data-v3-vista]')) b.classList.toggle('on', b.dataset.v3Vista === ver.vista);
  }

  function pintarPanel() {
    const s = o.estado();
    if (vol && paseo?.activo()) {
      const plantas = s.plano.plantas.filter(p => p.estancias.length);
      const ms = dentro.miradores.filter(m => m.planta === plantaPaseo);
      const aqui = contenedor.dataset.estancia;
      panel.innerHTML = `<div class="v3" data-verify="v3-panel">
        <div class="v3-dentro-cab"><b data-v3-aqui>${esc(s.plano.plantas.find(p => p.id === plantaPaseo)?.estancias.find(e => e.id === aqui)?.nombre || '')}</b>
          <button class="ghost" data-v3-salir>Salir de la casa</button></div>
        <div class="seg">${plantas.map(p => `<button data-v3-planta="${p.id}" class="${p.id === plantaPaseo ? 'on' : ''}">${esc(p.nombre.replace(/^Planta /, ''))}</button>`).join('')}</div>
        <div class="v3-estancias">${ms.map(m => `<button class="chip${m.id === aqui ? ' on' : ''}" data-v3-ir="${m.id}">${m.ventana ? '🪟 ' : ''}${esc(m.nombre)}</button>`).join('')}</div>
        <p class="hint">Con un dedo a la izquierda de la imagen andas y con otro a la derecha miras alrededor. Toca una estancia para ir a ella y asomarte a su ventana. Los tabiques, las puertas y los muebles son un primer tanteo.</p>
      </div>`;
      return;
    }
    if (!vol) {
      panel.innerHTML = `<div class="v3" data-verify="v3-panel"><p class="hint">Para levantar la casa en su sitio hace falta la forma de la parcela (Plano › Parcela).</p></div>`;
      return;
    }
    const { cotas, tejado: tej, accesos: acc, g, c } = vol;
    const l = Object.fromEntries(cotas.lindes.map(x => [x.tipo, x]));
    const p = solA(new Date().getFullYear(), ver.mes, ver.dia, ver.hora, g.lat, g.lon);
    const fs = c.fachadas[tej.fsolar];
    const ent = s.parcela?.catastro?.entorno;
    const ver1 = patronesDe(s, vol).find(x => x.id === 'ver-entrada');
    const mc = acc.montacoches;
    const datos = [
      `La casa, de ${f1(c.ancho)} × ${f1(c.hondo)} m, queda a <b>${f2(l.calle.largo)} m de la calle</b> (mínimo ${f1(l.calle.minimo)}), a ${f2(l.izquierda.largo)} y ${f2(l.derecha.largo)} m de los lados (mínimo ${f1(l.izquierda.minimo)}) y a ${f2(l.fondo.largo)} m del fondo, que es el jardín.`,
      `Cornisa a <b>${f2(tej.cornisa)} m</b> (máximo ${f2(cotas.alturas.maximo)}) y cumbrera a ${f2(tej.cumbrera)} m. Tejado a dos aguas: la teja solar, a ${Math.round(tej.inclinacion)}° hacia el ${rumboLargo(fs.acimut)}; el otro faldón, a ${Math.round(tej.inclinacionOtra)}°${tej.inclinacionOtra > 45 || tej.inclinacion < 20 ? ' (fuera de los 20–45° de la ordenanza)' : ''}.`,
      `La entrada: cancela de personas frente a la puerta y camino de losas de ${f1(acc.fondoDelante)} m, con marquesina y piedra alrededor de la puerta.`
        + (mc ? ` La de coches, de 3,6 m, frente al montacoches (${f1(mc.ancho)} × ${f1(mc.largo)} m) que baja al garaje${mc.cabe ? '' : ': <b>no cabe</b> en el fondo que hay delante de la casa'}.` : ''),
      ver1 ? `${ver1.cumple ? '✓' : '✗'} ${esc(ver1.texto)}` : '',
      tieneEntorno(s.parcela?.catastro)
        ? `Las casas de alrededor son las del Catastro (${(ent.edificios || []).filter(e => e.p > 0).length} edificios con sus plantas, ${ent.fecha}).`
        : 'Aún sin las casas de alrededor: el botón las trae del Catastro (su huella y sus plantas).',
      arbolesDe(s).length ? `${arbolesDe(s).length} árboles situados a mano, con su altura y su copa.` : '',
      obra?.arbolesFoto ? `${obra.arbolesFoto} árboles estimados de la foto aérea (las manchas verdes oscuras, con una altura aproximada): dan las masas que tapan o abren las vistas.` : '',
      Object.keys(vecinosDe(s)).length ? 'En las parcelas que se van a construir, en blanco transparente, dónde se podría levantar una casa con la misma ordenanza (a 4 m de la calle y 3 de los lados, hasta 6,40 m de cornisa).' : '',
      aerea ? 'En el suelo, la foto aérea del IGN (PNOA): la calle, los jardines y las copas de los árboles, como son.'
        : contenedor.dataset.ortofoto === '0' ? 'La foto aérea del IGN no se ha podido traer (hace falta conexión; en el navegador, el IGN no la deja leer).' : '',
    ].filter(Boolean);
    panel.innerHTML = `<div class="v3" data-verify="v3-panel">
      <button class="primary v3-entrar" data-v3-entrar>🚶 Entrar en la casa</button>
      <div class="seg v3-vistas" role="group" aria-label="Desde dónde mirar">${VISTAS.map(v => `<button data-v3-vista="${v.id}" class="${v.id === ver.vista ? 'on' : ''}">${v.nombre}</button>`).join('')}</div>
      <div class="v3-sol">
        <div class="seg">${DIAS.map(d => `<button data-v3-dia="${d.id}" class="${d.mes === ver.mes && d.dia === ver.dia ? 'on' : ''}">${d.nombre}</button>`).join('')}<button data-v3-dia="hoy" class="${ver.mes === hoy.getMonth() + 1 && ver.dia === hoy.getDate() ? 'on' : ''}">Hoy</button></div>
        <label class="v3-hora"><input type="range" min="6" max="22" step="0.25" value="${ver.hora}" data-v3-hora aria-label="Hora">
          <span data-v3-hora-txt>${ver.dia} de ${MES[ver.mes - 1]}, ${hhmm(ver.hora)} · ${p.altura > 0 ? `sol a ${Math.round(p.altura)}°, del ${rumboLargo(p.acimut)}` : 'de noche'}</span></label>
      </div>
      <div class="v3-capas">${CAPAS.map(k => `<button class="chip${ver.capas[k.id] ? ' on' : ''}" data-v3-capa="${k.id}">${k.nombre}</button>`).join('')}</div>
      <div class="btn-row"><button class="primary" data-v3-foto>📷 Hacer una foto</button>
        <button class="ghost" data-v3-entorno${trayendo ? ' disabled' : ''}>${trayendo ? 'Trayendo del Catastro…' : tieneEntorno(s.parcela?.catastro) ? 'Volver a traer las casas de alrededor' : 'Traer las casas de alrededor'}</button></div>
      <ul class="v3-datos">${datos.map(d => `<li>${d}</li>`).join('')}</ul>
      <p class="hint">Mueve con un dedo para girar, con dos para acercar y desplazar. Las ventanas salen de lo que hay detrás de cada fachada: es un primer tanteo, no el proyecto.</p>
    </div>`;
  }

  panel.addEventListener('click', ev => {
    if (!activo) return;
    const t = ev.target.closest('button');
    if (!t) return;
    if ('v3Entrar' in t.dataset) { entrarEn(); return; }
    if ('v3Salir' in t.dataset) { salirDeCasa(); return; }
    if (t.dataset.v3Ir) { entrarEn(t.dataset.v3Ir); return; }
    if (t.dataset.v3Planta) {
      const ms = dentro.miradores.filter(m => m.planta === t.dataset.v3Planta);
      const s = o.estado();
      const esc_ = ms.find(m => claseDe(s.plano.plantas.find(p => p.id === m.planta).estancias.find(e => e.id === m.id)) === 'escalera');
      plantaPaseo = t.dataset.v3Planta;
      entrarEn((esc_ || ms[0])?.id);
      return;
    }
    if (t.dataset.v3Vista) { salirDeCasa(); irA(t.dataset.v3Vista); return; }
    if (t.dataset.v3Dia) {
      const d = t.dataset.v3Dia === 'hoy' ? { mes: hoy.getMonth() + 1, dia: hoy.getDate() } : DIAS.find(x => x.id === t.dataset.v3Dia);
      ver.mes = d.mes; ver.dia = d.dia;
      ponerSol(); pintarPanel();
      return;
    }
    if (t.dataset.v3Capa) { ver.capas[t.dataset.v3Capa] = !ver.capas[t.dataset.v3Capa]; aplicarCapas(); if (t.dataset.v3Capa === 'foto') ponerAerea(); pintarPanel(); return; }
    if ('v3Foto' in t.dataset) { foto(); return; }
    if ('v3Entorno' in t.dataset) { traer(true); }
  });
  panel.addEventListener('input', ev => {
    if (!activo || !ev.target.matches('[data-v3-hora]')) return;
    ver.hora = +ev.target.value;
    ver.auto = false;
    const p = ponerSol();
    const txt = panel.querySelector('[data-v3-hora-txt]');
    if (txt && p) txt.textContent = `${ver.dia} de ${MES[ver.mes - 1]}, ${hhmm(ver.hora)} · ${p.altura > 0 ? `sol a ${Math.round(p.altura)}°, del ${rumboLargo(p.acimut)}` : 'de noche'}`;
  });

  return {
    /** Se abre el 3D (o se vuelve a él): levanta lo que haya cambiado y pinta. */
    pintar() {
      if (!montar()) return;
      construir();
      pintarPanel();
      sucio = true;
      // En el APK, la primera vez, las casas de alrededor se traen solas.
      const cat = o.estado().parcela?.catastro;
      if (vol && cat && !tieneEntorno(cat) && !intentoEntorno && globalThis.Capacitor?.isNativePlatform?.() && navigator.onLine) {
        intentoEntorno = true;
        traer(false);
      }
    },
    activar(on) {
      if (!on) salirDeCasa();
      activo = !!on && !!renderer;
      cancelAnimationFrame(raf);
      if (activo) { medir(); raf = requestAnimationFrame(bucle); }
    },
    irA, foto, captura, entrarEn, salirDeCasa,
    estado: () => ({ ...ver, listo: !!vol }),
  };
}

export { claseDe };
