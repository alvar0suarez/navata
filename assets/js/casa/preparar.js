// preparar.js — lo que dices que no (o «Opcional») pero quieres poder poner algún día
// sin obras: la preinstalación que se deja hecha, dónde va, cuánto cuesta y qué
// tecnología viene. Y las notas de cada calidad, escritas o dictadas.
//
// Se guarda en s.apuntes[id] = { nota, preparar, actualizado }: un objeto por calidad,
// así dos móviles que tocan calidades distintas no chocan al fundir.

import { CALIDADES } from './modelo.js';

// Coste: [mínimo, máximo] en euros sin IVA, orientativo. En el presupuesto entra el
// punto medio en «Recomendada», el mínimo en «Contenida» y el máximo en «Alta».
export const PREPARAR = {
  bateria: {
    titulo: 'La batería, más adelante y sin obras',
    que: [
      'Inversor híbrido con entrada de batería: ya va en el presupuesto con la teja solar.',
      'Un cuadro aparte con los circuitos críticos (despacho, red, frigorífico, domótica, servidores), conectado desde ya a la salida de respaldo del inversor.',
      'Un tubo vacío de 50 mm del inversor al hueco de la batería, y otro para los datos.',
      'Un hueco de 1 × 0,6 m de pared, con base firme y detector de humo, sin sol ni calor cerca.',
    ],
    donde: 'En el cuarto de instalaciones del sótano, junto al inversor y el cuadro, fuera del paso de los coches y del camino de salida.',
    coste: [400, 900],
    futuro: 'Ya se venden baterías de sodio para casa: sin litio ni cobalto, más baratas por kWh, con menos riesgo de incendio y mejores con frío. Y con un cargador bidireccional (V2H), el coche hace de batería de la casa: con 60-80 kWh aguanta días sin red. Deja también hueco en el cuadro de críticos para ese cargador.',
    enlaces: [{ texto: 'V2H: el coche como batería de casa (RACE)', url: 'https://www.race.es/tecnologia-v2h-vehicle-to-home' }],
    recomendado: true,
  },
  tejaSolar: {
    titulo: 'Las placas, más adelante',
    que: [
      'El faldón sur limpio: sin chimeneas, ventilaciones ni lucernarios en medio.',
      'La cubierta calculada para el peso de unas placas encima (unos 15-20 kg/m²).',
      'Dos tubos de 40 mm de la cubierta al cuarto de instalaciones, con guía, y un pasamuros estanco.',
      'Hueco en la pared para el inversor junto al cuadro, y reserva en el cuadro.',
    ],
    donde: 'Bajo la cubierta, por un hueco registrable hasta el sótano; el inversor, junto al cuadro general.',
    coste: [500, 1200],
    futuro: 'Más adelante serían placas encima de la teja: la teja solar va en lugar de la teja y solo tiene sentido al hacer la cubierta. Las placas siguen bajando de precio y subiendo de rendimiento (las de tándem con perovskita sacan bastante más por m²). Con el faldón libre y los tubos puestos, se montan en unos días.',
    recomendado: true,
  },
  proteccion: {
    titulo: 'Los screens o lamas, más adelante y sin cajones a la vista',
    que: [
      'Un cajón empotrado en el dintel de cada ventanal grande, con tapa registrable.',
      'El sitio y los anclajes de las guías en las jambas.',
      'Tubo y caja con cable (fase, neutro y bus o radio) al motor de cada hueco.',
      'Un punto en la cubierta para la estación de sol y viento.',
    ],
    donde: 'En los ventanales sur y oeste, que son los que recalientan la casa.',
    coste: [1500, 3500],
    futuro: 'Los screens con motor por radio y sensores ya bajan solos con sol y suben con viento. Ponerlos después sin cajón obliga a un cajón por fuera, que se ve y aísla peor.',
    recomendado: true,
  },
  vmc: {
    titulo: 'La ventilación con recuperador, más adelante',
    que: [
      'Los conductos tendidos ya por el falso techo hasta cada estancia (impulsión en dormitorios y salón, extracción en cocina y baños), con las bocas tapadas.',
      'Los pasos por los forjados y dos pasamuros a fachada (toma y expulsión), bien separados.',
      'Un hueco de 1 × 1 m para la máquina en el sótano, con desagüe y enchufe.',
    ],
    donde: 'La máquina en el sótano, junto a las instalaciones; los conductos, por el falso techo del pasillo.',
    coste: [2500, 5000],
    futuro: 'Las máquinas mejoran deprisa (recuperan más del 90 % del calor y se regulan solas con sensores de CO₂ y humedad). Lo que no se puede hacer después sin obra son los conductos.',
    recomendado: true,
  },
  fancoils: {
    titulo: 'Los fancoils, más adelante: colgar y listo',
    que: [
      'Tomas de ida y vuelta del circuito de la aerotermia en salón y dormitorios, con llaves.',
      'Un desagüe de condensados en cada punto, con pendiente hasta un bajante.',
      'Enchufe y cable de control en cada punto.',
    ],
    donde: 'En la parte alta de la pared o en el falso techo de salón y dormitorios.',
    coste: [600, 1500],
    futuro: 'Hay fancoils de pared muy finos y silenciosos que funcionan con agua fría de la aerotermia: con los tubos puestos, se cuelgan en una mañana.',
    recomendado: true,
  },
  cargadores: {
    titulo: 'Los cargadores, más adelante',
    que: [
      'Línea trifásica y tubo de 40 mm a cada plaza, desde el cuadro, con su reserva.',
      'Un cable de datos hasta el contador o el inversor, para repartir la potencia con la casa.',
      'El sitio en la pared de cada plaza.',
    ],
    donde: 'En el garaje, en la pared del fondo de cada plaza.',
    coste: [300, 700],
    futuro: 'Los cargadores bidireccionales (V2H) dejan usar el coche como batería de la casa: piden una línea algo más gruesa y conexión al cuadro de críticos.',
    enlaces: [{ texto: 'V2H: el coche como batería de casa (RACE)', url: 'https://www.race.es/tecnologia-v2h-vehicle-to-home' }],
    recomendado: true,
  },
  domotica: {
    titulo: 'La domótica, más adelante',
    que: [
      'Cableado en estrella al cuadro: cada luz y cada persiana, con su cable.',
      'Neutro en todas las cajas, y cajas profundas.',
      'El bus KNX tendido aunque no se ponga ningún aparato, y un tubo libre a cada estancia y cada ventana.',
    ],
    donde: 'Por toda la casa; todo llega al cuadro, que pide un armario grande con reserva.',
    coste: [1500, 3500],
    futuro: 'Mucho de lo nuevo es inalámbrico (Matter, Thread), pero lo que mueve motores y lo crítico sigue yendo mejor por cable: con el cable puesto, eliges después.',
    recomendado: true,
  },
  ascensor: {
    titulo: 'Un ascensor algún día, sin hacer el hueco ya',
    que: [
      'Una zona de forjado, en la misma vertical en las tres plantas, sin vigas, tubos ni cables que la crucen.',
      'El ingeniero la calcula ya para poder abrirla después sin apuntalar la casa.',
      'Un tubo con cable hasta esa zona y sitio para un foso pequeño.',
    ],
    donde: 'Junto a la escalera, del sótano a la planta alta.',
    coste: [300, 1000],
    futuro: 'Las plataformas elevadoras de casa apenas piden foso ni cuarto de máquinas: con la zona libre, se ponen en semanas.',
    recomendado: true,
  },
  descalcificador: {
    titulo: 'Un descalcificador, si algún día hace falta',
    que: [
      'Un by-pass con tres llaves en la entrada de agua.',
      'Desagüe y enchufe al lado.',
    ],
    donde: 'Junto a la entrada de agua, en el cuarto de instalaciones.',
    coste: [100, 250],
    futuro: 'El agua del Canal es blanda y es difícil que lo necesites; con el by-pass, también sirve para una ósmosis o un filtro de toda la casa.',
  },
  chimenea: {
    titulo: 'Una chimenea o estufa, más adelante',
    que: [
      'El conducto de humos de doble pared (o el hueco para él) hasta la cubierta, fuera del faldón sur de las placas.',
      'Una toma de aire exterior hasta el sitio de la chimenea.',
      'Un suelo capaz de su peso, con base no combustible.',
    ],
    donde: 'En el salón, en una pared norte o este, para que la salida no caiga en el faldón solar.',
    coste: [1200, 3000],
    futuro: 'Las estufas de pellets estancas calientan de verdad con muy poca leña que mover. Las de bioetanol no necesitan conducto, pero son más ambiente que calefacción.',
  },
  huerto: {
    titulo: 'El huerto hidropónico, más adelante',
    que: [
      'Toma de agua y desagüe en el suelo del cuarto.',
      'Un circuito propio para luces y bombas.',
      'Extracción a fachada y barrera de vapor en paredes y techo.',
    ],
    donde: 'En el cuarto de cultivo del sótano, junto al garaje pero cerrado.',
    coste: [800, 2000],
    futuro: 'Los LED de cultivo gastan cada vez menos; con la teja solar, el huerto vive de tu sol.',
  },
  cuartoIA: {
    titulo: 'El cuarto de servidores, más adelante',
    que: [
      'Dos circuitos propios con reserva en el cuadro para la potencia que prevés.',
      'Tubos para fibra y red desde el cuadro de red.',
      'La preinstalación de un split: tubos frigoríficos y desagüe hasta fachada.',
    ],
    donde: 'En un cuarto del sótano sin ventanas, junto al cuadro de red.',
    coste: [500, 1200],
    futuro: 'Los equipos de IA gastan y calientan cada vez más: mejor línea gruesa y salida de calor de sobra. Ese calor se podría aprovechar para el agua caliente.',
    recomendado: true,
  },
  banoAccesible: {
    titulo: 'El baño accesible, algún día',
    que: [
      'El forjado rebajado bajo la ducha, para un plato a ras de suelo.',
      'Refuerzos en los tabiques para barras de apoyo.',
      'Un hueco de puerta de 90 cm (la puerta se cambia luego).',
    ],
    donde: 'En el baño de planta baja.',
    coste: [200, 600],
    futuro: 'Con la ducha a ras y los refuerzos, adaptarlo es cambiar piezas, no hacer obra.',
    recomendado: true,
  },
};

const nombreDe = id => CALIDADES.find(c => c.id === id)?.nombre || id;

/** Lo apuntado de una calidad: { nota, preparar, actualizado } (vacío si nada). */
export const apunteDe = (s, id) => s.apuntes?.[id] || {};

/** Si se puede dejar preparada: tiene preinstalación y no está en «Sí». */
export const sePuedePreparar = (s, id) => !!PREPARAR[id] && s.calidades[id] !== 'si';

/** Lo que dejas preparado ahora mismo, con su coste. */
export function preparadas(s) {
  return Object.keys(PREPARAR)
    .filter(id => sePuedePreparar(s, id) && apunteDe(s, id).preparar)
    .map(id => ({ id, nombre: nombreDe(id), ...PREPARAR[id] }));
}

/** Lo que cuestan las preinstalaciones en cada escenario: [Recomendada, Contenida, Alta]. */
export function costePreparado(s) {
  const lista = preparadas(s);
  const suma = f => lista.reduce((t, p) => t + f(p.coste), 0);
  return [suma(([a, b]) => Math.round((a + b) / 2)), suma(([a]) => a), suma(([, b]) => b)];
}

const limpiar = (s, id) => {
  const a = s.apuntes?.[id];
  if (a && !a.nota && !a.preparar) delete s.apuntes[id];
  if (s.apuntes && !Object.keys(s.apuntes).length) delete s.apuntes;
};

/** Escribe la nota de una calidad (vacía, la quita). */
export function ponerNota(s, id, texto, ahora = new Date().toISOString()) {
  const nota = String(texto ?? '').replace(/\s+$/, '');
  s.apuntes ??= {};
  const a = { ...s.apuntes[id] };
  if (nota.trim()) a.nota = nota; else delete a.nota;
  a.actualizado = ahora;
  s.apuntes[id] = a;
  limpiar(s, id);
  return s;
}

/** Añade lo dictado al final de la nota, como una frase más. */
export function anadirDictado(s, id, texto, ahora) {
  const dicho = String(texto ?? '').trim();
  if (!dicho) return s;
  const frase = dicho.charAt(0).toUpperCase() + dicho.slice(1) + (/[.!?…]$/.test(dicho) ? '' : '.');
  const antes = apunteDe(s, id).nota?.trim();
  // Lo de antes se cierra con un punto: lo dictado es otra frase, no la misma.
  const cerrado = antes && !/[.!?…:]$/.test(antes) ? `${antes}.` : antes;
  return ponerNota(s, id, cerrado ? `${cerrado} ${frase}` : frase, ahora);
}

/** Marca o desmarca «Dejar preparado». */
export function alternarPreparar(s, id, si, ahora = new Date().toISOString()) {
  if (!PREPARAR[id]) return s;
  s.apuntes ??= {};
  const a = { ...s.apuntes[id] };
  if (si) a.preparar = true; else delete a.preparar;
  a.actualizado = ahora;
  s.apuntes[id] = a;
  limpiar(s, id);
  return s;
}

/** Las notas que hay, en el orden de las calidades. */
export const notasDe = s => CALIDADES.filter(c => apunteDe(s, c.id).nota?.trim())
  .map(c => ({ id: c.id, nombre: c.nombre, nota: apunteDe(s, c.id).nota.trim() }));
