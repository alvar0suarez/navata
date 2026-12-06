// arboleda.js — los árboles de alrededor, sacados de la foto aérea del IGN.
//
// Desde arriba, una copa es una mancha verde oscura: más verde que roja y azul, y más
// oscura que un césped regado o un prado seco. Se marca cada trozo de 50 cm que lo
// parece, se limpia el ruido, y en el centro de cada copa (lo más lejos de su borde) se
// pone un árbol, con el radio de su copa y una altura que sale de ella. Es una
// estimación —una sombra o un seto pueden pasar por árbol—, pero da las masas de
// árboles que tapan o abren las vistas. Puro: se prueba en test/interior.test.mjs.

const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;

/**
 * Árboles de una imagen RGBA (`datos`, `ancho` × `alto` píxeles) que cubre el recuadro UTM
 * `b` = [xmin, ymin, xmax, ymax]. Devuelve [{e, n, r, h, tipo}] en UTM, con r el radio de la
 * copa y h la altura (m). `fuera(e, n)`: true para descartar ese sitio (dentro de un edificio…).
 */
export function arbolesDeFoto(datos, ancho, alto, b, { fuera = () => false, celda = 0.5, maximo = 600 } = {}) {
  const mx = (b[2] - b[0]) / ancho, my = (b[3] - b[1]) / alto;   // m por píxel
  const paso = Math.max(1, Math.round(celda / mx));
  const W = Math.floor(ancho / paso), H = Math.floor(alto / paso);
  const tam = paso * mx;
  // 1. ¿Copa? Media de cada celda, verde de más y oscuro.
  const copa = new Uint8Array(W * H), luz = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let r = 0, g = 0, bl = 0;
    for (let y = 0; y < paso; y++) for (let x = 0; x < paso; x++) {
      const k = ((j * paso + y) * ancho + (i * paso + x)) * 4;
      r += datos[k]; g += datos[k + 1]; bl += datos[k + 2];
    }
    const n = paso * paso;
    r /= n; g /= n; bl /= n;
    const lum = (r + g + bl) / 3;
    luz[j * W + i] = lum;
    copa[j * W + i] = (2 * g - r - bl > 6 && lum < 105 && lum > 18) ? 1 : 0;
  }
  // 2. Limpiar: una celda es copa si lo son la mayoría de sus vecinas.
  const limpia = new Uint8Array(W * H);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    let s = 0;
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) s += copa[(j + y) * W + i + x];
    limpia[j * W + i] = s >= 5 ? 1 : 0;
  }
  // 3. Lo lejos que está cada celda del borde de su copa (en celdas).
  const d = new Float32Array(W * H);
  for (let k = 0; k < W * H; k++) d[k] = limpia[k] ? 1e6 : 0;
  for (let j = 1; j < H; j++) for (let i = 1; i < W; i++) {
    const k = j * W + i;
    if (d[k]) d[k] = Math.min(d[k], d[k - 1] + 1, d[k - W] + 1, d[k - W - 1] + 1.414);
  }
  for (let j = H - 2; j >= 0; j--) for (let i = W - 2; i >= 0; i--) {
    const k = j * W + i;
    if (d[k]) d[k] = Math.min(d[k], d[k + 1] + 1, d[k + W] + 1, d[k + W + 1] + 1.414);
  }
  // 4. Los centros: máximos locales, de mayor a menor, sin pisarse.
  const cand = [];
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i, v = d[k];
    if (v < 2) continue;
    let maximoLocal = true;
    for (let y = -1; y <= 1 && maximoLocal; y++) for (let x = -1; x <= 1; x++) if (d[k + y * W + x] > v) { maximoLocal = false; break; }
    if (maximoLocal) cand.push({ i, j, v });
  }
  cand.sort((p, q) => q.v - p.v);
  const out = [];
  for (const c of cand) {
    const r = Math.min(7, c.v * tam + 0.4);
    const e = b[0] + (c.i + 0.5) * tam, n = b[3] - (c.j + 0.5) * tam;
    if (out.some(t => Math.hypot(t.e - e, t.n - n) < 0.85 * (t.r + r))) continue;
    if (fuera(e, n)) continue;
    const lum = luz[c.j * W + c.i];
    out.push({ e: r2(e), n: r2(n), r: r1(r), h: r1(Math.min(18, Math.max(4, 2.1 * r + 3))), tipo: lum < 70 ? 'pino' : 'frondoso' });
    if (out.length >= maximo) break;
  }
  return out;
}
