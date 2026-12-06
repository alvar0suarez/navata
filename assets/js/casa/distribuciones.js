// distribuciones.js — las distribuciones de la casa: la que se usa (s.plano) y
// las guardadas (s.distribuciones), para comparar y cambiar de una a otra sin
// perder ninguna: la que se deja se guarda. Funciones puras sobre el estado.

import { canon } from '../perfil.js';

const copia = o => JSON.parse(JSON.stringify(o));
// Dos distribuciones son la misma si sus plantas lo son, se llamen como se llamen.
const igual = (a, b) => canon(a?.plantas) === canon(b?.plantas);
const nuevoId = () => 'dist-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const hoy = () => new Date().toISOString().slice(0, 10);

export const nombreDe = plano => plano?.nombre || 'Sin nombre';

/** Las guardadas que se pueden usar (con plantas). */
export const distribucionesDe = s =>
  (Array.isArray(s.distribuciones) ? s.distribuciones : []).filter(d => d?.plano?.plantas?.length);

/** Guarda una copia de la que se usa. Si ya hay una igual, no la repite. */
export function guardarActual(s, nombre = null) {
  const lista = distribucionesDe(s);
  const ya = lista.find(d => igual(d.plano, s.plano));
  if (ya) return ya;
  const plano = copia(s.plano);
  const d = { id: nuevoId(), nombre: nombre || nombreDe(plano), autor: plano.autor || null, fecha: plano.fecha || hoy(),
    nota: plano.nota || null, plano };
  s.distribuciones = [...lista, d];
  return d;
}

/**
 * Pasa a usar una guardada: la de ahora se guarda (si no estaba ya) y la
 * elegida sale de la lista. Devuelve los nombres de antes y de ahora.
 */
export function usarDistribucion(s, id) {
  const lista = distribucionesDe(s);
  const elegida = lista.find(d => d.id === id);
  if (!elegida) return null;
  const antes = nombreDe(s.plano);
  guardarActual(s, s.plano?.nombre || 'La que usabas');
  s.distribuciones = distribucionesDe(s).filter(d => d.id !== id);
  s.plano = { ...copia(elegida.plano), nombre: elegida.nombre, autor: elegida.autor || null, fecha: elegida.fecha || null,
    nota: elegida.nota || null };
  return { antes, ahora: elegida.nombre };
}

export function borrarDistribucion(s, id) {
  s.distribuciones = distribucionesDe(s).filter(d => d.id !== id);
}
