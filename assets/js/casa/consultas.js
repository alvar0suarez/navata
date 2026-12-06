// consultas.js — lo que hay que preguntar fuera (el Ayuntamiento, el Canal de Isabel II,
// la distribuidora eléctrica). Mientras no contesten, la app trabaja con lo que suponemos,
// y cada pregunta lo dice. Se manda todo junto, una sola consulta por destino, para que
// contesten de una vez y no pregunta por pregunta. Lo que contestan se apunta en cada
// pregunta, y con eso se cambian los supuestos.
//
// En el proyecto: s.consultas[id] = { enviada?, respuesta?, respondida?, fuera? } y, en
// las que añades tú, también { propia: true, para, titulo, pregunta, supuesto }.
// Funciones puras: test/consultas.test.mjs.

import { areaEstancia, comprobaciones, superficies, fmtN } from './calculo.js';
import { normativaDe, parcelaDe } from './parcela.js';
import { TIERRAS, REFERENCIAS, referenciaDe, tierrasDe } from './terreno.js';
import { alturasDe } from './volumen.js';
import { TARIFAS } from './ahorro.js';

export const DESTINOS = {
  ayuntamiento: {
    nombre: 'Ayuntamiento de Galapagar', area: 'Urbanismo',
    correo: 'urbanismo@galapagar.es', telefono: '918 587 800',
    enlaces: [
      { texto: 'Instancia general en la sede electrónica', url: 'https://sede.galapagar.es/eAdmin/Registrar.do?action=infoTramite&tipoReg=1' },
      { texto: 'Cita previa', url: 'https://sede.galapagar.es/eAdmin/Reservas.do?action=seleccionGrupo' },
    ],
    como: 'Por correo a Urbanismo, que contesta por escrito, como la otra vez. Si piden que sea formal, el mismo texto va en una instancia general de la sede electrónica.',
  },
  canal: {
    nombre: 'Canal de Isabel II', area: 'Acometidas',
    correo: 'acometidasalcantarillado@canal.madrid',
    enlaces: [{ texto: 'Oficina virtual (condiciones de suministro)', url: 'https://oficinavirtual.canaldeisabelsegunda.es' }],
    como: 'Por correo a Acometidas, antes de pedir el suministro en su oficina virtual, que es gratis.',
  },
  electrica: {
    nombre: 'i-DE (Iberdrola, la distribuidora de Galapagar)', area: 'Nuevos suministros',
    correo: 'contacto@i-de.es', telefono: '900 171 171',
    enlaces: [{ texto: 'Área privada: pedir el nuevo suministro', url: 'https://www.i-de.es/consumidores/web/guest/login' }],
    como: 'Por correo, antes de pedir el nuevo suministro en su área privada.',
  },
};

const m = v => `${fmtN(v, Number.isInteger(v) ? 0 : Number.isInteger(Math.round(v * 1000) / 100) ? 1 : 2)} m`;
const z = v => `${v >= 0 ? '+' : '−'}${fmtN(Math.abs(v), 2)} m`;
const pc = v => `${fmtN(v * 100, v * 100 % 1 ? 1 : 0)} %`;
const minus = t => t.charAt(0).toLowerCase() + t.slice(1);

/**
 * Lo que las preguntas necesitan saber del proyecto: la norma, el terreno (si hay
 * levantamiento) y las superficies. `terreno`: el de terreno.js, o null.
 */
export function contexto(s, terreno = null) {
  const n = normativaDe(s);
  const sup = superficies(s);
  const ch = comprobaciones(s, sup);
  const edif = ch.limites.find(l => l.id === 'edificabilidad');
  const sotano = s.plano.plantas.find(p => p.id === 'sotano')?.estancias || [];
  const noGaraje = sotano.filter(e => e.tipo !== 'hueco' && e.tipo !== 'garaje' && !/garaje/i.test(e.nombre || ''));
  const ctx = {
    n, alt: alturasDe(s),
    edificable: edif ? Math.round(edif.max) : null,
    sotanoNoGaraje: Math.round(noGaraje.reduce((t, e) => t + areaEstancia(e), 0) * s.supuestos.factorConstruido),
    icio: s.supuestos.icio ?? 0.04, tasas: s.supuestos.tasas ?? 0.01,
    cat: s.parcela?.catastro || null,
    informacion: s.expediente?.cedula?.documentos?.find(d => d.fecha)?.fecha || null,
    terreno: null,
  };
  const x = terreno?.tierras(s);
  if (x) {
    const con = subida => tierrasDe({ ...s, parcela: { ...(s.parcela || {}), subida } }, terreno.cota);
    const seguro = con(TIERRAS.subidaSegura), alto = con(TIERRAS.subidaMax);
    const vals = Object.keys(REFERENCIAS).map(k => x.referencias[k]);
    ctx.terreno = {
      referencia: x.referencia, nombre: REFERENCIAS[x.referencia].nombre,
      min: Math.min(...vals), max: Math.max(...vals), subida: x.subida, cornisaNatural: x.cornisa.desdeRasante,
      seguro: seguro && { camiones: seguro.camiones, subeMax: seguro.subeMax },
      alto: alto && { camiones: alto.camiones, falta: alto.falta },
    };
  }
  return ctx;
}

// Cada pregunta: para quién, de qué tema, qué se pregunta, qué suponemos mientras (lo
// que la app usa ahora) y por qué importa. `supuesto` y `porque` pueden mirar el contexto.
export const PREGUNTAS = [
  // ── Ayuntamiento ──
  { id: 'rasante', para: 'ayuntamiento', tema: 'Altura y rasante', titulo: 'La rasante con pendiente',
    pregunta: c => `La ordenanza fija ${fmtN(c.n.altura, 2)} m de altura sobre rasante. En una parcela con desnivel, ¿cómo se toma esa rasante: como la media del terreno bajo la edificación, en el punto medio de cada fachada, en el de la fachada a la calle o de otra forma?`,
    supuesto: c => (c.terreno ? `${c.terreno.nombre}.` : 'La media del terreno natural bajo la casa.'),
    porque: c => (c.terreno ? `Según cómo se tome, la rasante de tu casa va de ${z(c.terreno.min)} a ${z(c.terreno.max)}: ${fmtN(c.terreno.max - c.terreno.min, 2)} m que sube o baja la casa entera. Se cambia en Plano › Parcela › El terreno.` : 'Decide desde dónde se sube la casa y se mide su altura.') },
  { id: 'subida', para: 'ayuntamiento', tema: 'Altura y rasante', titulo: 'Cuánto se puede subir la casa',
    pregunta: () => '¿Cuánto puede elevarse la planta baja, junto con el terreno de alrededor de la casa, sobre esa rasante? Y por la pendiente, en el punto más bajo junto a la casa el terreno sube algo más: ¿se cuenta igualmente desde la rasante?',
    supuesto: () => `${m(TIERRAS.subidaSegura)} sobre la rasante, como me indicaron en una consulta, contado desde ella.`,
    porque: c => (c.terreno?.seguro ? `Con ${m(TIERRAS.subidaSegura)}, ${c.terreno.seguro.camiones} camiones de tierra a vertedero; en lo más bajo junto a la casa, el terreno sube ${m(c.terreno.seguro.subeMax)}.` : 'Cuanto más se sube, menos se excava para el sótano.') },
  { id: 'subidaMas', para: 'ayuntamiento', tema: 'Altura y rasante', titulo: `Subirla ${fmtN(TIERRAS.subidaMax, 1)} m`,
    pregunta: () => `Dada la pendiente de la parcela, ¿sería admisible elevarla hasta ${m(TIERRAS.subidaMax)} sobre la rasante?`,
    supuesto: () => `Que no, salvo que ustedes lo admitan; mientras, cuento con ${m(TIERRAS.subidaSegura)}.`,
    porque: c => (c.terreno?.alto ? `Con ${m(TIERRAS.subidaMax)}, ${c.terreno.alto.camiones ? `${c.terreno.alto.camiones} camiones` : 'ningún camión'} a vertedero${c.terreno.seguro ? ` (con ${m(TIERRAS.subidaSegura)}, ${c.terreno.seguro.camiones})` : ''}: la tierra del sótano rellena la plataforma. Si prefieres preguntarlo en persona, quítala de la consulta.` : 'Menos excavación y la casa más alta. Si prefieres preguntarlo en persona, quítala de la consulta.') },
  { id: 'alturaMedida', para: 'ayuntamiento', tema: 'Altura y rasante', titulo: 'Desde dónde y hasta dónde se mide la altura',
    pregunta: c => `Los ${fmtN(c.n.altura, 2)} m, ¿se miden desde el terreno ya elevado o desde la rasante natural? ¿Y hasta la cara inferior del alero (cornisa) o hasta la cumbrera?`,
    supuesto: c => `Desde el terreno elevado y hasta la cornisa; la cumbrera queda por encima, con la pendiente de la cubierta (de ${c.n.pendienteMin} a ${c.n.pendienteMax}°).`,
    porque: c => (c.terreno && c.terreno.subida > 0 ? `Medida desde la rasante natural, con ${m(c.terreno.subida)} de subida la cornisa quedaría a ${m(c.terreno.cornisaNatural)}: no cabrían las dos plantas.` : `Hasta la cumbrera, con la cubierta inclinada, no cabrían dos plantas en ${m(c.n.altura)}.`) },
  // superficies
  { id: 'sotano', para: 'ayuntamiento', tema: 'Superficies', titulo: 'El sótano en la edificabilidad',
    pregunta: () => 'La información urbanística dice que lo bajo rasante destinado a garaje no computa edificabilidad. ¿Tampoco el resto del sótano (gimnasio, instalaciones, trastero)? ¿Cuánto puede asomar el sótano sobre el terreno sin contar como planta?',
    supuesto: () => 'Nada del sótano computa si queda bajo rasante, y puede asomar hasta 1 m sin contar como planta.',
    porque: c => (c.sotanoNoGaraje && c.edificable ? `Si contara, tus ${fmtN(c.sotanoNoGaraje)} m² de sótano que no son garaje saldrían de los ${fmtN(c.edificable)} m² que puedes construir.` : 'Decide cuánto sótano cabe sin quitar metros de arriba.') },
  { id: 'dobleAltura', para: 'ayuntamiento', tema: 'Superficies', titulo: 'La doble altura y los porches',
    pregunta: () => '¿El hueco de una doble altura computa en la planta de arriba? ¿Y un porche cubierto, en edificabilidad y en ocupación, en qué proporción?',
    supuesto: () => 'El hueco de la doble altura no computa arriba; un porche abierto, al 50 %.',
    porque: () => 'La doble altura del salón y el porche de la entrada cambian cuántos metros te quedan arriba.' },
  // dónde va la casa
  { id: 'retranqueos', para: 'ayuntamiento', tema: 'Dónde va la casa', titulo: 'Lo que cabe en los retranqueos',
    pregunta: c => `Con ${m(c.n.retCalle)} a la calle y ${m(c.n.retLindero)} a los linderos y al fondo, ¿pueden quedar en esa franja el alero, la marquesina de la entrada, el montacoches del garaje y las plazas de aparcamiento al aire libre? ¿Cuánto puede volar el alero?`,
    supuesto: () => 'La casa y sus porches, fuera de la franja; dentro, el alero, la marquesina, el montacoches y las plazas al aire libre.',
    porque: () => 'Decide dónde van el montacoches y las plazas que no caben en el garaje, y si la casa puede acercarse más.' },
  // aspecto
  { id: 'tejaSolar', para: 'ayuntamiento', tema: 'Aspecto', titulo: 'La teja solar',
    pregunta: () => 'La cubierta debe ser de teja cerámica o pizarra natural. ¿Se admite una teja cerámica plana con el módulo fotovoltaico integrado (como la Borja Solar Flat-5XL), que se ve como un tejado negro liso? ¿Y paneles sobre la teja?',
    supuesto: () => 'Sí, porque es teja cerámica.',
    porque: () => 'Es la energía de la casa. Si no se admite, van placas sobre la teja: cuestan la mitad, pero se ven.' },
  { id: 'vallado', para: 'ayuntamiento', tema: 'Aspecto', titulo: 'La valla con desnivel',
    pregunta: () => 'La valla lleva 0,80 m macizos de piedra y el resto, hasta 2 m, permeable. Con desnivel, ¿la altura se mide desde el terreno de fuera o el de dentro? ¿Se admiten en el frente una cancela corredera para el coche y otra peatonal?',
    supuesto: () => 'Desde el terreno de fuera, escalonada, y con las dos cancelas.',
    porque: () => 'Si la casa se sube, el terreno de dentro queda más alto que la calle.' },
  // trámites e impuestos
  { id: 'licencia', para: 'ayuntamiento', tema: 'Trámites e impuestos', titulo: 'La licencia',
    pregunta: () => 'Para una vivienda unifamiliar de nueva planta, ¿basta el proyecto básico para pedir la licencia o hace falta el de ejecución? ¿Cuánto suelen tardar y qué se paga de ICIO y tasas?',
    supuesto: c => `El básico para pedirla y el de ejecución antes de empezar la obra; un ${pc(c.icio)} de ICIO y un ${pc(c.tasas)} de tasas.`,
    porque: () => 'El ICIO y las tasas van en el presupuesto, y el plazo, en el calendario de pagos.' },
  { id: 'bonificaciones', para: 'ayuntamiento', tema: 'Trámites e impuestos', titulo: 'Bonificaciones por la energía solar',
    pregunta: () => `¿Siguen las bonificaciones por energía solar: el ${pc(TARIFAS.icioSolar)} del ICIO de la parte solar, y el ${pc(TARIFAS.ibiSolar)} del IBI durante ${TARIFAS.ibiAnos} años si el sol cubre al menos el ${pc(TARIFAS.ibiCobertura)} de la energía? ¿Cómo y cuándo se piden?`,
    supuesto: () => 'Que sí; la del ICIO se pide con la licencia, con el presupuesto solar aparte, y la del IBI en la sede electrónica antes del 1 de enero.',
    porque: () => 'Las dos van en el ahorro de Pasos.' },
  { id: 'arboles', para: 'ayuntamiento', tema: 'Trámites e impuestos', titulo: 'Los árboles',
    pregunta: () => '¿Hace falta licencia para talar o trasplantar árboles de la parcela? ¿A partir de qué tamaño, y qué reposición se pide?',
    supuesto: () => 'Licencia para los grandes, reponiendo con árboles nuevos.',
    porque: () => 'Decide qué árboles se quedan y dónde cabe la casa sin tocarlos.' },
  { id: 'vado', para: 'ayuntamiento', tema: 'Trámites e impuestos', titulo: 'El vado',
    pregunta: () => '¿Cómo se pide el vado para la entrada de coches, qué cuesta al año y quién rebaja el bordillo?',
    supuesto: () => 'Se pide al terminar la casa, y el bordillo lo rebaja quien construye.',
    porque: () => 'Va en la urbanización de la entrada.' },
  // ── Canal de Isabel II ──
  { id: 'colector', para: 'canal', tema: 'Saneamiento', titulo: 'El colector',
    pregunta: () => '¿Por dónde va la red de saneamiento frente a la parcela y a qué profundidad está el colector? ¿Es unitaria o separativa (las pluviales aparte)?',
    supuesto: () => 'Por el centro de la calle, a unos 2 m de profundidad, y unitaria.',
    porque: c => `El sótano queda ${m(-c.alt.sotano)} por debajo de la casa: lo que desagüe abajo irá con bomba si el colector está más alto.` },
  { id: 'agua', para: 'canal', tema: 'Agua', titulo: 'La acometida de agua',
    pregunta: () => '¿Hay red de agua frente a la parcela con presión suficiente para una vivienda con riego? ¿Qué cuesta y cuánto tarda la acometida?',
    supuesto: () => 'Sí, dentro de lo previsto para las acometidas en el presupuesto.',
    porque: () => 'Las acometidas van juntas en el presupuesto, en Obra.' },
  // ── i-DE ──
  { id: 'potencia', para: 'electrica', tema: 'Electricidad', titulo: 'La potencia en la calle',
    pregunta: () => '¿Hay red de baja tensión frente a la parcela con capacidad para un suministro trifásico de unos 15 kW, con autoconsumo? ¿Dónde iría la caja general de protección y qué cuesta y cuánto tarda la acometida?',
    supuesto: () => 'Sí, sin centro de transformación nuevo, con la caja en la valla del frente.',
    porque: () => 'Con los dos cargadores y la aerotermia hace falta trifásica; si no hay red, la acometida sube mucho.' },
];

/** El estado de una pregunta: pendiente (sin enviar), enviada o respondida. */
const estadoDe = a => (a?.respuesta?.trim() ? 'respondida' : a?.enviada ? 'enviada' : 'pendiente');
const texto = (v, c) => (typeof v === 'function' ? v(c) : v || '');

/** Todas las preguntas, con su texto, lo que suponemos y lo que llevan contestado. */
export function preguntasDe(s, ctx = contexto(s)) {
  const guardado = s.consultas || {};
  const propias = Object.entries(guardado).filter(([, a]) => a?.propia && DESTINOS[a.para] && a.pregunta?.trim())
    .map(([id, a]) => ({ id, para: a.para, tema: 'Otras', titulo: a.titulo || 'Tu pregunta', pregunta: a.pregunta, supuesto: a.supuesto || '', porque: '', propia: true }));
  return [...PREGUNTAS, ...propias].map(q => {
    const a = guardado[q.id] || {};
    return {
      id: q.id, para: q.para, tema: q.tema, titulo: q.titulo, propia: !!q.propia,
      pregunta: texto(q.pregunta, ctx), supuesto: texto(q.supuesto, ctx), porque: texto(q.porque, ctx),
      estado: estadoDe(a), incluir: !a.fuera,
      enviada: a.enviada || null, respuesta: a.respuesta || '', respondida: a.respondida || null,
    };
  });
}

// Pasados estos días sin contestar, la consulta se puede recordar.
export const DIAS_RECORDAR = 10;
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const hoyISO = () => new Date().toISOString().slice(0, 10);

/**
 * Por destino: las preguntas, cuántas hay en cada estado y lo que va en la próxima
 * consulta: lo nuevo, si hay; si no, y hace días que se envió, lo que no han contestado.
 */
export function porDestino(lista, hoy = hoyISO()) {
  return Object.keys(DESTINOS).map(id => {
    const qs = lista.filter(q => q.para === id);
    const pendientes = qs.filter(q => q.estado === 'pendiente');
    const nuevas = pendientes.filter(q => q.incluir);
    const esperando = qs.filter(q => q.estado === 'enviada');
    const enviadaEl = qs.map(q => q.enviada).filter(Boolean).sort().pop() || null;
    const recordatorio = !nuevas.length && esperando.length > 0 && !!enviadaEl && diasEntre(enviadaEl, hoy) >= DIAS_RECORDAR;
    return {
      id, ...DESTINOS[id], preguntas: qs, enviadaEl,
      pendientes: pendientes.length, esperando: esperando.length, respondidas: qs.filter(q => q.estado === 'respondida').length,
      vaEnLaCarta: nuevas.length ? nuevas : recordatorio ? esperando : [],
      recordatorio,
    };
  }).filter(d => d.preguntas.length);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const fechaLarga = f => {
  const [a, me, d] = String(f).split('-').map(Number);
  return d && me ? `${d} de ${MESES[me - 1]} de ${a}` : String(f);
};

/**
 * La consulta de un destino, lista para mandar: asunto, texto y el enlace del correo.
 * Va lo que está sin enviar (y marcado para ir); si ya se envió todo, un recordatorio
 * con lo que falta por contestar. `conSupuestos`: añade a cada pregunta lo que suponemos,
 * para que baste con confirmarlo.
 */
export function carta(s, para, lista = preguntasDe(s), { conSupuestos = true, hoy } = {}) {
  const d = porDestino(lista, hoy).find(x => x.id === para);
  if (!d || !d.vaEnLaCarta.length) return null;
  const cat = s.parcela?.catastro || {};
  const n = normativaDe(s);
  const donde = cat.direccion || 'mi parcela';
  const asunto = `${para === 'ayuntamiento' ? 'Consulta urbanística' : 'Consulta'}: ${donde}${cat.refcat ? `, ref. catastral ${cat.refcat}` : ''}${d.recordatorio ? ' (lo que falta)' : ''}`;
  const parcela = [cat.refcat && `referencia catastral ${cat.refcat}`, cat.area && `${fmtN(Math.round(cat.area))} m²`].filter(Boolean).join(' y ');
  const info = s.expediente?.cedula?.documentos?.find(x => x.fecha)?.fecha;
  const lineas = ['Buenos días:', ''];
  if (d.recordatorio) {
    lineas.push(`Les escribí${d.enviadaEl ? ` el ${fechaLarga(d.enviadaEl)}` : ''} sobre la parcela de ${donde}${parcela ? `, con ${parcela}` : ''}. Me faltan por saber estas cosas; si pueden contestarlas juntas, se lo agradezco.`);
  } else if (para === 'ayuntamiento') {
    lineas.push(`Les escribo sobre la parcela de ${donde}${parcela ? `, con ${parcela}` : ''}, en la ordenanza ${String(n.ordenanza).replace(' · ', ' de las ')}${info ? `, según la información urbanística que me enviaron el ${fechaLarga(info)}` : ''}.`);
    lineas.push('');
    lineas.push('Estoy preparando el proyecto de una vivienda unifamiliar aislada. Para no escribirles pregunta por pregunta, les reúno aquí las dudas que me quedan.'
      + (conSupuestos ? ' En cada una pongo lo que estoy suponiendo: si es así, basta con confirmarlo.' : ''));
  } else {
    lineas.push(`Voy a construir una vivienda unifamiliar en ${donde}${parcela ? ` (${parcela})` : ''} y, antes de pedir el suministro, les reúno las dudas que tengo.`
      + (conSupuestos ? ' En cada una pongo lo que estoy suponiendo: si es así, basta con confirmarlo.' : ''));
  }
  let i = 0, tema = null;
  const varios = new Set(d.vaEnLaCarta.map(q => q.tema)).size > 1;
  for (const q of d.vaEnLaCarta) {
    if (varios && q.tema !== tema) { lineas.push('', q.tema); tema = q.tema; }
    else if (!varios && i === 0) lineas.push('');
    lineas.push(`${++i}. ${q.pregunta}`);
    if (conSupuestos && q.supuesto) lineas.push(`   Supongo: ${minus(q.supuesto)}`);
  }
  lineas.push('', 'Muchas gracias de antemano.', 'Un saludo.');
  const cuerpo = lineas.join('\n');
  return {
    para, asunto, texto: cuerpo, ids: d.vaEnLaCarta.map(q => q.id), recordatorio: d.recordatorio,
    mailto: d.correo ? `mailto:${d.correo}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}` : null,
  };
}

// ── lo que cambia (sobre s, como en preparar.js) ──
const asegurar = s => (s.consultas && typeof s.consultas === 'object' ? s.consultas : (s.consultas = {}));
const tocar = (s, id, cambio) => {
  const c = asegurar(s);
  const a = { ...(c[id] || {}), ...cambio };
  for (const k of Object.keys(a)) if (a[k] === undefined || a[k] === '' || a[k] === false) delete a[k];
  if (Object.keys(a).length) c[id] = a; else delete c[id];
};

/** Las preguntas que han ido en una consulta: enviadas hoy (o la fecha que se diga). */
export function marcarEnviada(s, ids, fecha) {
  for (const id of ids) tocar(s, id, { enviada: fecha });
}
/** Lo que han contestado. Vacío, vuelve a esperar respuesta. */
export function responder(s, id, respuesta, fecha) {
  const r = String(respuesta || '');
  const antes = s.consultas?.[id];
  tocar(s, id, { respuesta: r.trim() ? r : undefined, respondida: r.trim() ? (antes?.respondida || fecha) : undefined });
}
/** Que una pregunta vaya o no en la próxima consulta. */
export function alternarIncluir(s, id, incluir) {
  tocar(s, id, { fuera: incluir ? undefined : true });
}
/** Una pregunta tuya. Devuelve su id. */
export function anadirPropia(s, { para, titulo, pregunta, supuesto }, id) {
  if (!DESTINOS[para] || !String(pregunta || '').trim()) return null;
  const t = String(titulo || '').trim() || String(pregunta).trim().replace(/^¿/, '').split(/[?.,:]/)[0].slice(0, 60);
  tocar(s, id, { propia: true, para, titulo: t, pregunta: String(pregunta).trim(), supuesto: String(supuesto || '').trim() || undefined });
  return id;
}
export function quitarPropia(s, id) {
  if (s.consultas?.[id]?.propia) delete s.consultas[id];
}
