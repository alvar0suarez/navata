// calculo.js — el presupuesto, sin pantalla: recibe el estado y devuelve cifras.
// Replica las fórmulas de la hoja de cálculo, redondeos incluidos, para que las
// dos den lo mismo. Funciones puras: se prueban en test/casa.test.mjs.

import { PARTIDAS, CALIDADES, GRUPOS, NORMATIVA } from './modelo.js';
import { preparadas, costePreparado } from './preparar.js';
import { tieneParcela, geometria, colocar, tejadoSolar, parcelaDe, fachadasDe } from './parcela.js';

const E = [0, 1, 2]; // escenarios: recomendada, contenida, alta
const suma = a => a.reduce((t, v) => t + v, 0);
const r2 = v => Math.round(v * 100) / 100;
// ROUND(x; 0) de la hoja: hacia arriba en el ,5 de los positivos
const r0 = v => Math.round(v);

export const areaEstancia = e => r2(e.w * e.h);

/** Superficies del plano y las que usa el presupuesto. */
export function superficies(s) {
  const planta = id => s.plano.plantas.find(p => p.id === id)?.estancias || [];
  const util = id => r2(suma(planta(id).filter(e => e.tipo !== 'hueco').map(areaEstancia)));
  const f = s.supuestos.factorConstruido;
  const utilBaja = util('baja'), utilAlta = util('alta'), utilSotano = util('sotano');
  const utilSobre = r2(utilBaja + utilAlta);
  const delPlano = {
    construida: Math.round(utilSobre * f),
    sotano: Math.round(utilSotano * f),
    pavimento: utilSobre,
  };
  const usa = s.supuestos.superficiesDelPlano;
  return {
    utilBaja, utilAlta, utilSotano, utilSobre, delPlano,
    construida: usa ? delPlano.construida : s.supuestos.construida,
    sotano: usa ? delPlano.sotano : s.supuestos.sotano,
    pavimento: usa ? delPlano.pavimento : s.supuestos.pavimento,
  };
}

/** Caja que ocupan las estancias de unas plantas, con el muro de fachada; x0 e y0, su esquina en el plano. */
export function huella(s, ids = ['baja', 'alta']) {
  const est = s.plano.plantas.filter(p => ids.includes(p.id)).flatMap(p => p.estancias);
  if (!est.length) return { largo: 0, ancho: 0, area: 0, x0: 0, y0: 0 };
  const x0 = Math.min(...est.map(e => e.x)), x1 = Math.max(...est.map(e => e.x + e.w));
  const y0 = Math.min(...est.map(e => e.y)), y1 = Math.max(...est.map(e => e.y + e.h));
  const muro = s.normativa?.muro ?? NORMATIVA.muro;
  const largo = r2(x1 - x0 + 2 * muro), ancho = r2(y1 - y0 + 2 * muro);
  return { largo, ancho, area: r2(largo * ancho), x0: r2(x0 - muro), y0: r2(y0 - muro) };
}

/**
 * La casa en su parcela, si el proyecto trae la forma de la parcela (del
 * Catastro): geometría, colocación y tejado. Sin parcela, null.
 */
export function enParcela(s) {
  if (!tieneParcela(s) || !s.plano.plantas.some(p => p.id !== 'sotano' && p.estancias.length)) return null;
  const g = geometria(s.parcela.catastro);
  const c = colocar(s, g, huella(s), { ...NORMATIVA, ...(s.normativa || {}) });
  return { g, c, t: tejadoSolar(s, c) };
}

/**
 * Cómo sale una distribución con el resto del proyecto: superficies, si cumple,
 * si cabe en la parcela, si la puerta da a la calle y lo que cuesta.
 */
export function resumenPlano(s, plano) {
  const t = { ...s, plano };
  const sup = superficies(t);
  const ch = comprobaciones(t, sup);
  const ep = enParcela(t);
  const rec = plano.plantas.find(p => p.id === 'baja')?.estancias.find(e => /recib|entrada|vest[ií]bulo/i.test(e.nombre));
  const edif = ch.limites.find(l => l.id === 'edificabilidad');
  return {
    util: sup.utilSobre, construida: sup.construida, cumple: !edif || edif.valor <= edif.max,
    cabe: ep ? ep.c.cabe : null, puerta: ep && rec ? fachadasDe(rec, ep.c).some(f => f.delante === 'calle') : null,
    avisos: ch.avisos.length, total: presupuesto(t).resumen[s.escenario ?? 0].total,
  };
}

/** Hacia dónde mira la teja solar (grados desde el sur, + al oeste): de la parcela o la de Energía. */
export function orientacionSolar(s) {
  const p = parcelaDe(s).orientarTejado ? enParcela(s) : null;
  return p ? Math.round(p.t.desdeSur) : s.energia.solar.orientacion;
}

/** Comprobaciones de normativa y de diseño. Cada una: {id, ok, texto, nivel}. */
export function comprobaciones(s, sup = superficies(s)) {
  const n = { ...NORMATIVA, ...(s.normativa || {}) };
  const parcela = s.supuestos.parcela;
  const maxEdif = r2(parcela * n.edificabilidad);
  const maxOcup = r2(parcela * n.ocupacion);
  const h = huella(s);
  const out = [
    { id: 'edificabilidad', titulo: 'Edificabilidad', valor: sup.construida, max: maxEdif,
      ok: sup.construida <= maxEdif, unidad: 'm² construidos' },
    { id: 'ocupacion', titulo: 'Ocupación', valor: h.area, max: maxOcup,
      ok: h.area <= maxOcup, unidad: 'm² de huella', detalle: `${fmtN(h.largo, 1)} × ${fmtN(h.ancho, 1)} m con muros` },
  ];
  const avisos = [];
  const normas = normasDeLaCasa(s, sup, n, maxEdif);
  for (const p of s.plano.plantas) {
    for (const e of p.estancias) {
      // una pieza de un dormitorio en L (su entrada) no es el dormitorio: se mira la principal
      if (e.tipo === 'dormir' && !e.de && Math.min(e.w, e.h) < n.anchoMinDormitorio)
        avisos.push({ planta: p.id, estancia: e.id,
          texto: `${e.nombre} (${p.nombre.toLowerCase()}): ${fmtN(Math.min(e.w, e.h), 2)} m de ancho, estrecho para un dormitorio` });
    }
    const es = p.estancias;
    for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
      if (solape(es[i], es[j]) > 0.01 && (es[i].de || es[i].id) !== (es[j].de || es[j].id))
        avisos.push({ planta: p.id, estancia: es[i].id,
          texto: `${es[i].nombre} y ${es[j].nombre} se pisan (${p.nombre.toLowerCase()})` });
    }
  }
  return { limites: out, avisos, normas, n };
}

/**
 * Lo demás que pide la ordenanza y se puede mirar con el plano: el sótano que no
 * es garaje (la norma solo dice que el garaje no cuenta), las plazas de
 * aparcamiento, la pendiente del tejado y las plantas. Cada una: {id, titulo,
 * nivel: 'ok' | 'aviso' | 'mal', texto}.
 */
function normasDeLaCasa(s, sup, n, maxEdif) {
  const sotano = s.plano.plantas.find(p => p.id === 'sotano')?.estancias || [];
  const area = f => r2(suma(sotano.filter(f).map(areaEstancia)));
  const utilGaraje = area(e => e.tipo === 'garaje');
  const restoConstruido = Math.round(area(e => e.tipo !== 'garaje' && e.tipo !== 'hueco') * s.supuestos.factorConstruido);
  const conSotano = sup.construida + restoConstruido;
  const out = [];

  out.push(restoConstruido === 0
    ? { id: 'sotano', titulo: 'Sótano', nivel: 'ok', texto: 'Todo el sótano es garaje: no cuenta en la edificabilidad.' }
    : conSotano <= maxEdif
      ? { id: 'sotano', titulo: 'Sótano', nivel: 'ok',
          texto: `Aunque contaran los ${fmtN(restoConstruido)} m² del sótano que no son garaje, cabes: ${fmtN(conSotano)} de ${fmtN(maxEdif, 1)} m².` }
      : { id: 'sotano', titulo: 'Sótano', nivel: 'aviso',
          texto: `La norma dice que el garaje bajo rasante no cuenta. Si contaran los ${fmtN(restoConstruido)} m² del sótano que no son garaje (gimnasio, huerto, cuartos), tendrías ${fmtN(conSotano)} m² frente a ${fmtN(maxEdif, 1)}. Pregunta al arquitecto cómo los computa.` });

  const necesarias = Math.ceil(n.plazas * sup.construida / 100 - 1e-9);
  const enGaraje = Math.floor(utilGaraje / n.m2PorPlaza + 1e-9);
  const faltan = necesarias - enGaraje;
  out.push({ id: 'plazas', titulo: 'Aparcamiento', nivel: faltan <= 0 ? 'ok' : 'aviso',
    texto: `La norma pide ${fmtN(n.plazas, 1)} plazas por cada 100 m² construidos: con ${fmtN(sup.construida)} m², ${necesarias}. `
      + `En el garaje del plano caben ${enGaraje} (${fmtN(n.m2PorPlaza)} m² por coche)`
      + (faltan <= 0 ? '.' : `; las otras ${faltan} pueden ir al aire libre en la parcela, de 4,50 × 2,20 m cada una. Confírmalo con el arquitecto.`) });

  const incl = s.energia?.solar?.inclinacion;
  if (Number.isFinite(incl)) {
    const bien = incl >= n.pendienteMin && incl <= n.pendienteMax;
    out.push({ id: 'cubierta', titulo: 'Pendiente del tejado', nivel: bien ? 'ok' : 'mal',
      texto: bien ? `${fmtN(incl)}°, dentro de lo que permite la norma (de ${n.pendienteMin} a ${n.pendienteMax}°).`
        : `${fmtN(incl)}°: la norma pide faldones de ${n.pendienteMin} a ${n.pendienteMax}°. Cámbiala en Energía › Tejado.` });
  }

  const sobre = s.plano.plantas.filter(p => p.id !== 'sotano' && p.estancias.length).length;
  out.push({ id: 'plantas', titulo: 'Plantas', nivel: sobre <= n.plantas ? 'ok' : 'mal',
    texto: `${sobre} sobre rasante, de ${n.plantas} permitidas, con ${fmtN(n.altura, 2)} m de altura como máximo.` });
  return out;
}

/**
 * El faldón sur de la cubierta, que es donde va la teja solar. Sale de la huella
 * de la casa: el faldón cubre una parte del fondo (es el largo de las dos aguas),
 * con su alero, y se mide en inclinado.
 */
export function faldon(s) {
  const so = s.energia.solar;
  const h = huella(s);
  const incl = Math.min(70, Math.max(0, so.inclinacion)) * Math.PI / 180;
  // Con la parcela, la cumbrera puede ir a lo ancho: el faldón cubre entonces el largo.
  const ancho = enParcela(s)?.t.cumbrera === 'corta';
  const fondo = (ancho ? h.largo : h.ancho) * so.faldon + so.alero;
  const largo = (ancho ? h.ancho : h.largo) + 2 * so.alero;
  const inclinado = fondo / Math.cos(incl);
  const area = largo * inclinado;
  return { largo: r2(largo), fondo: r2(fondo), inclinado: r2(inclinado), area: r2(area), util: r2(area * so.aprovechable) };
}

/** m² de teja solar: los que pongas a mano o todo el faldón sur aprovechable. */
export const areaSolar = s => {
  const a = s.energia.solar.area;
  return Number.isFinite(a) && a >= 0 ? a : faldon(s).util;
};

export function solape(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

// El terreno del levantamiento (terreno.js), si lo hay: lo pone casa.js al abrir y
// cuando llega uno nuevo. Sin él, el vaciado se estima a ojo con la superficie del sótano.
let terrenoActual = null;
export function ponerTerreno(t) { terrenoActual = t || null; }
export const terrenoPuesto = () => terrenoActual;

/** Presupuesto completo, para los tres escenarios a la vez. */
export function presupuesto(s) {
  const sup = superficies(s);
  const en = s.energia;
  const c = { s, sup, si: id => s.calidades[id] === 'si', q: {},
    energia: {
      area: Math.round(areaSolar(s)),
      bateria: en.bateria.kwh,
      huerto: Math.round((en.huerto.hoja + en.huerto.fruto) * 10) / 10,
      coches: en.coches.filter(x => x.activo).length,
    },
    preparadas: preparadas(s), preparado: costePreparado(s),
    tierras: terrenoActual ? terrenoActual.tierras(s) : null };
  const linea = {};
  const grupos = Object.fromEntries(GRUPOS.map(g => [g.id, []]));

  for (const p of PARTIDAS) {
    const precios = s.precios?.[p.id] || p.precios;
    let l;
    if (p.porcentaje) {
      const pct = s.precios?.[p.id] || p.porcentaje(c);
      const base = E.map(e => suma(grupos[p.grupo].map(x => x.importes[e])));
      l = { p, id: p.id, cantidad: null, precios: pct, activa: true, porcentaje: true,
            importes: E.map(e => r0(base[e] * pct[e])) };
    } else {
      const manual = typeof p.cantidad !== 'function';
      const cantidad = manual ? (s.cantidades?.[p.id] ?? p.cantidad) : p.cantidad(c);
      c.q[p.id] = cantidad;
      const activa = p.activa ? p.activa(c) : (p.calidad ? c.si(p.calidad) : true);
      const efectivo = E.map(e => p.precio ? p.precio(c, e, precios) : precios[e]);
      l = { p, id: p.id, cantidad, manual, precios, efectivo, activa,
            importes: E.map(e => activa ? cantidad * efectivo[e] : 0) };
      if (p.texto) l.texto = p.texto(c);
      const origen = p.origenDe?.(c);
      if (origen) l.origen = origen;
    }
    linea[p.id] = l;
    grupos[p.grupo].push(l);
  }

  const subtotales = Object.fromEntries(GRUPOS.map(g =>
    [g.id, E.map(e => suma(grupos[g.id].map(l => l.importes[e])))]));

  const S = s.supuestos;
  const resumen = E.map(e => {
    const contrato = suma(GRUPOS.map(g => subtotales[g.id][e]));
    const iva = r0(contrato * S.ivaObra);
    const conIva = contrato + iva;
    const pem = contrato / (1 + S.ggbi);
    const honorarios = r0(pem * S.honorarios[e] * (1 + S.ivaHonorarios));
    const licencia = r0(pem * (S.icio + S.tasas));
    const obraNueva = r0(contrato * S.ajd) + S.notaria[e];
    const contingencia = r0(conIva * S.contingencia[e]);
    const total = conIva + honorarios + S.estudios[e] + licencia + S.acometidas[e]
      + obraNueva + S.seguros[e] + contingencia;
    return {
      contrato, iva, conIva, honorarios, estudios: S.estudios[e], licencia,
      acometidas: S.acometidas[e], obraNueva, seguros: S.seguros[e], contingencia, total,
      m2: r0(total / sup.construida),
      m2Casa: r0(subtotales.vivienda[e] / sup.construida),
    };
  });

  return { sup, linea, grupos, subtotales, resumen, tierras: c.tierras };
}

// ══════════════════ OFERTAS ══════════════════
// Una oferta (de un arquitecto, de una constructora) va en el proyecto del dueño
// (s.ofertas), con sus líneas repartidas en los mismos apartados que la estimación.
// Así se ve qué da cada uno por lo mismo y, sobre todo, qué deja fuera.
export const APARTADOS = [
  ['vivienda', 'Casa sobre rasante (contrata, sin IVA)'],
  ['sotano', 'Sótano y garaje'],
  ['exterior', 'Exterior y urbanización'],
  ['iva', 'IVA de la obra'],
  ['honorarios', 'Honorarios técnicos, con IVA'],
  ['estudios', 'Estudios previos'],
  ['licencia', 'Licencias, ICIO y tasas'],
  ['acometidas', 'Acometidas'],
  ['obraNueva', 'Notaría, registro y gestoría'],
  ['seguros', 'Seguros'],
  ['contingencia', 'Imprevistos'],
  ['otros', 'Otras cosas de la oferta'],
];

/** La estimación y una oferta, apartado por apartado, en un escenario. */
export function compararOferta(r, e, oferta) {
  const t = r.resumen[e];
  const app = {
    vivienda: r.subtotales.vivienda[e], sotano: r.subtotales.sotano[e], exterior: r.subtotales.exterior[e],
    iva: t.iva, honorarios: t.honorarios, estudios: t.estudios, licencia: t.licencia, acometidas: t.acometidas,
    obraNueva: t.obraNueva, seguros: t.seguros, contingencia: t.contingencia, otros: 0,
  };
  const suya = Object.fromEntries(APARTADOS.map(([id]) => [id, 0]));
  const lineas = oferta.lineas || [];
  for (const l of lineas) if (Number.isFinite(l.importe)) suya[l.apartado in suya ? l.apartado : 'otros'] += l.importe;
  // Una línea «todo incluido» lleva dentro otros apartados (honorarios, licencias…): no faltan.
  const dentro = {};
  for (const l of lineas) for (const id of l.incluye || []) dentro[id] ??= l.concepto;
  const filas = APARTADOS.map(([id, nombre]) => ({ id, nombre, app: app[id], oferta: suya[id], dentro: suya[id] ? null : dentro[id] || null,
    lineas: lineas.filter(l => (l.apartado in suya ? l.apartado : 'otros') === id) }))
    .filter(f => f.app || f.oferta);
  const total = filas.reduce((s, f) => s + f.oferta, 0);
  // Lo que la estimación tiene y la oferta no trae: ahí está casi siempre la diferencia.
  const faltan = filas.filter(f => f.app > 0 && !f.oferta && !f.dentro && f.id !== 'iva');
  const m2 = r.sup.construida;
  return {
    filas, faltan, total, app: t.total, diferencia: t.total - total,
    m2Casa: { app: m2 ? app.vivienda / m2 : null, oferta: oferta.m2 ? suya.vivienda / oferta.m2 : null },
  };
}

/** Lo que cuesta cada calidad en un escenario (sin IVA), o el texto si va incluida. */
export function costeCalidad(cal, r, e) {
  if (cal.incluido) return cal.incluido;
  if (cal.coste) return cal.coste(r, e);
  const l = r.linea[cal.partida];
  return l.cantidad * (l.efectivo ? l.efectivo[e] : l.precios[e]);
}

export { CALIDADES };

export function fmtN(v, dec = 0) {
  const neg = v < 0;
  const [i, d] = Math.abs(v).toFixed(dec).split('.');
  const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '−' : '') + g + (d ? ',' + d : '');
}
export const fmtEur = v => fmtN(Math.round(v)) + ' €';
