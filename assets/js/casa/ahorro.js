// ahorro.js — cuánto te ahorras haciendo tú cada paso, con los impuestos.
//
// Por cada paso: lo que cobraría otro por hacerlo (con su IVA: los servicios
// llevan el 21 %; la intermediación de una hipoteca no lleva), tus horas, cómo se
// hace (las tareas) y, aparte, las bonificaciones de impuestos que tienes que
// pedir tú. Tres reglas para que el número no mienta:
//  1. Si el paso lo tiene que hacer un profesional, lo que cobra él no se ahorra
//     aunque los trámites los hagas tú: el ahorro es solo la gestión.
//  2. Lo que es una cuenta nuestra y no una tarifa se marca como estimado.
//  3. Un paso que decides delegar no suma; uno hecho suma en «ya ahorrado».
// La decisión grande, llave en mano o por gremios, no se suma: es otra forma de
// hacer la obra, con otro riesgo (gremiosDe).
//
// Lo que se sabe de cada paso (conclusiones, documentos, lo siguiente) no está
// aquí: es del dueño y vive en su repositorio privado (s.expediente, expedienteDe).

import { PASOS } from './modelo.js';
import { QUIEN } from './explicaciones.js';
import { fmtEur } from './calculo.js';

const r0 = Math.round;
const pc = v => `${Math.round(v * 100)} %`;

// Lo que cuesta pedirle a otro cada cosa: cifras de mercado de la zona de Madrid.
export const TARIFAS = {
  integrador: 50,          // €/h de un integrador de domótica
  gestorTender: 0.01,      // de la ejecución material, por preparar y comparar ofertas
  gestorObra: [0.10, 0.15], // un gestor de obra que la lleva entera
  margenSubcontrata: 0.15, // lo que suma una constructora a lo que encarga fuera
  icioSolar: 0.95,         // Galapagar: bonificación del ICIO de la parte solar
  ibiSolar: 0.5,           // Galapagar: bonificación del IBI, cinco años
  ibiAnos: 5,
  ibiCobertura: 0.4,       // el sol tiene que cubrir al menos esto de la energía
  ibiAnual: 1000,          // recibo supuesto de la casa terminada, hasta que lo valore el Catastro
};

export const PUEDES = {
  tu: 'Lo puedes hacer tú',
  medias: 'Lo llevas tú; lo hace un profesional',
  empresa: 'Lo hace un profesional',
};

const t = (id, texto) => ({ id, texto });

/**
 * Cada paso: `otro(c)` es lo que cobraría otro (base sin IVA; `iva` si no es el de
 * los servicios), o null si no hay nada que ahorrar, y entonces `nada` dice por qué.
 */
export const AHORRO = {
  cedula: {
    horas: 2,
    otro: () => ({ base: 225, estimado: true,
      texto: 'Pedirla es gratis. Un técnico o una gestoría cobra 150-300 € + IVA por pedirla e interpretarla; el arquitecto la hace dentro de su encargo.' }),
    tareas: [
      t('pedir', 'Pide la información urbanística por escrito, con la referencia catastral.'),
      t('preguntar', 'Pregunta lo que decide la casa: edificabilidad, ocupación, altura, retranqueos, cubierta, materiales y si el sótano cuenta.'),
      t('apuntar', 'Pasa la respuesta a Resumen › Superficies y normativa.'),
    ],
  },
  topografia: {
    horas: 6,
    nada: 'El plano del topógrafo (600-1.000 €) hace falta igual para el proyecto: eso no te lo ahorras. Tu levantamiento sirve para pensar la casa y empezar el anteproyecto.',
    profesional: 'El proyecto necesita el plano de un topógrafo.',
    tareas: [
      t('propio', 'Haz tu levantamiento con la app: cotas, árboles y fotos.'),
      t('que', 'Pregunta al arquitecto qué necesita del topógrafo (curvas cada 0,5 m, árboles, acometidas, DWG).'),
      t('pedir', 'Pide dos o tres presupuestos a topógrafos y contrata tú el que elijas.'),
      t('pasar', 'Manda el plano al arquitecto y guárdalo con tus documentos.'),
    ],
  },
  geotecnico: {
    horas: 3,
    otro: () => ({ base: r0(2250 * TARIFAS.margenSubcontrata), estimado: true,
      texto: 'El estudio (1.500-3.000 €) no te lo ahorras: lo exige el Código Técnico. Contratándolo tú no pagas el margen que le suma la constructora si lo encarga ella (un 10-20 %), y el informe es tuyo.' }),
    profesional: 'Lo exige el Código Técnico (DB SE-C) y lo hace un laboratorio o un técnico competente.',
    enlaces: [{ texto: 'Código Técnico: cimientos y estudio geotécnico (DB SE-C)', url: 'https://www.codigotecnico.org/pdf/Documentos/SE/DBSE-C.pdf' }],
    tareas: [
      t('que', 'Pregunta al arquitecto qué tiene que llevar: puntos, profundidad y ensayos (con sótano, por debajo del fondo del vaciado).'),
      t('pedir', 'Pide tres presupuestos a laboratorios acreditados con esa misma descripción.'),
      t('contratar', 'Contrátalo tú y deja paso a la máquina hasta cada punto.'),
      t('leer', 'Apunta aquí si hay roca o agua y qué cimentación recomienda, y pásaselo al arquitecto.'),
    ],
  },
  acometidas: {
    horas: 4,
    otro: () => ({ base: 450, estimado: true,
      texto: 'Pedir las condiciones de suministro es gratis; un instalador o una ingeniería cobra unos 300-600 € + IVA por gestionarlo. Las obras de enganche se pagan igual.' }),
    tareas: [
      t('agua', 'Pide al Canal de Isabel II las condiciones de agua y saneamiento (por internet, gratis).'),
      t('luz', 'Pide a la distribuidora eléctrica el punto de conexión, trifásico, con la potencia de Energía.'),
      t('fibra', 'Pregunta a las operadoras si llega fibra a la calle.'),
      t('pasar', 'Pasa las condiciones al arquitecto para el proyecto.'),
    ],
  },
  arboles: {
    horas: 3,
    otro: () => ({ base: 225, estimado: true,
      texto: 'Pidiendo tú la licencia de tala o trasplante te ahorras la gestión: 150-300 € + IVA. La tala y la reposición se pagan igual.' }),
    tareas: [
      t('marcar', 'Marca en la topografía los árboles de tu parcela y los que chocan con la casa.'),
      t('preguntar', 'Pregunta en el Ayuntamiento si hace falta licencia para talar o trasplantar y qué reposición piden.'),
      t('pedir', 'Pide tú la licencia, con fotos y un plano de dónde están.'),
      t('contratar', 'Contrata la tala o el trasplante solo de lo que estorbe.'),
    ],
  },
  programa: {
    horas: 20,
    otro: () => ({ base: 1667, estimado: true,
      texto: 'Un anteproyecto suele traer tres distribuciones por unos 5.000 €: cada ronda de cambios de más sale a unos 1.500-2.000 € + IVA. Llegando con el programa cerrado, te ahorras al menos una.' }),
    tareas: [
      t('plano', 'Cierra en el plano las estancias, sus superficies y la orientación.'),
      t('deseos', 'Apunta en «Cómo se vive la casa» lo que quieres que pase (ver la entrada desde la cocina…).'),
      t('calidades', 'Repasa las calidades y la energía.'),
      t('mandar', 'Mándaselo al arquitecto en un solo documento antes del anteproyecto.'),
    ],
  },
  sistema: {
    horas: 10,
    nada: 'Comparar sistemas no lo cobra nadie aparte: lo decides tú con el arquitecto.',
    tareas: [
      t('pedir', 'Pide a dos o tres industrializadoras (hormigón, CLT, entramado) su sistema y su precio por m².'),
      t('visitar', 'Visita una casa terminada de cada sistema: ruido, temperatura y acabados.'),
      t('incluye', 'Pregunta qué entra en su «llave en mano»: cimentación, sótano, instalaciones y acabados.'),
      t('decidir', 'Decídelo con el arquitecto antes del proyecto básico.'),
    ],
  },
  ofertas: {
    horas: 15,
    otro: c => ({ base: r0(c.pem * TARIFAS.gestorTender), estimado: true,
      texto: `Un gestor de obra cobra un 10-15 % de la obra por llevarla entera. Solo por preparar y comparar las ofertas, contamos un 1 % de la ejecución material (${fmtEur(c.pem)}) + IVA.` }),
    tareas: [
      t('documento', 'Prepara un documento con las mismas partidas para todos (sale del Presupuesto de la app).'),
      t('mandar', 'Mándalo a tres constructoras o industrializadoras.'),
      t('responder', 'Pide que contesten partida a partida y que digan qué dejan fuera.'),
      t('comparar', 'Compáralas en Resumen › Frente a lo que te han ofrecido.'),
    ],
  },
  arquitecto: {
    horas: 8,
    nada: 'Elegir y negociar es tuyo: no hay a quién pagar por ello. Lo que se juega aquí son los honorarios: compáralos sobre la misma ejecución material.',
    tareas: [
      t('incluye', 'Pregunta qué incluyen los honorarios: rondas de cambios, renders, licencia, arquitecto técnico y dirección de obra.'),
      t('comparar', 'Compáralos sobre la misma ejecución material.'),
      t('pagos', 'Negocia el calendario de pagos por fases.'),
      t('contrato', 'Firma un contrato con lo que entrega en cada fase.'),
    ],
  },
  anteproyecto: {
    horas: 10,
    nada: 'Lo hace el arquitecto, dentro de sus honorarios; lo tuyo es revisarlo con la app.',
    profesional: 'Lo hace el arquitecto.',
    tareas: [
      t('llevar', 'Lleva el programa, la parcela y lo que no quieres.'),
      t('revisar', 'Revisa cada versión en la app: superficies, normativa, sol y vistas.'),
      t('tejado', 'Comprueba que el faldón de la teja solar tiene la orientación y la inclinación de Energía.'),
    ],
  },
  energia: {
    horas: 6,
    otro: () => ({ base: 600, estimado: true,
      texto: 'Un estudio energético de una ingeniería (consumo, tejado, batería y potencia) ronda 400-800 € + IVA, y con Energía lo llevas hecho. El proyecto y la legalización del instalador se pagan igual.' }),
    tareas: [
      t('gasto', 'Apunta en Energía lo que vas a gastar: coches, huerto y servidores.'),
      t('tamano', 'Decide el tamaño del tejado solar y de la batería con los números de la app.'),
      t('instalador', 'Dale al instalador el cuadro con reservas y los tubos libres del tejado al cuarto de instalaciones.'),
      t('presupuestos', 'Pide dos presupuestos de la instalación con esos datos.'),
    ],
  },
  hipoteca: {
    horas: 12,
    otro: () => ({ base: 4000, iva: 0,
      texto: 'Un bróker cobra 3.000-5.000 € fijos o un 1-1,5 % del préstamo, sin IVA: la intermediación financiera está exenta. Algunos cobran del banco y no de ti; pide por escrito cuánto y cuándo.' }),
    tareas: [
      t('bancos', 'Pide a tres bancos su hipoteca de autopromotor: cuánto prestan, a qué tipo y cómo pagan.'),
      t('calendario', 'Cuadra cuándo paga el banco (por certificaciones) con cuándo cobra el fabricante.'),
      t('papeles', 'Ten a mano lo que piden: nota del Registro, licencia, proyecto de ejecución y presupuesto del constructor.'),
      t('comparar', 'Compara la TAE con y sin vinculaciones antes de firmar.'),
    ],
  },
  basico: {
    horas: 3,
    nada: 'El proyecto y su tramitación van en los honorarios del arquitecto; el ICIO y las tasas se pagan igual.',
    profesional: 'Lo firma un arquitecto (Ley de Ordenación de la Edificación).',
    bonificacion: c => {
      const solar = c.imp('tejaSolar') + c.imp('inversor');
      if (!solar) return { importe: 0, texto: 'Sin teja solar no hay bonificación del ICIO.' };
      const base = solar / (1 + c.S.ggbi);
      const importe = r0(base * c.S.icio * TARIFAS.icioSolar);
      return { importe, texto: `Galapagar bonifica el 95 % del ICIO de la parte solar de la obra: la teja solar y el inversor, ${fmtEur(base)} de ejecución material al ${pc(c.S.icio)}. Se pide con la licencia, con el presupuesto solar aparte.` };
    },
    tareas: [
      t('revisar', 'Revisa el proyecto básico con la app antes de que se presente.'),
      t('icio', 'Paga el ICIO y las tasas de la licencia.'),
      t('bonificacion', 'Pide la bonificación del ICIO por la parte solar, con su presupuesto aparte.'),
    ],
  },
  ejecucion: {
    horas: 4,
    nada: 'Va en los honorarios del arquitecto y del arquitecto técnico.',
    profesional: 'Lo firman el arquitecto y el arquitecto técnico (Ley de Ordenación de la Edificación).',
    enlaces: [{ texto: 'El Código Técnico de la Edificación', url: 'https://www.codigotecnico.org/' }],
    tareas: [
      t('calidades', 'Comprueba que las calidades y las partidas son las que has decidido aquí.'),
      t('partidas', 'Pide el presupuesto por partidas: lo necesitan el banco y las ofertas.'),
    ],
  },
  seguros: {
    horas: 3,
    nada: 'Un corredor cobra su comisión de la aseguradora, no de ti: hacerlo tú no ahorra honorarios, pero comparar dos o tres sí puede bajar la prima.',
    tareas: [
      t('precios', 'Pide precio a dos o tres aseguradoras: todo riesgo construcción y responsabilidad civil.'),
      t('decenal', 'Pregunta al banco si exige el decenal.'),
      t('firmar', 'Contrátalo antes de que empiece la obra.'),
    ],
  },
  sotano: {
    horas: 10,
    nada: 'La obra la hace la constructora. Lo que cambia mucho el precio es cómo la contratas: mira «Llave en mano o por gremios», arriba.',
    profesional: 'Excavación, muros e impermeabilización: una constructora, con la dirección de obra.',
    tareas: [
      t('visitar', 'Visita la obra en cada fase.'),
      t('fotos', 'Haz fotos de la impermeabilización, el drenaje y la barrera del radón antes de que se tapen.'),
      t('certificaciones', 'Comprueba cada certificación antes de que el banco pague.'),
    ],
  },
  montaje: {
    horas: 6,
    nada: 'Va en el precio de la casa.',
    profesional: 'La monta el fabricante o la constructora.',
    tareas: [
      t('fechas', 'Cuadra la fabricación y el montaje con el final del sótano.'),
      t('pagos', 'Comprueba que lo que pide el fabricante coincide con lo que paga el banco.'),
      t('dia', 'Ve el día del montaje y revisa uniones y sellados.'),
    ],
  },
  instalaciones: {
    horas: c => (c.imp('domotica') ? [60, 40, 100][c.e] : 4),
    otro: c => {
      if (!c.imp('domotica')) return null;
      const h = [50, 30, 90][c.e];
      return { base: h * TARIFAS.integrador, estimado: true,
        texto: `La domótica la programa aparte un integrador, por horas: unas ${h} h a ${TARIFAS.integrador} €/h + IVA. Haciéndolo tú, lo pagas con tu tiempo. El resto de instalaciones las hacen instaladores autorizados.` };
    },
    nada: 'Sin domótica no hay nada que programar; las instalaciones las hacen instaladores autorizados.',
    profesional: 'Electricidad, clima y fontanería: instaladores autorizados.',
    tareas: [
      t('revisar', 'Revisa el cuadro, los tubos libres y la red antes de cerrar techos.'),
      t('domotica', 'Monta y programa tú la domótica: pulsadores, persianas, clima y escenas.'),
      t('probar', 'Prueba la aerotermia y la ventilación con el instalador.'),
    ],
  },
  autoconsumo: {
    horas: 3,
    nada: 'La legalización va con la instalación, y elegir comercializadora no cuesta.',
    profesional: 'Lo legaliza un instalador autorizado (certificado de la instalación y registro).',
    enlaces: [{ texto: 'Galapagar: pedir la bonificación del IBI por energía solar', url: 'https://sede.galapagar.es/eAdmin/Registrar.do?action=infoTramite&tipoReg=338' }],
    bonificacion: c => {
      if (!c.imp('tejaSolar')) return { importe: 0, texto: 'Sin teja solar no hay bonificación del IBI.' };
      const a = typeof c.autosuficiencia === 'function' ? c.autosuficiencia() : c.autosuficiencia;
      if (Number.isFinite(a) && a < TARIFAS.ibiCobertura)
        return { importe: 0, texto: `Galapagar bonifica el IBI si el sol cubre al menos el 40 % de la energía, y tu tejado cubre el ${pc(a)}.` };
      const importe = r0(TARIFAS.ibiAnual * TARIFAS.ibiSolar * TARIFAS.ibiAnos);
      return { importe, estimado: true,
        texto: `Galapagar bonifica el 50 % del IBI durante 5 años si el sol cubre al menos el 40 % de la energía${Number.isFinite(a) ? ` (tu tejado, el ${pc(a)})` : ''}. Con un recibo de ${fmtEur(TARIFAS.ibiAnual)} al año, ${fmtEur(importe)}. Se pide en su sede electrónica antes del 1 de enero, con el certificado de la instalación y la declaración de un técnico.` };
    },
    tareas: [
      t('papeles', 'Pide al instalador el certificado de la instalación (CIE) y el registro del autoconsumo.'),
      t('comercializadora', 'Elige comercializadora con compensación de excedentes.'),
      t('ibi', 'Pide al Ayuntamiento la bonificación del IBI antes del 1 de enero del año en que quieras que empiece.'),
    ],
  },
  ocupacion: {
    horas: 2,
    nada: 'Lo tramita la dirección de obra; la tasa se paga igual.',
    profesional: 'El certificado final lo firma la dirección de obra.',
    tareas: [
      t('certificado', 'Pide a la dirección de obra el certificado final.'),
      t('licencia', 'Paga la tasa y pide la licencia de primera ocupación.'),
      t('libro', 'Guarda el libro del edificio.'),
    ],
  },
  obraNueva: {
    horas: 6,
    otro: () => ({ base: 500, estimado: true,
      texto: 'Una gestoría cobra unos 300-700 € + IVA por llevar el Registro y el alta en Catastro. La notaría, el Registro y el AJD se pagan igual.' }),
    enlaces: [{ texto: 'Sede electrónica del Catastro', url: 'https://www.sedecatastro.gob.es/' }],
    tareas: [
      t('notarias', 'Pide presupuesto a dos notarías para la escritura de obra nueva.'),
      t('ajd', 'Paga el AJD (0,75 %) en la Comunidad de Madrid.'),
      t('registro', 'Presenta la escritura en el Registro de la Propiedad.'),
      t('catastro', 'Comprueba que la casa sale en Catastro; si no, preséntalo tú en su sede electrónica.'),
    ],
  },
  suministros: {
    horas: 2,
    nada: 'Las altas las haces tú igualmente: nadie cobra por ello.',
    tareas: [
      t('luz', 'Contrata la luz con la potencia que dice Energía.'),
      t('agua', 'Da de alta el agua con el Canal.'),
      t('fibra', 'Contrata la fibra.'),
    ],
  },
};

/** Lo que hace falta para las cuentas, del escenario elegido. */
export function contexto(s, r, { autosuficiencia = null } = {}) {
  const e = s.escenario;
  const S = s.supuestos;
  const res = r.resumen[e];
  const pem = res.contrato / (1 + S.ggbi);
  const imp = id => (r.linea[id]?.activa ? r.linea[id].importes[e] || 0 : 0);
  return { s, e, S, res, pem, imp, autosuficiencia };
}

/**
 * Llave en mano o por gremios. Con una constructora pagas su margen (gastos
 * generales y beneficio, con su IVA de obra); por gremios no, pero alguien tiene
 * que coordinar: un gestor de obra cobra un 10-15 % de la obra, con IVA de servicio.
 */
export function gremiosDe(c) {
  const margen = r0(c.pem * c.S.ggbi * (1 + c.S.ivaObra));
  const gestor = TARIFAS.gestorObra.map(p => r0(c.pem * p * (1 + c.S.ivaHonorarios)));
  return {
    margen,
    gestor,
    conGestor: [Math.max(0, margen - gestor[1]), Math.max(0, margen - gestor[0])],
  };
}

/** Un paso con sus cuentas, su porqué y sus tareas. */
export function pasoAhorro(id, c) {
  const a = AHORRO[id];
  if (!a) return null;
  const st = c.s.pasos?.[id] || {};
  const o = a.otro?.(c) || null;
  const ivaPct = o ? (o.iva ?? c.S.ivaHonorarios) : 0;
  const otro = o ? r0(o.base * (1 + ivaPct)) : 0;
  const horas = typeof a.horas === 'function' ? a.horas(c) : a.horas;
  const hechas = new Set(Array.isArray(st.tareas) ? st.tareas : []);
  const tareas = a.tareas.map(x => ({ ...x, hecha: hechas.has(x.id) }));
  return {
    id,
    lo: QUIEN[id]?.lo || 'medias',
    otro,
    base: o?.base || 0,
    ivaPct,
    texto: o?.texto || a.nada || '',
    estimado: !!o?.estimado,
    profesional: a.profesional || '',
    enlaces: (a.enlaces || []).filter(x => /^https:\/\//.test(x.url)),
    bonificacion: a.bonificacion ? a.bonificacion(c) : null,
    horas,
    porHora: otro && horas ? r0(otro / horas) : 0,
    delego: !!st.delego,
    hecho: st.estado === 'hecho',
    tareas,
    hechas: tareas.filter(x => x.hecha).length,
  };
}

/** Todos los pasos y los totales: ya ahorrado, por ahorrar y lo que pides tú. */
export function ahorroDe(s, r, opciones = {}) {
  const c = contexto(s, r, opciones);
  const pasos = {};
  let ya = 0, porHacer = 0, bonificaciones = 0, horas = 0, delegado = 0, cuantos = 0;
  for (const p of PASOS.flatMap(f => f.pasos)) {
    const x = pasoAhorro(p.id, c);
    if (!x) continue;
    pasos[p.id] = x;
    if (x.otro > 0) {
      if (x.delego) delegado += x.otro;
      else if (x.hecho) ya += x.otro;
      else { porHacer += x.otro; horas += x.horas; cuantos++; }
    }
    if (x.bonificacion?.importe > 0) bonificaciones += x.bonificacion.importe;
  }
  return {
    pasos, ya, porHacer, bonificaciones, delegado, horas, cuantos,
    total: ya + porHacer + bonificaciones,
    porHora: horas ? r0(porHacer / horas) : 0,
    gremios: gremiosDe(c),
  };
}

/** Marca o desmarca una tarea; empezar una tarea de un paso pendiente lo pone en marcha. */
export function alternarTarea(st, id, tarea) {
  const def = AHORRO[id]?.tareas.map(x => x.id) || [];
  if (!def.includes(tarea)) return st;
  const hechas = new Set(Array.isArray(st.tareas) ? st.tareas : []);
  hechas.has(tarea) ? hechas.delete(tarea) : hechas.add(tarea);
  const nuevo = { ...st, tareas: def.filter(x => hechas.has(x)) };
  if (hechas.has(tarea) && st.estado === 'pendiente') nuevo.estado = 'marcha';
  return nuevo;
}

// ── lo que se sabe de cada paso ──
// s.expediente[paso] = { conclusiones: [texto], siguiente: texto,
//   documentos: [{ nombre, fecha: 'AAAA-MM-DD' | 'AAAA-MM', donde, enlace }], actualizado }
// Lo escribe Claude en el repositorio privado con lo que va saliendo (correos,
// ofertas, respuestas); la app solo lo enseña. Todo se comprueba: un enlace que no
// es https no se pinta como enlace.

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function fechaLarga(f) {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(String(f || ''));
  if (!m || +m[2] < 1 || +m[2] > 12) return '';
  return m[3] ? `${+m[3]}-${+m[2]}-${m[1]}` : `${MESES[+m[2] - 1]} de ${m[1]}`;
}

const texto = v => (typeof v === 'string' ? v.trim() : '');

export function expedienteDe(s, id) {
  const x = s?.expediente?.[id];
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const conclusiones = (Array.isArray(x.conclusiones) ? x.conclusiones : []).map(texto).filter(Boolean);
  const documentos = (Array.isArray(x.documentos) ? x.documentos : [])
    .filter(d => d && typeof d === 'object' && texto(d.nombre))
    .map(d => ({
      nombre: texto(d.nombre),
      fecha: fechaLarga(d.fecha),
      donde: texto(d.donde),
      enlace: /^https:\/\/[^\s"'<>]+$/.test(texto(d.enlace)) ? texto(d.enlace) : '',
    }));
  const siguiente = texto(x.siguiente);
  if (!conclusiones.length && !documentos.length && !siguiente) return null;
  return { conclusiones, documentos, siguiente, actualizado: fechaLarga(x.actualizado) };
}
