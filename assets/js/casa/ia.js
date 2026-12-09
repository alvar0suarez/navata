// ia.js — la pasada con IA sobre el plano: se le manda a Claude (la API de Anthropic, con
// la clave que pega el dueño y que no sale de este móvil) el plano entero, lo que tiene
// alrededor (la calle, el jardín, los linderos), los límites de la norma, las reglas que
// se cumplen y las que no, sus deseos y lo que ya vio la revisión; y devuelve el plano
// ajustado y cada cambio explicado. Lo que vuelve se valida (y se pasa por la revisión
// de ajuste.js, que cierra lo que se le escape) y se enseña igual que una revisión: en
// el dibujo, numerado, para aplicarlo o no. Nada se aplica solo.
//
// Sin la librería de Anthropic: una sola petición con fetch, con la cabecera que permite
// llamar desde el navegador (y desde el WebView del APK). Pruebas: test/ia.test.mjs.

import { TIPOS } from './modelo.js';

export const MODELOS = ['claude-opus-5-5', 'claude-sonnet-5-5'];
export const LS_CLAVE = 'navata.ia.clave';
export const ESPERA_MAX = 180000; // ms

export function claveIA() {
  try { return localStorage.getItem(LS_CLAVE) || ''; } catch { return ''; }
}
export function guardarClaveIA(k) {
  try { if (k) localStorage.setItem(LS_CLAVE, k.trim()); else localStorage.removeItem(LS_CLAVE); } catch { /* sin sitio */ }
}
export const pareceClave = k => /^sk-ant-[\w-]{20,}$/.test(String(k || '').trim());

const r2 = v => Math.round(v * 100) / 100;
const f2 = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
const NOMBRES_PLANTA = { sotano: 'sótano', baja: 'planta baja', alta: 'planta alta' };
const DELANTE = { calle: 'a la calle (por ahí se entra)', fondo: 'al jardín del fondo', izquierda: 'al lindero izquierdo (mirando desde la calle)', derecha: 'al lindero derecho (mirando desde la calle)' };

const SISTEMA = `Eres arquitecto y ayudas a Álvaro con la distribución de su casa en La Navata (Galapagar, Madrid): dos plantas sobre rasante y un sótano. Él dibuja en el móvil, a mano y con prisa; tú ajustas el plano para que funcione sin traicionar su idea.

Cómo es el plano: cada estancia es una o varias piezas rectangulares en metros, medidas interiores, con x a lo largo de la casa e y a lo ancho; {id, nombre, tipo, x, y, w, h}, con w a lo largo de x y h a lo largo de y. Una estancia en L (o con una entrada estrecha que luego se ensancha) son varias piezas: la principal lleva el id de la estancia y las demás, el mismo nombre y tipo y "de": "<id de la principal>". Entre las piezas de una misma estancia no hay tabique. Tipos: ${Object.keys(TIPOS).join(', ')} (hueco es el vacío de la doble altura, en la planta alta).

Lo que hace que una casa funcione, y que tienes que dejar bien:
- Nada se pisa y no quedan rendijas: las piezas que se tocan comparten borde exacto; lo que no es estancia, que sea a propósito.
- Cada dormitorio y cada baño tiene puerta a un pasillo o al recibidor: comparte al menos 0,90 m de pared con él (el baño de una suite puede entrar por su dormitorio). Si hace falta, dale una entrada: una pieza estrecha (1,00–1,50 m) hasta el pasillo, quitándoselo a lo de al lado.
- La escalera está en el mismo sitio en todas las plantas (mismo rectángulo) y no abre puertas a cuartos.
- El hueco de la doble altura, en la planta alta, cae encima del salón de la baja.
- Lo de arriba cae dentro de la planta de abajo, y mejor si los muros caen unos encima de otros.
- Pasillos de 1,30 m (1,20 libres, para una silla o un robot); dormitorios de 2,50 m de ancho como poco.
- No pases de la edificabilidad que se indica. La casa no crece: quédate dentro de la caja de la planta baja de ahora.

Cómo trabajas: respeta lo que ha dibujado (qué estancias hay, sus nombres y dónde va cada una respecto a las demás) y cambia lo mínimo que haga falta; si algo de su dibujo no puede funcionar, propón la alternativa más cercana. Busca aprovechar el espacio (que no sobren metros en pasillos ni queden trozos sin usar). Explica cada cambio en una frase, en español, con su porqué y las medidas que importan («Dormitorio: le doy una entrada de 1,50 m desde el pasillo; el baño pasa a 1,90 m»). Devuelve SIEMPRE el plano entero, las tres plantas, con la herramienta proponer_plano.`;

const ESTANCIA = {
  type: 'object',
  properties: {
    id: { type: 'string' }, nombre: { type: 'string' }, tipo: { type: 'string', enum: Object.keys(TIPOS) },
    x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' },
    de: { type: 'string', description: 'Si es una pieza más de otra estancia: el id de su pieza principal.' },
  },
  required: ['id', 'nombre', 'tipo', 'x', 'y', 'w', 'h'],
};
export const HERRAMIENTA = {
  name: 'proponer_plano',
  description: 'Devuelve el plano ajustado (todas las plantas, con todas sus estancias) y cada cambio explicado.',
  input_schema: {
    type: 'object',
    properties: {
      resumen: { type: 'string', description: 'En dos frases, qué has hecho y por qué.' },
      plantas: { type: 'array', items: { type: 'object', properties: { id: { type: 'string', enum: ['sotano', 'baja', 'alta'] }, estancias: { type: 'array', items: ESTANCIA } }, required: ['id', 'estancias'] } },
      cambios: { type: 'array', items: { type: 'object', properties: {
        planta: { type: 'string', enum: ['sotano', 'baja', 'alta'] }, estancias: { type: 'array', items: { type: 'string' } }, texto: { type: 'string' },
      }, required: ['planta', 'texto'] } },
    },
    required: ['resumen', 'plantas', 'cambios'],
  },
};

/**
 * Lo que se le cuenta: el plano, lo que tiene alrededor, los límites, las reglas, sus
 * deseos y lo que vio la revisión. `ctx`: {fachadas, lindes, limites, patrones, deseos, avisos, nota}.
 */
export function mensajeIA(plano, ctx = {}) {
  const lineas = [];
  const todas = plano.plantas.flatMap(p => p.estancias);
  const baja = plano.plantas.find(p => p.id === 'baja')?.estancias || [];
  if (ctx.fachadas) {
    const caja = baja.length ? {
      x0: Math.min(...baja.map(e => e.x)), x1: Math.max(...baja.map(e => e.x + e.w)),
      y0: Math.min(...baja.map(e => e.y)), y1: Math.max(...baja.map(e => e.y + e.h)),
    } : null;
    const [f0, f1, f2_, f3] = ctx.fachadas;
    lineas.push('Qué hay a cada lado de la casa:');
    if (f3) lineas.push(`- x = ${caja ? f2(caja.x0) : 0} (lado x menor) da ${DELANTE[f3.delante] || f3.delante} (${f3.rumbo}).`);
    if (f1) lineas.push(`- x = ${caja ? f2(caja.x1) : 'máx.'} (lado x mayor) da ${DELANTE[f1.delante] || f1.delante} (${f1.rumbo}).`);
    if (f0) lineas.push(`- y = ${caja ? f2(caja.y0) : 0} (lado y menor) da ${DELANTE[f0.delante] || f0.delante} (${f0.rumbo}).`);
    if (f2_) lineas.push(`- y = ${caja ? f2(caja.y1) : 'máx.'} (lado y mayor) da ${DELANTE[f2_.delante] || f2_.delante} (${f2_.rumbo}).`);
    if (caja) lineas.push(`La caja de la planta baja va de x = ${f2(caja.x0)} a ${f2(caja.x1)} y de y = ${f2(caja.y0)} a ${f2(caja.y1)}: no la agrandes (con los retranqueos no cabe más).`);
  }
  if (ctx.limites) lineas.push(`\nEdificabilidad: ${ctx.limites}`);
  if (ctx.patrones?.length) lineas.push(`\nLas reglas de la app, ahora:\n${ctx.patrones.map(p => `- ${p.cumple ? '✓' : p.cumple === false ? '✗' : '?'} ${p.titulo}: ${p.texto}`).join('\n')}`);
  if (ctx.deseos?.length) lineas.push(`\nLo que quiere de la casa, con sus palabras:\n${ctx.deseos.map(d => `- ${d}`).join('\n')}`);
  if (ctx.nota) lineas.push(`\nSu nota sobre este boceto: ${ctx.nota}`);
  if (ctx.avisos?.length) lineas.push(`\nLo que ya vio la revisión automática (arréglalo):\n${ctx.avisos.map(a => `- ${a}`).join('\n')}`);
  lineas.push(`\nEl plano (${todas.length} piezas):`);
  for (const p of plano.plantas) {
    lineas.push(`\n${NOMBRES_PLANTA[p.id] || p.id} (id "${p.id}"):`);
    for (const e of p.estancias) lineas.push(JSON.stringify({ id: e.id, nombre: e.nombre, tipo: e.tipo, x: e.x, y: e.y, w: e.w, h: e.h, ...(e.de ? { de: e.de } : {}) }));
  }
  lineas.push('\nAjústalo y devuélvelo entero con proponer_plano.');
  return lineas.join('\n');
}

/** El cuerpo de la petición a la API de mensajes. */
export function peticionIA(plano, ctx = {}, modelo = MODELOS[0]) {
  return {
    model: modelo,
    max_tokens: 12000,
    system: SISTEMA,
    messages: [{ role: 'user', content: mensajeIA(plano, ctx) }],
    tools: [HERRAMIENTA],
    tool_choice: { type: 'tool', name: HERRAMIENTA.name },
  };
}

export class ErrorIA extends Error {
  constructor(msg, codigo = 0) { super(msg); this.codigo = codigo; }
}

/** Manda la petición; con un modelo que la API no conoce, prueba el siguiente. */
export async function pedirIA(clave, plano, ctx, { buscar = fetch, senal = null } = {}) {
  let ultimo = null;
  for (const modelo of MODELOS) {
    let r;
    try {
      r = await buscar('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: senal,
        headers: {
          'x-api-key': clave,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
          'content-type': 'application/json',
        },
        body: JSON.stringify(peticionIA(plano, ctx, modelo)),
      });
    } catch (e) {
      if (e?.name === 'AbortError') throw new ErrorIA('Cancelado', 'cancelado');
      throw new ErrorIA('No hay conexión con Anthropic: mira la red y vuelve a probar', 'red');
    }
    if (r.ok) return r.json();
    let cuerpo = null;
    try { cuerpo = await r.json(); } catch { /* sin cuerpo */ }
    const tipo = cuerpo?.error?.type || '';
    const msg = cuerpo?.error?.message || '';
    if (r.status === 404 && /model/i.test(msg)) { ultimo = new ErrorIA(`Anthropic no conoce el modelo ${modelo}`, 404); continue; }
    if (r.status === 401) throw new ErrorIA('La clave no vale: Anthropic no la acepta. Mira que esté bien copiada', 401);
    if (r.status === 403) throw new ErrorIA('La clave no tiene permiso para esto', 403);
    if (r.status === 429) throw new ErrorIA('Demasiadas peticiones seguidas: espera un minuto', 429);
    if (r.status === 529 || tipo === 'overloaded_error') throw new ErrorIA('Anthropic está saturado ahora mismo: prueba en un rato', 529);
    if (r.status === 400 && /credit|billing/i.test(msg)) throw new ErrorIA('La cuenta de la clave no tiene saldo', 400);
    throw new ErrorIA(`Anthropic contesta ${r.status}${msg ? `: ${msg}` : ''}`, r.status);
  }
  throw ultimo || new ErrorIA('No se ha podido pedir', 0);
}

/**
 * De la respuesta a una propuesta válida: {plano, cambios, resumen}. Lo que falte o no
 * cuadre se arregla o se tira (y una planta que no venga se queda como estaba).
 */
export function leerPropuesta(respuesta, actual) {
  const bloque = (respuesta?.content || []).find(b => b?.type === 'tool_use' && b.name === HERRAMIENTA.name);
  if (!bloque) {
    if (respuesta?.stop_reason === 'max_tokens') throw new ErrorIA('La respuesta de la IA se cortó: el plano es muy grande para una vez', 'cortado');
    throw new ErrorIA('La IA no ha devuelto un plano', 'vacio');
  }
  const ent = bloque.input || {};
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && Number.isFinite(+v.replace(',', '.')) ? +v.replace(',', '.') : null);
  const plantas = actual.plantas.map(p => {
    const nueva = (Array.isArray(ent.plantas) ? ent.plantas : []).find(x => x?.id === p.id);
    if (!nueva || !Array.isArray(nueva.estancias)) return JSON.parse(JSON.stringify(p));
    const vistos = new Set();
    let n = 0;
    const estancias = [];
    for (const e of nueva.estancias) {
      const x = num(e?.x), y = num(e?.y), w = num(e?.w), h = num(e?.h);
      if ([x, y, w, h].some(v => v === null) || w < 0.3 || h < 0.3) continue;
      let id = typeof e.id === 'string' && e.id.trim() ? e.id.trim() : `ia${++n}`;
      while (vistos.has(id)) id = `${id}-${++n}`;
      vistos.add(id);
      const tipo = Object.hasOwn(TIPOS, e.tipo) ? e.tipo : (p.estancias.find(q => q.id === id)?.tipo || 'estar');
      const nombre = typeof e.nombre === 'string' && e.nombre.trim() ? e.nombre.trim().slice(0, 60) : (p.estancias.find(q => q.id === id)?.nombre || 'Estancia');
      estancias.push({ id, nombre, tipo, x: r2(x), y: r2(y), w: r2(w), h: r2(h), ...(typeof e.de === 'string' && e.de ? { de: e.de } : {}) });
    }
    // una pieza solo es pieza de una principal que esté en su planta
    for (const e of estancias) if (e.de && (!estancias.some(q => q.id === e.de && !q.de) || e.de === e.id)) delete e.de;
    return { ...JSON.parse(JSON.stringify({ ...p, estancias: [] })), estancias };
  });
  const cambios = (Array.isArray(ent.cambios) ? ent.cambios : [])
    .filter(c => c && typeof c.texto === 'string' && c.texto.trim())
    .map(c => ({ planta: ['sotano', 'baja', 'alta'].includes(c.planta) ? c.planta : 'baja', ids: Array.isArray(c.estancias) ? c.estancias.filter(i => typeof i === 'string') : [], tipo: 'ia', texto: c.texto.trim(), aplicado: true }));
  return { plano: { ...actual, plantas }, cambios, resumen: typeof ent.resumen === 'string' ? ent.resumen.trim() : '' };
}
