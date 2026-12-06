// versiones.js — el historial del plano, como en GitHub: cada versión es una foto del
// plano en uso con su fecha, quién la hizo y qué cambió. Se vuelve a cualquiera sin
// perder la de ahora, y dos planos se comparan uno encima del otro (diferencias()).
//
// s.versiones es un objeto por id, no una lista: dos móviles —o el móvil y Claude en
// GitHub— que guardan versiones a la vez no se pisan al fundir, porque la fusión baja
// a cada id. Funciones puras sobre el estado; se prueban en test/versiones.test.mjs.

import { canon } from '../perfil.js';
import { areaEstancia } from './calculo.js';

export const MAX_VERSIONES = 80;

const copia = o => JSON.parse(JSON.stringify(o));
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;
const esObjeto = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const valida = v => esObjeto(v) && typeof v.fecha === 'string' && Array.isArray(v.plano?.plantas);
export const mismoPlano = (a, b) => canon(a?.plantas) === canon(b?.plantas);
const num = (v, d = 1) => v.toFixed(d).replace('.', ',');

/** Las versiones, de la más nueva a la más vieja: [{id, fecha, autor, origen, mensaje, auto, plano}]. */
export function versionesDe(s) {
  const v = esObjeto(s?.versiones) ? s.versiones : {};
  return Object.entries(v).filter(([, x]) => valida(x)).map(([id, x]) => ({ id, ...x }))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.id < b.id ? 1 : -1));
}

export const ultimaVersion = s => versionesDe(s)[0] || null;

/** Lo que se guarda de una versión: el plano en uso tal cual, sin lo que no es suyo. */
export function limpiar(versiones) {
  if (!esObjeto(versiones)) return undefined;
  const out = {};
  for (const [id, x] of Object.entries(versiones)) if (valida(x)) out[id] = x;
  return out;
}

/** Quita las más viejas si pasan de `max`: primero las automáticas, nunca las que tienen nombre si hay automáticas. */
export function podar(s, max = MAX_VERSIONES) {
  const todas = versionesDe(s);
  if (todas.length <= max) return [];
  const sobran = todas.length - max;
  const viejas = [...todas].reverse();
  const quitar = [...viejas.filter(v => v.auto), ...viejas.filter(v => !v.auto)].slice(0, sobran).map(v => v.id);
  const v = { ...s.versiones };
  for (const id of quitar) delete v[id];
  s.versiones = v;
  return quitar;
}

/**
 * Guarda el plano en uso como versión, si ha cambiado desde la última. Devuelve la
 * versión nueva o null. auto: la guardó la app sola (se poda antes que las tuyas).
 */
export function versionar(s, { mensaje = '', autor = null, origen = null, auto = false, ahora = new Date() } = {}) {
  if (!Array.isArray(s?.plano?.plantas)) return null;
  const ult = ultimaVersion(s);
  if (ult && mismoPlano(ult.plano, s.plano)) return null;
  const fecha = ahora.toISOString();
  const id = 'v-' + fecha.replace(/\D/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
  const v = {
    fecha, autor, origen, auto: !!auto,
    mensaje: String(mensaje || '').trim() || (ult ? resumenCambios(ult.plano, s.plano) : 'Como estaba al empezar el historial'),
    plano: copia(s.plano),
  };
  s.versiones = { ...(esObjeto(s.versiones) ? s.versiones : {}), [id]: v };
  podar(s);
  return { id, ...v };
}

/**
 * Vuelve a una versión sin perder la de ahora: la de ahora se guarda antes, y la vuelta
 * queda como una versión más (como un «revert» de GitHub).
 */
export function volverA(s, id, { autor = null, origen = null, ahora = new Date() } = {}) {
  const v = versionesDe(s).find(x => x.id === id);
  if (!v) return null;
  versionar(s, { mensaje: 'Antes de volver a una versión anterior', autor, origen, auto: true, ahora: new Date(ahora.getTime() - 1) });
  s.plano = copia(v.plano);
  versionar(s, { mensaje: `Vuelves a «${v.mensaje}»`, autor, origen, ahora });
  return v;
}

// ── qué cambia de un plano a otro ──
const util = es => es.filter(e => e.tipo !== 'hueco').reduce((t, e) => t + areaEstancia(e), 0);
const plano = (n = '') => String(n).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/**
 * Las estancias de una planta, antes (a) y ahora (b): se emparejan por id y, las que no,
 * por nombre (dos distribuciones distintas no comparten ids). Devuelve {nuevas, quitadas,
 * cambiadas: [{antes, ahora, area: [a, b], movida (m), tam, nombre, tipo}], iguales: [ids]}.
 */
export function diferenciasPlanta(a = [], b = []) {
  const pares = [];
  const libresA = new Set(a.map(e => e.id)), libresB = new Set(b.map(e => e.id));
  for (const e of b) {
    const x = a.find(y => y.id === e.id);
    if (x) { pares.push([x, e]); libresA.delete(x.id); libresB.delete(e.id); }
  }
  for (const e of b.filter(x => libresB.has(x.id))) {
    const x = a.find(y => libresA.has(y.id) && plano(y.nombre) === plano(e.nombre));
    if (x) { pares.push([x, e]); libresA.delete(x.id); libresB.delete(e.id); }
  }
  const cambiadas = [], iguales = [];
  for (const [x, e] of pares) {
    const movida = r2(Math.hypot(e.x - x.x, e.y - x.y));
    const tam = Math.abs(e.w - x.w) > 0.005 || Math.abs(e.h - x.h) > 0.005;
    const nombre = x.nombre !== e.nombre, tipo = x.tipo !== e.tipo;
    if (movida > 0.005 || tam || nombre || tipo) {
      cambiadas.push({ antes: x, ahora: e, area: [r2(areaEstancia(x)), r2(areaEstancia(e))], movida, tam, nombre, tipo });
    } else iguales.push(e.id);
  }
  return {
    nuevas: b.filter(e => libresB.has(e.id)),
    quitadas: a.filter(e => libresA.has(e.id)),
    cambiadas,
    iguales,
  };
}

/** Lo que cambia de un plano entero a otro, planta a planta, con los m² útiles. */
export function diferencias(A, B) {
  const ids = [...new Set([...(A?.plantas || []), ...(B?.plantas || [])].map(p => p.id))];
  const plantas = ids.map(id => {
    const pa = A?.plantas?.find(p => p.id === id), pb = B?.plantas?.find(p => p.id === id);
    const d = diferenciasPlanta(pa?.estancias || [], pb?.estancias || []);
    return { id, nombre: (pb || pa).nombre, ...d, util: [r1(util(pa?.estancias || [])), r1(util(pb?.estancias || []))] };
  });
  const cuantos = plantas.reduce((t, p) => t + p.nuevas.length + p.quitadas.length + p.cambiadas.length, 0);
  const total = [r1(plantas.reduce((t, p) => t + p.util[0], 0)), r1(plantas.reduce((t, p) => t + p.util[1], 0))];
  return { plantas, cuantos, util: total, iguales: cuantos === 0 };
}

/** Cada cambio, dicho en una línea: «Cocina: 14,7 → 16,2 m²», «+ Despensa (4,8 m²)»… */
export function lineasCambio(d) {
  const out = [];
  // La planta solo se dice si cambia más de una.
  const conCambios = d.plantas.filter(p => p.nuevas.length + p.quitadas.length + p.cambiadas.length);
  for (const p of d.plantas) {
    const pre = conCambios.length > 1 ? `${p.nombre.replace(/^Planta /, '').replace(/^\w/, c => c.toUpperCase())}: ` : '';
    for (const e of p.nuevas) out.push({ tipo: 'nueva', id: e.id, planta: p.id, texto: `${pre}+ ${e.nombre}${e.tipo === 'hueco' ? '' : `, ${num(areaEstancia(e))} m²`}` });
    for (const e of p.quitadas) out.push({ tipo: 'quitada', id: e.id, planta: p.id, texto: `${pre}− ${e.nombre}` });
    for (const c of p.cambiadas) {
      const que = [];
      if (c.nombre) que.push(`antes «${c.antes.nombre}»`);
      if (c.tam && c.ahora.tipo !== 'hueco') {
        const dif = c.area[1] - c.area[0];
        que.push(`${num(c.area[0])} → ${num(c.area[1])} m² (${dif >= 0 ? '+' : '−'}${num(Math.abs(dif))})`);
      } else if (c.tam) que.push('otro tamaño');
      if (c.movida > 0.005) que.push(`movida ${num(c.movida, 2)} m`);
      if (c.tipo) que.push('otro uso');
      out.push({ tipo: 'cambiada', id: c.ahora.id, planta: p.id, texto: `${pre}${c.ahora.nombre}: ${que.join(', ')}` });
    }
  }
  return out;
}

/** Un resumen corto para el mensaje de una versión que guarda la app sola. */
export function resumenCambios(A, B, max = 3) {
  const l = lineasCambio(diferencias(A, B));
  if (!l.length) return 'Sin cambios en las estancias';
  const corto = l.slice(0, max).map(x => x.texto);
  return corto.join(' · ') + (l.length > max ? ` · y ${l.length - max} más` : '');
}
