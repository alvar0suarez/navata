// libreta.js — el levantamiento del 9 de agosto de 2026, tal como quedó en la libreta
// de campo: cuerda nivelada, cuatro líneas a lo largo y una cota cada 5 m.
//
// Hasta ahora vivía solo dentro de revision.html, así que la app de medir no lo
// tenía: un móvil nuevo (o el APK, que guarda aparte de la web) enseñaba la parcela
// con 0 cotas. Aquí lo leen las dos: revision.html para revisarlo y la app para
// cargarlo de un toque (Datos › «Tu levantamiento del 9 de agosto»).

/* x: desde el linde izquierdo; L1 queda a 2,10 m del derecho.
   y: 0 en la calle, 30 en el fondo. Cotas relativas con el fondo a 0. */
export const LINEAS = [
  { n: 'L4', x: 0,     nota: 'linde izquierdo' },
  { n: 'L3', x: 4.10,  nota: '' },
  { n: 'L2', x: 9.40,  nota: '' },
  { n: 'L1', x: 13.40, nota: 'a 2,10 m del linde derecho' },
];
export const YS = [30, 25, 20, 15, 10, 5, 0];
export const LIBRETA = [
  [ 0.00,  0.00,  0.00,  0.00],
  [-0.33, -0.50, -0.50, -0.59],
  [-0.53, -0.85, -0.82, -0.91],
  [-0.08, -0.20, -0.57, -0.82],
  [-0.78, -0.15, -0.19, -0.30],
  [-0.73, -0.30, -0.18, -0.04],
  [-0.75, -0.64, -0.35, -0.01],
];
// Celdas («fila,columna») cuya altura de cuerda implícita no cuadra con el resto de su línea
export const DUDOSAS = new Set(['1,0', '2,0', '3,0', '4,3', '5,3']);

export const ANCHO = 15.5, FONDO = 30;
export const BORDE = [{ x: 0, y: 0 }, { x: ANCHO, y: 0 }, { x: ANCHO, y: FONDO }, { x: 0, y: FONDO }];
export const INTERVALO = 0.1;
export const VISITA = '2026-08-09';

/** Nombre de una celda, como en la libreta: «L4·25». */
export const nombreCelda = (i, j) => `${LINEAS[j].n}·${YS[i]}`;

/** Las celdas dudosas, por su nombre: «L4·25, L4·20…». */
export const dudosas = () => [...DUDOSAS].map(k => { const [i, j] = k.split(',').map(Number); return nombreCelda(i, j); });

/**
 * El proyecto de la app con las cotas de la libreta (o las que se hayan corregido
 * en revision.html, si se pasan). Los ids son los de siempre («r1»…«r28»): un fichero
 * descargado antes desde revision.html se reconoce al combinarlo.
 */
export function proyectoDeLibreta(Z = LIBRETA, ahora = new Date().toISOString()) {
  const points = [];
  let n = 0;
  YS.forEach((y, i) => LINEAS.forEach((l, j) => points.push({
    id: 'r' + (++n), x: l.x, y, z: Z[i][j],
    label: nombreCelda(i, j), type: 'grid', method: 'line', ts: ahora,
  })));
  return {
    schema: 1, id: 'navata', name: 'La Navata', place: '',
    createdAt: ahora, updatedAt: ahora,
    visitDate: VISITA,
    notes: 'Levantamiento con cuerda nivelada. Cotas relativas con el fondo a 0. Calle al sur. ' +
      `Cotas dudosas en la libreta: ${dudosas().join(', ')}.`,
    anchor: null, boundary: BORDE.map(p => ({ ...p })), boundaryAssumed: null, streetEdge: 0,
    points, pending: [], trees: [], photos: [],
    settings: { contourInterval: INTERVALO, gridDx: 4.1, gridDy: 5, gridOrder: 'cols', nLines: 4,
      metodo: 'cuerda', alturaCuerda: 1, flechaCuerda: 0, refReading: 100, refOffset: 0,
      res: 0.2, idwPower: 2.2 },
  };
}
