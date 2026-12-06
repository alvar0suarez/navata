// pagos.js — cómo se paga la casa mes a mes y si llega el dinero.
//
// Los pagos de cada fase (los honorarios por fases, la licencia, la obra por
// certificaciones, la notaría…) frente a lo que tienes: tus ahorros, que van
// primero, y el préstamo, que el banco da contra certificaciones de obra y del que se
// guarda una parte hasta el final. Las fechas y los repartos son los habituales de
// una casa industrializada con sótano: orientativos, para ver el orden de magnitud y
// el peor momento. Puro; lo pinta casa.js; se prueba en test/pagos.test.mjs.

const r0 = Math.round;

/** Las fases, en meses desde que se encarga el anteproyecto. */
export const FASES = [
  { id: 'anteproyecto', nombre: 'Anteproyecto', desde: 0, meses: 2 },
  { id: 'licencia', nombre: 'Proyecto básico y licencia', desde: 2, meses: 5 },
  { id: 'ejecucion', nombre: 'Proyecto de ejecución', desde: 6, meses: 2 },
  { id: 'sotano', nombre: 'Excavación y sótano', desde: 8, meses: 4 },
  { id: 'montaje', nombre: 'Fabricación y montaje', desde: 12, meses: 1 },
  { id: 'acabados', nombre: 'Instalaciones y acabados', desde: 13, meses: 5 },
  { id: 'final', nombre: 'Final de obra y primera ocupación', desde: 18, meses: 2 },
];
export const MESES = FASES.reduce((m, f) => Math.max(m, f.desde + f.meses), 0);
export const faseDe = mes => FASES.find(f => mes >= f.desde && mes < f.desde + f.meses) || FASES[FASES.length - 1];

/** Lo que pones tú: tus ahorros, el préstamo, tu tope y lo que retiene el banco. */
export const FINANZAS = { tope: null, propios: 0, prestamo: 0, retencion: 0.15 };
const positivo = v => (Number.isFinite(v) && v >= 0 ? v : null);
export function finanzasDe(s) {
  const f = s?.finanzas && typeof s.finanzas === 'object' ? s.finanzas : {};
  const ret = Number.isFinite(f.retencion) && f.retencion >= 0 && f.retencion <= 0.5 ? f.retencion : FINANZAS.retencion;
  return {
    tope: positivo(f.tope) ?? FINANZAS.tope,
    propios: positivo(f.propios) ?? FINANZAS.propios,
    prestamo: positivo(f.prestamo) ?? FINANZAS.prestamo,
    retencion: ret,
  };
}

/**
 * Cada pago: {mes, concepto, tipo, importe, obra}, con IVA. obra: lo que certifica la
 * constructora (y financia el banco); lo demás (honorarios, licencia, notaría…) lo
 * pagas tú. Suman exactamente el total del escenario.
 */
export function pagosDe(s, r) {
  const e = s.escenario;
  const t = r.resumen[e];
  const iva = 1 + s.supuestos.ivaObra;
  const out = [];
  const pago = (mes, concepto, tipo, importe, obra = false) => { if (importe > 0) out.push({ mes, concepto, tipo, importe, obra }); };
  const repartir = (total, desde, meses, concepto, tipo, obra = false) => {
    for (let i = 0; i < meses; i++) pago(desde + i, concepto, tipo, total / meses, obra);
  };
  pago(0, 'Topógrafo y geotécnico', 'estudios', t.estudios);
  // Honorarios por fases (anteproyecto, básico, ejecución y dirección de obra)
  const h = t.honorarios;
  pago(1, 'Honorarios: anteproyecto', 'honorarios', h * 0.125);
  pago(3, 'Honorarios: proyecto básico', 'honorarios', h * 0.3);
  pago(7, 'Honorarios: proyecto de ejecución', 'honorarios', h * 0.3);
  repartir(h * 0.275, 8, 11, 'Honorarios: dirección de obra', 'honorarios');
  pago(6, 'ICIO y tasas de la licencia', 'licencia', t.licencia);
  pago(8, 'Seguros de obra', 'seguros', t.seguros);
  pago(8, 'Obra nueva en construcción: notaría, registro y AJD', 'obraNueva', t.obraNueva * 0.8);
  pago(19, 'Acta de fin de obra', 'obraNueva', t.obraNueva * 0.2);
  pago(10, 'Acometidas', 'acometidas', t.acometidas);
  // La obra, con su IVA, por certificaciones. La casa industrializada se paga una
  // parte al encargarla y otra al montarla.
  const sotano = r.subtotales.sotano[e] * iva, casa = r.subtotales.vivienda[e] * iva, fuera = r.subtotales.exterior[e] * iva;
  repartir(sotano, 8, 4, 'Sótano (certificaciones)', 'obra', true);
  pago(9, 'Casa: encargo al fabricante (30 %)', 'obra', casa * 0.3, true);
  pago(12, 'Casa: montaje (30 %)', 'obra', casa * 0.3, true);
  repartir(casa * 0.4, 13, 5, 'Casa: instalaciones y acabados', 'obra', true);
  repartir(fuera, 16, 3, 'Exterior y urbanización', 'obra', true);
  // Los imprevistos salen con la obra, al ritmo de lo que se certifica.
  const obra = out.filter(p => p.obra).reduce((a, p) => a + p.importe, 0);
  if (obra > 0 && t.contingencia > 0) {
    for (const p of out.filter(x => x.obra)) pago(p.mes, 'Imprevistos', 'imprevistos', t.contingencia * p.importe / obra);
  }
  return out.sort((a, b) => a.mes - b.mes);
}

/**
 * Mes a mes: lo pagado y lo que tienes (tus ahorros más lo que ha dado el banco), lo
 * que falta en el peor momento y al final. El banco da el préstamo contra lo
 * certificado de obra y retiene `retencion` hasta el último mes.
 */
export function calendario(s, r) {
  const f = finanzasDe(s);
  const pagos = pagosDe(s, r);
  const n = Math.max(MESES, ...pagos.map(p => p.mes + 1));
  const porMes = Array(n).fill(0), obraMes = Array(n).fill(0);
  for (const p of pagos) { porMes[p.mes] += p.importe; if (p.obra) obraMes[p.mes] += p.importe; }
  const totalObra = obraMes.reduce((a, b) => a + b, 0);
  const prestamo = Math.min(f.prestamo, totalObra);          // el banco no presta más que la obra
  const cubre = totalObra ? prestamo / totalObra : 0;
  const banco = obraMes.map(v => v * cubre * (1 - f.retencion));
  banco[n - 1] += prestamo * f.retencion;
  const pagado = [], disponible = [], falta = [];
  let a = 0, b = 0;
  for (let m = 0; m < n; m++) {
    a += porMes[m]; b += banco[m];
    pagado.push(r0(a));
    disponible.push(r0(f.propios + b));
    falta.push(r0(Math.max(0, a - (f.propios + b))));
  }
  const total = r0(pagos.reduce((x, p) => x + p.importe, 0));
  const peorMes = falta.reduce((m, v, i) => (v > falta[m] ? i : m), 0);
  const conTodo = f.propios + prestamo;
  return {
    meses: n, pagos, porMes: porMes.map(r0), banco: banco.map(r0), pagado, disponible, falta,
    total, totalObra: r0(totalObra), prestamo: r0(prestamo), pedido: f.prestamo, cubre, propios: f.propios,
    retencion: f.retencion, tope: f.tope,
    peor: { mes: peorMes, importe: falta[peorMes], fase: faseDe(peorMes) },
    final: r0(total - conTodo),                               // > 0: te falta; < 0: te sobra
    sobreTope: f.tope ? r0(total - f.tope) : null,
    // Cuando empiezas a tirar del banco: lo que gastas antes es tuyo entero.
    antesDelBanco: r0(pagos.filter(p => p.mes < 8).reduce((x, p) => x + p.importe, 0)),
  };
}

/** Ticks redondos para el eje de euros: 0, 250.000, 500.000… */
export function ticksEuros(max, n = 4) {
  if (!(max > 0)) return [0];
  const paso0 = max / n;
  const pot = 10 ** Math.floor(Math.log10(paso0));
  const paso = [1, 2, 2.5, 5, 10].map(k => k * pot).find(p => p >= paso0) || 10 * pot;
  const out = [];
  for (let v = 0; v <= max + paso * 0.001; v += paso) out.push(r0(v));
  if (out[out.length - 1] < max) out.push(r0(out[out.length - 1] + paso));
  return out;
}

/** Euros cortos para un eje: 250 mil, 1,2 M. */
export function eurosCorto(v) {
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(v % 1e6 ? 1 : 0).replace('.', ',')} M`;
  if (Math.abs(v) >= 1e3) return `${Math.round(v / 1e3)} mil`;
  return String(Math.round(v));
}
