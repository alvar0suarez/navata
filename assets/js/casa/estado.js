// estado.js — el proyecto de la casa se guarda en este dispositivo (localStorage),
// igual que las cotas de la topografía. Solo se guarda lo que cambias; el resto
// sale de modelo.js, así que actualizar la app no pisa tus decisiones.

import { SUPUESTOS, NORMATIVA, CALIDADES, PLANO, PASOS } from './modelo.js';

export const LS_KEY = 'navata.casa.v1';
const VERSION_DATOS = 1;

const copia = o => JSON.parse(JSON.stringify(o));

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
  s.precios = { ...(guardado.precios || {}) };
  s.cantidades = { ...(guardado.cantidades || {}) };
  s.calidades = { ...base.calidades, ...(guardado.calidades || {}) };
  if (guardado.plano?.plantas?.length) s.plano = guardado.plano;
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
