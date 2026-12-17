// dinero.js — de dónde sale el dinero de la casa y cuándo.
//
// Lo que ahorras cada mes, lo que te dan, lo que no tocas nunca (el colchón) y lo que
// te presta el banco según lo que ganas y lo que ya debes. Con ello, el calendario de
// pagos (pagos.js) sabe cuánto tienes cada mes si empiezas en una fecha, y puede
// decir cuánto puedes gastar y cuándo llega para una casa.
//
// Todo va en euros de hoy: sin subidas de sueldo ni de precios, salvo que se pongan.
// Los meses son números (año × 12 + mes − 1) para poder sumarlos; se escriben
// 'AAAA-MM'. Puro; se prueba en test/dinero.test.mjs.

const r0 = Math.round;
const NOMBRES_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** 'AAAA-MM' → número de mes; lo que no lo es, null. */
export function mesDe(t) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(t ?? '').trim());
  if (!m || +m[2] < 1 || +m[2] > 12) return null;
  return +m[1] * 12 + (+m[2] - 1);
}
/** Número de mes → 'AAAA-MM'. */
export const textoMes = i => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
/** Número de mes → 'marzo de 2029'. */
export const nombreMes = i => `${NOMBRES_MES[i % 12]} de ${Math.floor(i / 12)}`;
/** El mes de una fecha. */
export const mesDeFecha = (d = new Date()) => d.getFullYear() * 12 + d.getMonth();

/** La cuota mensual de un préstamo (sistema francés). */
export function cuotaDe(capital, tipo, anios) {
  const n = Math.round(anios * 12), i = tipo / 12;
  if (!(capital > 0) || !(n > 0)) return 0;
  return i > 0 ? capital * i / (1 - (1 + i) ** -n) : capital / n;
}
/** Lo que se puede pedir con una cuota mensual (la inversa de cuotaDe). */
export function capitalDe(cuota, tipo, anios) {
  const n = Math.round(anios * 12), i = tipo / 12;
  if (!(cuota > 0) || !(n > 0)) return 0;
  return i > 0 ? cuota * (1 - (1 + i) ** -n) / i : cuota * n;
}

/**
 * El plan, con lo que no se haya puesto a su valor de partida. Los campos:
 * - hoy: el mes al que se refiere ahorroHoy ('AAAA-MM').
 * - ahorroHoy, ahorroMes, ahorroDesde: lo ahorrado para la casa, lo que se ahorra al
 *   mes y desde cuándo.
 * - donacion: lo que te dan, disponible al empezar.
 * - colchon: lo que no se toca nunca.
 * - netoMes: el sueldo neto al mes, en 12 pagas.
 * - otrasCuotas, otrasSaldo, otrasHasta: otros préstamos: la cuota, lo que queda y el
 *   primer mes sin cuota (sin él, se calcula con el saldo, sin intereses).
 * - cancelar: cancelarlos con tus ahorros al firmar la hipoteca.
 * - cuotaAlAhorro: cuando se acaba esa cuota, lo que pagabas pasa al ahorro.
 * - tipo, anios, endeudamiento: la hipoteca: el interés, los años y la parte del sueldo
 *   que puede ir a cuotas (todas, contando las otras).
 * - prestamoFirme: lo que el banco te da en firme, si hay oferta; manda sobre el cálculo.
 * - bancoDice: lo que te dijo un banco de palabra (solo para comparar).
 * - subidaObra: lo que sube la obra cada año que se espera (0,03 = 3 %).
 * - inicio: cuándo empiezas (encargar el anteproyecto); sin él, lo más pronto que llegue.
 * - porConfirmar: los campos que son una estimación y no un dato tuyo.
 */
export const PLAN = {
  activo: true, hoy: null, ahorroHoy: 0, ahorroMes: 0, ahorroDesde: null, donacion: 0, colchon: 0,
  netoMes: 0, otrasCuotas: 0, otrasSaldo: 0, otrasHasta: null, cancelar: false, cuotaAlAhorro: false,
  tipo: 0.03, anios: 30, endeudamiento: 0.35, prestamoFirme: null, bancoDice: null, subidaObra: 0,
  inicio: null, porConfirmar: [],
};
const MESES_PLAN = ['hoy', 'ahorroDesde', 'otrasHasta', 'inicio'];
const LIMITES = { tipo: [0, 0.2], anios: [1, 40], endeudamiento: [0, 0.8], subidaObra: [-0.1, 0.2] };

/**
 * El plan de dinero del proyecto, normalizado y con los meses en número, o null si no
 * hay (o está apagado: entonces mandan tus ahorros y el préstamo puestos a mano).
 * `ahora`: el mes en curso, para lo que no diga de cuándo es.
 */
export function planDe(s, ahora = mesDeFecha()) {
  const g = s?.finanzas?.plan;
  if (!g || typeof g !== 'object' || g.activo === false) return null;
  const p = { ...PLAN };
  for (const [k, v0] of Object.entries(PLAN)) {
    const v = g[k];
    if (MESES_PLAN.includes(k)) p[k] = mesDe(v);
    else if (typeof v0 === 'boolean') p[k] = typeof v === 'boolean' ? v : v0;
    else if (k === 'porConfirmar') p[k] = Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
    else if (k === 'prestamoFirme' || k === 'bancoDice') p[k] = Number.isFinite(v) && v > 0 ? v : null;
    else if (Number.isFinite(v)) {
      const [lo, hi] = LIMITES[k] || [0, Infinity];
      p[k] = Math.min(hi, Math.max(lo, v));
    }
  }
  p.hoy ??= ahora;
  p.ahorroDesde ??= p.hoy + 1;
  // Sin fecha de fin de los otros préstamos, la del saldo entre la cuota (sin intereses).
  if (p.otrasHasta === null && p.otrasCuotas > 0 && p.otrasSaldo > 0) p.otrasHasta = p.hoy + 1 + Math.ceil(p.otrasSaldo / p.otrasCuotas);
  p.otrasHastaCalculado = !mesDe(g.otrasHasta) && p.otrasHasta !== null;
  return p;
}

/** Lo que queda por pagar de los otros préstamos al empezar el mes `m` (con su cuota, por lo alto). */
export function saldoOtras(p, m) {
  if (!(p.otrasCuotas > 0) || p.otrasHasta === null || m >= p.otrasHasta) return 0;
  const porCuotas = p.otrasCuotas * (p.otrasHasta - Math.max(m, p.hoy + 1));
  return r0(p.otrasSaldo > 0 ? Math.min(porCuotas, p.otrasSaldo) : porCuotas);
}

/** La cuota de los otros préstamos en el mes `m`: 0 si ya se acabaron o se cancelaron (`cancelado`: el mes en que se cancelan). */
export function otrasEn(p, m, cancelado = null) {
  if (!(p.otrasCuotas > 0)) return 0;
  if (cancelado !== null && m >= cancelado) return 0;
  return p.otrasHasta !== null && m >= p.otrasHasta ? 0 : p.otrasCuotas;
}

/**
 * Lo que tienes ahorrado para la casa al empezar el mes `m` (sin la donación ni el
 * colchón). `cancelado`: el mes en que cancelas los otros préstamos, si lo haces.
 */
export function ahorroEn(p, m, cancelado = null) {
  let a = p.ahorroHoy;
  for (let k = Math.max(p.ahorroDesde, p.hoy + 1); k < m; k++) {
    a += p.ahorroMes;
    // lo que pagabas de cuota, al ahorro cuando deja de pagarse
    if (p.cuotaAlAhorro && p.otrasCuotas > 0 && otrasEn(p, k, cancelado) === 0) a += p.otrasCuotas;
  }
  return a;
}

/**
 * Lo que te presta el banco si firmas en el mes `m`: la cuota que cabe en tu sueldo
 * (menos las otras cuotas que sigan vivas) pasada a capital. Si hay oferta en firme,
 * esa.
 */
export function capacidadEn(p, m, cancelado = null) {
  if (p.prestamoFirme) return { capital: p.prestamoFirme, cuotaMax: null, otras: otrasEn(p, m, cancelado), firme: true };
  const otras = otrasEn(p, m, cancelado);
  const cuotaMax = Math.max(0, p.netoMes * p.endeudamiento - otras);
  return { capital: r0(capitalDe(cuotaMax, p.tipo, p.anios)), cuotaMax: r0(cuotaMax), otras, firme: false };
}

/** Lo que cuesta la casa si se empieza en el mes `m`, con la subida de la obra de cada año de espera. */
export const factorObra = (p, m) => (p.subidaObra ? (1 + p.subidaObra) ** (Math.max(0, m - p.hoy) / 12) : 1);
