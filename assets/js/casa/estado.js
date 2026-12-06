// estado.js — el proyecto de la casa se guarda en este dispositivo (localStorage),
// igual que las cotas de la topografía. Solo se guarda lo que cambias; el resto
// sale de modelo.js, así que actualizar la app no pisa tus decisiones.

import { SUPUESTOS, NORMATIVA, NORMATIVA_ANTERIOR, CALIDADES, PLANO, PASOS, ENERGIA } from './modelo.js';
import { canon } from '../perfil.js';

export const LS_KEY = 'navata.casa.v1';
const VERSION_DATOS = 4;

const copia = o => JSON.parse(JSON.stringify(o));
const esObjeto = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// Huella de los planos de partida anteriores. Un plano guardado que sea idéntico
// a uno de ellos no lo tocaste: se cambia por el de partida de ahora, que trae
// lo nuevo (el cuarto de cultivo). Uno que tocaste es tuyo y no se toca.
const PLANOS_ANTERIORES = ['279e4fc6'];
export const huellaTexto = t => {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
};

/** La energía guardada sobre la de partida: lo nuevo aparece y lo tuyo se respeta. */
function mezclarEnergia(base, g) {
  if (!esObjeto(g)) return base;
  const out = { ...base };
  for (const k of Object.keys(base)) {
    if (k === 'coches') {
      if (Array.isArray(g.coches) && g.coches.length)
        out.coches = g.coches.map((c, i) => ({ ...(base.coches[i] || base.coches[0]), ...(esObjeto(c) ? c : {}) }));
    } else if (esObjeto(base[k])) out[k] = { ...base[k], ...(esObjeto(g[k]) ? g[k] : {}) };
  }
  return out;
}

export function estadoInicial() {
  return {
    version: VERSION_DATOS,
    escenario: 0,
    supuestos: copia(SUPUESTOS),
    normativa: copia(NORMATIVA),
    precios: {},      // id de partida → [rec, cont, alta]
    cantidades: {},   // id de partida → cantidad, solo las que se escriben a mano
    calidades: Object.fromEntries(CALIDADES.map(c => [c.id, c.inicial])),
    plano: copia(PLANO),
    energia: copia(ENERGIA),
    pasos: Object.fromEntries(PASOS.flatMap(f => f.pasos).map(p => [p.id, { estado: 'pendiente', nota: '' }])),
  };
}

/** Une lo guardado con los valores de partida: lo nuevo del modelo aparece y lo tuyo se respeta. */
export function mezclar(guardado) {
  const base = estadoInicial();
  if (!guardado || typeof guardado !== 'object') return base;
  const s = { ...base };
  if (Number.isInteger(guardado.escenario) && guardado.escenario >= 0 && guardado.escenario <= 2) s.escenario = guardado.escenario;
  s.supuestos = { ...base.supuestos, ...(guardado.supuestos || {}) };
  s.normativa = { ...base.normativa, ...(guardado.normativa || {}) };
  // Antes de la información urbanística: lo que no tocaste pasa a lo que dice el Ayuntamiento.
  if ((guardado.version || 1) < 3)
    for (const [k, v] of Object.entries(NORMATIVA_ANTERIOR))
      if (guardado.normativa?.[k] === v) s.normativa[k] = base.normativa[k];
  s.precios = { ...(guardado.precios || {}) };
  s.cantidades = { ...(guardado.cantidades || {}) };
  s.calidades = { ...base.calidades, ...(guardado.calidades || {}) };
  if (guardado.plano?.plantas?.length && !PLANOS_ANTERIORES.includes(huellaTexto(canon(guardado.plano))))
    s.plano = guardado.plano;
  s.energia = mezclarEnergia(base.energia, guardado.energia);
  // De antes de Energía: la teja solar se escribía en m² en el presupuesto, el
  // inversor llevaba dentro la batería y los cargadores eran un número suelto.
  if (!esObjeto(guardado.energia) && Number.isFinite(guardado.cantidades?.tejaSolar))
    s.energia.solar.area = guardado.cantidades.tejaSolar;
  delete s.cantidades.tejaSolar;
  delete s.cantidades.cargadores;
  if ((guardado.version || 1) < 2) delete s.precios.inversor;
  // La parcela (su forma, del Catastro, y dónde va la casa) solo existe si la hay:
  // sin valor de partida, lo que llegue de GitHub no choca con nada al fundir.
  if (guardado.parcela && typeof guardado.parcela === 'object' && !Array.isArray(guardado.parcela))
    s.parcela = guardado.parcela;
  // Las distribuciones guardadas (Plano › Distribuciones): solo las que tienen plantas.
  if (Array.isArray(guardado.distribuciones))
    s.distribuciones = guardado.distribuciones.filter(d => d && Array.isArray(d.plano?.plantas) && d.plano.plantas.length);
  // Las ofertas que te han hecho, tal cual: tampoco tienen valor de partida.
  if (Array.isArray(guardado.ofertas)) s.ofertas = guardado.ofertas.filter(o => o && typeof o === 'object');
  // Tus notas y lo que dejas preparado en cada calidad (preparar.js): un objeto por calidad.
  if (esObjeto(guardado.apuntes))
    s.apuntes = Object.fromEntries(Object.entries(guardado.apuntes).filter(([, v]) => esObjeto(v)));
  // Lo que se pregunta fuera y lo que contestan (consultas.js): un objeto por pregunta.
  if (esObjeto(guardado.consultas))
    s.consultas = Object.fromEntries(Object.entries(guardado.consultas).filter(([, v]) => esObjeto(v)));
  // Lo que esta versión no conoce (lo trae una más nueva o lo puso Claude en GitHub)
  // se guarda tal cual: tirarlo sería borrarlo de GitHub en la siguiente sincronización.
  for (const [k, v] of Object.entries(guardado))
    if (!(k in s) && k !== 'tipo' && k !== 'version' && k !== 'apuntes' && k !== 'consultas') s[k] = v;
  s.pasos = { ...base.pasos };
  for (const [id, v] of Object.entries(guardado.pasos || {})) if (s.pasos[id]) s.pasos[id] = { ...s.pasos[id], ...v };
  return s;
}

export function cargar() {
  try { return mezclar(JSON.parse(localStorage.getItem(LS_KEY) || 'null')); }
  catch { return estadoInicial(); }
}

export function guardar(s) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s)); return true; }
  catch { return false; }
}

export function aJSON(s) {
  return JSON.stringify({ tipo: 'navata-casa', ...s }, null, 1);
}

export function deJSON(texto) {
  const o = JSON.parse(texto);
  if (o?.tipo !== 'navata-casa') throw new Error('No es una copia del proyecto de la casa');
  return mezclar(o);
}
