// pagos.js — cómo se paga la casa mes a mes y si llega el dinero.
//
// Los pagos de cada fase (los honorarios por fases, la licencia, la obra por
// certificaciones, la notaría…) frente a lo que tienes: tus ahorros, que van
// primero, y el préstamo, que el banco da contra certificaciones de obra y del que se
// guarda una parte hasta el final. Las fechas y los repartos son los habituales de
// una casa industrializada con sótano: orientativos, para ver el orden de magnitud y
// el peor momento. Puro; lo pinta casa.js; se prueba en test/pagos.test.mjs.
//
// Con un plan de dinero (dinero.js), lo que tienes no es una cifra fija: el ahorro
// sigue entrando durante la obra, la donación llega al empezar, el colchón no se toca,
// el banco presta lo que cabe en tu sueldo y, mientras dura la obra, se pagan los
// intereses de lo que ya ha dado. Con él se sabe cuándo llega y cuánto puedes gastar.

import { planDe, mesDeFecha, ahorroEn, capacidadEn, cuotaDe, otrasEn, saldoOtras, factorObra } from './dinero.js';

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
/** El mes en que empieza la obra: se firma la hipoteca y el banco empieza a pagar. */
export const MES_OBRA = FASES.find(f => f.id === 'sotano').desde;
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
 *
 * Con plan de dinero (s.finanzas.plan), lo tuyo sale de él mes a mes y el préstamo es
 * lo que cabe en tu sueldo al firmar. Opciones: `inicio`, el mes en que se empieza
 * (si no, el del plan o el mes en curso); `escala`, multiplica todos los pagos (si no,
 * la subida de la obra hasta `inicio`); `ahora`, el mes en curso; `plan`, uno ya leído.
 */
export function calendario(s, r, { inicio = null, escala = null, ahora = mesDeFecha(), plan = planDe(s, ahora) } = {}) {
  const f = finanzasDe(s);
  const I = plan ? (inicio ?? plan.inicio ?? Math.max(ahora, plan.hoy)) : null;
  const k = escala ?? (plan ? factorObra(plan, I) : 1);
  const pagos = k === 1 ? pagosDe(s, r) : pagosDe(s, r).map(p => ({ ...p, importe: p.importe * k }));
  const n = Math.max(MESES, ...pagos.map(p => p.mes + 1));
  const porMes = Array(n).fill(0), obraMes = Array(n).fill(0);
  for (const p of pagos) { porMes[p.mes] += p.importe; if (p.obra) obraMes[p.mes] += p.importe; }
  const totalObra = obraMes.reduce((a, b) => a + b, 0);
  // Lo que se cancela de otros préstamos al firmar, y lo que presta el banco entonces.
  const cancelado = plan?.cancelar ? I + MES_OBRA : null;
  const cap = plan ? capacidadEn(plan, I + MES_OBRA, cancelado) : null;
  const pedido = plan ? cap.capital : f.prestamo;
  const prestamo = Math.min(pedido, totalObra);              // el banco no presta más que la obra
  const cubre = totalObra ? prestamo / totalObra : 0;
  const banco = obraMes.map(v => v * cubre * (1 - f.retencion));
  banco[n - 1] += prestamo * f.retencion;
  const saldo = cancelado !== null ? saldoOtras(plan, cancelado) : 0;
  const base = plan ? plan.donacion - plan.colchon : f.propios;
  const pagado = [], disponible = [], falta = [], propiosMes = [];
  let a = 0, b = 0, intereses = 0;
  for (let m = 0; m < n; m++) {
    const tuyo = plan ? base + ahorroEn(plan, I + m, cancelado) - intereses - (m >= MES_OBRA ? saldo : 0) : base;
    a += porMes[m]; b += banco[m];
    pagado.push(r0(a));
    propiosMes.push(r0(tuyo));
    disponible.push(r0(tuyo + b));
    falta.push(r0(Math.max(0, a - (tuyo + b))));
    // mientras dura la obra, se pagan los intereses de lo que ya ha dado el banco (los
    // del último mes van ya con la primera cuota)
    if (plan && m < n - 1) intereses += b * plan.tipo / 12;
  }
  // el total del presupuesto (los pagos suman lo mismo, salvo céntimos), para que cuadre con el de arriba
  const total = r0(r.resumen[s.escenario].total * k);
  const peorMes = falta.reduce((m, v, i) => (v > falta[m] ? i : m), 0);
  const out = {
    meses: n, pagos, porMes: porMes.map(r0), banco: banco.map(r0), pagado, disponible, falta,
    total, totalObra: r0(totalObra), prestamo: r0(prestamo), pedido, cubre, propios: propiosMes[0],
    retencion: f.retencion, tope: f.tope,
    peor: { mes: peorMes, importe: falta[peorMes], fase: faseDe(peorMes) },
    final: r0(pagado[n - 1] - disponible[n - 1]),            // > 0: te falta; < 0: te sobra
    sobreTope: f.tope ? r0(total - f.tope) : null,
    // Cuando empiezas a tirar del banco: lo que gastas antes es tuyo entero.
    antesDelBanco: r0(pagos.filter(p => p.mes < MES_OBRA).reduce((x, p) => x + p.importe, 0)),
  };
  if (plan) {
    const cuota = cuotaDe(prestamo, plan.tipo, plan.anios);
    const otrasDespues = otrasEn(plan, I + n, cancelado);
    out.plan = {
      inicio: I, firma: I + MES_OBRA, fin: I + n - 1, escala: k,
      ahorro: r0(ahorroEn(plan, I, cancelado)), donacion: plan.donacion, colchon: plan.colchon,
      // lo que ahorras durante la obra y llega a tiempo de usarse (hasta el último mes)
      ahorroObra: r0(ahorroEn(plan, I + n - 1, cancelado) - ahorroEn(plan, I, cancelado)),
      intereses: r0(intereses), saldoCancelado: saldo, capacidad: cap,
      cuota: r0(cuota), otrasDespues,
      parteSueldo: plan.netoMes > 0 ? (cuota + otrasDespues) / plan.netoMes : null,
    };
    out.propiosMes = propiosMes;
  }
  return out;
}

/** ¿Llega el dinero todos los meses? */
export const llega = (s, r, opciones) => calendario(s, r, opciones).falta.every(v => v === 0);

/**
 * El primer mes, desde el mes en curso, en que se puede empezar y llega el dinero
 * todos los meses; null si no llega en `meses` (20 años).
 */
export function primerMes(s, r, { ahora = mesDeFecha(), plan = planDe(s, ahora), meses = 240 } = {}) {
  if (!plan) return null;
  const desde = Math.max(ahora, plan.hoy);
  for (let I = desde; I < desde + meses; I++) if (llega(s, r, { inicio: I, ahora, plan })) return I;
  return null;
}

/**
 * Cuánto puedes gastar, todo incluido, si empiezas en el mes `inicio`: la casa más cara
 * (con los mismos pagos en proporción) para la que llega el dinero todos los meses.
 */
export function sobreEn(s, r, inicio, { ahora = mesDeFecha(), plan = planDe(s, ahora) } = {}) {
  if (!plan) return null;
  const total = pagosDe(s, r).reduce((x, p) => x + p.importe, 0);
  if (!(total > 0)) return null;
  let lo = 0, hi = 1;
  while (llega(s, r, { inicio, escala: hi, ahora, plan }) && hi < 64) { lo = hi; hi *= 2; }
  for (let i = 0; i < 30 && hi - lo > 1e-5; i++) {
    const m = (lo + hi) / 2;
    if (llega(s, r, { inicio, escala: m, ahora, plan })) lo = m; else hi = m;
  }
  return Math.floor(total * lo / 1000) * 1000;
}

/** Cuánto puedes gastar si empiezas en enero de cada uno de los próximos años, y lo que cuesta la casa entonces. */
export function porAnios(s, r, { ahora = mesDeFecha(), plan = planDe(s, ahora), anios = 8 } = {}) {
  if (!plan) return [];
  const primero = Math.floor(Math.max(ahora, plan.hoy) / 12) * 12 + 12;
  return Array.from({ length: anios }, (_, i) => {
    const mes = primero + 12 * i;
    return { mes, sobre: sobreEn(s, r, mes, { ahora, plan }), coste: r0(r.resumen[s.escenario].total * factorObra(plan, mes)) };
  });
}

/**
 * Lo que cambia la fecha y lo que puedes gastar: cada palanca, aplicada sola sobre el
 * plan. [{id, texto, mes, sobre}] con el primer mes en que llega y lo que puedes gastar
 * si empiezas en `inicio`. Solo las que tienen sentido con el plan que hay.
 */
export function palancas(s, r, inicio, { ahora = mesDeFecha() } = {}) {
  const p = planDe(s, ahora);
  if (!p) return [];
  const g = s.finanzas.plan;
  const con = cambio => ({ ...s, finanzas: { ...s.finanzas, plan: { ...g, ...cambio } } });
  const fmt = v => Math.round(v).toLocaleString('es-ES');
  const lista = [
    // cancelar el otro préstamo solo cambia algo si sigue vivo al firmar la hipoteca
    p.otrasCuotas > 0 && !p.cancelar && otrasEn(p, inicio + MES_OBRA) > 0
      && { id: 'cancelar', texto: `Cancelar el otro préstamo con tus ahorros al firmar la hipoteca`, s: con({ cancelar: true }) },
    p.netoMes > 0 && { id: 'sueldo', texto: 'Ganar 500 € netos más al mes', s: con({ netoMes: p.netoMes + 500 }) },
    p.ahorroMes > 0 && { id: 'ahorro', texto: 'Ahorrar 500 € más al mes', s: con({ ahorroMes: p.ahorroMes + 500 }) },
    !p.prestamoFirme && p.tipo > 0.006 && { id: 'tipo', texto: 'Hipoteca medio punto más barata', s: con({ tipo: Math.round((p.tipo - 0.005) * 10000) / 10000 }) },
    !p.prestamoFirme && p.endeudamiento < 0.4 && { id: 'endeudamiento', texto: 'Que el banco acepte cuotas hasta el 40 % del sueldo', s: con({ endeudamiento: 0.4 }) },
    p.bancoDice && !p.prestamoFirme && { id: 'banco', texto: `Que el banco preste lo que te dijo de palabra (${fmt(p.bancoDice)} €)`, s: con({ prestamoFirme: p.bancoDice }) },
    { id: 'barata', texto: 'Una casa un 10 % más barata', s, escala: 0.9 },
    !(p.subidaObra > 0) && { id: 'subida', texto: 'Si la obra sube un 3 % cada año que esperas', s: con({ subidaObra: 0.03 }) },
  ].filter(Boolean);
  return lista.map(x => {
    const rr = x.escala ? escalar(r, x.escala) : r;
    return { id: x.id, texto: x.texto, mes: primerMes(x.s, rr, { ahora }), sobre: x.escala || x.id === 'subida' ? null : sobreEn(x.s, r, inicio, { ahora }) };
  });
}

/** El presupuesto con todos los importes multiplicados (para una casa más barata o más cara). */
export function escalar(r, k) {
  const mult = o => Object.fromEntries(Object.entries(o).map(([key, v]) => [key, typeof v === 'number' ? v * k : v]));
  return { ...r, resumen: r.resumen.map(mult), subtotales: Object.fromEntries(Object.entries(r.subtotales).map(([key, v]) => [key, v.map(x => x * k)])) };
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
