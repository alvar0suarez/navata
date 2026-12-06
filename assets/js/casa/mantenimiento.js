// mantenimiento.js — lo que pedirá la casa cuando esté hecha: qué tareas tiene cada
// cosa, cuántas horas tuyas y cuántos euros al año, qué hay que reponer y cuándo, y qué
// se puede automatizar y lo que vale. La idea del dueño: «que no tengamos que estar
// operando la casa, que vaya sola». Por eso cada calidad dice también cuánto
// mantenimiento añade, y hay una lista de lo que conviene decidir ya, en obra.
//
// Las cifras son orientativas (precios de 2026 en la zona, sin IVA cuando es obra):
// sirven para comparar y decidir, no para presupuestar.

import { presupuesto, fmtN } from './calculo.js';

const si = (s, id) => s.calidades[id] === 'si';
const vidrio = s => s.supuestos.vidrio || 0;
const fmt = (v, d = 0) => fmtN(v, d);
const medio = ([a, b]) => (a + b) / 2;

// Lo que cobra un profesional por limpiar los vidrios por fuera, también los altos:
// unos 60 € de salida y algo más de 1 €/m² (60-200 € una casa grande en la zona).
const limpiezaFuera = s => Math.round(60 + vidrio(s) * 1.2);

/*
 * Cada elemento:
 *  si(s)        si lo tiene la casa con lo que has marcado.
 *  dato(s, r)   de qué tamaño, para que las cuentas se entiendan.
 *  tareas(s, r) [{ que, veces (al año), min (tuyos por vez), pro (€ por vez de un
 *               profesional), mat (€ por vez en material), meses (cuándo, 1-12), uso
 *               (manejar la casa, no mantenerla) }]
 *  auto(s, r)   [{ id, como, inversion [min, max] €, minutos (que te quita al año),
 *               euros (que te quita al año), vida (años), obra (solo se decide ahora) }]
 *  reponer(s)   [{ que, anos, coste [min, max] }]
 *  decidir      lo que conviene decidir ya, en obra, para que luego no dé trabajo.
 */
export const ELEMENTOS = [
  {
    id: 'vidrios', nombre: 'Ventanales y ventanas', si: () => true,
    dato: s => `${fmt(vidrio(s))} m² de vidrio${si(s, 'minimalistas') ? ', correderas minimalistas' : ''}`,
    tareas: s => [
      { que: 'Limpiar los vidrios por dentro', veces: 6, min: Math.round(vidrio(s) * 1.2) },
      { que: 'Limpiar los vidrios por fuera, también los altos de la doble altura (pértiga con agua pura o un profesional)',
        veces: 3, pro: limpiezaFuera(s), meses: [4, 7, 10] },
      si(s, 'minimalistas')
        ? { que: 'Aspirar los carriles empotrados en el suelo y comprobar que desaguan', veces: 12, min: 20 }
        : { que: 'Limpiar los marcos y los orificios de desagüe de las ventanas', veces: 2, min: 30, meses: [4, 10] },
      { que: 'Limpiar las juntas y engrasar los herrajes', veces: 1, min: 60, meses: [4] },
      ...(si(s, 'minimalistas') ? [{ que: 'Revisar rodamientos y cierres de las correderas grandes', veces: 0.5, pro: 150 }] : []),
    ],
    auto: s => [
      { id: 'autolimpiable', obra: true, vida: 25,
        como: 'Vidrio autolimpiable en la cara exterior: una capa que deshace la suciedad con el sol y que la lluvia arrastra. Es compatible con el bajo emisivo de las caras de dentro.',
        inversion: [vidrio(s) * 15, vidrio(s) * 40], euros: 2 * limpiezaFuera(s),
        nota: 'Precio orientativo: pídelo en la oferta de las ventanas. Solo trabaja donde llueve (bajo los aleros sigue habiendo que limpiar) y tiñe un poco de azul.' },
      { id: 'robot', vida: 6,
        como: 'Robot limpiacristales para la cara de dentro (y la de fuera de lo que está a pie de jardín)',
        inversion: [250, 450], minutos: Math.round(6 * vidrio(s) * 1.2 * 0.6),
        nota: 'Lo pones y lo quitas tú: te quita algo más de la mitad del tiempo, no todo.' },
    ],
    decidir: s => [
      'Pedir el vidrio autolimpiable con las ventanas: después no se puede añadir.',
      'Prever cómo se llega por fuera a los vidrios altos de la doble altura (anclajes, una repisa o pértiga desde el suelo): si no, cada limpieza pide andamio o plataforma.',
      ...(si(s, 'minimalistas') ? ['Con correderas minimalistas, carril con desagüe directo al exterior y rejilla registrable.'] : []),
    ],
    nota: 'Con tanto vidrio, es lo que más tiempo pide de la casa.',
    enlaces: [{ texto: 'Vidrio autolimpiable Pilkington Activ', url: 'https://www.pilkington.com/es-es/españa/architectural-and-technical-glass/product-categories/self-cleaning/pilkington-insulight-activ' }],
  },
  {
    id: 'proteccion', nombre: 'Screens o lamas exteriores', si: s => si(s, 'proteccion'),
    dato: s => `${fmt(s.supuestos.proteccion)} m² protegidos`,
    tareas: () => [
      { que: 'Subirlas y bajarlas según el sol (a mano o desde el móvil)', veces: 300, min: 1, uso: true },
      { que: 'Limpiar lonas o lamas y sus guías', veces: 1, min: 120, meses: [4] },
      { que: 'Revisar motores, finales de carrera y anclajes', veces: 0.5, pro: 120 },
    ],
    auto: s => [{ id: 'meteo', vida: 12, inversion: si(s, 'domotica') ? [250, 500] : [400, 900], minutos: 300,
      como: 'Estación de sol, viento y lluvia con la domótica: bajan solas con sol y se recogen con viento, también si no estás',
      nota: 'Además las protege: un screen bajado con viento fuerte se rompe.' }],
    reponer: () => [{ que: 'Motores', anos: 15, coste: [1200, 2500] }],
    decidir: () => ['Cajón empotrado y guías integradas, para limpiarlas sin desmontar nada.'],
  },
  {
    id: 'aerotermia', nombre: 'Aerotermia, suelo radiante y agua caliente', si: s => si(s, 'aerotermia'),
    tareas: () => [
      { que: 'Revisión del técnico: presiones, refrigerante, filtros y depósito', veces: 1, pro: 200, meses: [10] },
      { que: 'Quitar hojas y polvo de la unidad exterior y mirar la presión del circuito', veces: 2, min: 15, meses: [4, 10] },
      { que: 'Limpieza a fondo de los circuitos del suelo radiante', veces: 0.2, pro: 300 },
    ],
    auto: () => [{ id: 'monitor', vida: 15, inversion: [0, 200], minutos: 20,
      como: 'Avisos del fabricante y de la domótica: presión baja, un fallo o un consumo raro te llegan al móvil antes de quedarte sin calefacción' }],
    reponer: () => [{ que: 'Bomba de calor', anos: 18, coste: [6000, 10000] }],
    nota: 'El depósito hace solo su programa contra la legionela. La revisión anual ronda los 120-250 €.',
    enlaces: [{ texto: 'Cuánto cuesta mantener aerotermia y suelo radiante (AutoSolar)', url: 'https://autosolar.es/eficiencia-energetica/cuanto-cuesta-mantener-un-sistema-de-suelo-radiante-con-aerotermia' }],
  },
  {
    id: 'fancoils', nombre: 'Fancoils', si: s => si(s, 'fancoils'),
    tareas: () => [
      { que: 'Lavar los filtros en la temporada de frío', veces: 3, min: 20, meses: [6, 7, 8] },
      { que: 'Comprobar que desaguan los condensados', veces: 1, min: 15, meses: [5] },
    ],
  },
  {
    id: 'vmc', nombre: 'Ventilación con recuperador', si: s => si(s, 'vmc'),
    tareas: () => [
      { que: 'Cambiar los filtros (el de entrada se ensucia antes con el polen)', veces: 3, min: 15, mat: 40, meses: [3, 7, 11] },
      { que: 'Limpiar el intercambiador y las bocas', veces: 1, min: 45, meses: [9] },
      { que: 'Limpieza de los conductos', veces: 0.125, pro: 350 },
    ],
    auto: () => [{ id: 'filtros', vida: 15, inversion: [0, 150], minutos: 30,
      como: 'Aviso de filtro sucio en la domótica y filtros por suscripción: te llegan a casa cuando toca' }],
    decidir: () => ['La máquina en un sitio a mano, no dentro de un falso techo: cambiar los filtros tiene que ser cosa de cinco minutos.'],
  },
  {
    id: 'solar', nombre: 'Teja solar e inversor', si: s => si(s, 'tejaSolar'),
    tareas: () => [
      { que: 'Mirar la producción del mes frente a la esperada', veces: 12, min: 3 },
      { que: 'Revisión de la cubierta, las conexiones y el inversor', veces: 1, pro: 120, meses: [5] },
      { que: 'Limpiar la teja solar si se queda polvo o polen pegado', veces: 0.5, pro: 150, meses: [6] },
    ],
    auto: () => [{ id: 'alertas', vida: 15, inversion: [0, 100], minutos: 36,
      como: 'Alertas de producción baja comparando con lo esperado (la app del inversor o Home Assistant)' }],
    reponer: () => [{ que: 'Inversor', anos: 12, coste: [2500, 4000] }],
    nota: 'Con la pendiente del tejado y la lluvia de la sierra, casi siempre se limpia sola.',
  },
  {
    id: 'bateria', nombre: 'Batería', si: s => si(s, 'tejaSolar') && si(s, 'bateria'),
    dato: s => `${fmt(s.energia.bateria.kwh, 1)} kWh`,
    tareas: () => [],
    reponer: s => [{ que: 'Batería', anos: 15, coste: [Math.round(s.energia.bateria.kwh * 250), Math.round(s.energia.bateria.kwh * 400)] }],
    nota: 'No pide nada: la gestiona el inversor y se actualiza sola. Lo que cuesta es reponerla cuando pierda capacidad; para entonces, el sodio la habrá abaratado.',
  },
  {
    id: 'cargadores', nombre: 'Cargadores del coche', si: s => si(s, 'cargadores') && s.energia.coches.some(c => c.activo),
    tareas: () => [{ que: 'Probar el diferencial y mirar la manguera', veces: 1, min: 10, meses: [9] }],
  },
  {
    id: 'domotica', nombre: 'Domótica y red', si: s => si(s, 'domotica'),
    tareas: () => [
      { que: 'Actualizar y guardar una copia de la configuración', veces: 4, min: 30, meses: [1, 4, 7, 10] },
      { que: 'Cambiar las pilas de los sensores inalámbricos', veces: 0.5, min: 30, mat: 20 },
    ],
    auto: () => [{ id: 'copias', vida: 10, inversion: [0, 0], minutos: 90,
      como: 'Copias automáticas y actualizaciones programadas: Home Assistant las hace solo' }],
    decidir: () => ['Sensores cableados siempre que se pueda: sin pilas que cambiar.'],
  },
  {
    id: 'cubierta', nombre: 'Cubierta, canalones y bajantes', si: () => true,
    tareas: () => [
      { que: 'Limpiar canalones y bajantes cuando han caído las hojas', veces: 1, pro: 150, meses: [11] },
      { que: 'Revisar la cubierta tras los temporales: tejas movidas y sellados', veces: 0.5, pro: 150, meses: [3] },
    ],
    auto: () => [{ id: 'antihojas', obra: true, vida: 20, inversion: [300, 800], euros: 75,
      como: 'Rejillas o cepillos antihojas en los canalones y cestas en las bajantes: la limpieza pasa a cada dos años' }],
    decidir: () => ['Canalones con rejilla antihojas y bajantes con registro: en obra cuesta poco.'],
  },
  {
    id: 'fachada', nombre: 'Fachada', si: () => true,
    tareas: () => [{ que: 'Lavar y repasar el revoco (en la cara norte salen algas)', veces: 0.2, pro: 600 }],
    reponer: () => [{ que: 'Pintar o reparar la fachada', anos: 15, coste: [4000, 8000] }],
    decidir: () => ['Revoco mineral con aditivo antialgas y aleros que lo protejan de la lluvia: cuanto menos se moja, menos se mancha.'],
  },
  {
    id: 'jardin', nombre: 'Jardín y riego', si: () => true,
    dato: (s, r) => `${fmt(r.linea.jardin.cantidad)} m²`,
    tareas: (s, r) => [
      { que: 'Cortar la hierba, de marzo a octubre', veces: 16, min: Math.round(20 + r.linea.jardin.cantidad * 0.1), meses: [3, 4, 5, 6, 7, 8, 9, 10] },
      { que: 'Recoger las hojas de los árboles de alrededor', veces: 3, min: 45, meses: [10, 11, 12] },
      { que: 'Revisar goteros y programador; vaciar el riego antes de las heladas', veces: 2, min: 60, meses: [3, 11] },
      { que: 'Podar setos y árboles', veces: 1, pro: 250, meses: [2] },
    ],
    auto: (s, r) => [
      { id: 'cortacesped', vida: 8, inversion: [600, 1500], minutos: 16 * Math.round(20 + r.linea.jardin.cantidad * 0.1),
        como: 'Robot cortacésped: corta solo, de noche si quieres, y vuelve a su base' },
      { id: 'riego', vida: 10, inversion: [100, 300], minutos: 30,
        como: 'Riego con sensor de lluvia y humedad, gobernado por la domótica' },
    ],
    decidir: () => ['Menos césped: pradera de bajo mantenimiento, gravas y plantas de la sierra (xerojardinería). Es lo que más trabajo y agua quita, y se decide al diseñar el jardín.'],
    nota: 'La Navata hiela: el riego se vacía o se protege antes del invierno.',
  },
  {
    id: 'puertas', nombre: 'Puertas motorizadas (parcela y garaje)', si: () => true,
    tareas: () => [{ que: 'Revisión y engrase de motores, guías y fotocélulas', veces: 1, pro: 120, meses: [9] }],
  },
  {
    id: 'rampa', nombre: 'Rampa del garaje', si: s => !si(s, 'montacoches'),
    tareas: () => [
      { que: 'Limpiar la rejilla y el sumidero del pie de la rampa (hojas y arena)', veces: 4, min: 15, meses: [1, 4, 10, 11] },
      { que: 'Probar la bomba de achique, si la hay', veces: 1, min: 10, meses: [10] },
    ],
    decidir: () => ['Una rejilla corrida al pie de la rampa, ancha y registrable, y la bomba de achique con aviso al móvil.'],
  },
  {
    id: 'montacoches', nombre: 'Montacoches', si: s => si(s, 'montacoches'),
    tareas: () => [{ que: 'Contrato de mantenimiento con una empresa autorizada, con sus revisiones', veces: 1, pro: 1500 }],
    reponer: () => [{ que: 'Grupo hidráulico, cuadro y puertas', anos: 20, coste: [6000, 12000] }],
    nota: 'Es un aparato elevador: lo habitual es un contrato con empresa autorizada (en los ascensores de vivienda es obligatorio desde 2013). Pregunta al fabricante qué exige el tuyo. La rampa casi no pide nada.',
    enlaces: [{ texto: 'Precio de instalar y mantener un montacoches (habitissimo)', url: 'https://www.habitissimo.es/presupuestos/instalar-montacoches' }],
  },
  {
    id: 'agua', nombre: 'Agua, desagües y fugas', si: () => true,
    tareas: () => [
      { que: 'Limpiar aireadores y alcachofas, y revisar los sifones', veces: 2, min: 30, meses: [3, 9] },
      { que: 'Revisar las arquetas y el pozo de bombeo del sótano, si lo hay', veces: 1, min: 20, meses: [10] },
    ],
    auto: () => [{ id: 'antifugas', vida: 12, inversion: [250, 600], minutos: 0,
      como: 'Sensores de agua (instalaciones, cocina y baños) y válvula de corte automática en la entrada: si hay una fuga, cierra el agua en segundos y te avisa',
      nota: 'No quita horas: evita la peor avería de una casa, una fuga sin nadie dentro.' }],
    decidir: () => ['Llave general accesible y motorizable en el cuarto de instalaciones, y un desagüe en el suelo de ese cuarto.'],
  },
  {
    id: 'huerto', nombre: 'Huerto hidropónico', si: s => si(s, 'huerto'),
    tareas: () => [
      { que: 'Medir pH y conductividad y reponer nutrientes', veces: 52, min: 15 },
      { que: 'Limpiar canales, depósitos y bombas', veces: 4, min: 90, meses: [1, 4, 7, 10] },
    ],
    auto: () => [{ id: 'dosificadoras', vida: 6, inversion: [300, 900], minutos: 52 * 12,
      como: 'Sondas de pH y conductividad con bombas dosificadoras: ajustan solas el agua y te avisan' }],
    reponer: () => [{ que: 'Sondas y bombas', anos: 4, coste: [150, 400] }],
  },
  {
    id: 'cuartoIA', nombre: 'Cuarto de servidores', si: s => si(s, 'cuartoIA'),
    tareas: () => [{ que: 'Limpiar el filtro del split y el polvo de los equipos', veces: 2, min: 30, meses: [5, 11] }],
    reponer: () => [{ que: 'Baterías del SAI', anos: 4, coste: [150, 400] }],
  },
  {
    id: 'detectores', nombre: 'Detectores de humo y CO', si: () => true,
    tareas: () => [{ que: 'Probar los detectores', veces: 1, min: 20, meses: [10] }],
    decidir: () => ['Detectores interconectados, cableados o con pila de diez años, que se prueban solos.'],
  },
  {
    id: 'radon', nombre: 'Radón', si: s => si(s, 'radon'),
    tareas: () => [{ que: 'Revisar el extractor de la despresurización y medir el radón del sótano', veces: 1, min: 15, meses: [1] }],
    auto: () => [{ id: 'medidor', vida: 10, inversion: [150, 300], minutos: 10,
      como: 'Medidor continuo de radón y CO₂ en el sótano, con aviso al móvil' }],
  },
  {
    id: 'chimenea', nombre: 'Chimenea', si: s => si(s, 'chimenea'),
    tareas: () => [
      { que: 'Deshollinar el conducto', veces: 1, pro: 100, meses: [9] },
      { que: 'Encender, cargar leña y sacar la ceniza', veces: 40, min: 15, uso: true, meses: [11, 12, 1, 2, 3] },
    ],
  },
  {
    id: 'descalcificador', nombre: 'Descalcificador', si: s => si(s, 'descalcificador'),
    tareas: () => [
      { que: 'Reponer la sal', veces: 6, min: 10, mat: 10 },
      { que: 'Revisión del equipo', veces: 1, pro: 80, meses: [3] },
    ],
  },
];

/** Con qué frecuencia, dicho como se dice. */
export function frecuencia(veces) {
  if (veces >= 250) return 'casi a diario';
  if (veces >= 52) return 'cada semana';
  if (veces >= 24) return 'cada 15 días';
  if (veces > 12) return `${fmt(veces)} veces al año`;
  const meses = { 12: 'cada mes', 6: 'cada 2 meses', 4: 'cada 3 meses', 3: 'cada 4 meses', 2: 'cada 6 meses', 1: 'una vez al año' };
  if (meses[veces]) return meses[veces];
  if (veces >= 1) return `${fmt(veces)} veces al año`;
  return `cada ${fmt(Math.round(1 / veces))} años`;
}

const suma = (lista, f) => lista.reduce((t, x) => t + f(x), 0);

/** Un elemento con sus cuentas: horas tuyas y euros al año, reposición y lo automatizable. */
function cuentas(el, s, r) {
  const tareas = el.tareas(s, r).map(t => ({
    ...t, horas: (t.min || 0) * t.veces / 60, euros: ((t.pro || 0) + (t.mat || 0)) * t.veces,
    quien: t.min ? 'tú' : 'un profesional',
  }));
  const horas = suma(tareas, t => t.horas);
  const euros = suma(tareas, t => t.euros);
  const auto = (el.auto?.(s, r) || []).map(a => {
    const inversion = a.inversion.map(Math.round);
    const quitaHoras = Math.min(horas, (a.minutos || 0) / 60);
    const quitaEuros = Math.min(euros, a.euros || 0);
    return {
      ...a, inversion, horas: quitaHoras, euros: quitaEuros,
      // Lo que te cuesta cada hora que deja de ser tuya, en toda su vida.
      porHora: quitaHoras > 0 && medio(inversion) > 0 ? medio(inversion) / (quitaHoras * a.vida) : null,
      // En cuántos años se paga con lo que deja de cobrar un profesional.
      pagaEn: quitaEuros > 0 && medio(inversion) > 0 ? medio(inversion) / quitaEuros : null,
    };
  });
  const reponer = (el.reponer?.(s, r) || []).map(x => ({ ...x, porAno: medio(x.coste) / x.anos }));
  return {
    id: el.id, nombre: el.nombre, nota: el.nota || null, enlaces: el.enlaces || [],
    dato: el.dato ? el.dato(s, r) : null,
    tareas, auto, reponer, horas, euros,
    reposicion: suma(reponer, x => x.porAno),
    horasAuto: Math.max(0, horas - suma(auto, a => a.horas)),
    eurosAuto: Math.max(0, euros - suma(auto, a => a.euros)),
    inversionAuto: [suma(auto, a => a.inversion[0]), suma(auto, a => a.inversion[1])],
    decidir: el.decidir ? el.decidir(s, r) : [],
  };
}

/** El mantenimiento de la casa tal como la has marcado. */
export function planMantenimiento(s, r = presupuesto(s)) {
  const elementos = ELEMENTOS.filter(el => el.si(s, r)).map(el => cuentas(el, s, r));
  const tot = k => suma(elementos, e => e[k]);
  return {
    elementos,
    horas: tot('horas'), euros: tot('euros'), reposicion: tot('reposicion'),
    horasAuto: tot('horasAuto'), eurosAuto: tot('eurosAuto'),
    inversionAuto: [suma(elementos, e => e.inversionAuto[0]), suma(elementos, e => e.inversionAuto[1])],
    decidir: elementos.flatMap(e => e.decidir.map(texto => ({ de: e.nombre, texto }))),
  };
}

/**
 * Cuánto mantenimiento añade una calidad: el de la casa con «Sí» menos el de la casa
 * sin ella. Es lo que se enseña en su tarjeta, para decidir sabiéndolo.
 */
export function mantenimientoDe(s, id) {
  const con = { ...s, calidades: { ...s.calidades, [id]: 'si' } };
  const sin = { ...s, calidades: { ...s.calidades, [id]: 'no' } };
  const a = planMantenimiento(con), b = planMantenimiento(sin);
  const horas = a.horas - b.horas;
  // Automatizable de verdad: buena parte de las horas que añade se pueden quitar.
  const quitables = (a.horas - a.horasAuto) - (b.horas - b.horasAuto);
  return {
    horas, euros: a.euros - b.euros, reposicion: a.reposicion - b.reposicion,
    automatizable: horas >= 1 && quitables >= 0.5 && quitables >= horas * 0.4,
  };
}

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/**
 * El año, mes a mes. Lo de temporada va en sus meses; lo frecuente, aparte («cada
 * semana», «cada mes»); lo de cada pocos años, al final; y lo que toca unas pocas
 * veces al año sin temporada, repartido desde enero.
 */
export function calendarioMantenimiento(plan) {
  const meses = MESES.map(() => []);
  const cadaSemana = [], cadaMes = [], cadaPocosAnos = [];
  for (const el of plan.elementos) {
    for (const t of el.tareas) {
      const item = { de: el.nombre, que: t.que, quien: t.quien, uso: !!t.uso };
      if (t.meses?.length) for (const m of t.meses) meses[m - 1].push(item);
      else if (t.veces > 12) cadaSemana.push(item);
      else if (t.veces === 12) cadaMes.push(item);
      else if (t.veces < 1) cadaPocosAnos.push({ ...item, cada: frecuencia(t.veces) });
      else {
        const paso = 12 / t.veces;
        for (let k = 0; k < t.veces; k++) meses[Math.round(k * paso) % 12].push(item);
      }
    }
  }
  return { meses, cadaSemana, cadaMes, cadaPocosAnos };
}
