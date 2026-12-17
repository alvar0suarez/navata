// casa.js — la página del proyecto de la casa: resumen, plano, obra (calidades y
// partidas), energía y pasos. Todo se recalcula al momento y se guarda en el teléfono.

import { $, $$, toast, download, debounce, esc, today, uid } from '../util.js';
import { ESCENARIOS, GRUPOS, PARTIDAS, CALIDADES, PASOS, TIPOS, PLANO } from './modelo.js';
import { NIVELES, DECISIONES, IDEA_ESCENARIO, ORDEN, ORDENANZA, QUIEN, QUIEN_NOMBRE } from './explicaciones.js';
import { presupuesto, comprobaciones, costeCalidad, areaEstancia, enParcela, compararOferta, resumenPlano, fmtEur, fmtN, ponerTerreno, terrenoPuesto } from './calculo.js';
import { crearTerreno } from './terreno.js';
import { materialesDe } from './materiales.js';
import { distribucionesDe, guardarActual, usarDistribucion, borrarDistribucion, nombreDe } from './distribuciones.js';
import { cargar, guardar, estadoInicial, aJSON, deJSON, mezclar } from './estado.js';
import { crearPlano } from './plano.js';
import { energia } from './energia.js';
import { crearVistaEnergia } from './energia-vista.js';
import { crearVistaParcela } from './parcela-vista.js';
import { rumboLargo } from './parcela.js';
import { volumenDe, huecosDe } from './volumen.js';
import { mueblesDe, tabiquesDe } from './interior.js';
import { CAPAS, capasDe, anchosDePaso, tabiquesEnPlano, TEXTO_PASO, PASO } from './visor.js';
import { versionesDe, ultimaVersion, versionar, volverA, diferencias, lineasCambio, resumenCambios, mismoPlano } from './versiones.js';
import { calendario, finanzasDe, ticksEuros, eurosCorto, FASES, MES_OBRA, faseDe, primerMes, sobreEn, porAnios, palancas } from './pagos.js';
import { planDe, mesDe, textoMes, nombreMes, mesDeFecha } from './dinero.js';
import { patronesDe, deseosDe } from './patrones.js';
import { ahorroDe, alternarTarea, expedienteDe, PUEDES } from './ahorro.js';
import { enApk, puedeDictar, dictar, versionInstalada } from '../nativo.js';
import { vigilarErrores, informe as informeDiagnostico, marca as marcaDiagnostico, svgSuelto } from '../diagnostico.js';
import { PREPARAR, apunteDe, sePuedePreparar, preparadas, ponerNota, anadirDictado, alternarPreparar, notasDe } from './preparar.js';
import { planMantenimiento, mantenimientoDe, calendarioMantenimiento, frecuencia, MESES } from './mantenimiento.js';
import { vigilarApk, comprobarApk } from '../actualizacion.js';
import { PLANTILLAS, nuevaEstancia, duplicar, cambiarTam, mover, aOtraPlanta, pisadas } from './editor.js';
import { estanciaDe, piezasDe, recortar, sustituir, piezaNueva, quitarPieza, interseccion, cajaPiezas, areaPiezas } from './piezas.js';
import { revisar, resumen as resumenRevision, esRetoque } from './ajuste.js';
import { claveIA, guardarClaveIA, pareceClave, pedirIA, leerPropuesta, ESPERA_MAX } from './ia.js';
import { contexto as contextoConsultas, preguntasDe, porDestino, carta, marcarEnviada, responder, alternarIncluir,
  anadirPropia, quitarPropia, DESTINOS, DIAS_RECORDAR } from './consultas.js';
import { config as configPerfil, guardarConfig as guardarPerfil, conectado, sincronizarFichero, subirFicheros, aBase64,
  topografia, olvidarBases, canon, REPO_POR_DEFECTO } from '../perfil.js';

vigilarErrores();
let s = cargar();
// El terreno de tu levantamiento (Terreno › la topografía), para el vaciado y la parcela.
const leerTerreno = () => { try { ponerTerreno(crearTerreno(topografia.leer())); } catch { ponerTerreno(null); } };
leerTerreno();
let r = presupuesto(s);
let en = null;             // la energía se calcula al pedirla (pesa más que el presupuesto)
const energiaActual = () => (en ??= energia(s, r));
let vista = 'resumen';
let obra = 'calidades';    // la última que miraste de las dos de Obra
let planta = 'baja';
let seleccion = null;      // estancia elegida en el plano
let abierta = null;        // partida abierta en el presupuesto
let ofertaVista = 0;       // la oferta que se compara en el resumen
let anadirAbierto = false; // la lista de lo que se puede añadir, desplegada
let editando = false;      // el editor del plano, a pantalla completa
let revision = null;       // lo que propone la revisión (ajuste.js) o la IA: {plano, cambios, elegido, origen, alSalir}
let hoja = null;           // lo que se abre abajo en el editor: 'bocetos' | 'ia' | null
let iaPidiendo = null;     // la petición a la IA en marcha (AbortController)
const historia = { atras: [], adelante: [] }; // deshacer y rehacer en el editor (copias de las plantas)
let vista3d = null;        // la casa en 3D: se carga al abrirla (three.js pesa)
let cargando3d = null;
const pasosAbiertos = new Set();
// Desplegables que sobreviven al repintado: se leen del DOM justo antes de pintar
// (el evento «toggle» llega tarde, después de repintar, y los cerraría).
const expAbiertos = new Set();
const recordarAbiertos = raiz => {
  for (const d of raiz.querySelectorAll('details[data-exp]'))
    d.open ? expAbiertos.add(d.dataset.exp) : expAbiertos.delete(d.dataset.exp);
};
const abierto = id => expAbiertos.has(id) ? ' open' : '';

const esc_ = () => s.escenario;
const r2 = v => Math.round(v * 100) / 100;
const copia = o => JSON.parse(JSON.stringify(o));
const ETQ = { si: 'Sí', opcional: 'Opcional', no: 'No' };
const ESTADOS = ['pendiente', 'marcha', 'hecho'];
const ICONO = { pendiente: '○', marcha: '◐', hecho: '●' };
const partida = id => PARTIDAS.find(p => p.id === id);
const plantaActual = () => s.plano.plantas.find(p => p.id === planta);
const estanciaElegida = () => plantaActual()?.estancias.find(e => e.id === seleccion) || null;
const numero = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };

// ── guardar y recalcular ──
const guardarLuego = debounce(() => {
  if (!guardar(s)) toast('No se pudo guardar en el teléfono');
  $('#save-state').classList.remove('busy');
}, 400);

function recalcular() {
  r = presupuesto(s);
  en = null;
  if (!mismoPlano(ultimaVersion(s)?.plano, s.plano)) versionarLuego();
  $('#save-state').classList.add('busy');
  guardarLuego();
  cabecera();
  sincronizarLuego();
}

// ══════════════════ TUS DATOS EN GITHUB ══════════════════
// Se suben solos poco después de cada cambio, y se traen al abrir y al volver.
// El escenario y el historial de versiones no cuentan para saber si el proyecto está
// sin tocar: en un móvil nuevo, la versión de partida que guarda la app al abrir no
// puede hacer que se funda lo de partida con lo de GitHub (ganaría lo de partida).
const sinEscenario = o => { const { escenario, versiones, ...resto } = o; return resto; };
const sinTocar = () => canon(sinEscenario(s)) === canon(sinEscenario(estadoInicial()));
const casaLocal = {
  origen: enApk() ? 'el móvil' : 'la web',
  // Un proyecto sin tocar no tiene nada que defender: en un móvil nuevo se trae
  // lo de GitHub entero, en vez de fundirlo con los valores de partida.
  leer: () => (sinTocar() ? undefined : s),
  escribir: valor => {
    s = mezclar(valor);
    seleccion = null;
    guardar(s);
    r = presupuesto(s);
    en = null;
    pintar();
  },
};
let sincronizando = false;
let otraVez = null; // lo que se pidió con una sincronización en marcha: 'auto' o 'manual'
const sincronizarLuego = debounce(() => sincronizar(), 20000);

async function sincronizar(manual = false) {
  let cfg = configPerfil();
  if (!conectado(cfg)) return;
  if (!navigator.onLine) { if (manual) toast('Sin conexión: se sincronizará al volver'); return; }
  // Pedida con otra en marcha, va justo al acabar esa, no a los 20 s: al salir de la app
  // nada espera 20 s (Android duerme los temporizadores) y lo último no se subía.
  if (sincronizando) { otraVez = manual || otraVez === 'manual' ? 'manual' : 'auto'; return; }
  sincronizando = true;
  pintarEstadoSync('Sincronizando…');
  try {
    const casa = await sincronizarFichero(cfg, 'casa', casaLocal);
    const topo = await sincronizarFichero(cfg, 'topografia', topografia);
    if (topo.traido) { leerTerreno(); recalcular(); pintar(); }
    cfg = { ...configPerfil(), ultima: new Date().toISOString(), error: null };
    guardarPerfil(cfg);
    if (casa.conflictos + topo.conflictos) toast('Había cambios en los dos lados: gana este teléfono y lo otro queda guardado en GitHub', 4000);
    else if (casa.traido) toast('Traído de GitHub');
    else if (manual) toast('Sincronizado');
  } catch (e) {
    guardarPerfil({ ...configPerfil(), error: e.message || 'No se pudo sincronizar' });
    if (manual) toast(e.message || 'No se pudo sincronizar', 3500);
  } finally {
    sincronizando = false;
    pintarEstadoSync();
    if (otraVez) { const m = otraVez === 'manual'; otraVez = null; sincronizar(m); }
  }
}

function textoEstadoSync() {
  const c = configPerfil();
  if (!conectado(c)) return 'sin conectar';
  if (c.error) return 'error';
  if (!c.ultima) return 'pendiente';
  const min = Math.round((Date.now() - new Date(c.ultima)) / 60000);
  return min < 1 ? 'al día' : min < 60 ? `hace ${min} min` : `hace ${Math.round(min / 60)} h`;
}
function pintarEstadoSync(texto) {
  const b = $('#sync-estado');
  if (b) b.textContent = texto || textoEstadoSync();
  const err = $('#sync-error');
  if (err) err.textContent = configPerfil().error || '';
}

function syncHTML() {
  const c = configPerfil();
  if (conectado(c)) return `<div class="card">
      <div class="card-head"><h2>Tus datos en GitHub</h2><span class="badge" id="sync-estado">${textoEstadoSync()}</span></div>
      <p class="hint">Se suben solos a <b>${esc(c.repo)}</b> poco después de cada cambio, y se traen al abrir. Van la casa y la
        topografía (sin las fotos). Con el mismo token, el APK se actualiza solo.</p>
      <p class="hint" id="sync-error" style="color:var(--warn)">${esc(c.error || '')}</p>
      <div class="btn-row"><button class="primary" id="sync-ya">Sincronizar ahora</button>
        <button class="ghost" id="sync-salir">Desconectar</button></div>
    </div>`;
  return `<div class="card">
      <div class="card-head"><h2>Tus datos en GitHub</h2><span class="badge" id="sync-estado">sin conectar</span></div>
      <p class="hint">Para tenerlos en cualquier móvil y que Claude pueda leerlos y trabajar con ellos: un repositorio
        <b>privado</b> tuyo y un token que solo pueda escribir en él. El token se queda en este dispositivo.</p>
      <label>Repositorio<input type="text" id="sync-repo" value="${esc(c.repo || REPO_POR_DEFECTO)}" autocapitalize="off" spellcheck="false"></label>
      <label style="margin-top:8px">Token<input type="password" id="sync-token" placeholder="github_pat_…" autocomplete="off" spellcheck="false"></label>
      <div class="btn-row" style="margin-top:8px"><button class="primary" id="sync-conectar">Conectar</button></div>
    </div>`;
}

function cabecera() {
  const t = r.resumen[esc_()];
  $('#sub').textContent = `${fmtEur(t.total)} · ${ESCENARIOS[esc_()].nombre.toLowerCase()} · ${fmtN(t.m2)} €/m²`;
}

// ── piezas comunes ──
const fila = (k, v, id = '') => `<div class="fila"><span>${k}</span><span${id ? ` id="${id}"` : ''}>${v}</span></div>`;
const segEscenario = () => `<div class="seg seg-esc">${ESCENARIOS.map((x, i) =>
  `<button data-esc="${i}" class="${i === esc_() ? 'on' : ''}">${x.nombre}</button>`).join('')}</div>`;

/**
 * Qué compras en cada escenario, de Contenida a Alta, con lo que cuesta en cada
 * uno (si se pasa «importe»), lo que de verdad cambia y lo que dice la norma.
 */
function nivelesHTML(id, importe) {
  const nv = NIVELES[id];
  if (!nv) return '';
  const e = esc_();
  const igual = nv.cont === nv.rec && nv.rec === nv.alta;
  const cuerpo = igual
    ? `<div class="nivel on"><div class="nivel-cab"><b>Igual en los tres escenarios</b>${importe
        ? `<span>${ORDEN.map(i => importe(i)).join(' · ')}</span>` : ''}</div><p>${esc(nv.rec)}</p></div>`
    : ORDEN.map(i => {
        const x = ESCENARIOS[i];
        return `<div class="nivel${i === e ? ' on' : ''}" data-nivel="${x.id}">
          <div class="nivel-cab"><b>${x.nombre}</b>${importe ? `<span>${importe(i)}</span>` : ''}</div>
          <p>${esc(nv[x.id])}</p></div>`;
      }).join('');
  return `<div class="niveles">${cuerpo}</div>
    ${nv.clave ? `<p class="nota-clave">${esc(nv.clave)}</p>` : ''}
    ${nv.norma ? `<p class="nota-norma">${esc(nv.norma)}</p>` : ''}`;
}

/** Lo que cuesta una partida en un escenario, aunque esté fuera del presupuesto. */
const importeDe = (l, i) => l.porcentaje ? l.importes[i] : l.cantidad * l.efectivo[i];
const importePartida = l => i => l.porcentaje ? fmtEur(l.importes[i])
  : l.cantidad === 1 && l.p.ud === 'ud' ? fmtEur(importeDe(l, i))
  : `${fmtEur(l.efectivo[i])}/${l.p.ud} · ${fmtEur(importeDe(l, i))}`;

function barra(l) {
  const pc = l.max ? l.valor / l.max * 100 : 0;
  const cls = !l.ok ? 'mal' : pc >= 97 ? 'justa' : 'ok';
  return `<div class="barra ${cls}">
    <div class="barra-txt"><span>${l.titulo}${l.ok ? '' : ': te pasas'}</span>
      <span>${fmtN(l.valor, 1)} de ${fmtN(l.max, 1)} ${l.unidad}</span></div>
    <div class="barra-fondo"><div style="width:${Math.min(100, pc).toFixed(1)}%"></div></div>
    ${l.detalle ? `<p class="hint">${l.detalle}</p>` : ''}</div>`;
}

// ══════════════════ RESUMEN ══════════════════
function energiaResumen() {
  const x = energiaActual(), a = x.anual;
  return `<div class="card">
      <div class="card-head"><h2>Energía</h2><button class="ghost mini" data-ir="energia">Ver</button></div>
      <div class="filas">
        ${fila('Gastarás al año', `${fmtN(a.consumo)} kWh`)}
        ${fila('Te da el tejado', x.kWp ? `${fmtN(a.produccion)} kWh · ${fmtN(x.kWp, 1)} kWp` : 'sin teja solar')}
        ${fila('Lo cubre tu tejado', `${Math.round(a.autosuficiencia * 100)} %`)}
        ${fila('Pagarás de luz', `${fmtEur(a.neto)} al año · ahorras ${fmtEur(x.dinero.ahorro)}`)}
      </div>
    </div>`;
}

const ICONO_NORMA = { ok: '✓', aviso: '!', mal: '✕' };

/** Tu estimación frente a lo que te han ofrecido, apartado por apartado. */
function ofertasHTML(e) {
  const ofertas = s.ofertas || [];
  if (!ofertas.length) return '';
  const i = Math.min(ofertaVista, ofertas.length - 1);
  const o = ofertas[i];
  const c = compararOferta(r, e, o);
  const fecha = o.fecha ? new Date(o.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const dif = v => v > 0.5 ? `<span class="dif mas">+${fmtEur(v)}</span>` : v < -0.5 ? `<span class="dif menos">−${fmtEur(-v)}</span>` : '';
  return `<div class="card" data-verify="ofertas">
    <div class="card-head"><h2>Frente a lo que te han ofrecido</h2></div>
    ${ofertas.length > 1 ? `<div class="seg seg-mini" data-oferta>${ofertas.map((x, k) =>
      `<button data-v="${k}" class="${k === i ? 'on' : ''}">${esc(x.corto || x.quien)}</button>`).join('')}</div>` : ''}
    <p class="hint"><b>${esc(o.quien)}</b>${fecha ? ` · ${fecha}` : ''}${o.que ? `. ${esc(o.que)}` : ''}</p>
    <div class="cmp"><div class="cmp-fila cmp-cab"><span></span><span>Tu estimación</span><span>Su cifra</span></div>
      ${c.filas.map(f => `<div class="cmp-fila${f.oferta ? '' : f.dentro ? ' dentro' : ' falta'}" data-apartado="${f.id}">
        <span>${esc(f.nombre)}${f.lineas.length ? `<small>${f.lineas.map(l => esc(l.concepto)).join(' · ')}</small>` : ''}</span>
        <span>${f.app ? fmtEur(f.app) : '—'}</span><span>${f.oferta ? fmtEur(f.oferta) : f.dentro ? 'dentro' : 'no viene'}</span></div>`).join('')}
      <div class="cmp-fila cmp-total"><span>Total</span><span>${fmtEur(c.app)}</span><span>${fmtEur(c.total)}</span></div>
    </div>
    <p class="hint">Diferencia: ${dif(c.diferencia) || 'ninguna'}${c.faltan.length ? `. Lo que tu estimación tiene y su cifra no trae: ${c.faltan.map(f => `${f.nombre} (${fmtEur(f.app)})`).join(', ')}.` : '.'}
      ${c.filas.some(f => f.dentro) ? ' «Dentro»: va incluido en otra línea de su cifra.' : ''}</p>
    ${c.m2Casa.app && c.m2Casa.oferta ? `<p class="hint">Solo la casa, por m² construido y sin IVA: ${fmtN(c.m2Casa.oferta)} €/m² en su cifra, ${fmtN(c.m2Casa.app)} €/m² en tu estimación (${ESCENARIOS[e].nombre}).</p>` : ''}
    ${o.notas ? `<p class="nota-clave">${esc(o.notas)}</p>` : ''}
  </div>`;
}

// ── cómo lo pagas: tus ahorros, el préstamo y el calendario de pagos ──
/** La gráfica de lo pagado frente a lo que tienes, mes a mes (SVG, se adapta al ancho). */
function graficaPagos(c) {
  const W = 360, H = 190, m = { l: 46, r: 12, t: 10, b: 24 };
  const n = c.meses;
  const max = Math.max(...c.pagado, ...c.disponible, c.tope || 0, 1);
  const ticks = ticksEuros(max);
  const top = ticks[ticks.length - 1];
  const x = i => m.l + (W - m.l - m.r) * (n > 1 ? i / (n - 1) : 0);
  const y = v => m.t + (H - m.t - m.b) * (1 - v / top);
  const linea = vs => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  // lo que falta: el área entre las dos líneas, donde lo pagado va por encima
  let hueco = '';
  for (let i = 0; i < n - 1; i++) {
    const a = c.falta[i], b = c.falta[i + 1];
    if (a <= 0 && b <= 0) continue;
    hueco += `<path class="gp-falta" d="M${x(i).toFixed(1)} ${y(c.pagado[i]).toFixed(1)} L${x(i + 1).toFixed(1)} ${y(c.pagado[i + 1]).toFixed(1)} L${x(i + 1).toFixed(1)} ${y(c.disponible[i + 1]).toFixed(1)} L${x(i).toFixed(1)} ${y(c.disponible[i]).toFixed(1)} Z"/>`;
  }
  const obra = FASES.find(f => f.id === 'sotano').desde;
  return `<div class="grafica-pagos" data-verify="grafica-pagos" data-meses="${n}">
    <div class="gp-leyenda"><span><i class="k-pagado"></i>Lo que llevas pagado</span><span><i class="k-tienes"></i>Lo que tienes: ahorros y banco</span><span><i class="k-falta"></i>Te falta</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Lo pagado frente a lo que tienes, mes a mes">
      ${ticks.map(v => `<line class="gp-rej" x1="${m.l}" x2="${W - m.r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="gp-eje" x="${m.l - 6}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${eurosCorto(v)}</text>`).join('')}
      ${c.tope ? `<line class="gp-tope" x1="${m.l}" x2="${W - m.r}" y1="${y(c.tope).toFixed(1)}" y2="${y(c.tope).toFixed(1)}"/><text class="gp-eje" x="${W - m.r}" y="${(y(c.tope) - 4).toFixed(1)}" text-anchor="end">tu tope</text>` : ''}
      <line class="gp-obra" x1="${x(obra).toFixed(1)}" x2="${x(obra).toFixed(1)}" y1="${m.t}" y2="${H - m.b}"/><text class="gp-eje" x="${(x(obra) + 4).toFixed(1)}" y="${m.t + 9}">empieza la obra</text>
      ${hueco}
      <path class="gp-tienes" d="${linea(c.disponible)}"/>
      <path class="gp-pagado" d="${linea(c.pagado)}"/>
      <circle class="gp-fin gp-pagado-fin" cx="${x(n - 1).toFixed(1)}" cy="${y(c.pagado[n - 1]).toFixed(1)}" r="4"/>
      <circle class="gp-fin gp-tienes-fin" cx="${x(n - 1).toFixed(1)}" cy="${y(c.disponible[n - 1]).toFixed(1)}" r="4"/>
      ${[0, 6, 12, 18].filter(i => i < n).map(i => `<text class="gp-eje" x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${c.plan ? mesCorto(c.plan.inicio + i) : i ? `mes ${i}` : 'hoy'}</text>`).join('')}
      <line class="gp-cursor" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/>
      <rect class="gp-toque" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/>
    </svg>
    <div class="gp-tip" hidden></div>
  </div>`;
}

let calendarioActual = null;
// Cada mes de los pagos: con plan, su fecha; sin él, contado desde hoy.
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const mesCorto = i => `${MES_CORTO[i % 12]} ${Math.floor(i / 12)}`;
const mayus = t => t.charAt(0).toUpperCase() + t.slice(1);
const mesDePago = (c, i) => (c.plan ? mayus(nombreMes(c.plan.inicio + i)) : i ? `Mes ${i}` : 'Hoy');
const pctTxt = v => `${(Math.round(v * 10000) / 100).toLocaleString('es-ES')} %`;
const aniosMeses = n => {
  const a = Math.floor(n / 12), m = n % 12;
  return [a ? `${a} año${a > 1 ? 's' : ''}` : '', m ? `${m} mes${m > 1 ? 'es' : ''}` : ''].filter(Boolean).join(' y ');
};

function dineroHTML(e) {
  const p = planDe(s);
  return p ? dineroPlanHTML(e, p) : dineroManualHTML(e);
}

function pagosMesHTML(c) {
  return `<details class="exp" data-exp="pagos-mes"${abierto('pagos-mes')}><summary>Los pagos, mes a mes</summary>
      <div class="pagos-mes">${Array.from({ length: c.meses }, (_, i) => i).filter(i => c.porMes[i] > 0).map(i => {
        const ps = c.pagos.filter(p => p.mes === i);
        const juntos = Object.values(ps.reduce((o, p) => { (o[p.concepto] ??= { concepto: p.concepto, importe: 0 }).importe += p.importe; return o; }, {}));
        return `<div class="pm"><div class="pm-cab"><b>${mesDePago(c, i)}</b><span>${fmtEur(c.porMes[i])}</span></div>
          ${juntos.map(p => `<div class="pm-l"><span>${esc(p.concepto)}</span><span>${fmtEur(p.importe)}</span></div>`).join('')}
          ${c.banco[i] > 0 ? `<div class="pm-l pm-banco"><span>El banco da</span><span>${fmtEur(c.banco[i])}</span></div>` : ''}</div>`;
      }).join('')}</div>
    </details>`;
}

function dineroManualHTML(e) {
  const f = finanzasDe(s);
  const c = calendarioActual = calendario(s, r);
  const num = k => `<label>${{ propios: 'Tus ahorros', prestamo: 'Préstamo', tope: 'Tu tope' }[k]}<input type="text" inputmode="numeric" data-fin="${k}" value="${f[k] ? fmtN(f[k]) : ''}" placeholder="—"></label>`;
  const conTodo = c.propios + c.prestamo;
  const estado = c.final > 0 ? 'mal' : 'ok';
  return `<div class="card dinero" data-verify="dinero" data-modo="mano">
    <h2>Cómo lo pagas</h2>
    <div class="fin-campos">${num('propios')}${num('prestamo')}${num('tope')}</div>
    <div class="filas">
      ${fila(`Lo que cuesta (${esc(ESCENARIOS[e].nombre.toLowerCase())})`, fmtEur(c.total))}
      ${fila('Tus ahorros más el préstamo', fmtEur(conTodo))}
      ${fila(`<b>${c.final > 0 ? 'Te falta' : 'Te sobra'}</b>`, `<b class="fin-${estado}" data-fin-final="${c.final}">${fmtEur(Math.abs(c.final))}</b>`)}
      ${c.sobreTope !== null ? fila(c.sobreTope > 0 ? 'Por encima de tu tope' : 'Por debajo de tu tope', fmtEur(Math.abs(c.sobreTope))) : ''}
    </div>
    ${c.peor.importe > 0 ? `<p class="fin-peor" data-fin-peor="${c.peor.importe}">En el peor momento, el mes ${c.peor.mes} (${esc(c.peor.fase.nombre.toLowerCase())}), te faltan <b>${fmtEur(c.peor.importe)}</b>: el banco se guarda el ${fmtN(c.retencion * 100)} % del préstamo hasta el final.</p>` : ''}
    ${c.pedido > c.totalObra ? `<p class="hint">El banco no presta más que la obra: de los ${fmtEur(c.pedido)}, cuenta ${fmtEur(c.prestamo)}.</p>` : ''}
    ${graficaPagos(c)}
    <p class="hint">Antes de que el banco dé nada (proyecto, licencia, notaría y seguros) pagas ${fmtEur(c.antesDelBanco)} de tu bolsillo. Fechas y repartos orientativos: anteproyecto y licencia, unos 8 meses; la obra, unos 12. El banco paga contra certificaciones de obra. Los honorarios, la licencia y la notaría van con tus ahorros.</p>
    ${pagosMesHTML(c)}
    ${s.finanzas?.plan
      ? `<div class="btn-row"><button class="ghost mini" data-plan-usar>Usar tu plan de dinero</button></div>`
      : `<p class="hint">Con un plan (lo que ahorras al mes, lo que te dan, tu sueldo) se sabe cuándo llega el dinero y cuánto puedes gastar.</p>
        <div class="btn-row"><button class="ghost mini" data-plan-crear>Hacer un plan de dinero</button></div>`}
  </div>`;
}

// ── el plan de dinero (dinero.js): lo que tienes mes a mes, cuándo llega y qué lo acerca ──
// Lo que cuesta calcular (la fecha, cada año, las palancas) se guarda mientras no cambie
// nada de lo que lo mueve: tu dinero, el escenario, el presupuesto y el mes en curso.
const memoPlan = new Map();
function plCalc(nombre, fn) {
  const e = esc_();
  const k = nombre + JSON.stringify([s.finanzas, e, r.resumen[e], r.subtotales.vivienda[e], r.subtotales.sotano[e],
    r.subtotales.exterior[e], s.supuestos.ivaObra, mesDeFecha()]);
  if (!memoPlan.has(k)) { if (memoPlan.size > 60) memoPlan.clear(); memoPlan.set(k, fn()); }
  return memoPlan.get(k);
}
/** Cuándo se cuenta que empiezas: el mes que pusiste o, si no, lo más pronto que llega (este mes, si no llega). */
function inicioPlan(p) {
  const pm = plCalc('primer', () => primerMes(s, r, { plan: p }));
  return { pm, I: p.inicio ?? pm ?? Math.max(mesDeFecha(), p.hoy), fijado: p.inicio !== null };
}

/** Los campos del plan, por grupos. fin: van en s.finanzas, no en el plan (los usa también lo de a mano). */
const CAMPOS_PLAN = [
  { grupo: 'Lo tuyo', campos: [
    { k: 'ahorroHoy', t: 'Ahorrado para la casa', tipo: 'eur', corto: 'lo ahorrado' },
    { k: 'hoy', t: 'A fecha de', tipo: 'mes', corto: 'la fecha de lo ahorrado' },
    { k: 'ahorroMes', t: 'Ahorras al mes', tipo: 'eur', corto: 'lo que ahorras al mes' },
    { k: 'ahorroDesde', t: 'Desde', tipo: 'mes', corto: 'desde cuándo ahorras' },
    { k: 'donacion', t: 'Te dan (al empezar)', tipo: 'eur', corto: 'lo que te dan' },
    { k: 'colchon', t: 'Colchón, que no se toca', tipo: 'eur', corto: 'el colchón' },
  ] },
  { grupo: 'Tu sueldo y lo que debes', campos: [
    { k: 'netoMes', t: 'Sueldo neto al mes', tipo: 'eur', corto: 'el sueldo neto' },
    { k: 'otrasCuotas', t: 'Otro préstamo: cuota', tipo: 'eur', corto: 'la cuota del otro préstamo' },
    { k: 'otrasSaldo', t: 'Lo que queda por pagar', tipo: 'eur', corto: 'lo que queda del otro préstamo' },
    { k: 'otrasHasta', t: 'Sin cuota desde', tipo: 'mes', corto: 'cuándo se acaba el otro préstamo' },
  ], marcas: [
    { k: 'cancelar', t: 'Cancelarlo con tus ahorros al firmar la hipoteca' },
    { k: 'cuotaAlAhorro', t: 'Cuando se acabe, lo que pagabas va al ahorro' },
  ] },
  { grupo: 'La hipoteca', campos: [
    { k: 'tipo', t: 'Interés', tipo: 'pct', corto: 'el interés' },
    { k: 'anios', t: 'Años', tipo: 'num', corto: 'los años' },
    { k: 'endeudamiento', t: 'Parte del sueldo para cuotas', tipo: 'pct', corto: 'la parte del sueldo para cuotas' },
    { k: 'retencion', t: 'Se guarda hasta el final', tipo: 'pct', fin: true, corto: 'lo que retiene el banco' },
    { k: 'prestamoFirme', t: 'Lo que da en firme (oferta)', tipo: 'eur', corto: 'la oferta en firme' },
    { k: 'bancoDice', t: 'Lo que te dijo de palabra', tipo: 'eur', corto: 'lo que dijo el banco' },
  ] },
  { grupo: 'La obra', campos: [
    { k: 'subidaObra', t: 'Sube cada año que esperas', tipo: 'pct', corto: 'la subida de la obra' },
    { k: 'tope', t: 'Tu tope', tipo: 'eur', fin: true, corto: 'tu tope' },
  ] },
];
const CAMPO_PLAN = Object.fromEntries(CAMPOS_PLAN.flatMap(g => g.campos).map(c => [c.k, c]));
CAMPO_PLAN.inicio = { k: 'inicio', tipo: 'mes', corto: 'cuándo empiezas' };

const valorCampo = (c, v) => (v === null || v === undefined ? ''
  : c.tipo === 'mes' ? textoMes(v)
  : c.tipo === 'pct' ? (Math.round(v * 10000) / 100).toLocaleString('es-ES')
  : c.tipo === 'eur' ? fmtN(v)
  : String(v));
/** Lo escrito en un campo, en su unidad: euros redondos, tanto por uno, 'AAAA-MM'; null si está vacío o no se entiende. */
function leerCampo(c, texto) {
  const t = String(texto ?? '').trim().replace(/\u2212/g, '-');
  if (c.tipo === 'mes') return mesDe(t) === null ? null : t;
  const n = numero(c.tipo === 'pct' ? t.replace(/[\s%]/g, '') : t.replace(/\./g, '').replace(/[\s€]/g, ''));
  if (n === null) return null;
  return c.tipo === 'pct' ? n / 100 : c.tipo === 'eur' ? Math.round(n) : n;
}

function planFormHTML(p) {
  const f = finanzasDe(s);
  const val = c => (c.fin ? f[c.k] : p[c.k]);
  const marca = c => (p.porConfirmar.includes(c.k) ? 'por confirmar' : c.k === 'otrasHasta' && p.otrasHastaCalculado ? 'calculado' : '');
  const campo = c => {
    const m = marca(c);
    const tipo = c.tipo === 'mes' ? 'type="month"' : `type="text" inputmode="${c.tipo === 'pct' ? 'decimal' : 'numeric'}"`;
    return `<label${m ? ' class="por-confirmar"' : ''}><span>${esc(c.t)}${c.tipo === 'pct' ? ' (%)' : ''}${m ? ` <small>${m}</small>` : ''}</span>
      <input ${tipo} ${c.fin ? 'data-fin' : 'data-plan'}="${c.k}" value="${esc(valorCampo(c, val(c)))}" placeholder="—"></label>`;
  };
  return `<div class="fin-plan" data-verify="fin-plan">
    ${CAMPOS_PLAN.map(g => `<h3>${g.grupo}</h3><div class="fin-campos fin-campos2">${g.campos.map(campo).join('')}</div>
      ${(g.marcas || []).map(m => `<label class="chk"><input type="checkbox" data-plan="${m.k}"${p[m.k] ? ' checked' : ''}> ${esc(m.t)}</label>`).join('')}`).join('')}
    <p class="hint">Todo en euros de hoy: sin subidas de sueldo ni de precios, salvo la de la obra si la pones. «Por confirmar»:
      una estimación pendiente de comprobar (con tu nómina, tus gastos o el banco); al cambiarla, deja de estarlo. Con una
      oferta en firme, manda la oferta.</p>
    <div class="btn-row"><button class="ghost mini" data-plan-apagar>Volver a las cifras a mano</button></div>
  </div>`;
}

/**
 * Si al final sobra, por qué no llega antes: el mes más justo va antes del final (lo
 * que se guarda el banco lo suelta en el último mes).
 */
function justoHTML(c) {
  if (!(c.final < 0)) return '';
  let j = 0;
  for (let i = 1; i < c.meses; i++) if (c.disponible[i] - c.pagado[i] < c.disponible[j] - c.pagado[j]) j = i;
  const margen = c.disponible[j] - c.pagado[j];
  if (j === c.meses - 1 || margen >= -c.final) return '';
  return `<p class="hint" data-fin-justo="${c.plan.inicio + j}">Lo que sobra llega al final, cuando el banco suelta lo que se guarda
    (el ${fmtN(c.retencion * 100)} %). El mes más justo es ${nombreMes(c.plan.inicio + j)} (${esc(faseDe(j).nombre.toLowerCase())}),
    con ${fmtEur(margen)} de margen: por eso no llega antes.</p>`;
}

/** De dónde sale lo que presta el banco y qué cuota queda. */
function cuotaTxt(p, c) {
  const q = c.plan, cap = q.capacidad;
  if (!cap.firme && !(p.netoMes > 0)) return 'Pon tu sueldo neto en «Tu plan» para saber lo que te presta el banco.';
  const cuota = c.prestamo > 0 ? `una cuota de ${fmtEur(q.cuota)} al mes` : 'nada';
  const parte = q.parteSueldo !== null && c.prestamo > 0 && (cap.firme || Math.abs(q.parteSueldo - p.endeudamiento) > 0.005)
    ? `, el ${pctTxt(q.parteSueldo)} de tu sueldo${q.otrasDespues ? ' con el otro préstamo' : ''}` : '';
  return cap.firme
    ? `Lo que el banco te da por escrito: ${cuota}${parte}.`
    : `El banco presta lo que cabe en el ${pctTxt(p.endeudamiento)} de tu sueldo neto${cap.otras ? `, menos los ${fmtEur(cap.otras)} al mes del otro préstamo` : ''}, al ${pctTxt(p.tipo)} y ${fmtN(p.anios)} años: ${cuota}${parte}.`;
}

function dineroPlanHTML(e, p) {
  const { pm, I, fijado } = inicioPlan(p);
  const c = calendarioActual = calendario(s, r, { inicio: I, plan: p });
  const q = c.plan, cap = q.capacidad;
  const estado = c.final > 0 ? 'mal' : 'ok';
  const conf = p.porConfirmar.filter(k => CAMPO_PLAN[k]);
  const distinto = p.bancoDice && !p.prestamoFirme && Math.abs(p.bancoDice - cap.capital) > 0.1 * p.bancoDice;
  const peor = c.peor.importe > Math.max(0, c.final);
  return `<div class="card dinero" data-verify="dinero" data-modo="plan">
    <h2>Cómo lo pagas</h2>
    <div class="fin-cuando">
      ${pm !== null
        ? `<p>Lo más pronto que llega: <b data-fin-pronto="${textoMes(pm)}">${nombreMes(pm)}</b>${pm > Math.max(mesDeFecha(), p.hoy) ? `, dentro de ${aniosMeses(pm - Math.max(mesDeFecha(), p.hoy))}` : ''}.</p>`
        : `<p class="fin-mal" data-fin-pronto="">Con este plan, esta casa no llega en 20 años.</p>`}
      <div class="fin-inicio">
        <label>Empiezas (encargas el anteproyecto)<input type="month" data-plan="inicio" value="${textoMes(I)}"></label>
        ${fijado && pm !== null && I !== pm ? '<button class="ghost mini" data-plan-pronto>Lo antes posible</button>' : ''}
      </div>
      <p class="hint">Firmas la hipoteca y empieza la obra en ${nombreMes(q.firma)}; acabas en ${nombreMes(q.fin)}.${fijado ? '' : ' Sin fecha puesta, se cuenta lo más pronto que llega.'}</p>
    </div>
    ${conf.length ? `<p class="hint fin-estim" data-fin-estim="${conf.length}">Con estimaciones por confirmar: ${conf.map(k => CAMPO_PLAN[k].corto).join(', ')}. Se cambian en «Tu plan».</p>` : ''}
    <div class="filas">
      ${fila(`Lo que cuesta (${esc(ESCENARIOS[e].nombre.toLowerCase())}${q.escala > 1.0005 ? `, con la obra un ${pctTxt(q.escala - 1)} más cara` : ''})`, fmtEur(c.total))}
      ${fila('Lo ahorrado al empezar', fmtEur(q.ahorro))}
      ${q.donacion ? fila('Lo que te dan', fmtEur(q.donacion)) : ''}
      ${q.colchon ? fila('El colchón, que no se toca', `−${fmtEur(q.colchon)}`) : ''}
      ${q.ahorroObra ? fila('Lo que ahorras durante la obra', fmtEur(q.ahorroObra)) : ''}
      ${q.intereses ? fila('Intereses mientras dura la obra', `−${fmtEur(q.intereses)}`) : ''}
      ${q.saldoCancelado ? fila('Cancelar el otro préstamo', `−${fmtEur(q.saldoCancelado)}`) : ''}
      ${fila(`Te presta el banco${cap.firme ? ' (en firme)' : ''}`, `<span data-fin-prestamo="${c.prestamo}">${fmtEur(c.prestamo)}</span>`)}
      ${fila(`<b>${c.final > 0 ? 'Te falta' : 'Te sobra'}</b>`, `<b class="fin-${estado}" data-fin-final="${c.final}">${fmtEur(Math.abs(c.final))}</b>`)}
      ${c.sobreTope !== null ? fila(c.sobreTope > 0 ? 'Por encima de tu tope' : 'Por debajo de tu tope', fmtEur(Math.abs(c.sobreTope))) : ''}
    </div>
    <p class="hint">${cuotaTxt(p, c)}</p>
    ${distinto ? `<p class="fin-peor" data-fin-banco="${p.bancoDice}">De palabra, un banco te habló de ${fmtEur(p.bancoDice)}; con tu sueldo salen ${fmtEur(cap.capital)}. Hasta tenerlo por escrito, cuenta con lo segundo: pide un estudio de viabilidad.</p>` : ''}
    ${justoHTML(c)}
    ${peor ? `<p class="fin-peor" data-fin-peor="${c.peor.importe}">En el peor momento, ${nombreMes(q.inicio + c.peor.mes)} (${esc(c.peor.fase.nombre.toLowerCase())}), te faltan <b>${fmtEur(c.peor.importe)}</b>${c.peor.mes >= MES_OBRA && c.retencion > 0 ? `: el banco se guarda el ${fmtN(c.retencion * 100)} % del préstamo hasta el final` : ': todavía no ha dado nada el banco'}.</p>` : ''}
    ${c.pedido > c.totalObra ? `<p class="hint">El banco no presta más que la obra: de los ${fmtEur(c.pedido)} que cabrían, cuenta ${fmtEur(c.prestamo)}.</p>` : ''}
    ${graficaPagos(c)}
    <p class="hint">Antes de que el banco dé nada (proyecto, licencia, notaría y seguros) pagas ${fmtEur(c.antesDelBanco)} de lo tuyo. Fechas y repartos orientativos: anteproyecto y licencia, unos 8 meses; la obra, unos 12. El banco paga contra certificaciones de obra y, mientras dura, pagas solo los intereses de lo que ya ha dado.</p>
    ${pagosMesHTML(c)}
    ${perezoso('fin-anios', 'Si empiezas en enero de cada año')}
    ${perezoso('fin-palancas', 'Qué lo acerca')}
    ${perezoso('fin-casas', 'Cuándo llega cada distribución')}
    <details class="exp" data-exp="fin-plan"${abierto('fin-plan')}><summary>Tu plan${conf.length ? ` · ${conf.length} por confirmar` : ''}</summary>${planFormHTML(p)}</details>
  </div>`;
}

// Lo que tarda en calcularse va en desplegables que se rellenan al abrirlos.
const perezoso = (id, titulo) => `<details class="exp" data-exp="${id}"${abierto(id)}><summary>${titulo}</summary>
  <div class="fin-mas" data-perezoso="${id}">${expAbiertos.has(id) ? PEREZOSOS[id]() : ''}</div></details>`;
const PEREZOSOS = {
  'fin-anios': () => {
    const p = planDe(s);
    if (!p) return '';
    const xs = plCalc('anios', () => porAnios(s, r, { plan: p }));
    return `<div class="fin-tabla" data-verify="fin-anios">
      <div class="ft-cab"><span>Si empiezas en</span><span>Puedes gastar</span><span>Cuesta</span></div>
      ${xs.map(x => `<div class="ft-l${x.sobre >= x.coste ? ' ok' : ''}" data-mes="${textoMes(x.mes)}"><span>${nombreMes(x.mes)}</span><span>${fmtEur(x.sobre)}</span><span>${fmtEur(x.coste)}</span></div>`).join('')}
    </div>
    <p class="hint">Lo que puedes gastar, todo incluido, para que llegue el dinero todos los meses: lo tuyo de entonces y lo que te prestaría
      el banco. ${p.subidaObra ? `La casa sube un ${pctTxt(p.subidaObra)} cada año.` : 'La casa cuesta lo mismo cada año: no has puesto subida de la obra.'}</p>`;
  },
  'fin-palancas': () => {
    const p = planDe(s);
    if (!p) return '';
    const { pm, I } = inicioPlan(p);
    const xs = plCalc(`palancas${I}`, () => palancas(s, r, I));
    const sobre = plCalc(`sobre${I}`, () => sobreEn(s, r, I, { plan: p }));
    const orden = [...xs].sort((a, b) => (a.mes ?? Infinity) - (b.mes ?? Infinity));
    return `<ul class="fin-palancas" data-verify="fin-palancas">${orden.map(x => {
      const d = x.mes !== null && pm !== null ? x.mes - pm : null;
      const cuando = x.mes === null ? 'No llega en 20 años'
        : `Llega en ${nombreMes(x.mes)}${d ? ` (${aniosMeses(Math.abs(d))} ${d < 0 ? 'antes' : 'después'})` : pm === null ? '' : ' (igual)'}`;
      const dif = x.sobre === null ? 0 : x.sobre - sobre;
      const gasta = x.sobre === null ? '' : ` · empezando en ${nombreMes(I)}, puedes gastar ${fmtEur(x.sobre)}${dif ? ` (${dif > 0 ? '+' : '−'}${fmtEur(Math.abs(dif))})` : ''}`;
      return `<li data-palanca="${x.id}" data-mes="${x.mes === null ? '' : textoMes(x.mes)}"><b>${esc(x.texto)}</b><span>${cuando}${gasta}</span></li>`;
    }).join('')}</ul>
    <p class="hint">Cada una sola, sobre tu plan. Empezando en ${nombreMes(I)}, ahora puedes gastar ${fmtEur(sobre)}.</p>`;
  },
  'fin-casas': () => {
    const p = planDe(s);
    if (!p) return '';
    if (!s.supuestos.superficiesDelPlano) return '<p class="hint">Las superficies van a mano (Obra › Partidas): todas las distribuciones cuestan lo mismo.</p>';
    const e = esc_();
    const casas = [{ nombre: nombreDe(s.plano), usa: true, rr: r, pm: inicioPlan(p).pm },
      ...distribucionesDe(s).map(d => {
        const rr = presupuesto({ ...s, plano: d.plano });
        return { nombre: d.nombre, rr, pm: primerMes(s, rr, { plan: p }) };
      })];
    return `<ul class="fin-casas" data-verify="fin-casas">${casas.map(x => `<li${x.usa ? ' class="usa"' : ''}>
      <span>${esc(x.nombre)}${x.usa ? ' · la que usas' : ''}</span>
      <span><b>${fmtEur(x.rr.resumen[e].total)}</b> · ${x.pm === null ? '<span class="fin-mal">no llega en 20 años</span>' : `llega en ${nombreMes(x.pm)}`}</span></li>`).join('')}</ul>
    <p class="hint">Cada una con las calidades de ahora (${esc(ESCENARIOS[e].nombre.toLowerCase())}) y lo más pronto que llega con tu plan. Para
      ver otra (sin sótano, más pequeña…), guárdala en Bocetos.</p>`;
  },
};

function pintarResumen() {
  recordarAbiertos($('#resumen'));
  const e = esc_();
  const t = r.resumen[e];
  const sup = r.sup;
  const ch = comprobaciones(s, sup);
  const pct = v => fmtN(v * 100, v * 100 % 1 ? 1 : 0) + ' %';
  const filas = [
    ['Vivienda sobre rasante', r.subtotales.vivienda[e]],
    ['Sótano y garaje', r.subtotales.sotano[e]],
    ['Exterior y urbanización', r.subtotales.exterior[e]],
    [`IVA de la obra (${pct(s.supuestos.ivaObra)})`, t.iva],
    ['Honorarios técnicos, con IVA', t.honorarios],
    ['Estudios previos', t.estudios],
    ['ICIO y tasas de licencia', t.licencia],
    ['Acometidas', t.acometidas],
    ['Obra nueva: notaría, registro y AJD', t.obraNueva],
    ['Seguros y tasaciones', t.seguros],
    [`Contingencia (${pct(s.supuestos.contingencia[e])})`, t.contingencia],
  ];
  const pendientes = PASOS.flatMap(f => f.pasos).filter(p => s.pasos[p.id]?.estado !== 'hecho').slice(0, 3);

  $('#resumen').innerHTML = `
    ${segEscenario()}
    <div class="card hero">
      <div class="hero-total">${fmtEur(t.total)}</div>
      <p class="hint">Todo incluido, con IVA · ${fmtN(t.m2)} €/m² · la casa sola, ${fmtN(t.m2Casa)} €/m² sin IVA</p>
      <div class="compara">${ESCENARIOS.map((x, i) =>
        `<button data-esc="${i}" class="${i === e ? 'on' : ''}"><span>${x.nombre}</span><b>${fmtEur(r.resumen[i].total)}</b></button>`).join('')}</div>
      <p class="hint idea-esc">${esc(IDEA_ESCENARIO[ESCENARIOS[e].id])} Qué lleva cada partida, en Obra.</p>
    </div>

    <div class="card" data-verify="desglose"><h2>En qué se va el dinero</h2>
      <div class="barras-dinero">${[...filas].sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="bd" data-bd="${esc(k)}">
        <div class="bd-txt"><span>${k}</span><span><b>${fmtEur(v)}</b><small>${pct(v / t.total)}</small></span></div>
        <div class="bd-fondo"><div style="width:${Math.max(0.5, (v / filas.reduce((m, f) => Math.max(m, f[1]), 1)) * 100).toFixed(1)}%"></div></div>
      </div>`).join('')}</div>
      ${fila('<b>Total</b>', `<b>${fmtEur(t.total)}</b>`)}
    </div>

    ${dineroHTML(e)}

    ${ofertasHTML(e)}

    ${energiaResumen()}

    <div class="card">
      <div class="card-head"><h2>Superficies y normativa</h2><button class="ghost mini" data-ir="plano">Ver plano</button></div>
      <div class="filas">
        ${fila('Útil sobre rasante', `${fmtN(sup.utilSobre, 1)} m²`)}
        ${fila('Construida sobre rasante', `${fmtN(sup.construida)} m² · ${s.supuestos.superficiesDelPlano ? 'del plano' : 'a mano'}`)}
        ${fila('Sótano', `${fmtN(sup.sotano)} m²`)}
      </div>
      ${ch.limites.map(barra).join('')}
      <ul class="normas" data-verify="normas">${ch.normas.map(x => `<li class="${x.nivel}" data-norma="${x.id}">
        <span class="ico">${ICONO_NORMA[x.nivel]}</span><div><b>${esc(x.titulo)}.</b> ${esc(x.texto)}</div></li>`).join('')}</ul>
      ${ch.avisos.length ? `<ul class="avisos">${ch.avisos.map(a => `<li>${esc(a.texto)}</li>`).join('')}</ul>` : ''}
      <details class="exp" data-exp="ordenanza"${abierto('ordenanza')}>
        <summary>La ordenanza, punto por punto</summary>
        <dl class="ordenanza">${ORDENANZA(ch.n).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      </details>
      <p class="hint">Ordenanza ${esc(ch.n.ordenanza)}: ${fmtN(ch.n.edificabilidad, 2)} m²/m² y ${fmtN(ch.n.ocupacion * 100)} % de ocupación sobre ${fmtN(s.supuestos.parcela)} m² de parcela.</p>
    </div>

    <div class="card">
      <div class="card-head"><h2>Próximos pasos</h2><button class="ghost mini" data-ir="pasos">Todos</button></div>
      ${pendientes.map(p => `<div class="paso-mini"><span>${ICONO[s.pasos[p.id].estado]}</span><span>${esc(p.titulo)}</span></div>`).join('')
        || '<p class="hint">Todo hecho.</p>'}
    </div>

    ${syncHTML()}

    <div class="card">
      <h2>Copia de seguridad</h2>
      <p class="hint">${conectado(configPerfil())
        ? 'Además de en GitHub, puedes guardar el proyecto en un fichero.'
        : 'El proyecto se guarda solo en este teléfono, como las cotas del terreno. Guarda una copia de vez en cuando.'}</p>
      <div class="btn-row">
        <button class="primary" id="exportar">⬇ Guardar copia (.json)</button>
        <label class="filebtn">⬆ Cargar copia<input type="file" id="importar" accept=".json,application/json" hidden></label>
      </div>
      <div class="btn-row"><button class="danger" id="reiniciar">Volver a los valores de partida</button></div>
    </div>`;
}

// El plan de dinero: crearlo, usarlo o dejarlo, y empezar lo antes posible.
function cambiarPlan(cambio) {
  const g = { ...(s.finanzas?.plan || {}), ...cambio };
  for (const [k, v] of Object.entries(g)) if (v === undefined) delete g[k];
  s.finanzas = { ...(s.finanzas || {}), plan: g };
  recalcular(); pintarResumen();
}
$('#resumen').addEventListener('click', ev => {
  const bo = ev.target.closest('[data-oferta] [data-v]');
  if (bo) { ofertaVista = +bo.dataset.v; pintarResumen(); return; }
  if (ev.target.closest('[data-plan-crear]')) {
    expAbiertos.add('fin-plan');
    cambiarPlan({ hoy: textoMes(mesDeFecha()), ahorroHoy: finanzasDe(s).propios || 0 });
    return;
  }
  if (ev.target.closest('[data-plan-usar]')) { cambiarPlan({ activo: undefined }); return; }
  if (ev.target.closest('[data-plan-apagar]')) { cambiarPlan({ activo: false }); return; }
  if (ev.target.closest('[data-plan-pronto]')) { cambiarPlan({ inicio: undefined }); return; }
  if (ev.target.id === 'sync-conectar') {
    const repo = $('#sync-repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
    const token = $('#sync-token').value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { toast('El repositorio va como usuario/nombre'); return; }
    if (!token) { toast('Pega el token'); return; }
    const antes = configPerfil();
    if (antes.repo !== repo) olvidarBases();
    guardarPerfil({ ...antes, repo, token, error: null });
    pintarResumen();
    sincronizar(true);
    comprobarApk();
    return;
  }
  if (ev.target.id === 'sync-ya') { sincronizar(true); return; }
  if (ev.target.id === 'sync-salir') {
    if (!confirm('¿Desconectar? Tus datos siguen aquí y en GitHub; solo se deja de sincronizar.')) return;
    guardarPerfil({ ...configPerfil(), token: '', error: null });
    pintarResumen();
    return;
  }
  if (ev.target.id === 'exportar') {
    download(`casa-navata-${today()}.json`, aJSON(s), 'application/json');
  } else if (ev.target.id === 'reiniciar') {
    if (!confirm('¿Volver a los valores de partida? Se pierden tus cambios de plano, precios, calidades y pasos.')) return;
    const cat = s.parcela?.catastro;
    s = estadoInicial(); seleccion = null;
    if (cat) s.parcela = { catastro: cat }; // la forma de la parcela es un dato, no una decisión
    recalcular(); pintar();
    toast('Proyecto de partida');
  }
});
$('#resumen').addEventListener('change', async ev => {
  const fin = ev.target.closest('[data-fin]');
  if (fin) {
    const k = fin.dataset.fin;
    const v = leerCampo(CAMPO_PLAN[k] || { tipo: 'eur' }, fin.value);
    s.finanzas = { ...(s.finanzas || {}) };
    if (v === null || v < 0) delete s.finanzas[k]; else s.finanzas[k] = v;
    recalcular(); pintarResumen();
    return;
  }
  const pl = ev.target.closest('[data-plan]');
  if (pl) {
    const k = pl.dataset.plan;
    const g = { ...(s.finanzas?.plan || {}) };
    const v = pl.type === 'checkbox' ? pl.checked : leerCampo(CAMPO_PLAN[k], pl.value);
    if (v === null) delete g[k]; else g[k] = v;
    // lo que cambias tú deja de ser una estimación
    if (Array.isArray(g.porConfirmar)) g.porConfirmar = g.porConfirmar.filter(x => x !== k);
    s.finanzas = { ...(s.finanzas || {}), plan: g };
    recalcular(); pintarResumen();
    return;
  }
  if (ev.target.id !== 'importar' || !ev.target.files[0]) return;
  try {
    const nuevo = deJSON(await ev.target.files[0].text());
    if (!confirm('¿Sustituir el proyecto de este teléfono por la copia?')) return;
    s = nuevo; seleccion = null; recalcular(); pintar();
    toast('Copia cargada');
  } catch (err) { toast(err.message || 'No se pudo leer la copia'); }
  ev.target.value = '';
});

// La gráfica de pagos: al tocarla o pasar el ratón, el mes con sus cifras.
function tocarGrafica(ev) {
  const svg = ev.target.closest?.('.grafica-pagos svg');
  if (!svg || !calendarioActual) return;
  const c = calendarioActual;
  const caja = svg.getBoundingClientRect();
  const W = 360, ml = 46, mr = 12;
  const px = (ev.clientX - caja.left) / caja.width * W;
  const i = Math.max(0, Math.min(c.meses - 1, Math.round((px - ml) / (W - ml - mr) * (c.meses - 1))));
  const x = ml + (W - ml - mr) * (i / (c.meses - 1));
  const cur = svg.querySelector('.gp-cursor');
  cur.setAttribute('x1', x.toFixed(1)); cur.setAttribute('x2', x.toFixed(1)); cur.setAttribute('visibility', 'visible');
  const tip = svg.parentElement.querySelector('.gp-tip');
  const fase = FASES.find(f => i >= f.desde && i < f.desde + f.meses) || FASES[FASES.length - 1];
  tip.hidden = false;
  tip.dataset.mes = i;
  tip.innerHTML = `<b>${mesDePago(c, i)} · ${esc(fase.nombre)}</b>
    <span><i class="k-pagado"></i>Pagado: ${fmtEur(c.pagado[i])}</span>
    <span><i class="k-tienes"></i>Tienes: ${fmtEur(c.disponible[i])}</span>
    ${c.falta[i] > 0 ? `<span><i class="k-falta"></i>Te falta: ${fmtEur(c.falta[i])}</span>` : ''}`;
  const izq = x / W * caja.width;
  tip.style.left = `${Math.min(Math.max(izq - 80, 0), caja.width - 170)}px`;
}
$('#resumen').addEventListener('pointermove', tocarGrafica);
$('#resumen').addEventListener('pointerdown', tocarGrafica);
// Los desplegables del plan que tardan en calcularse se rellenan al abrirlos (el
// «toggle» no sube: se escucha al bajar).
$('#resumen').addEventListener('toggle', ev => {
  const d = ev.target;
  if (!(d instanceof HTMLDetailsElement) || !d.open) return;
  const caja = d.querySelector(':scope > [data-perezoso]');
  if (!caja || caja.childElementCount) return;
  caja.innerHTML = '<p class="hint">Calculando…</p>';
  setTimeout(() => { if (caja.isConnected) caja.innerHTML = PEREZOSOS[caja.dataset.perezoso]?.() ?? ''; }, 20);
}, true);

// ══════════════════ CALIDADES ══════════════════
const subObra = () => `<div class="seg seg-sub">${[['calidades', 'Calidades'], ['presupuesto', 'Partidas'], ['materiales', 'Materiales'], ['mantenimiento', 'Mantenimiento']].map(([v, t]) =>
  `<button data-ir="${v}" class="${vista === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;

// La partida que dice qué compras en cada escenario para una calidad.
const partidaDeCalidad = c => c.partida || DECISIONES[c.id]?.de || (NIVELES[c.id] ? c.id : null);

// ── notas, «Dejar preparado» y lo que pide de mantenimiento, en cada calidad ──
const notasAbiertas = new Set();   // las que abriste para escribir (con nota, siempre abiertas)
const horasTxt = h => (h >= 10 ? `${fmtN(Math.round(h))} h` : h >= 1 ? `${fmtN(h, 1)} h` : `${fmtN(Math.round(h * 60))} min`);
const enlacesHTML = l => (l?.length ? `<p class="enlaces-paso">${l.map(x =>
  `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.texto)}</a>`).join(' · ')}</p>` : '');

/** Cuánto mantenimiento añade decir «Sí», para decidir sabiéndolo. */
function mantDeltaHTML(id) {
  const d = mantenimientoDe(s, id);
  const signo = v => (v > 0 ? '+' : '−');
  const partes = [];
  if (Math.abs(d.horas) >= 0.1) partes.push(`${signo(d.horas)}${horasTxt(Math.abs(d.horas))}/año tuyas`);
  if (Math.abs(d.euros) >= 1) partes.push(`${signo(d.euros)}${fmtEur(Math.abs(d.euros))}/año`);
  if (Math.abs(d.reposicion) >= 1) partes.push(`${signo(d.reposicion)}${fmtEur(Math.abs(d.reposicion))}/año en reponer equipos`);
  if (!partes.length) return '';
  return `<p class="mant-delta" data-mant-delta="${id}">🔧 Mantenimiento con «Sí»: ${partes.join(' · ')}${
    d.automatizable ? ' · <b>automatizable</b>' : ''} <button data-ir="mantenimiento">Ver</button></p>`;
}

/** «Dejar preparado»: solo en lo que tiene preinstalación y no está en «Sí». */
function prepararHTML(c) {
  if (!sePuedePreparar(s, c.id)) return '';
  const p = PREPARAR[c.id], on = !!apunteDe(s, c.id).preparar, exp = `prep-${c.id}`;
  return `<div class="preparar${on ? ' on' : ''}" data-prep="${c.id}">
    <label class="prep-chk"><input type="checkbox" data-preparar="${c.id}"${on ? ' checked' : ''}>
      <span>Dejar la instalación preparada <span class="prep-coste">${rangoEur(...p.coste)}</span>${
        !on && p.recomendado ? ' <span class="rec">Yo: prepárala</span>' : ''}</span></label>
    <details class="exp" data-exp="${exp}"${abierto(exp)}>
      <summary>Qué se deja hecho, dónde y lo que viene</summary>
      <p class="hint"><b>${esc(p.titulo)}.</b></p>
      <ul class="prep-que">${p.que.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="hint"><b>Dónde:</b> ${esc(p.donde)}</p>
      <p class="hint"><b>Lo que viene:</b> ${esc(p.futuro)}</p>
      ${enlacesHTML(p.enlaces)}
    </details>
  </div>`;
}

/** Tu nota de cada calidad: se escribe o se dicta, y se guarda al momento. */
function apunteHTML(c, dictable) {
  const nota = apunteDe(s, c.id).nota || '';
  const abierta = !!nota || notasAbiertas.has(c.id);
  return `<div class="apunte" data-apunte="${c.id}">
    ${abierta ? `<textarea class="nota-cal" data-nota-cal="${c.id}" rows="2"
      placeholder="Lo que quieres recordar de esto (lo lee Claude)">${esc(nota)}</textarea>` : ''}
    <div class="apunte-acciones">
      ${abierta ? '' : `<button class="ghost mini" data-nota-abrir="${c.id}">✎ Nota</button>`}
      ${dictable ? `<button class="ghost mini" data-dictar="${c.id}">🎙 Dictar</button>` : ''}
    </div>
  </div>`;
}

/** Arriba de Calidades: lo que dejas preparado y tus notas, de un vistazo. */
function apuntesResumenHTML(e) {
  const lista = preparadas(s), notas = notasDe(s);
  if (!lista.length && !notas.length) return '';
  const l = r.linea.preinstalaciones;
  return `<div class="card apuntes-resumen">
    ${lista.length ? `<h2>Lo que dejas preparado</h2>
      <ul class="prep-lista">${lista.map(p => `<li><span>${esc(p.nombre)}</span><span class="num">${rangoEur(...p.coste)}</span></li>`).join('')}</ul>
      <p class="hint">Está en el presupuesto como «Preinstalaciones para más adelante»: ${fmtEur(l.importes[e])} en ${esc(ESCENARIOS[e].nombre)}.</p>` : ''}
    ${notas.length ? `<details class="exp" data-exp="notas-cal"${abierto('notas-cal')}>
      <summary>Tus notas (${notas.length})</summary>
      ${notas.map(n => `<p class="hint"><b>${esc(n.nombre)}:</b> ${esc(n.nota)}</p>`).join('')}
    </details>` : ''}
  </div>`;
}

function calidadHTML(c, e, dictable) {
  const v = s.calidades[c.id];
  const coste = costeCalidad(c, r, e);
  const yo = c.recomendado !== v ? `<span class="rec">Yo: ${ETQ[c.recomendado]}</span>` : '';
  const d = DECISIONES[c.id];
  const pid = partidaDeCalidad(c);
  // Lo que cuesta en cada escenario; lo que va dentro de otra partida no suma aparte.
  const importe = c.incluido ? null : i => fmtEur(costeCalidad(c, r, i));
  const exp = `cal-${c.id}`;
  return `<div class="cal ${v}">
    <div class="cal-top"><span class="cal-nombre">${esc(c.nombre)}</span>
      <span class="cal-coste">${typeof coste === 'string' ? esc(coste) : fmtEur(coste)}</span></div>
    <div class="seg seg-cal" data-cal="${c.id}">${Object.keys(ETQ).map(k =>
      `<button data-v="${k}" class="${k === v ? 'on' : ''}">${ETQ[k]}</button>`).join('')}</div>
    <p class="hint">${esc(c.porque)} ${yo}</p>
    ${mantDeltaHTML(c.id)}
    ${prepararHTML(c)}
    ${apunteHTML(c, dictable)}
    ${d || pid ? `<details class="exp" data-exp="${exp}"${abierto(exp)}>
      <summary>${pid ? 'Qué compras en cada escenario' : 'Qué ganas y qué pierdes'}</summary>
      ${d ? `<div class="gana-pierde"><p><b>Ganas:</b> ${esc(d.gana)}</p><p><b>Pierdes:</b> ${esc(d.pierde)}</p></div>` : ''}
      ${c.incluido ? `<p class="hint">${esc(c.incluido)}: lo que lleva en cada escenario es lo de esa partida.</p>` : ''}
      ${pid ? nivelesHTML(pid, importe) : ''}
    </details>` : ''}
  </div>`;
}

function pintarCalidades() {
  recordarAbiertos($('#calidades'));
  const e = esc_();
  const dictable = puedeDictar();
  $('#calidades').innerHTML = `
    ${subObra()}
    ${segEscenario()}
    <div class="card fijo">
      <div class="fila"><span>Total con lo que has marcado</span><b class="num">${fmtEur(r.resumen[e].total)}</b></div>
    </div>
    <div class="card">
      <p class="hint">Aquí decides <b>qué</b> entra en la casa: «Sí» suma; «No» y «Opcional», no. El escenario de arriba decide <b>a qué nivel</b> se hace. Al lado de cada una, lo que cuesta en ${esc(ESCENARIOS[e].nombre)}, sin IVA.</p>
      <details class="exp" data-exp="escenarios"${abierto('escenarios')}>
        <summary>Qué es cada escenario</summary>
        ${ORDEN.map(i => `<p class="hint"><b>${ESCENARIOS[i].nombre}.</b> ${esc(IDEA_ESCENARIO[ESCENARIOS[i].id])}</p>`).join('')}
      </details>
    </div>
    ${apuntesResumenHTML(e)}
    ${CALIDADES.map(c => calidadHTML(c, e, dictable)).join('')}`;
}

$('#calidades').addEventListener('click', ev => {
  const b = ev.target.closest('[data-cal] [data-v]');
  if (!b) return;
  const id = b.closest('[data-cal]').dataset.cal;
  if (s.calidades[id] === b.dataset.v) return;
  const antes = r.resumen[esc_()].total;
  s.calidades[id] = b.dataset.v;
  recalcular();
  const d = r.resumen[esc_()].total - antes;
  const nombre = CALIDADES.find(c => c.id === id).nombre;
  toast(d ? `${nombre}: ${d > 0 ? '+' : ''}${fmtEur(d)} en el total` : `${nombre}: no cambia el total`, 2600);
  pintarCalidades();
});

$('#calidades').addEventListener('click', async ev => {
  const ab = ev.target.closest('[data-nota-abrir]');
  if (ab) {
    const id = ab.dataset.notaAbrir;
    notasAbiertas.add(id);
    pintarCalidades();
    $(`[data-nota-cal="${id}"]`)?.focus();
    return;
  }
  const dc = ev.target.closest('[data-dictar]');
  if (!dc) return;
  const id = dc.dataset.dictar;
  const nombre = CALIDADES.find(c => c.id === id)?.nombre || '';
  dc.disabled = true;
  if (!enApk()) toast('Habla ahora…', 6000);
  const texto = await dictar(`Nota sobre «${nombre}»`);
  if (!texto) {
    dc.disabled = false;
    toast('No he oído nada: prueba otra vez');
    return;
  }
  anadirDictado(s, id, texto);
  notasAbiertas.add(id);
  guardarCambio();
  pintarCalidades();
  toast('Añadido a la nota', 2200);
});
$('#calidades').addEventListener('input', ev => {
  const t = ev.target.closest('[data-nota-cal]');
  if (!t) return;
  ponerNota(s, t.dataset.notaCal, t.value);
  guardarCambio();
});
$('#calidades').addEventListener('change', ev => {
  const c = ev.target.closest('[data-preparar]');
  if (!c) return;
  const antes = r.resumen[esc_()].total;
  alternarPreparar(s, c.dataset.preparar, c.checked);
  recalcular();
  const d = r.resumen[esc_()].total - antes;
  toast(`${c.checked ? 'Se deja preparado' : 'Ya no se deja preparado'}: ${d > 0 ? '+' : d < 0 ? '−' : ''}${fmtEur(Math.abs(d))} en el total`, 2600);
  pintarCalidades();
});

// ══════════════════ MANTENIMIENTO ══════════════════
// Lo que pedirá la casa cuando esté hecha, con lo que has marcado en Calidades.
const grupoCal = (titulo, items, ahora = false) => `<div class="mant-mes${ahora ? ' ahora' : ''}">
  <b>${esc(titulo)}${ahora ? ' · este mes' : ''}</b>
  <ul>${items.map(t => `<li>${esc(t.que)} <span class="hint">· ${esc(t.de)}${t.quien === 'un profesional' ? ' · un profesional' : ''}${
    t.cada ? ` · ${esc(t.cada)}` : ''}</span></li>`).join('')}</ul></div>`;

function elementoHTML(m) {
  const exp = `mant-${m.id}`;
  const cifra = [m.horas >= 0.05 ? horasTxt(m.horas) : '', m.euros >= 1 ? `${fmtEur(m.euros)}/año` : ''].filter(Boolean).join(' · ') || 'nada al año';
  return `<details class="mant-el" data-exp="${exp}" data-mant="${m.id}"${abierto(exp)}>
    <summary><span class="mant-nombre">${esc(m.nombre)}${m.dato ? ` <span class="hint">· ${esc(m.dato)}</span>` : ''}</span>
      <span class="mant-num">${cifra}</span></summary>
    ${m.tareas.length ? `<ul class="mant-tareas">${m.tareas.map(t => `<li><span>${esc(t.que)}</span>
      <span class="hint">${frecuencia(t.veces)} · ${t.min ? `${t.min} min tuyos` : 'un profesional'}${t.pro ? ` · ${fmtEur(t.pro)} cada vez` : ''}${
        t.mat ? ` · ${fmtEur(t.mat)} de material` : ''}${t.uso ? ' · es manejar la casa, no mantenerla' : ''}</span></li>`).join('')}</ul>` : ''}
    ${m.auto.length ? `<p class="mant-sub">Se puede automatizar</p><ul class="mant-autos">${m.auto.map(a => `<li data-auto="${a.id}"><span>${esc(a.como)}</span>
      <span class="hint">${a.inversion[1] ? rangoEur(...a.inversion) : 'Sin coste con la domótica'}${
        a.horas >= 0.05 ? ` · te quita ${horasTxt(a.horas)} al año` : ''}${a.euros ? ` · ${fmtEur(a.euros)}/año menos` : ''}${
        a.porHora ? ` · ${fmtEur(a.porHora)} por hora que te ahorra` : ''}${a.pagaEn ? ` · se paga en ${fmtN(a.pagaEn, a.pagaEn < 10 ? 1 : 0)} años` : ''}${
        a.obra ? ' · <b>se decide en obra</b>' : ''}</span>
      ${a.nota ? `<span class="hint">${esc(a.nota)}</span>` : ''}</li>`).join('')}</ul>` : ''}
    ${m.reponer.length ? `<p class="mant-sub">Reponer</p><ul class="mant-tareas">${m.reponer.map(x => `<li><span>${esc(x.que)}</span>
      <span class="hint">cada ${x.anos} años · ${rangoEur(...x.coste)} (${fmtEur(x.porAno)}/año)</span></li>`).join('')}</ul>` : ''}
    ${m.nota ? `<p class="hint">${esc(m.nota)}</p>` : ''}
    ${enlacesHTML(m.enlaces)}
  </details>`;
}

function pintarMantenimiento() {
  recordarAbiertos($('#mantenimiento'));
  const p = planMantenimiento(s, r);
  const cal = calendarioMantenimiento(p);
  const quita = p.horas - p.horasAuto;
  const mes = new Date().getMonth();
  $('#mantenimiento').innerHTML = `
    ${subObra()}
    <div class="card mant-resumen" data-mant-horas="${p.horas.toFixed(1)}" data-mant-euros="${Math.round(p.euros)}" data-mant-auto="${p.horasAuto.toFixed(1)}">
      <h2>Tu casa, al año</h2>
      <p class="hint">Lo que pedirá cuando esté hecha, con lo que has marcado en Calidades. Cifras orientativas, para decidir: cambia una calidad y lo ves aquí.</p>
      <div class="mant-cifras">
        <div><b>${horasTxt(p.horas)}</b><span>tuyas al año</span></div>
        <div><b>${fmtEur(p.euros)}</b><span>al año en profesionales y material</span></div>
        <div><b>${fmtEur(p.reposicion)}</b><span>al año para reponer equipos</span></div>
      </div>
      ${quita >= 0.5 ? `<p class="mant-auto">Automatizando lo que se puede, tus horas bajan a <b>${horasTxt(p.horasAuto)}</b>${
        p.euros - p.eurosAuto >= 1 ? ` y pagas ${fmtEur(p.euros - p.eurosAuto)}/año menos` : ''}, con ${rangoEur(...p.inversionAuto)} de una vez.</p>` : ''}
    </div>
    ${p.decidir.length ? `<div class="card"><h2>Lo que conviene decidir ya, en obra</h2>
      <p class="hint">Con la obra abierta cuesta poco, y te quita trabajo para siempre. Cuéntaselo al arquitecto.</p>
      <ul class="mant-decidir">${p.decidir.map(d => `<li><b>${esc(d.de)}.</b> ${esc(d.texto)}</li>`).join('')}</ul></div>` : ''}
    <div class="card"><h2>Qué pide cada cosa</h2>
      <p class="hint">De lo que más horas te quita a lo que menos. Toca cada una para ver sus tareas, qué se puede automatizar y lo que hay que reponer.</p>
      ${[...p.elementos].sort((a, b) => (b.horas - a.horas) || (b.euros - a.euros)).map(elementoHTML).join('')}
    </div>
    <div class="card"><h2>El año, mes a mes</h2>
      ${cal.cadaSemana.length ? grupoCal('Cada semana o casi', cal.cadaSemana) : ''}
      ${cal.cadaMes.length ? grupoCal('Cada mes', cal.cadaMes) : ''}
      ${cal.meses.map((l, i) => (l.length ? grupoCal(MESES[i], l, i === mes) : '')).join('')}
      ${cal.cadaPocosAnos.length ? grupoCal('Cada pocos años', cal.cadaPocosAnos) : ''}
    </div>`;
}

// ══════════════════ MATERIALES ══════════════════
// Cuánto material lleva la casa, del plano, la parcela y tu levantamiento (materiales.js).
const cantidad = v => fmtN(v, v % 1 && Math.abs(v) < 100 ? 1 : 0);
function pintarMateriales() {
  recordarAbiertos($('#materiales'));
  const m = materialesDe(s, r);
  $('#materiales').innerHTML = `
    ${subObra()}
    <div class="card mat-resumen" data-verify="materiales" data-hormigon="${m.hormigon}" data-acero="${m.acero}" data-terreno="${m.conTerreno ? 1 : 0}">
      <h2>Lo que lleva tu casa</h2>
      <p class="hint">Sale del plano, de la parcela${m.conTerreno ? ' y de tu levantamiento' : ''}: cambia el plano y cambia aquí. Es orientativo: las mediciones de verdad vendrán en el proyecto de ejecución; esto sirve para entenderlas y para comprobar presupuestos.</p>
      ${m.pedir.length ? `<div class="mant-cifras">${m.pedir.map(x => `<div data-pedir="${x.id}"><b>${cantidad(x.cant)}</b><span>${esc(x.ud === 't' ? 't de acero' : x.que.toLowerCase())}</span></div>`).join('')}</div>` : ''}
      ${m.conTerreno ? '' : '<p class="hint">Sin tu levantamiento, las tierras van a ojo: cárgalo en <a href="index.html">Terreno</a> › Datos.</p>'}
      ${m.conParcela ? '' : '<p class="hint">Sin la forma de la parcela, la fachada, el vidrio y la cubierta salen de los supuestos.</p>'}
    </div>
    ${m.grupos.map(g => `<div class="card" data-mat-grupo="${g.id}"><h2>${esc(g.nombre)}</h2>
      <ul class="tierras mat-lineas">${g.lineas.map(l => `<li data-mat="${l.id}"><span>${esc(l.que)}</span><b>${cantidad(l.cant)} ${esc(l.ud)}</b><small>${esc(l.como)}</small></li>`).join('')}</ul>
    </div>`).join('')}`;
}

// ══════════════════ PRESUPUESTO ══════════════════
const detalleLinea = (l, e) => l.texto !== undefined ? (l.texto || 'Nada marcado: se elige en Calidades') : l.porcentaje
  ? `${fmtN(l.precios[e] * 100, 1)} % de lo anterior`
  : `${fmtN(l.cantidad, l.cantidad % 1 ? 1 : 0)} ${l.p.ud} × ${fmtEur(l.efectivo[e])}`;

function editorLinea(l) {
  const p = l.p;
  if (p.calculada) {
    const lista = preparadas(s);
    return `<div class="pl-edit">
      ${lista.length ? `<ul class="prep-lista">${lista.map(x => `<li><span>${esc(x.nombre)}</span><span class="num">${rangoEur(...x.coste)}</span></li>`).join('')}</ul>`
        : '<p class="hint">No has marcado nada para dejar preparado.</p>'}
      <p class="hint">${esc(p.nota)} Se marca en Calidades, en lo que está en «No» u «Opcional».</p>
      <button class="ghost mini" data-ir="calidades">Ir a Calidades</button>
    </div>`;
  }
  if (l.porcentaje) return `<div class="pl-edit">${nivelesHTML(p.id, importePartida(l))}<p class="hint">${esc(p.nota)} El porcentaje se cambia en Supuestos.</p></div>`;
  const tocado = s.precios[p.id] || s.cantidades[p.id] !== undefined;
  const porCalidad = p.calidad || p.id === 'inversor' || p.id === 'rampa' || p.id === 'bateria';
  return `<div class="pl-edit">
    ${NIVELES[p.id] ? `<div class="pl-niveles">${nivelesHTML(p.id, importePartida(l))}</div>` : ''}
    ${l.manual
      ? `<label>Cantidad (${p.ud})<input type="number" step="any" inputmode="decimal" data-cant="${p.id}" value="${l.cantidad}"></label>`
      : `<p class="hint">Cantidad: ${fmtN(l.cantidad, 1)} ${p.ud}, sale de ${esc(l.origen || p.origen)}.</p>`}
    <div class="row3">${ESCENARIOS.map((x, k) =>
      `<label>${x.nombre} (€/${p.ud})<input type="number" step="any" inputmode="decimal" data-precio="${p.id}" data-k="${k}" value="${l.precios[k]}"></label>`).join('')}</div>
    ${porCalidad ? '<p class="hint">Entra o sale del total desde Calidades.</p>' : ''}
    ${p.nota ? `<p class="hint">${esc(p.nota)}</p>` : ''}
    ${tocado ? `<button class="danger-ghost" data-restaurar="${p.id}">Volver a los valores de partida</button>` : ''}
  </div>`;
}

function lineaHTML(l, e) {
  const off = !l.activa;
  return `<div class="pl${off ? ' off' : ''}${abierta === l.id ? ' abierta' : ''}" data-pl="${l.id}">
    <div class="pl-top"><span class="pl-nombre">${esc(l.p.nombre)}${off ? ' <span class="badge">fuera</span>' : ''}</span>
      <span class="pl-imp" id="imp-${l.id}">${fmtEur(l.importes[e])}</span></div>
    <div class="pl-det" id="det-${l.id}">${detalleLinea(l, e)}</div>
    ${abierta === l.id ? editorLinea(l) : ''}
  </div>`;
}

const RESUMEN_FILAS = [
  ['contrato', 'Contrato de obra, sin IVA'], ['iva', 'IVA de la obra'], ['conIva', 'Contrato con IVA'],
  ['honorarios', 'Honorarios técnicos'], ['estudios', 'Estudios previos'], ['licencia', 'ICIO y tasas'],
  ['acometidas', 'Acometidas'], ['obraNueva', 'Obra nueva'], ['seguros', 'Seguros y tasaciones'],
  ['contingencia', 'Contingencia'],
];

function supuestosHTML() {
  const S = s.supuestos, del = S.superficiesDelPlano, dp = r.sup.delPlano;
  const inp = (k, lbl, ro) => `<label>${lbl}<input type="number" step="any" inputmode="decimal" id="sup-${k}" data-sup="${k}"
      value="${ro ? dp[k] : S[k]}"${ro ? ' readonly' : ''}></label>`;
  const pct = (k, lbl) => `<label>${lbl} (%)<input type="number" step="any" inputmode="decimal" data-sup="${k}" data-pct="1" value="${r2(S[k] * 100)}"></label>`;
  const tri = (k, lbl, esPct) => `<div class="tri"><span class="tri-lbl">${lbl}</span><div class="row3">${ESCENARIOS.map((x, i) =>
      `<label>${x.nombre}<input type="number" step="any" inputmode="decimal" data-sup="${k}" data-k="${i}"${esPct ? ' data-pct="1"' : ''}
        value="${esPct ? r2(S[k][i] * 100) : S[k][i]}"></label>`).join('')}</div></div>`;
  const N = s.normativa;
  const num = k => `<input type="number" step="any" inputmode="decimal" data-norm="${k}" value="${N[k]}">`;
  return `<div class="card"><h2>Supuestos</h2>
    <label class="chk"><input type="checkbox" id="del-plano"${del ? ' checked' : ''}> Superficies sacadas del plano</label>
    <div class="row3">${inp('construida', 'Construida (m²)', del)}${inp('sotano', 'Sótano (m²)', del)}${inp('pavimento', 'Útil (m²)', del)}</div>
    <div class="row3">${inp('factorConstruido', 'Útil → construido')}${inp('parcela', 'Parcela (m²)')}${inp('vidrio', 'Vidrio (m²)')}</div>
    <div class="row3">${inp('proteccion', 'Protección solar (m²)')}</div>
    <details data-exp="sup-gastos"${abierto('sup-gastos')}><summary>Impuestos, honorarios y gastos</summary>
      <div class="row3">${pct('ivaObra', 'IVA obra')}${pct('ivaHonorarios', 'IVA honorarios')}${pct('ggbi', 'GG + beneficio')}</div>
      <div class="row3">${pct('icio', 'ICIO')}${pct('tasas', 'Tasas')}${pct('ajd', 'AJD')}</div>
      ${tri('honorarios', 'Honorarios (% del PEM)', true)}
      ${tri('seguridad', 'Seguridad y residuos (% de la obra)', true)}
      ${tri('contingencia', 'Contingencia (% del contrato con IVA)', true)}
      ${tri('notaria', 'Notaría y registro (€)')}
      ${tri('estudios', 'Estudios previos (€)')}
      ${tri('acometidas', 'Acometidas (€)')}
      ${tri('seguros', 'Seguros y tasaciones (€)')}
    </details>
    <details data-exp="sup-norma"${abierto('sup-norma')}><summary>Normativa</summary>
      <label>Ordenanza<input type="text" data-norm="ordenanza" value="${esc(N.ordenanza)}"></label>
      <div class="row3">
        <label>Edificabilidad (m²/m²)${num('edificabilidad')}</label>
        <label>Ocupación (%)<input type="number" step="any" inputmode="decimal" data-norm="ocupacion" data-pct="1" value="${r2(N.ocupacion * 100)}"></label>
        <label>Muro de fachada (m)${num('muro')}</label>
      </div>
      <div class="row3">
        <label>Plantas${num('plantas')}</label>
        <label>Altura (m)${num('altura')}</label>
        <label>Plazas / 100 m²${num('plazas')}</label>
      </div>
      <div class="row3">
        <label>A la calle (m)${num('retCalle')}</label>
        <label>A los lados (m)${num('retLindero')}</label>
        <label>Al fondo (m)${num('retFondo')}</label>
      </div>
      <div class="row3">
        <label>Tejado, mínimo (°)${num('pendienteMin')}</label>
        <label>Tejado, máximo (°)${num('pendienteMax')}</label>
        <label>m² por coche${num('m2PorPlaza')}</label>
      </div>
    </details>
    <div class="btn-row"><button class="ghost" id="precios-partida">Volver a todos los precios de partida</button></div>
  </div>`;
}

function pintarPresupuesto() {
  recordarAbiertos($('#presupuesto'));
  const e = esc_();
  const t = r.resumen[e];
  $('#presupuesto').innerHTML = `
    ${subObra()}
    ${segEscenario()}
    <p class="hint">Toca una partida para ver qué compras en Contenida, Recomendada y Alta, y para cambiar su cantidad o sus precios.</p>
    ${GRUPOS.map(g => `<div class="card">
      <div class="card-head"><h2>${g.nombre}</h2><b class="num" id="sub-${g.id}">${fmtEur(r.subtotales[g.id][e])}</b></div>
      ${r.grupos[g.id].map(l => lineaHTML(l, e)).join('')}
    </div>`).join('')}
    <div class="card"><h2>Hasta el total</h2><div class="filas">
      ${RESUMEN_FILAS.map(([k, lbl]) => fila(lbl, fmtEur(t[k]), `rs-${k}`)).join('')}
      ${fila('<b>Total todo incluido</b>', `<b>${fmtEur(t.total)}</b>`, 'rs-total')}
      ${fila('€/m² construido', `${fmtN(t.m2)} €/m²`, 'rs-m2')}
    </div></div>
    ${supuestosHTML()}`;
}

/** Cambia solo las cifras, sin repintar: así no se pierde el campo que estás escribiendo. */
function refrescarPresupuesto() {
  const e = esc_();
  for (const g of GRUPOS) {
    const sub = $(`#sub-${g.id}`); if (sub) sub.textContent = fmtEur(r.subtotales[g.id][e]);
    for (const l of r.grupos[g.id]) {
      const i = $(`#imp-${l.id}`); if (i) i.textContent = fmtEur(l.importes[e]);
      const d = $(`#det-${l.id}`); if (d) d.textContent = detalleLinea(l, e);
    }
  }
  const t = r.resumen[e];
  for (const [k] of RESUMEN_FILAS) { const x = $(`#rs-${k}`); if (x) x.textContent = fmtEur(t[k]); }
  $('#rs-total').innerHTML = `<b>${fmtEur(t.total)}</b>`;
  $('#rs-m2').textContent = `${fmtN(t.m2)} €/m²`;
  if (s.supuestos.superficiesDelPlano)
    for (const k of ['construida', 'sotano', 'pavimento']) { const x = $(`#sup-${k}`); if (x) x.value = r.sup.delPlano[k]; }
}

$('#presupuesto').addEventListener('click', ev => {
  const t = ev.target;
  if (t.closest('.pl-top, .pl-det')) {
    const id = t.closest('[data-pl]').dataset.pl;
    abierta = abierta === id ? null : id;
    pintarPresupuesto();
    return;
  }
  if (t.dataset.restaurar) {
    delete s.precios[t.dataset.restaurar]; delete s.cantidades[t.dataset.restaurar];
    recalcular(); pintarPresupuesto();
  } else if (t.id === 'precios-partida') {
    if (!confirm('¿Volver a todos los precios y cantidades de partida?')) return;
    s.precios = {}; s.cantidades = {};
    recalcular(); pintarPresupuesto();
  }
});

$('#presupuesto').addEventListener('change', ev => {
  const t = ev.target, d = t.dataset;
  if (t.id === 'del-plano') {
    s.supuestos.superficiesDelPlano = t.checked;
    recalcular(); pintarPresupuesto();
    return;
  }
  if (d.norm === 'ordenanza') { s.normativa.ordenanza = t.value; recalcular(); return; }
  const v = numero(t.value);
  if (v === null || v < 0) { toast('Escribe un número'); return; }
  const val = d.pct ? v / 100 : v;
  if (d.precio) {
    const p = partida(d.precio);
    s.precios[p.id] = [...(s.precios[p.id] || p.precios)];
    s.precios[p.id][+d.k] = val;
  } else if (d.cant) {
    s.cantidades[d.cant] = val;
  } else if (d.sup) {
    if (d.k !== undefined) { s.supuestos[d.sup] = [...s.supuestos[d.sup]]; s.supuestos[d.sup][+d.k] = val; }
    else s.supuestos[d.sup] = val;
  } else if (d.norm) {
    s.normativa[d.norm] = val;
  } else return;
  recalcular();
  refrescarPresupuesto();
});

// ══════════════════ PASOS ══════════════════
// Lo que se guarda de un paso no cambia el presupuesto: se guarda y se sube, sin recalcular.
function guardarCambio() {
  $('#save-state').classList.add('busy');
  guardarLuego();
  sincronizarLuego();
}

const pc0 = v => `${Math.round(v * 100)} %`;
const rangoEur = (a, b) => `${fmtN(Math.round(a))}-${fmtN(Math.round(b))} €`;
const ahorroActual = () => ahorroDe(s, r, {
  autosuficiencia: () => (s.calidades.tejaSolar === 'si' ? energiaActual().anual.autosuficiencia : null),
});

function ahorroCabecera(A) {
  const g = A.gremios;
  return `<div class="card ahorro" data-ahorro="${A.total}" data-ya="${A.ya}" data-por-hacer="${A.porHacer}" data-bonif="${A.bonificaciones}">
    <h2>Lo que te ahorras haciéndolo tú</h2>
    <div class="ahorro-total">≈ ${fmtEur(A.total)}</div>
    <p class="hint">Con los impuestos, en el escenario «${esc(ESCENARIOS[esc_()].nombre)}». Son cifras orientativas de la zona de Madrid; cada paso dice de dónde sale la suya.</p>
    <div class="fila"><span>Ya ahorrado</span><b>${fmtEur(A.ya)}</b></div>
    <div class="fila"><span>Por ahorrar, en ${A.cuantos} ${A.cuantos === 1 ? 'paso' : 'pasos'}</span><b>${fmtEur(A.porHacer)}</b></div>
    <div class="fila"><span>Bonificaciones de impuestos que pides tú</span><b>${fmtEur(A.bonificaciones)}</b></div>
    ${A.delegado ? `<div class="fila"><span>Lo que has decidido que haga otro</span><b>${fmtEur(A.delegado)}</b></div>` : ''}
    ${A.horas ? `<p class="hint">Lo que queda te lleva unas ${fmtN(A.horas)} h de tu tiempo: sale a unos ${fmtEur(A.porHora)} por hora.</p>` : ''}
    <details class="gremios" data-gremios>
      <summary>La decisión grande: llave en mano o por gremios</summary>
      <p>Con una constructora pagas su margen: gastos generales y beneficio, un ${pc0(s.supuestos.ggbi)} de la ejecución material. Con su IVA, <b>${fmtEur(g.margen)}</b>.</p>
      <p>Por gremios contratas tú cada oficio y ese margen no está, pero alguien tiene que coordinarlos: un gestor de obra cobra un 10-15 % de la obra, <b>${rangoEur(g.gestor[0], g.gestor[1])}</b> con IVA.</p>
      <p>Con gestor te ahorrarías <b>${rangoEur(g.conGestor[0], g.conGestor[1])}</b>. Sin él, más, pero coordinar oficios es casi un trabajo de jornada completa durante la obra, y los retrasos y los fallos entre unos y otros los pagas tú. Además, el banco suele pedir el presupuesto de un constructor.</p>
      <p class="hint">Con una casa industrializada, la estructura y la envolvente las monta el fabricante igual: por gremios iría el resto. No se suma arriba porque es otra forma de hacer la obra, con otro riesgo.</p>
    </details>
  </div>`;
}

function ahorroPasoHTML(x) {
  if (!x) return '';
  const est = x.estimado ? ' <small>estimado</small>' : '';
  const cifra = x.otro
    ? `<div class="ahorro-cifra">${x.delego ? 'Lo pagarás' : x.hecho ? 'Te ahorraste' : 'Te ahorras'} ≈ ${fmtEur(x.otro)}${est}</div>
      <p>${esc(x.texto)}</p>
      <p class="hint">Lo que cobraría otro: ${fmtEur(x.base)}${x.ivaPct ? ` + IVA del ${pc0(x.ivaPct)} = ${fmtEur(x.otro)}` : ', sin IVA'}. Tu tiempo: unas ${fmtN(x.horas)} h${x.porHora ? ` (≈ ${fmtEur(x.porHora)} por hora)` : ''}.</p>
      <div class="seg seg-mini" role="group" aria-label="Quién lo hace">
        <button data-delego="${x.id}" data-v="0" class="${x.delego ? '' : 'on'}">Lo haré yo</button>
        <button data-delego="${x.id}" data-v="1" class="${x.delego ? 'on' : ''}">Que lo haga otro</button>
      </div>`
    : `<div class="ahorro-cifra nada">${x.bonificacion?.importe ? 'En honorarios, nada que ahorrar' : 'Nada que ahorrar aquí'}</div><p>${esc(x.texto)}</p>`;
  const b = x.bonificacion;
  const bonif = b ? `<div class="bonif${b.importe ? '' : ' nada'}" data-bonif-paso="${b.importe}">
      <b>${b.importe ? `Bonificación que pides tú: ≈ ${fmtEur(b.importe)}` : 'Sin bonificación'}</b>${b.estimado ? ' <small>estimado</small>' : ''}
      <p>${esc(b.texto)}</p></div>` : '';
  return `<div class="ahorro-paso" data-ahorro-paso="${x.otro}">${cifra}${bonif}</div>`;
}

function sabemosHTML(id, ex) {
  if (!ex) return '';
  return `<div class="sabemos" data-sabemos="${id}">
    <h3>Lo que sabemos${ex.actualizado ? ` <small>al ${esc(ex.actualizado)}</small>` : ''}</h3>
    ${ex.siguiente ? `<p class="siguiente"><b>Lo siguiente:</b> ${esc(ex.siguiente)}</p>` : ''}
    ${ex.conclusiones.length ? `<ul>${ex.conclusiones.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    ${ex.documentos.length ? `<h3>Documentos</h3><ul class="docs">${ex.documentos.map(d => `<li>${d.enlace
      ? `<a href="${esc(d.enlace)}" target="_blank" rel="noopener">${esc(d.nombre)}</a>` : `<span>${esc(d.nombre)}</span>`}${d.fecha || d.donde
      ? `<small>${[d.fecha, d.donde].filter(Boolean).map(esc).join(' · ')}</small>` : ''}</li>`).join('')}</ul>` : ''}
  </div>`;
}

// Pasos y Consultas viven juntas en la pestaña Pasos.
const porEnviar = () => preguntasDe(s, contextoConsultas(s)).filter(q => q.estado === 'pendiente' && q.incluir).length;
const subPasos = () => {
  const n = porEnviar();
  return `<div class="seg seg-sub">${[['pasos', 'Pasos'], ['consultas', `Consultas${n ? ` · ${n}` : ''}`]].map(([v, t]) =>
    `<button data-ir="${v}" class="${vista === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
};

function pintarPasos() {
  const todos = PASOS.flatMap(f => f.pasos);
  const hechos = todos.filter(p => s.pasos[p.id].estado === 'hecho').length;
  const A = ahorroActual();
  $('#pasos').innerHTML = `
    ${subPasos()}
    <div class="card">
      <div class="fila"><span>${hechos} de ${todos.length} hechos</span></div>
      <div class="barra-fondo"><div style="width:${(hechos / todos.length * 100).toFixed(1)}%"></div></div>
      <p class="hint">Toca el círculo para marcar: pendiente ○ → en marcha ◐ → hecho ●. Toca el título para ver cuánto te ahorras, cómo se hace, lo que sabemos y tus notas.</p>
    </div>
    ${ahorroCabecera(A)}
    ${PASOS.map(f => `<div class="card"><h2>${esc(f.fase)}</h2>${f.pasos.map(p => {
      const st = s.pasos[p.id];
      const ab = pasosAbiertos.has(p.id);
      const q = QUIEN[p.id];
      const x = A.pasos[p.id];
      const ex = expedienteDe(s, p.id);
      const enJuego = x && !x.hecho && !x.delego ? x.otro + (x.bonificacion?.importe || 0) : 0;
      const marcas = ab ? '' : [
        q && st.estado !== 'hecho' ? `<span class="badge quien-${q.lo}">${q.lo === 'tu' ? 'tú' : q.lo === 'empresa' ? 'empresa' : 'a medias'}</span>` : '',
        enJuego > 0 ? `<span class="badge ahorra">${fmtEur(enJuego)}</span>` : '',
        x?.hechas && st.estado !== 'hecho' ? `<span class="badge">${x.hechas}/${x.tareas.length}</span>` : '',
        ex?.documentos.length ? `<span class="badge">📄 ${ex.documentos.length}</span>` : '',
        st.nota ? '<span class="badge">nota</span>' : '',
      ].filter(Boolean).join(' ');
      return `<div class="paso ${st.estado}" data-paso-id="${p.id}">
        <button class="paso-est" data-paso="${p.id}" aria-label="Cambiar estado">${ICONO[st.estado]}</button>
        <div class="paso-main">
          <div class="paso-tit" data-abrir="${p.id}">${esc(p.titulo)}${marcas ? ` ${marcas}` : ''}</div>
          ${ab ? `<p class="hint">${esc(p.detalle)}</p>
            ${q ? `<div class="quien" data-quien="${q.lo}">
              <span class="badge">${PUEDES[q.lo]}</span>
              ${x?.profesional ? `<p class="hint">${esc(x.profesional)}</p>` : ''}
              <p><b>Tú:</b> ${esc(q.tu)}</p><p><b>Empresa:</b> ${esc(q.empresa)}</p>
              <p><b>Cuesta:</b> ${esc(q.coste)}</p>
              ${ahorroPasoHTML(x)}</div>` : ''}
            ${x ? `<div class="tareas" data-tareas="${p.id}">
              <h3>Cómo hacerlo <small>${x.hechas} de ${x.tareas.length}</small></h3>
              ${x.tareas.map(t => `<label class="tarea${t.hecha ? ' hecha' : ''}"><input type="checkbox" data-tarea="${p.id}" value="${t.id}"${t.hecha ? ' checked' : ''}><span>${esc(t.texto)}</span></label>`).join('')}
            </div>` : ''}
            ${x?.enlaces?.length ? `<div class="enlaces-paso"><h3>Para saber más</h3><ul class="docs">${x.enlaces.map(l =>
              `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.texto)}</a></li>`).join('')}</ul></div>` : ''}
            ${sabemosHTML(p.id, ex)}
            <label class="notas-lbl" for="nota-${p.id}">Tus notas</label>
            <textarea id="nota-${p.id}" data-nota="${p.id}" rows="2" placeholder="Fechas, contactos, lo que te digan…">${esc(st.nota)}</textarea>` : ''}
        </div></div>`;
    }).join('')}</div>`).join('')}`;
}

// ══════════════════ CONSULTAS ══════════════════
// Lo que hay que preguntar fuera, con lo que suponemos mientras, y una consulta por
// destino para mandarla de una vez (consultas.js).
let cartaAbierta = null;   // el destino cuya consulta se está leyendo
const ESTADO_CONSULTA = { pendiente: 'por enviar', enviada: 'esperando', respondida: 'contestada' };
const fechaCorta = f => (f ? String(f).split('-').reverse().join('/') : '');

function consultaHTML(q) {
  return `<li class="consulta ${q.estado}" data-consulta="${q.id}">
    <details data-exp="consulta-${q.id}"${abierto(`consulta-${q.id}`)}>
      <summary><span class="badge est-${q.estado}">${ESTADO_CONSULTA[q.estado]}</span><span>${esc(q.titulo)}</span>${q.estado === 'pendiente' && !q.incluir ? '<small>no va</small>' : ''}</summary>
      <p class="consulta-pregunta">${esc(q.pregunta)}</p>
      ${q.supuesto ? `<p class="hint"><b>Mientras, suponemos:</b> ${esc(q.supuesto)}</p>` : ''}
      ${q.porque ? `<p class="hint"><b>Por qué importa:</b> ${esc(q.porque)}</p>` : ''}
      ${q.estado === 'pendiente'
        ? `<label class="incluir"><input type="checkbox" data-incluir="${q.id}"${q.incluir ? ' checked' : ''}> Va en la próxima consulta</label>`
        : `<p class="hint">Enviada el ${fechaCorta(q.enviada)}${q.respondida ? ` · contestada el ${fechaCorta(q.respondida)}` : ''}</p>`}
      <label class="notas-lbl" for="resp-${q.id}">Lo que han contestado</label>
      <textarea id="resp-${q.id}" data-respuesta="${q.id}" rows="2" placeholder="Pega lo que digan: luego se cambia lo que suponemos.">${esc(q.respuesta)}</textarea>
      ${q.propia ? `<div class="btn-row"><button class="ghost mini" data-quitar-consulta="${q.id}">Quitar esta pregunta</button></div>` : ''}
    </details></li>`;
}

function pintarConsultas() {
  recordarAbiertos($('#consultas'));
  const lista = preguntasDe(s, contextoConsultas(s, terrenoPuesto()));
  const destinos = porDestino(lista);
  const pend = lista.filter(q => q.estado === 'pendiente' && q.incluir).length;
  const esp = lista.filter(q => q.estado === 'enviada').length;
  $('#consultas').innerHTML = `
    ${subPasos()}
    <div class="card" data-verify="consultas" data-pendientes="${pend}" data-esperando="${esp}">
      <h2>Lo que hay que preguntar</h2>
      <p class="hint">Mientras no contesten, la app trabaja con lo que suponemos, y cada pregunta lo dice. Se manda todo
        junto, una consulta por destino, para que contesten de una vez y no pregunta por pregunta. Lo que contesten se
        apunta en cada pregunta, y con ello se cambian los supuestos.</p>
    </div>
    ${destinos.map(d => {
      const k = carta(s, d.id, lista);
      const estado = d.pendientes ? `${d.pendientes} por enviar` : d.esperando ? `${d.esperando} esperando` : 'todo contestado';
      return `<div class="card consulta-destino" data-destino="${d.id}" data-pendientes="${d.pendientes}" data-esperando="${d.esperando}">
        <div class="card-head"><h2>${esc(d.nombre)}</h2><span class="badge">${estado}</span></div>
        <p class="hint">${esc(d.como)}</p>
        ${k ? `<div class="btn-row"><button class="${cartaAbierta === d.id ? 'ghost' : 'primary'}" data-carta="${d.id}">${cartaAbierta === d.id ? 'Cerrar la consulta' : `${k.recordatorio ? 'Recordar lo que falta' : 'Ver la consulta'} (${k.ids.length})`}</button></div>`
          : `<p class="hint">${d.esperando && d.enviadaEl ? `Enviada el ${fechaCorta(d.enviadaEl)}: esperando respuesta. Si a los ${DIAS_RECORDAR} días no han contestado, aquí sale el recordatorio.` : 'Nada que enviar.'}</p>`}
        ${k && cartaAbierta === d.id ? `<div class="carta" data-verify="carta" data-para="${d.id}" data-n="${k.ids.length}">
          <p class="carta-asunto"><b>Asunto:</b> ${esc(k.asunto)}</p>
          <pre class="carta-texto">${esc(k.texto)}</pre>
          <div class="btn-row">
            ${k.mailto ? `<a class="btn primary" href="${esc(k.mailto)}" data-correo="${d.id}">Abrir en el correo</a>` : ''}
            <button class="ghost" data-copiar="${d.id}">Copiar</button>
            <button class="ghost" data-enviada="${d.id}">Ya la he enviado</button>
          </div>
          <p class="hint">${[d.correo, d.telefono].filter(Boolean).map(esc).join(' · ')}${d.enlaces?.length ? ` · ${d.enlaces.map(l =>
            `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.texto)}</a>`).join(' · ')}` : ''}</p>
        </div>` : ''}
        <ul class="consultas-lista">${d.preguntas.map(consultaHTML).join('')}</ul>
      </div>`;
    }).join('')}
    <div class="card" data-verify="nueva-consulta">
      <h2>Otra pregunta</h2>
      <p class="hint">La que te surja: entra en la próxima consulta de ese destino.</p>
      <label class="campo">Para<select id="nc-para">${Object.entries(DESTINOS).map(([id, d]) => `<option value="${id}">${esc(d.nombre)}</option>`).join('')}</select></label>
      <label class="campo">La pregunta<textarea id="nc-pregunta" rows="3" placeholder="¿…?"></textarea></label>
      <label class="campo">Lo que suponemos mientras<input id="nc-supuesto" placeholder="Lo que haría la app sin respuesta"></label>
      <div class="btn-row"><button class="primary" id="nc-anadir">Añadir</button>${puedeDictar() ? '<button class="ghost" id="nc-dictar">🎙 Dictar</button>' : ''}</div>
    </div>`;
}

async function copiarTexto(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* sin portapapeles */ }
  try {
    const a = document.createElement('textarea');
    a.value = t; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0';
    document.body.append(a); a.select();
    const ok = document.execCommand('copy');
    a.remove();
    return ok;
  } catch { return false; }
}

$('#consultas').addEventListener('click', async ev => {
  const t = ev.target;
  const bc = t.closest('[data-carta]');
  if (bc) { cartaAbierta = cartaAbierta === bc.dataset.carta ? null : bc.dataset.carta; pintarConsultas(); return; }
  const cp = t.closest('[data-copiar]');
  if (cp) {
    const k = carta(s, cp.dataset.copiar, preguntasDe(s, contextoConsultas(s, terrenoPuesto())));
    if (k) toast(await copiarTexto(`${k.asunto}\n\n${k.texto}`) ? 'Copiada: pégala en el correo o en la sede electrónica' : 'No se pudo copiar: selecciónala con el dedo');
    return;
  }
  const en_ = t.closest('[data-enviada]');
  if (en_) {
    const k = carta(s, en_.dataset.enviada, preguntasDe(s, contextoConsultas(s, terrenoPuesto())));
    if (!k) return;
    marcarEnviada(s, k.ids, today());
    cartaAbierta = null;
    guardarCambio(); pintarConsultas();
    toast(`Apuntado: ${k.ids.length} ${k.ids.length === 1 ? 'pregunta enviada' : 'preguntas enviadas'} hoy. Cuando contesten, apunta cada respuesta en su pregunta.`, 4000);
    return;
  }
  const q = t.closest('[data-quitar-consulta]');
  if (q) { quitarPropia(s, q.dataset.quitarConsulta); guardarCambio(); pintarConsultas(); return; }
  if (t.id === 'nc-dictar') {
    t.disabled = true;
    const texto = await dictar('Tu pregunta');
    t.disabled = false;
    const area = $('#nc-pregunta');
    if (texto && area) area.value = [area.value.trim(), texto].filter(Boolean).join(' ');
    else if (!texto) toast('No he oído nada: prueba otra vez');
    return;
  }
  if (t.id === 'nc-anadir') {
    const id = anadirPropia(s, { para: $('#nc-para').value, pregunta: $('#nc-pregunta').value, supuesto: $('#nc-supuesto').value }, 'p-' + uid());
    if (!id) { toast('Escribe la pregunta'); return; }
    guardarCambio(); pintarConsultas();
    toast(`Añadida: va en la próxima consulta a ${DESTINOS[s.consultas[id].para].nombre}`);
  }
});
$('#consultas').addEventListener('change', ev => {
  const c = ev.target.closest('[data-incluir]');
  if (c) { alternarIncluir(s, c.dataset.incluir, c.checked); guardarCambio(); pintarConsultas(); return; }
  // Al salir de la respuesta se repinta: cambia el estado de la pregunta.
  if (ev.target.closest('[data-respuesta]')) pintarConsultas();
});
$('#consultas').addEventListener('input', ev => {
  const a = ev.target.closest('[data-respuesta]');
  if (!a) return;
  responder(s, a.dataset.respuesta, a.value, today());
  guardarCambio();
});

$('#pasos').addEventListener('click', ev => {
  const b = ev.target.closest('[data-paso]');
  if (b) {
    const st = s.pasos[b.dataset.paso];
    st.estado = ESTADOS[(ESTADOS.indexOf(st.estado) + 1) % ESTADOS.length];
    guardarCambio(); pintarPasos();
    return;
  }
  const d = ev.target.closest('[data-delego]');
  if (d) {
    const st = s.pasos[d.dataset.delego];
    if (d.dataset.v === '1') st.delego = true; else delete st.delego;
    guardarCambio(); pintarPasos();
    return;
  }
  const t = ev.target.closest('[data-abrir]');
  if (t) {
    const id = t.dataset.abrir;
    pasosAbiertos.has(id) ? pasosAbiertos.delete(id) : pasosAbiertos.add(id);
    pintarPasos();
  }
});
$('#pasos').addEventListener('change', ev => {
  const c = ev.target.closest('[data-tarea]');
  if (!c) return;
  const id = c.dataset.tarea;
  s.pasos[id] = alternarTarea(s.pasos[id], id, c.value);
  guardarCambio(); pintarPasos();
});
$('#pasos').addEventListener('input', ev => {
  const id = ev.target.dataset.nota;
  if (id) { s.pasos[id].nota = ev.target.value; guardarCambio(); }
});

// ══════════════════ PLANO ══════════════════
// Las capas del plano son de este móvil, no del proyecto: cada pantalla ve lo suyo.
const LS_CAPAS = 'navata.plano.capas';
let capasPlano = capasDe((() => { try { return JSON.parse(localStorage.getItem(LS_CAPAS) || 'null'); } catch { return null; } })());
const guardarCapas = () => { try { localStorage.setItem(LS_CAPAS, JSON.stringify(capasPlano)); } catch { /* sin sitio */ } };

// Dónde va la casa, sus ventanas y sus muebles: solo cambia con el plano, la parcela o
// la normativa. Se guarda mientras no cambien, porque el plano se repinta al arrastrar.
let parcelaCache = { clave: null, valor: null };
function parcelaPlano() {
  const { catastro, ...resto } = s.parcela || {};
  const clave = JSON.stringify([s.plano, s.normativa, resto, catastro?.vertices, catastro?.entrada]);
  if (parcelaCache.clave === clave) return parcelaCache.valor;
  const ep = enParcela(s);
  let valor = null;
  if (ep) {
    const huecos = huecosDe(s, ep.c);
    const muebles = {};
    valor = { c: ep.c, huecos, muebles: id => (muebles[id] ??= mueblesDe(s, ep.c, id, { huecos })) };
  }
  parcelaCache = { clave, valor };
  return valor;
}

// ── versiones del plano, como en GitHub ──
// Se guarda una versión sola un rato después de cambiar el plano (y al salir de la
// app), antes de cambiar de distribución o de volver atrás; y cuando tú quieras, con
// tu mensaje. Comparar pone la otra debajo, con lo que cambia en colores.
let comparando = null; // {tipo: 'version' | 'dist', id, mezcla: 0 (ahora) … 1 (antes)}
const origenVersion = enApk() ? 'el móvil' : 'la web';
function planoComparado() {
  if (!comparando) return null;
  const x = comparando.tipo === 'version' ? versionesDe(s).find(v => v.id === comparando.id)
    : distribucionesDe(s).find(d => d.id === comparando.id);
  return x?.plano || null;
}
function nombreComparado() {
  if (!comparando) return '';
  if (comparando.tipo === 'dist') return distribucionesDe(s).find(d => d.id === comparando.id)?.nombre || 'otra distribución';
  const v = versionesDe(s).find(x => x.id === comparando.id);
  return v ? `la versión del ${fechaHora(v.fecha)}` : 'otra versión';
}
const fechaHora = f => {
  const d = new Date(f);
  return Number.isNaN(+d) ? '' : `${d.getDate()}-${d.getMonth() + 1}-${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
let versionPendiente = null;
function guardarVersionSola() {
  clearTimeout(versionPendiente); versionPendiente = null;
  if (versionar(s, { auto: true, origen: origenVersion })) { guardarCambio(); if (vista === 'plano' && !estanciaElegida()) pintarPanel(); }
}
function versionarLuego() {
  clearTimeout(versionPendiente);
  versionPendiente = setTimeout(guardarVersionSola, 90000);
}

const LS_CALLE = 'navata.plano.calle';
/** La caja de la planta baja: arriba y en el sótano, lo que manda. */
const envolventeBaja = () => {
  const b = s.plano.plantas.find(p => p.id === 'baja')?.estancias || [];
  return b.length ? cajaPiezas(b) : null;
};
const plano = crearPlano($('#plano-svg'), {
  estado: () => s,
  planta: () => planta,
  seleccion: () => seleccion,
  capas: () => capasPlano,
  parcela: parcelaPlano,
  activo: () => vista === 'plano' && planta !== 'parcela' && planta !== '3d',
  editando: () => editando,
  alZoom: z => { if (planta !== 'parcela' && planta !== '3d') $('#ampliar').classList.toggle('on', z > 1); },
  alMedir: () => pintarMedirBarra(),
  comparar: () => (comparando ? { plano: planoComparado(), mezcla: comparando.mezcla } : null),
  revision: () => revision,
  alTocarCambio: n => { if (!revision) return; revision.elegido = revision.elegido === n ? null : n; plano.pintar(); pintarPanel(); },
  // Con la parcela: hacia dónde mira cada lado (y qué tiene delante), a cuánto queda de cada lindero y el norte.
  norte: () => enParcela(s)?.c.phi ?? null,
  fachadas: () => enParcela(s)?.c.fachadas ?? null,
  lindes: () => enParcela(s)?.c.lindes ?? null,
  envolvente: () => (planta !== 'baja' ? envolventeBaja() : null),
  calleIzquierda: () => { try { return localStorage.getItem(LS_CALLE) === 'izquierda'; } catch { return false; } },
  alGirar: izq => { try { localStorage.setItem(LS_CALLE, izq ? 'izquierda' : 'abajo'); } catch { /* sin sitio */ } },
  antesDeMover: () => pasoAtras(),
  alElegir: id => {
    const e = id ? plantaActual()?.estancias.find(x => x.id === id) : null;
    seleccion = e ? estanciaDe(e) : null;
    if (seleccion && !editando && !comparando) { entrarEditor(); return; }
    plano.pintar(); pintarPanel();
  },
  alMover: fin => {
    r = presupuesto(s);
    cabecera();
    pintarChips();
    if (fin) { recalcular(); pintarPanel(); } else refrescarPanel();
  },
});

// ── el editor a pantalla completa: deshacer, rehacer, entrar y salir ──
function pasoAtras() {
  historia.atras.push(JSON.stringify(s.plano.plantas));
  if (historia.atras.length > 60) historia.atras.shift();
  historia.adelante = [];
  pintarBarraEditor();
}
function volverPaso(de, a) {
  const v = de.pop();
  if (!v) return;
  a.push(JSON.stringify(s.plano.plantas));
  s.plano.plantas = JSON.parse(v);
  if (seleccion && !plantaActual()?.estancias.some(e => e.id === seleccion)) seleccion = null;
  revision = null;
  recalcular(); pintarPlano();
}
const deshacer = () => volverPaso(historia.atras, historia.adelante);
const rehacer = () => volverPaso(historia.adelante, historia.atras);
function entrarEditor() {
  if (editando) return;
  editando = true;
  historia.atras = []; historia.adelante = [];
  $('.plano-wrap').classList.add('editando');
  document.body.classList.add('editando-plano');
  comparando = null;
  plano.rehacerLimites();
  pintarPlano();
}
function salirEditor() {
  editando = false; revision = null; hoja = null; seleccion = null; anadirAbierto = false;
  iaPidiendo?.abort(); iaPidiendo = null;
  $('.plano-wrap').classList.remove('editando');
  document.body.classList.remove('editando-plano');
  if (plano.midiendo()) plano.medir(false);
  plano.rehacerLimites();
  pintarPlano();
}
function pintarBarraEditor() {
  const b = $('#ed-barra');
  if (!b) return;
  b.hidden = !editando;
  if (!editando) { b.innerHTML = ''; return; }
  const corto = p => p.nombre.replace(/^Planta /, '').replace(/^./, c => c.toUpperCase());
  b.innerHTML = `<button class="primary ed-listo" id="ed-listo">✓ Listo</button>
    <div class="seg ed-plantas">${s.plano.plantas.map(p => `<button data-ed-planta="${p.id}" class="${p.id === planta ? 'on' : ''}">${esc(corto(p))}</button>`).join('')}</div>
    <button class="icon-btn small" id="ed-deshacer" aria-label="Deshacer"${historia.atras.length ? '' : ' disabled'}>↶</button>
    <button class="icon-btn small" id="ed-rehacer" aria-label="Rehacer"${historia.adelante.length ? '' : ' disabled'}>↷</button>
    <button class="icon-btn small${plano.midiendo() ? ' on' : ''}" id="ed-medir" aria-label="Medir">📏</button>
    <button class="icon-btn small" id="ed-girar" aria-label="Girar: la calle abajo o a la izquierda" title="La calle abajo o a la izquierda">⟳</button>`;
}

/** Revisa el plano (o lo de una estancia) y, si hay algo, lo enseña para aplicarlo o no. */
function revisarAhora({ foco = null, alSalir = false } = {}) {
  const rev = revisar(s.plano, foco ? { foco, ids: [foco] } : {});
  if (!rev.cambios.length) {
    if (alSalir) { salirEditor(); toast('Todo encaja: nada que ajustar'); return; }
    toast('Todo encaja: nada que ajustar');
    return;
  }
  ponerRevision(rev, { origen: 'ajuste', alSalir });
}
/** Lo que se enseña de una revisión: lo importante, numerado; las rendijas pequeñas, juntas. */
function ponerRevision(rev, { origen, alSalir = false, texto = '' }) {
  const menores = rev.cambios.filter(esRetoque);
  const visibles = rev.cambios.filter(c => !menores.includes(c)).map((c, i) => ({ ...c, n: i + 1 }));
  revision = { plano: rev.plano, cambios: visibles, menores, todos: rev.cambios, elegido: null, origen, alSalir, texto };
  seleccion = null;
  plano.rehacerLimites();
  plano.pintar(); pintarPanel();
}
function aplicarRevision() {
  if (!revision) return;
  pasoAtras();
  versionar(s, { auto: true, origen: origenVersion, mensaje: 'Antes de la revisión' });
  s.plano.plantas = copia(revision.plano.plantas);
  const { alSalir, origen } = revision;
  const n = revision.todos.filter(c => c.aplicado).length;
  revision = null;
  versionar(s, { origen: origenVersion, mensaje: origen === 'ia' ? 'Ajustes de la IA' : `Revisión: ${n} ajuste${n === 1 ? '' : 's'}` });
  recalcular();
  if (alSalir) salirEditor(); else { plano.rehacerLimites(); pintarPlano(); }
  toast(`Aplicado${origen === 'ia' ? ' lo de la IA' : ''}. Si no te convence, ↶ lo deshace`, 3000);
}

function pintarChips() {
  const ep = enParcela(s);
  $('#plantas').innerHTML = s.plano.plantas.map(p => {
    const u = p.estancias.filter(e => e.tipo !== 'hueco').reduce((t, e) => t + areaEstancia(e), 0);
    const corto = p.nombre.replace(/^Planta (\w)/, (_, l) => l.toUpperCase()); // «Baja», «Alta»: caben las cuatro
    return `<button class="chip${p.id === planta ? ' on' : ''}" data-planta="${p.id}">${esc(corto)}<small>${fmtN(u)} m²</small></button>`;
  }).join('') + `<button class="chip${planta === 'parcela' ? ' on' : ''}" data-planta="parcela">Parcela<small>${ep
    ? (ep.c.cabe ? 'cabe' : 'no cabe') : 'sin datos'}</small></button>`
    + `<button class="chip${planta === '3d' ? ' on' : ''}" data-planta="3d">3D<small>${ep ? 'en su sitio' : 'sin datos'}</small></button>`;
}

// La parcela: la casa en su sitio, con el norte arriba. Comparte lienzo y panel con el plano.
const vistaParcela = crearVistaParcela({
  svg: $('#plano-svg'), panel: $('#plano-panel'), estado: () => s, terreno: () => terrenoPuesto(),
  cambiar: fn => { fn(s); recalcular(); pintarPlano(); },
  conectado: () => conectado(configPerfil()),
  sincronizar: () => sincronizar(true),
});

function pintarPlano() {
  if (editando && (planta === 'parcela' || planta === '3d' || vista !== 'plano')) { editando = false; $('.plano-wrap').classList.remove('editando'); document.body.classList.remove('editando-plano'); revision = null; hoja = null; }
  pintarChips();
  pintarBarraEditor();
  const esParcela = planta === 'parcela', es3d = planta === '3d';
  $('#girar').hidden = esParcela || es3d;
  $('#medir').hidden = esParcela || es3d;
  $('#capas').hidden = esParcela || es3d;
  if (esParcela || es3d) {
    if (plano.midiendo()) plano.medir(false);
    $('#medir').classList.remove('on');
    $('#capas-plano').hidden = true;
    $('#capas').classList.remove('on');
  } else if ($('.plano-lienzo').classList.contains('ampliado')) plano.ampliar(false);
  $('#ampliar').classList.toggle('on', esParcela ? $('.plano-lienzo').classList.contains('ampliado')
    : es3d ? $('.plano-wrap').classList.contains('v3-grande') : plano.zoom() > 1);
  pintarMedirBarra();
  if (esParcela || es3d) comparando = null;
  pintarCompararBarra();
  $('#plano-svg').hidden = es3d;
  $('#plano-3d').hidden = !es3d;
  $('#plano-svg').classList.toggle('es-parcela', esParcela);
  if (!es3d) { vista3d?.activar(false); $('.plano-wrap').classList.remove('v3-grande'); }
  if (es3d) { abrir3d(); return; }
  if (esParcela) { vistaParcela.pintar(); return; }
  delete $('#plano-svg').dataset.verify;
  plano.pintar();
  pintarPanel();
}

// La casa en 3D, en su parcela: se carga la primera vez que se abre.
async function abrir3d() {
  if (!vista3d) {
    $('#plano-panel').innerHTML = '<p class="hint">Cargando el 3D…</p>';
    try {
      const { crearVista3d } = await (cargando3d ??= import('./vista3d.js'));
      vista3d ??= crearVista3d({
        contenedor: $('#plano-3d'), panel: $('#plano-panel'), estado: () => s, toast,
        cambiar: fn => { fn(s); recalcular(); if (planta === '3d') vista3d.pintar(); },
        guardarFoto: async (nombre, blob) => { download(nombre, blob, 'image/jpeg'); if (!enApk()) toast('Foto descargada'); return false; },
      });
    } catch (e) {
      cargando3d = null;
      $('#plano-panel').innerHTML = `<p class="hint">No se pudo cargar el 3D: ${esc(e.message || e)}</p>`;
      return;
    }
  }
  if (planta !== '3d' || vista !== 'plano') return;
  vista3d.pintar();
  vista3d.activar(!document.hidden);
}

/** Las reglas que se comprueban solas y lo que pides con tus palabras (lo lee Claude). */
function patronesHTML() {
  const ps = patronesDe(s, volumenDe(s, enParcela(s)));
  const bien = ps.filter(x => x.cumple).length;
  const des = deseosDe(s);
  const marca = x => (x.cumple ? '✓' : x.cumple === false ? '✗' : '?');
  return `<details class="exp" data-exp="patrones"${abierto('patrones')} data-verify="patrones">
    <summary>Cómo se vive la casa · ${bien} de ${ps.length} reglas${des.length ? ` · ${des.length} deseo${des.length > 1 ? 's' : ''} tuyo${des.length > 1 ? 's' : ''}` : ''}</summary>
    <ul class="patrones">${ps.map(x => `<li class="${x.cumple ? 'ok' : x.cumple === false ? 'mal' : 'nose'}" data-patron="${x.id}">
      <b><i>${marca(x)}</i> ${esc(x.titulo)}</b><span>${esc(x.texto)}</span></li>`).join('')}</ul>
    <h4 class="deseos-t">Lo que quieres de la casa <small>· lo lee Claude cuando le escribes</small></h4>
    <ul class="deseos">${des.map(d => `<li data-deseo="${esc(d.id)}"><span>${esc(d.texto)}</span>
      <button class="ghost" data-deseo-quitar="${esc(d.id)}" aria-label="Quitar">✕</button></li>`).join('')}</ul>
    <div class="ed-fila"><input type="text" data-deseo-nuevo placeholder="Ej.: desde la cocina, ver la entrada" aria-label="Lo que quieres de la casa">
      <button data-deseo-add>Añadir</button></div>
  </details>`;
}

/** Las estancias de la planta, a la vista: tocar una la elige; «+ Añadir» saca lo que se puede poner. */
function editorHTML(p) {
  if (comparando) return '';
  const est = p.estancias;
  return `<div class="editor" data-verify="editor">
    <button class="primary entrar-editor" data-ed-entrar>✏️ Editar el plano a pantalla completa</button>
    <div class="ed-cab"><b>Estancias (${est.length})</b>
      <button class="${anadirAbierto ? 'ghost' : 'primary'} mini" data-anadir-abrir aria-expanded="${anadirAbierto}">${anadirAbierto ? 'Cerrar' : '+ Añadir'}</button></div>
    ${anadirAbierto ? `<div class="plantillas" data-verify="plantillas">${PLANTILLAS.map(t =>
      `<button class="chip-plantilla" data-plantilla="${t.id}"><span class="dot t-${t.tipo}"></span>${esc(t.nombre)}<small>${fmtN(t.w, 1)} × ${fmtN(t.h, 1)}</small></button>`).join('')}</div>
      <p class="hint">Se pone en el primer hueco libre de la casa, elegida: luego la mueves o la estiras.</p>` : ''}
    <div class="chips-estancias">${est.map(x => `<button class="chip-est" data-elegir="${x.id}"><span class="dot t-${x.tipo}"></span>${esc(x.nombre)}<small>${x.tipo === 'hueco' ? 'hueco' : fmtN(areaEstancia(x), 1) + ' m²'}</small></button>`).join('')}</div>
    ${est.length ? '<p class="hint">Toca una, aquí o en el dibujo, para cambiar su nombre o su tamaño, moverla o quitarla.</p>' : ''}
  </div>`;
}

/** Lo de abajo en el editor: lo elegido, la revisión, la IA, los bocetos o qué hacer. */
function hojaEditorHTML(p) {
  if (revision) return revisionHTML();
  if (hoja === 'ia') return iaHTML();
  if (hoja === 'bocetos') return bocetosHTML();
  const e = estanciaElegida();
  if (e) return estanciaHTML(e, p);
  const est = p.estancias;
  const util = est.filter(x => x.tipo !== 'hueco').reduce((t, x) => t + areaEstancia(x), 0);
  const unicas = est.filter(x => !x.de || !est.some(y => y.id === x.de));
  return `<div class="editor hoja-ed" data-verify="editor">
    <div class="hoja-cab"><b>${esc(p.nombre)}</b><span>${fmtN(util, 1)} m² útiles</span>
      <button class="ghost mini" data-ed-bocetos>Boceto: «${esc(nombreDe(s.plano))}» ▾</button></div>
    <div class="ed-acciones">
      <button class="${anadirAbierto ? 'ghost' : 'primary'}" data-anadir-abrir aria-expanded="${anadirAbierto}">${anadirAbierto ? 'Cerrar' : '＋ Añadir'}</button>
      <button data-ed-revisar>✓ Revisar</button>
      <button data-ed-ia>✨ Pedir a la IA</button>
    </div>
    ${anadirAbierto ? `<div class="plantillas" data-verify="plantillas">${PLANTILLAS.map(x =>
      `<button class="chip-plantilla" data-plantilla="${x.id}"><span class="dot t-${x.tipo}"></span>${esc(x.nombre)}<small>${fmtN(x.w, 1)} × ${fmtN(x.h, 1)}</small></button>`).join('')}</div>
      <p class="hint">Se pone en el primer hueco libre de la casa, elegida: luego la mueves o la estiras.</p>` : ''}
    <div class="chips-estancias">${unicas.map(x => `<button class="chip-est" data-elegir="${x.id}"><span class="dot t-${x.tipo}"></span>${esc(x.nombre)}<small>${x.tipo === 'hueco' ? 'hueco' : fmtN(areaPiezas(piezasDe(est, x.id)), 1) + ' m²'}</small></button>`).join('')}</div>
    <p class="hint">Toca una estancia, en el dibujo o aquí, para moverla; las asas de sus lados la estiran. Se pega a lo de al lado y a los muros de la otra planta.</p>
  </div>`;
}

/** La estancia elegida: nombre, medidas de la pieza que tiene las asas y lo que se le puede hacer. */
function estanciaHTML(e, p) {
  const ps = piezasDe(p.estancias, e.id);
  const activa = ps.find(x => x.id === plano.piezaActiva()) || ps[0];
  const area = e.tipo === 'hueco' ? 'hueco' : fmtN(areaPiezas(ps), 1) + ' m²';
  // los botones van hacia donde se ve en el dibujo
  const ej = plano.ejes();
  const vec = { '→': [1, 0], '←': [-1, 0], '↓': [0, 1], '↑': [0, -1] };
  const flechas = ['←', '↑', '↓', '→'].map(f => {
    const [sx, sy] = vec[f];
    if (ej.x[0] === sx && ej.x[1] === sy) return [f, 'x', 0.1];
    if (ej.x[0] === -sx && ej.x[1] === -sy) return [f, 'x', -0.1];
    if (ej.y[0] === sx && ej.y[1] === sy) return [f, 'y', 0.1];
    return [f, 'y', -0.1];
  });
  // ancho y alto como se ven en el dibujo
  const horizontal = ej.x[1] === 0;
  const [kAncho, kAlto] = horizontal ? ['w', 'h'] : ['h', 'w'];
  const paso = (k, lbl) => `<div class="paso-tam"><span>${lbl}</span>
    <button class="ghost mini" data-tam="${k}" data-d="-0.1" aria-label="${lbl}: 10 cm menos">−</button>
    <input type="number" step="0.1" inputmode="decimal" data-est="${k}" value="${activa[k]}" aria-label="${lbl} (m)">
    <button class="ghost mini" data-tam="${k}" data-d="0.1" aria-label="${lbl}: 10 cm más">+</button></div>`;
  const choca = pisadas(p, e);
  const otras = s.plano.plantas.filter(x => x.id !== planta);
  const fa = enParcela(s)?.c.fachadas;
  const HACIA = { calle: 'calle', fondo: 'jardín', izquierda: 'izquierda', derecha: 'derecha' };
  const hacia = (eje, d) => {
    const f = !fa ? null : eje === 'x' ? (d > 0 ? fa[1] : fa[3]) : (d > 0 ? fa[2] : fa[0]);
    return f ? `hacia ${HACIA[f.delante] || f.rumbo}` : '';
  };
  return `<div class="editor-estancia" data-verify="estancia" data-id="${esc(e.id)}">
      <div class="ed-fila"><input type="text" data-est="nombre" value="${esc(e.nombre)}" aria-label="Nombre">
        <span class="badge big" id="est-area">${area}</span>
        <button id="est-ok" class="primary" aria-label="Listo con esta estancia">✓ Listo</button></div>
      ${ps.length > 1 ? `<p class="hint">En ${ps.length} piezas: las medidas son de la que tiene las asas. <span class="piezas">${ps.map((x, i) =>
        `<button class="mini${x === activa ? ' on' : ''}" data-pieza="${x.id}">${i ? `Pieza ${i + 1}` : 'Principal'} · ${fmtN(x.w, 1)} × ${fmtN(x.h, 1)}</button>`).join('')}</span></p>` : ''}
      <div class="ed-tam">${paso(kAncho, '↔ Ancho')}${paso(kAlto, '↕ Alto')}</div>
      <div class="aviso-pisa" id="est-pisa"${choca.length ? '' : ' hidden'}>${choca.length ? pisaHTML(e, choca) : ''}</div>
      <div class="ed-acciones">
        <button data-ed-pieza title="Una pieza pegada: para hacerla en L o darle una entrada">＋ Pieza (en L)</button>
        <button id="est-dup">Duplicar</button>
        <button class="danger" id="est-del">Quitar</button>
      </div>
      <details class="exp" data-exp="mas-estancia"${abierto('mas-estancia')}><summary>Más: tipo, otra planta, mover de 10 en 10, posición</summary>
        <div class="ed-fila">
          <select data-est="tipo" aria-label="Tipo">${Object.entries(TIPOS).map(([k, v]) =>
            `<option value="${k}"${k === e.tipo ? ' selected' : ''}>${v}</option>`).join('')}</select>
          ${otras.length ? `<select data-est-planta aria-label="Llevarla a otra planta"><option value="">Llevar a…</option>${otras.map(x =>
            `<option value="${x.id}">${esc(x.nombre)}</option>`).join('')}</select>` : ''}
        </div>
        <div class="ed-mover"><span>Mover 10 cm</span><div>
          ${flechas.map(([f, k, d]) => `<button class="ghost mini" data-mover="${k}" data-d="${d}" aria-label="Mover 10 cm ${esc(hacia(k, d) || f)}">${f}${hacia(k, d) ? `<small>${esc(hacia(k, d).replace(/^hacia /, ''))}</small>` : ''}</button>`).join('')}</div></div>
        <div class="ed-medidas"><label>Desde el extremo 0 (m)<input type="number" step="0.1" inputmode="decimal" data-est="x" value="${activa.x}"></label>
          <label>Desde el otro lado (m)<input type="number" step="0.1" inputmode="decimal" data-est="y" value="${activa.y}"></label></div>
        ${ps.length > 1 && activa !== ps[0] ? '<button class="ghost danger" data-quitar-pieza>Quitar esta pieza</button>' : ''}
      </details>
    </div>`;
}

/** Con qué se pisa, y recortar: la otra alrededor de esta (o esta alrededor de la otra). */
function pisaHTML(e, choca) {
  return `<p>Se pisa con ${esc(choca.map(x => x.nombre).join(', '))}.</p>
    <div class="ed-acciones">${choca.slice(0, 2).map(x => `<button class="mini" data-recortar="${esc(x.id)}" data-cede="otra">Recortar «${esc(x.nombre)}»</button>`).join('')}
      <button class="mini ghost" data-recortar="${esc(choca[0].id)}" data-cede="esta">Recortar esta</button></div>`;
}

/** La revisión: lo que propone, numerado como en el dibujo, para aplicarlo o no. */
function revisionHTML() {
  const rv = revision;
  const NOMBRE = { baja: 'Abajo', alta: 'Arriba', sotano: 'Sótano' };
  const porPlanta = ['baja', 'alta', 'sotano'].map(id => [id, rv.menores.filter(c => c.planta === id).length]).filter(([, n]) => n);
  return `<div class="revision" data-verify="revision" data-origen="${rv.origen}">
    <div class="hoja-cab"><b>${rv.origen === 'ia' ? '✨ Lo que propone la IA' : 'Revisión'}</b><span>${esc(resumenRevision({ cambios: rv.todos }))}</span></div>
    ${rv.texto ? `<p class="hint">${esc(rv.texto)}</p>` : ''}
    <ol class="cambios">${rv.cambios.map(c => `<li class="${c.aplicado ? 'hecho' : 'aviso'}${rv.elegido === c.n ? ' on' : ''}" data-rev-cambio="${c.n}" data-planta-cambio="${c.planta}">
      <b>${c.n}</b><span><small>${NOMBRE[c.planta] || c.planta}${c.aplicado ? '' : ' · para ti'}</small>${esc(c.texto)}</span></li>`).join('')}
      ${porPlanta.length ? `<li class="menores"><b>+</b><span>${porPlanta.map(([id, n]) => `${NOMBRE[id]}: ${n} retoque${n > 1 ? 's' : ''}`).join(' · ')} de centímetros: rendijas y solapes de menos de 30 cm, ya cerrados (en ámbar en el dibujo).</span></li>` : ''}</ol>
    <div class="ed-acciones">
      <button class="primary" data-rev-aplicar>Aplicar</button>
      <button data-rev-descartar>Descartar</button>
      ${rv.origen !== 'ia' ? '<button data-rev-ia>✨ Mejorar con IA</button>' : ''}
      <button class="ghost" data-rev-boceto>Guardar como boceto</button>
    </div>
    <p class="hint">En el dibujo: en ámbar lo que cambia (a trazos, dónde estaba), en verde lo nuevo, en rojo lo que tienes que decidir tú. Toca un número para verlo; cambia de planta arriba para ver las demás.</p>
  </div>`;
}

/** Los bocetos: el que usas (con sus versiones, para volver a una), los guardados y guardar el de ahora como otro. */
let versionesBocetoTodas = false;
function bocetosHTML() {
  const ds = distribucionesDe(s);
  const vs = versionesDe(s).filter(v => (v.plano?.nombre || '') === (s.plano.nombre || ''));
  const ver = versionesBocetoTodas ? vs : vs.slice(0, 6);
  const fecha = f => (f ? new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '');
  const util = pl => `${fmtN(resumenPlano(s, pl).util)} m² útiles`;
  return `<div class="bocetos" data-verify="bocetos">
    <div class="hoja-cab"><b>Bocetos (${ds.length + 1})</b><button class="ghost mini" data-hoja-cerrar>Cerrar</button></div>
    <div class="boceto on"><div><b>${esc(nombreDe(s.plano))}</b><small>el que usas · ${util(s.plano)} · ${vs.length} ${vs.length === 1 ? 'versión' : 'versiones'}</small></div></div>
    ${vs.length ? `<details class="exp versiones-boceto" data-exp="versiones-boceto"${abierto('versiones-boceto')} data-verify="versiones-boceto">
      <summary>Sus versiones: vuelve a la que quieras</summary>
      <ol class="versiones">${ver.map((v, i) => `<li class="version${i === 0 && mismoPlano(v.plano, s.plano) ? ' actual' : ''}" data-version="${esc(v.id)}">
        <div><b>${esc(v.mensaje)}</b><small>${fechaHora(v.fecha)}</small></div>
        ${i === 0 && mismoPlano(v.plano, s.plano) ? '<span class="badge">la de ahora</span>' : `<button class="mini" data-version-volver="${esc(v.id)}">Volver a esta</button>`}</li>`).join('')}</ol>
      ${vs.length > ver.length ? `<button class="ghost mini" data-versiones-boceto-todas>Ver las ${vs.length}</button>` : ''}
    </details>` : ''}
    ${ds.map(d => `<div class="boceto" data-boceto="${esc(d.id)}"><div><b>${esc(d.nombre || 'Sin nombre')}</b><small>${esc(d.autor || '')}${d.fecha ? ' · ' + fecha(d.fecha) : ''} · ${util(d.plano)}</small></div>
      <button class="mini" data-dist-usar="${esc(d.id)}">Abrir</button></div>`).join('')}
    <div class="ed-fila"><input type="text" data-boceto-nombre placeholder="Nombre para guardar este como boceto nuevo" aria-label="Nombre del boceto nuevo">
      <button data-boceto-guardar>Guardar</button></div>
    <p class="hint">Al abrir otro, el que usas queda guardado aquí con sus versiones: no se pierde ninguno.</p>
  </div>`;
}

// ── la pasada con IA (ia.js): la clave se queda en este móvil; lo que vuelve, se revisa y se enseña ──
let iaEstado = { pidiendo: false, desde: 0, error: '' };
/** La IA: la clave si falta, qué se manda, lo que está haciendo o qué ha fallado. */
function iaHTML() {
  const clave = claveIA();
  const cab = `<div class="hoja-cab"><b>✨ Pedir a la IA</b><button class="ghost mini" data-hoja-cerrar>${iaEstado.pidiendo ? 'Cancelar' : 'Cerrar'}</button></div>`;
  if (!clave) {
    return `<div class="ia" data-verify="ia" data-ia="clave">${cab}
      <p>La IA (Claude, de Anthropic) mira tu plano entero y te propone cómo ajustarlo: lo verás en el dibujo, cambio a cambio, antes de aplicar nada.</p>
      <p class="hint">Necesita una clave de la API de Anthropic. Se guarda solo en este móvil, nunca en tus datos ni en GitHub. Cada pasada cuesta unos céntimos.
        <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">Crear una clave</a> (en «Create Key», ponle de nombre «navata»).</p>
      <div class="ed-fila"><input type="password" autocomplete="off" spellcheck="false" data-ia-clave placeholder="sk-ant-…" aria-label="Clave de la API de Anthropic">
        <button class="primary" data-ia-guardar>Guardar</button></div>
    </div>`;
  }
  if (iaEstado.pidiendo) {
    const s_ = Math.round((Date.now() - iaEstado.desde) / 1000);
    return `<div class="ia" data-verify="ia" data-ia="pidiendo">${cab}
      <p class="ia-pensando"><span class="girando">✨</span> La IA está mirando tu plano… <span data-ia-tiempo>${s_} s</span></p>
      <p class="hint">Suele tardar entre medio minuto y dos. Puedes seguir mirando el plano; si te vas del editor, se cancela.</p></div>`;
  }
  return `<div class="ia" data-verify="ia" data-ia="lista">${cab}
    ${iaEstado.error ? `<p class="aviso-pisa" data-ia-error>${esc(iaEstado.error)}</p>` : ''}
    <p>Le mando las tres plantas tal como están, qué hay a cada lado de la casa, la edificabilidad, las reglas que se cumplen y las que no, tus deseos y lo que ha visto la revisión. Te devuelve el plano ajustado, cada cambio explicado.</p>
    <div class="ed-acciones"><button class="primary" data-ia-pedir>✨ Pedir propuesta</button>
      <button class="ghost" data-ia-olvidar>Olvidar la clave</button></div>
  </div>`;
}
function abrirIA() {
  if (!claveIA() || iaEstado.pidiendo) { pintarPanel(); return; }
  if (!iaEstado.error) { pedirPropuestaIA(); return; }
  pintarPanel();
}
let relojIA = null;
async function pedirPropuestaIA() {
  const clave = claveIA();
  if (!clave || iaEstado.pidiendo) return;
  const ep = enParcela(s);
  const ch = comprobaciones(s, r.sup);
  const edif = ch.limites.find(l => l.id === 'edificabilidad');
  const previa = revisar(s.plano);
  const ctx = {
    fachadas: ep?.c.fachadas || null, lindes: ep?.c.lindes || null,
    limites: edif ? `${fmtN(edif.valor, 1)} de ${fmtN(edif.max, 1)} m² construidos como mucho (útil de la baja + útil de la alta sin el hueco, × ${fmtN(s.supuestos.factorConstruido, 2)}).` : '',
    patrones: patronesDe(s, volumenDe(s, ep)),
    deseos: deseosDe(s).map(d => d.texto),
    nota: s.plano.nota || '',
    avisos: previa.cambios.filter(c => !c.aplicado).map(c => c.texto),
  };
  const planoAntes = JSON.stringify(s.plano.plantas);
  iaPidiendo = new AbortController();
  const tope = setTimeout(() => iaPidiendo?.abort(), ESPERA_MAX);
  iaEstado = { pidiendo: true, desde: Date.now(), error: '' };
  pintarPanel();
  clearInterval(relojIA);
  relojIA = setInterval(() => { const x = $('[data-ia-tiempo]'); if (x) x.textContent = `${Math.round((Date.now() - iaEstado.desde) / 1000)} s`; }, 1000);
  try {
    const resp = await pedirIA(clave, s.plano, ctx, { senal: iaPidiendo.signal });
    const prop = leerPropuesta(resp, s.plano);
    if (JSON.stringify(s.plano.plantas) !== planoAntes) throw new Error('Has cambiado el plano mientras tanto: vuelve a pedirla');
    // lo que se le escape a la IA (una rendija, un solape), lo cierra la revisión
    const limpia = revisar(prop.plano);
    const cambios = [...prop.cambios, ...limpia.cambios];
    iaEstado = { pidiendo: false, desde: 0, error: '' };
    hoja = null;
    if (!editando) entrarEditor();
    ponerRevision({ plano: limpia.plano, cambios }, { origen: 'ia', texto: prop.resumen, alSalir: false });
  } catch (e) {
    iaEstado = { pidiendo: false, desde: 0, error: e?.codigo === 'cancelado' ? '' : (e?.message || 'No ha salido bien') };
    if (hoja === 'ia') pintarPanel();
  } finally {
    clearTimeout(tope); clearInterval(relojIA);
    iaPidiendo = null;
  }
}

function pintarPanel() {
  recordarAbiertos($('#plano-panel'));
  const p = plantaActual();
  if (editando) { $('#plano-panel').innerHTML = hojaEditorHTML(p); return; }
  const est = p.estancias;
  const util = est.filter(x => x.tipo !== 'hueco').reduce((t, x) => t + areaEstancia(x), 0);
  const ch = comprobaciones(s, r.sup);
  const avisos = ch.avisos.filter(a => a.planta === planta);
  const lims = planta === 'sotano' ? [] : ch.limites;
  $('#plano-panel').innerHTML = `
    ${diferenciasHTML()}
    <div class="pp-top"><b>${esc(p.nombre)}</b><span>${fmtN(util, 1)} m² útiles</span></div>
    ${editorHTML(p)}
    ${lims.length ? `<div class="mini-barras">${lims.map(barra).join('')}</div>` : ''}
    ${avisos.length ? `<ul class="avisos">${avisos.map(a => `<li>${esc(a.texto)}</li>`).join('')}</ul>` : ''}
    ${anchosHTML(est)}
    ${planta === 'sotano' ? '' : patronesHTML()}
    ${distribucionesHTML()}
    ${versionesHTML()}`;
}

let versionesTodas = false;
/** El historial del plano: cada versión, quién y qué cambió, para comparar o volver. */
function versionesHTML() {
  const vs = versionesDe(s);
  const ver = versionesTodas ? vs : vs.slice(0, 12);
  const quien = v => (v.autor ? esc(v.autor) : `tú${v.origen ? `, desde ${esc(v.origen)}` : ''}`);
  return `<details class="exp" data-exp="versiones"${abierto('versiones')} data-verify="versiones">
    <summary>Versiones (${vs.length}) · como en GitHub</summary>
    <div class="ed-fila version-nueva"><input type="text" data-version-mensaje placeholder="Qué has cambiado (opcional)" aria-label="Qué has cambiado">
      <button class="primary" data-version-guardar>Guardar versión</button></div>
    <p class="hint">Se guarda una sola, un rato después de cambiar el plano y al salir. «Comparar» pone esa versión debajo del plano, con lo que cambia en colores; «Volver» la recupera sin perder la de ahora.</p>
    <ol class="versiones">${ver.map((v, i) => {
      const prev = vs[i + 1];
      const cambio = prev ? diferencias(prev.plano, v.plano) : null;
      const util = cambio ? cambio.util[1] - cambio.util[0] : 0;
      const actual = i === 0 && mismoPlano(v.plano, s.plano);
      return `<li class="version${actual ? ' actual' : ''}${v.auto ? ' auto' : ''}" data-version="${esc(v.id)}">
        <div class="version-cab"><b>${esc(v.mensaje)}</b></div>
        <div class="hint">${fechaHora(v.fecha)} · ${quien(v)}${v.plano.nombre ? ` · «${esc(v.plano.nombre)}»` : ''}${cambio && Math.abs(util) >= 0.05 ? ` · ${util > 0 ? '+' : '−'}${fmtN(Math.abs(util), 1)} m² útiles` : ''}</div>
        ${actual ? '<span class="badge">la de ahora</span>' : `<div class="btn-row"><button class="ghost" data-version-comparar="${esc(v.id)}">Comparar</button>
          <button class="ghost" data-version-volver="${esc(v.id)}">Volver a esta</button></div>`}
      </li>`;
    }).join('')}</ol>
    ${vs.length > ver.length ? `<button class="ghost" data-versiones-todas>Ver las ${vs.length}</button>` : ''}
  </details>`;
}

/** Comparar: la otra debajo del plano y, en el panel, lo que cambia de ella a lo de ahora. */
function comparar(tipo, id) {
  comparando = { tipo, id, mezcla: 0.5 };
  seleccion = null;
  if (plano.midiendo()) { plano.medir(false); $('#medir').classList.remove('on'); }
  pintarPlano();
  $('#plano-panel').scrollTop = 0;
  $('.plano-lienzo').scrollIntoView?.({ block: 'nearest' });
}
function diferenciasHTML() {
  const otro = planoComparado();
  if (!otro) return '';
  const d = diferencias(otro, s.plano);
  const l = lineasCambio(d);
  const util = d.util[1] - d.util[0];
  return `<div class="comparacion" data-verify="comparacion">
    <h4>De ${esc(nombreComparado())} a lo de ahora</h4>
    <p class="hint">${d.iguales ? 'Las estancias son las mismas.' : `${l.length} cambio${l.length > 1 ? 's' : ''}${Math.abs(util) >= 0.05 ? ` · ${util > 0 ? '+' : '−'}${fmtN(Math.abs(util), 1)} m² útiles` : ''}`}</p>
    <ul class="cambios">${l.map(x => `<li class="c-${x.tipo}" data-cambio="${esc(x.planta)}:${esc(x.id)}">${esc(x.texto)}</li>`).join('')}</ul>
  </div>`;
}
function pintarCompararBarra() {
  const b = $('#comparar-barra');
  b.hidden = !comparando || !planoComparado();
  if (b.hidden) return;
  const v = comparando.tipo === 'version' ? versionesDe(s).find(x => x.id === comparando.id) : null;
  const corto = v ? `Con la del ${fechaHora(v.fecha).replace(/-\d{4}/, '')}` : `Con «${esc(nombreComparado())}»`;
  b.innerHTML = `<span>${corto}</span>
    <label class="mezcla">Ahora<input type="range" min="0" max="100" value="${Math.round(comparando.mezcla * 100)}" data-mezcla aria-label="Ahora o antes">Antes</label>
    <button class="ghost" data-comparar-fin aria-label="Dejar de comparar">✕</button>`;
}
$('#comparar-barra').addEventListener('input', ev => {
  if (!ev.target.matches('[data-mezcla]') || !comparando) return;
  comparando.mezcla = Number(ev.target.value) / 100;
  plano.pintar();
});
$('#comparar-barra').addEventListener('click', ev => {
  if (!ev.target.closest('[data-comparar-fin]')) return;
  comparando = null;
  pintarPlano();
});

/** Una línea con cómo sale una distribución: lo que importa para elegir. */
function lineaPlano(x) {
  const mal = v => `<span class="dist-mal">${v}</span>`;
  return [`${fmtN(x.util)} m² útiles`, x.cumple ? `${fmtN(x.construida)} m² construidos` : mal(`${fmtN(x.construida)} m² construidos, pasa del máximo`),
    x.cabe === null ? '' : x.cabe ? 'cabe en la parcela' : mal('no cabe en la parcela'),
    x.puerta === null ? '' : x.puerta ? 'puerta a la calle' : mal('puerta a un lateral'),
    x.avisos ? mal(`${x.avisos} aviso${x.avisos > 1 ? 's' : ''}`) : '', fmtEur(x.total)].filter(Boolean).join(' · ');
}

/** Los bocetos (en el código, distribuciones): el que usas y los guardados, con lo que sale de cada uno. */
function distribucionesHTML() {
  const guardadas = distribucionesDe(s);
  const fecha = f => f ? ` · ${new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}` : '';
  return `<details class="exp" data-exp="distribuciones"${abierto('distribuciones')} data-verify="distribuciones">
    <summary>Bocetos (${guardadas.length + 1}) · usas «${esc(nombreDe(s.plano))}»</summary>
    <div class="dist on" data-dist-actual>
      <label class="dist-nombre">En uso<input type="text" data-dist-nombre value="${esc(s.plano.nombre || '')}" placeholder="Ponle nombre"></label>
      <p class="hint">${lineaPlano(resumenPlano(s, s.plano))}${s.plano.autor ? ` · de ${esc(s.plano.autor)}` : ''}${fecha(s.plano.fecha)}</p>
      <textarea class="dist-nota" data-dist-nota rows="2" placeholder="Qué te gusta y qué cambiarías (lo lee Claude)">${esc(s.plano.nota || '')}</textarea>
    </div>
    ${guardadas.map(d => `<div class="dist" data-dist="${esc(d.id)}">
      <div class="dist-cab"><b>${esc(d.nombre || 'Sin nombre')}</b><span class="hint">${d.autor ? esc(d.autor) : ''}${fecha(d.fecha)}</span></div>
      <p class="hint">${lineaPlano(resumenPlano(s, d.plano))}</p>
      <textarea class="dist-nota" data-dist-nota-de="${esc(d.id)}" rows="2" placeholder="Notas de este boceto">${esc(d.nota || '')}</textarea>
      <div class="btn-row"><button class="primary" data-dist-usar="${esc(d.id)}">Usar este</button>
        <button class="ghost" data-dist-comparar="${esc(d.id)}">Comparar</button>
        <button class="ghost danger" data-dist-borrar="${esc(d.id)}">Borrar</button></div>
    </div>`).join('')}
    <div class="btn-row"><button class="ghost" data-dist-copia>Guardar una copia del que usas</button>
      <button class="ghost" id="plano-partida">Volver al plano de partida</button></div>
    <p class="hint">Cambiar de boceto no pierde nada: el que dejas se guarda aquí, con sus versiones.</p>
  </details>`;
}

function refrescarPanel() {
  const e = estanciaElegida();
  if (!e) return;
  const ps = piezasDe(plantaActual().estancias, e.id);
  const activa = ps.find(x => x.id === plano.piezaActiva()) || e;
  const a = $('#est-area'); if (a) a.textContent = e.tipo === 'hueco' ? 'hueco' : fmtN(areaPiezas(ps), 1) + ' m²';
  const pz = $('#est-pisa');
  if (pz) {
    const choca = pisadas(plantaActual(), e);
    pz.hidden = !choca.length;
    pz.innerHTML = choca.length ? pisaHTML(e, choca) : '';
  }
  for (const k of ['w', 'h', 'x', 'y']) {
    const i = $(`[data-est="${k}"]`);
    if (i && document.activeElement !== i) i.value = activa[k];
  }
}

// ── la barra de arriba del editor ──
$('#ed-barra')?.addEventListener('click', ev => {
  const t = ev.target;
  if (t.closest('#ed-listo')) {
    if (revision) { toast('Antes, aplica o descarta lo que propone la revisión'); return; }
    if (plano.midiendo()) { plano.medir(false); pintarMedirBarra(); }
    seleccion = null; hoja = null; anadirAbierto = false;
    revisarAhora({ alSalir: true });
    return;
  }
  const bp = t.closest('[data-ed-planta]');
  if (bp) { planta = bp.dataset.edPlanta; seleccion = null; pintarPlano(); return; }
  if (t.closest('#ed-deshacer')) { deshacer(); return; }
  if (t.closest('#ed-rehacer')) { rehacer(); return; }
  if (t.closest('#ed-medir')) { plano.medir(); pintarBarraEditor(); pintarMedirBarra(); return; }
  if (t.closest('#ed-girar')) {
    const izq = plano.girar();
    pintarPanel();
    toast(enParcela(s) ? (izq ? 'La calle, a la izquierda' : 'La calle, abajo') : 'Girado');
  }
});

$('#plantas').addEventListener('click', ev => {
  const b = ev.target.closest('[data-planta]');
  if (!b) return;
  planta = b.dataset.planta; seleccion = null;
  pintarPlano();
});
$('#girar').addEventListener('click', () => { if (planta !== 'parcela') plano.girar(); });
$('#ampliar').addEventListener('click', ev => {
  if (planta === '3d') { // en el 3D, «ampliar» quita el panel de abajo: más casa en la pantalla
    const on = $('.plano-wrap').classList.toggle('v3-grande');
    ev.currentTarget.classList.toggle('on', on);
    return;
  }
  if (planta === 'parcela') {
    const on = plano.ampliar();
    vistaParcela.pintarDibujo();
    ev.currentTarget.classList.toggle('on', on);
    toast(on ? 'Ampliado: desliza para moverte' : 'Dibujo entero');
    return;
  }
  // La casa: zoom (también con dos dedos o la rueda); dos toques en el fondo, entero.
  const on = plano.alternarZoom();
  ev.currentTarget.classList.toggle('on', on);
  toast(on ? 'Ampliado: un dedo fuera de las estancias para moverte, dos para el zoom' : 'Dibujo entero');
});

// ── el visor: capas y medir ──
function pintarCapas() {
  const conParcela = !!parcelaPlano();
  $('#capas-plano').innerHTML = `<div class="capas-cab"><b>Capas</b><button class="ghost" data-capas-cerrar aria-label="Cerrar">✕</button></div>
    ${CAPAS.map(c => {
      const sin = c.parcela && !conParcela;
      return `<label class="chk capa${sin ? ' sin' : ''}"><input type="checkbox" data-capa-plano="${c.id}"${capasPlano[c.id] && !sin ? ' checked' : ''}${sin ? ' disabled' : ''}>
        <span>${esc(c.nombre)}${sin ? ' <small>con la parcela</small>' : ''}</span></label>`;
    }).join('')}`;
}
$('#capas').addEventListener('click', ev => {
  const abre = $('#capas-plano').hidden;
  if (abre) pintarCapas();
  $('#capas-plano').hidden = !abre;
  ev.currentTarget.classList.toggle('on', abre);
});
$('#capas-plano').addEventListener('click', ev => {
  if (!ev.target.closest('[data-capas-cerrar]')) return;
  $('#capas-plano').hidden = true;
  $('#capas').classList.remove('on');
});
$('#capas-plano').addEventListener('change', ev => {
  const c = ev.target.closest('[data-capa-plano]');
  if (!c) return;
  capasPlano = { ...capasPlano, [c.dataset.capaPlano]: c.checked };
  guardarCapas();
  plano.pintar();
});
function pintarMedirBarra() {
  const n = plano.medidas().length, on = plano.midiendo();
  const b = $('#medir-barra');
  b.hidden = !on && !n;
  if (b.hidden) return;
  b.innerHTML = `<span>${on ? 'Toca y arrastra para medir: se pega a esquinas y bordes.' : ''}${n ? ` ${n} medida${n > 1 ? 's' : ''}.` : ''}</span>
    ${n ? '<button class="ghost" data-medidas-borrar>Borrar</button>' : ''}${on ? '<button class="primary" data-medir-fin>Hecho</button>' : ''}`;
}
$('#medir').addEventListener('click', ev => {
  const on = plano.medir();
  ev.currentTarget.classList.toggle('on', on);
  pintarMedirBarra();
});
$('#medir-barra').addEventListener('click', ev => {
  if (ev.target.closest('[data-medidas-borrar]')) plano.borrarMedidas();
  if (ev.target.closest('[data-medir-fin]')) { plano.medir(false); $('#medir').classList.remove('on'); }
  pintarMedirBarra();
});

/** Lo libre de cada pasillo y las puertas que se quedan cortas, con lo que significa. */
function anchosHTML(est) {
  const tab = tabiquesDe(est).tabiques;
  const anchos = anchosDePaso(est, tab);
  const nombre = id => est.find(e => e.id === id)?.nombre || '';
  const cortas = tabiquesEnPlano(est, tab).filter(t => t.puerta?.tipo === 'puerta' && t.puerta.ancho < PASO.puerta);
  if (!anchos.length && !cortas.length) return '';
  return `<div class="anchos-paso" data-verify="anchos-paso"><h4>Anchos de paso</h4>
    ${anchos.map(a => `<div class="ancho paso-${a.estado}" data-ancho="${esc(a.id)}"><div><b>${esc(a.nombre)}</b><span>${fmtN(a.libre, 2)} m libres</span></div>
      <small>${esc(TEXTO_PASO[a.estado])}</small></div>`).join('')}
    ${cortas.map(t => `<div class="ancho paso-estrecho" data-puerta-corta="${esc(t.entre.join('-'))}"><div><b>Puerta ${esc(nombre(t.entre[0]))} – ${esc(nombre(t.entre[1]))}</b><span>${fmtN(t.puerta.ancho, 2)} m</span></div>
      <small>el tabique no da para más: para una silla de ruedas, 0,80 m de paso</small></div>`).join('')}
    <p class="hint">Libre: de tabique a tabique, que se come 5 cm por cada lado. La Comunidad de Madrid no tiene norma propia de habitabilidad: la referencia es la de Madrid capital (pasillos de 0,90 m) y, para ir en silla de ruedas, la del Código Técnico (1,20 m de paso y puertas de 0,80 m).</p>
  </div>`;
}

$('#plano-panel').addEventListener('click', ev => {
  if (planta === '3d') return; // el panel del 3D lo atiende vista3d.js
  const t = ev.target;
  if (t.closest('[data-deseo-add]')) { anadirDeseo(); return; }
  if (t.closest('[data-deseo-quitar]')) {
    const id = t.closest('[data-deseo-quitar]').dataset.deseoQuitar;
    const d = deseosDe(s).find(x => x.id === id);
    if (!d || !confirm(`¿Quitar «${d.texto}»?`)) return;
    s.deseos = deseosDe(s).filter(x => x.id !== id);
    recalcular(); pintarPanel();
    return;
  }
  const li = t.closest('[data-elegir]');
  if (li) {
    seleccion = li.dataset.elegir;
    plano.elegirPieza(li.dataset.elegir);
    if (!editando) { entrarEditor(); return; }
    plano.pintar(); pintarPanel(); return;
  }
  const p = plantaActual();
  if (t.closest('[data-ed-entrar]')) { entrarEditor(); return; }
  if (t.closest('[data-anadir-abrir]')) { anadirAbierto = !anadirAbierto; if (!editando) { entrarEditor(); return; } pintarPanel(); return; }
  const pl = t.closest('[data-plantilla]');
  if (pl) {
    pasoAtras();
    const r_ = nuevaEstancia(s.plano, planta, pl.dataset.plantilla, uid());
    if (!r_) return;
    anadirAbierto = false;
    seleccion = r_.e.id;
    plano.elegirPieza(r_.e.id);
    if (!editando) entrarEditor();
    recalcular(); pintarPlano();
    toast(r_.pisa ? `«${r_.e.nombre}» no cabe libre: está encima de otra, muévela o haz sitio` : `Añadido «${r_.e.nombre}»: muévelo o estíralo a tu gusto`, 3000);
    return;
  }
  // ── el editor: revisión, IA, bocetos, piezas y recortes ──
  if (t.closest('[data-ed-revisar]')) { revisarAhora(); return; }
  if (t.closest('[data-ia-guardar]')) {
    const k = $('[data-ia-clave]')?.value.trim() || '';
    if (!pareceClave(k)) { toast('Eso no parece una clave de Anthropic (empieza por sk-ant-)'); return; }
    guardarClaveIA(k);
    iaEstado.error = '';
    toast('Clave guardada en este móvil');
    pedirPropuestaIA(); // la habías pedido: se pide ya, sin otro toque
    return;
  }
  if (t.closest('[data-ia-olvidar]')) { guardarClaveIA(''); iaEstado.error = ''; pintarPanel(); toast('Clave olvidada'); return; }
  if (t.closest('[data-ia-pedir]')) { pedirPropuestaIA(); return; }
  if (t.closest('[data-ed-ia]') || t.closest('[data-rev-ia]')) {
    // desde una revisión: la IA parte de tu plano (y sabe lo que ha visto la revisión); si no se quita, la tapa
    if (revision) { revision = null; plano.rehacerLimites(); plano.pintar(); }
    hoja = 'ia'; abrirIA(); return;
  }
  if (t.closest('[data-ed-bocetos]')) { hoja = 'bocetos'; pintarPanel(); return; }
  if (t.closest('[data-hoja-cerrar]')) { hoja = null; iaPidiendo?.abort(); pintarPanel(); return; }
  if (t.closest('[data-rev-aplicar]')) { aplicarRevision(); return; }
  if (t.closest('[data-rev-descartar]')) {
    const salir = revision?.alSalir;
    revision = null;
    if (salir) salirEditor(); else { plano.rehacerLimites(); pintarPlano(); }
    return;
  }
  if (t.closest('[data-rev-boceto]') && revision) {
    const nombre = `${revision.origen === 'ia' ? 'Propuesta de la IA' : 'Revisado'} (${fechaHora(new Date().toISOString())})`;
    const d = { id: 'dist-' + uid(), nombre, autor: revision.origen === 'ia' ? 'Claude' : 'Álvaro', fecha: today(), nota: revision.texto || null, plano: { plantas: copia(revision.plano.plantas) } };
    s.distribuciones = [...distribucionesDe(s), d];
    recalcular(); pintarPanel();
    toast(`Guardado como boceto «${nombre}»: lo tienes en Bocetos`, 3000);
    return;
  }
  const rc = t.closest('[data-rev-cambio]');
  if (rc && revision) {
    const n = Number(rc.dataset.revCambio);
    revision.elegido = revision.elegido === n ? null : n;
    const c = revision.cambios.find(x => x.n === n);
    if (c && c.planta !== planta && revision.elegido) planta = c.planta;
    pintarPlano(); return;
  }
  if (t.closest('[data-boceto-guardar]')) {
    const i = $('[data-boceto-nombre]');
    const nombre = i?.value.trim();
    if (!nombre) { i?.focus(); toast('Ponle un nombre'); return; }
    const antes = distribucionesDe(s).length;
    const d = guardarActual(s, nombre);
    recalcular(); pintarPanel();
    toast(distribucionesDe(s).length > antes ? `Guardado «${d.nombre}» en Bocetos` : `Ya estaba guardado como «${d.nombre}»`);
    return;
  }
  const bp = t.closest('[data-pieza]');
  if (bp) { plano.elegirPieza(bp.dataset.pieza); pintarPanel(); return; }
  const e0 = estanciaElegida();
  const piezaActiva = () => (e0 ? piezasDe(p.estancias, e0.id).find(x => x.id === plano.piezaActiva()) || e0 : null);
  const br = t.closest('[data-recortar]');
  if (br && e0) {
    const otra = br.dataset.recortar;
    const [cede, queda] = br.dataset.cede === 'esta' ? [e0.id, otra] : [otra, e0.id];
    const res = recortar(p.estancias, cede, queda, i => `${uid()}${i}`);
    if (!res) return;
    if (!res.piezas.length) { toast('Se la comería entera: muévela mejor'); return; }
    pasoAtras();
    const nombreCede = p.estancias.find(x => x.id === cede)?.nombre || '';
    p.estancias = sustituir(p.estancias, cede, res.piezas);
    recalcular(); plano.pintar(); pintarPanel();
    toast(`«${nombreCede}» recortada${res.piezas.length > 1 ? `: queda en ${res.piezas.length === 2 ? 'L' : 'piezas'}` : ''} (${fmtN(res.perdido, 1)} m² menos)`, 3000);
    return;
  }
  if (t.closest('[data-ed-pieza]') && e0) {
    pasoAtras();
    const junto = piezaActiva();
    const libre = rr => !p.estancias.some(x => { const i = interseccion(x, rr); return i && i.w * i.h > 0.01; });
    const nueva = piezaNueva(p.estancias, junto.id, uid(), libre);
    if (!nueva) return;
    p.estancias.push(nueva);
    plano.elegirPieza(nueva.id);
    recalcular(); plano.pintar(); pintarPanel();
    toast('Pieza añadida: estírala con sus asas hasta donde quieras (para una L o una entrada)', 3500);
    return;
  }
  if (t.closest('[data-quitar-pieza]') && e0) {
    const pz = piezaActiva();
    if (!pz || pz.id === e0.id) return;
    pasoAtras();
    p.estancias = quitarPieza(p.estancias, pz.id);
    plano.elegirPieza(e0.id);
    recalcular(); plano.pintar(); pintarPanel();
    return;
  }
  const bt = t.closest('[data-tam]');
  const bm = t.closest('[data-mover]');
  if ((bt || bm) && e0) {
    pasoAtras();
    if (bt) cambiarTam(piezaActiva(), bt.dataset.tam, Number(bt.dataset.d));
    else mover(e0, bm.dataset.mover, Number(bm.dataset.d), p.estancias);
    recalcular(); pintarChips(); plano.pintar(); refrescarPanel();
    return;
  }
  if (t.id === 'est-ok') {
    const id = seleccion;
    seleccion = null;
    plano.pintar(); pintarPanel();
    if (editando && id) revisarAhora({ foco: id });
  } else if (t.id === 'est-dup') {
    pasoAtras();
    const r_ = duplicar(s.plano, planta, estanciaElegida(), uid());
    if (!r_) return;
    seleccion = r_.e.id;
    plano.elegirPieza(r_.e.id);
    recalcular(); pintarPlano();
    if (r_.pisa) toast('La copia no cabe libre: está encima de otra, muévela', 3000);
  } else if (t.id === 'est-del') {
    const e = estanciaElegida();
    if (!e) return;
    pasoAtras();
    const quitar = new Set(piezasDe(p.estancias, e.id).map(x => x.id));
    p.estancias = p.estancias.filter(x => !quitar.has(x.id));
    seleccion = null;
    recalcular(); pintarPlano();
    toast(`Quitado «${e.nombre}». ↶ lo devuelve`, 3000);
  } else if (t.id === 'plano-partida') {
    if (!confirm('¿Volver al plano de partida? El boceto que usas queda guardado en Bocetos.')) return;
    guardarActual(s);
    versionar(s, { auto: true, origen: origenVersion, mensaje: 'Antes de volver al plano de partida' });
    s.plano = copia(PLANO); seleccion = null;
    versionar(s, { origen: origenVersion, mensaje: 'Vuelves al plano de partida' });
    recalcular(); pintarPlano();
  } else if (t.closest('[data-dist-usar]')) {
    versionar(s, { auto: true, origen: origenVersion, mensaje: 'Antes de cambiar de boceto' });
    const res = usarDistribucion(s, t.closest('[data-dist-usar]').dataset.distUsar);
    if (!res) return;
    hoja = null; historia.atras = []; historia.adelante = [];
    versionar(s, { origen: origenVersion, mensaje: `Pasas a «${res.ahora}»` });
    comparando = null;
    seleccion = null; recalcular(); pintarPlano();
    toast(`Ahora usas «${res.ahora}»; «${res.antes}» queda guardado en Bocetos`);
  } else if (t.closest('[data-dist-borrar]')) {
    const id = t.closest('[data-dist-borrar]').dataset.distBorrar;
    const d = distribucionesDe(s).find(x => x.id === id);
    if (!d || !confirm(`¿Borrar «${d.nombre || 'Sin nombre'}»? No se puede deshacer.`)) return;
    borrarDistribucion(s, id); recalcular(); pintarPlano();
  } else if (t.closest('[data-dist-comparar]')) {
    comparar('dist', t.closest('[data-dist-comparar]').dataset.distComparar);
  } else if (t.closest('[data-version-comparar]')) {
    comparar('version', t.closest('[data-version-comparar]').dataset.versionComparar);
  } else if (t.closest('[data-version-volver]')) {
    const id = t.closest('[data-version-volver]').dataset.versionVolver;
    const v = versionesDe(s).find(x => x.id === id);
    if (!v || !confirm(`¿Volver a la versión del ${fechaHora(v.fecha)}? La de ahora queda guardada en el historial.`)) return;
    pasoAtras();
    volverA(s, id, { origen: origenVersion });
    comparando = null; seleccion = null;
    recalcular(); guardarCambio(); pintarPlano();
    toast('Has vuelto a esa versión; la de antes sigue en el historial');
  } else if (t.closest('[data-version-guardar]')) {
    const i = $('[data-version-mensaje]');
    const v = versionar(s, { origen: origenVersion, mensaje: i?.value || '' });
    if (!v) { toast('No hay cambios desde la última versión'); return; }
    guardarCambio(); pintarPanel();
    toast('Versión guardada');
  } else if (t.closest('[data-versiones-todas]')) {
    versionesTodas = true; pintarPanel();
  } else if (t.closest('[data-versiones-boceto-todas]')) {
    versionesBocetoTodas = true; pintarPanel();
  } else if (t.closest('[data-dist-copia]')) {
    const antes = distribucionesDe(s).length;
    const d = guardarActual(s, `Copia de ${nombreDe(s.plano)}`);
    recalcular(); pintarPlano();
    toast(distribucionesDe(s).length > antes ? `Guardada «${d.nombre}»` : `Ya estaba guardada como «${d.nombre}»`);
  }
});

function anadirDeseo() {
  const i = $('[data-deseo-nuevo]');
  const texto = i?.value.trim();
  if (!texto) { i?.focus(); return; }
  s.deseos = [...deseosDe(s), { id: uid(), texto, fecha: today(), autor: 'Álvaro' }];
  recalcular(); pintarPanel();
  toast('Apuntado: lo leo cuando me escribas');
}
$('#plano-panel').addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && ev.target.matches('[data-deseo-nuevo]')) { ev.preventDefault(); anadirDeseo(); }
});

$('#plano-panel').addEventListener('change', ev => {
  if (planta === '3d') return;
  if ('distNota' in ev.target.dataset || 'distNotaDe' in ev.target.dataset) {
    const v = ev.target.value.trim();
    const d = 'distNota' in ev.target.dataset ? s.plano : distribucionesDe(s).find(x => x.id === ev.target.dataset.distNotaDe);
    if (!d) return;
    if (v) d.nota = v; else delete d.nota;
    recalcular(); return;
  }
  if ('distNombre' in ev.target.dataset) {
    const v = ev.target.value.trim();
    if (v) s.plano.nombre = v; else delete s.plano.nombre;
    recalcular(); return;
  }
  if ('estPlanta' in ev.target.dataset) {
    const e = estanciaElegida(), a = ev.target.value;
    if (!e || !a) return;
    pasoAtras();
    if (!aOtraPlanta(s.plano, e.id, planta, a)) return;
    planta = a;  // se va con ella, sigue elegida
    recalcular(); pintarPlano();
    toast(`«${e.nombre}» pasa a ${s.plano.plantas.find(x => x.id === a)?.nombre.toLowerCase() || a}, en el mismo sitio`);
    return;
  }
  const k = ev.target.dataset.est;
  const e = estanciaElegida();
  if (!k || !e) return;
  const ps = piezasDe(plantaActual().estancias, e.id);
  if (k === 'nombre' || k === 'tipo') {
    pasoAtras();
    for (const x of ps) x[k] = ev.target.value || x[k];
  } else {
    const v = numero(ev.target.value);
    if (v === null || ((k === 'w' || k === 'h') && v < 0.3)) { toast('Escribe una medida válida'); return; }
    pasoAtras();
    // las medidas y la posición, de la pieza que tiene las asas
    const activa = ps.find(x => x.id === plano.piezaActiva()) || e;
    activa[k] = r2(v);
  }
  recalcular();
  pintarChips();
  plano.pintar();
  refrescarPanel();
});

// ══════════════════ DIAGNÓSTICO (🩺) ══════════════════
// Lo que ve la app cuando algo falla, a tu repositorio privado (perfil/diagnostico/) para
// que Claude lo lea, o copiado para pegarlo en el chat. Ver diagnostico.js.
async function versionApp() {
  try { return (await (await fetch('sw.js', { cache: 'no-store' })).text()).match(/VERSION = '([^']+)'/)?.[1] || ''; } catch { return ''; }
}
/** Lo que está mirando: la pestaña, la planta, el editor, la revisión, el 3D y el texto de abajo. */
function estadoApp() {
  const v3 = $('#plano-3d');
  return {
    vista, planta, editando, seleccion, hoja, zoom: plano.zoom(), calle: plano.calleIzquierda() ? 'izquierda' : 'abajo',
    revision: revision ? { origen: revision.origen, cambios: revision.todos.map(c => `${c.planta}: ${c.texto}`) } : null,
    capas: capasPlano,
    plano: { nombre: s.plano.nombre || '', plantas: s.plano.plantas.map(p => ({ id: p.id, estancias: p.estancias.length, piezas: p.estancias.filter(e => e.de).length })) },
    parcela: s.parcela ? { giro: s.parcela.giro ?? 0, desdeCalle: s.parcela.desdeCalle ?? null, subida: s.parcela.subida ?? null } : null,
    v3: vista3d && v3 && !v3.hidden ? { ...vista3d.estado(), ...Object.fromEntries(Object.entries(v3.dataset)) } : null,
    ia: { clave: !!claveIA(), pidiendo: iaEstado.pidiendo, error: iaEstado.error || '' },
    texto: ($(`#view-${vista}`)?.innerText || '').replace(/\s+\n/g, '\n').slice(0, 2500),
  };
}
function pintarDiagnostico() {
  let d = $('#diag');
  if (!d) { d = document.createElement('div'); d.id = 'diag'; d.className = 'diag'; document.body.append(d); }
  const con = conectado(configPerfil());
  d.innerHTML = `<div class="diag-caja" data-verify="diagnostico" role="dialog" aria-label="Mandar a Claude lo que ves">
    <b>🩺 Mandar a Claude lo que ves</b>
    <p class="hint">Escribe o dicta qué falla. Se manda con lo que tiene la app ahora: la versión, la pantalla, los últimos errores, lo que estás mirando y una captura. Va a tu repositorio privado y lo leo de ahí.</p>
    <textarea data-diag-nota rows="3" placeholder="Ej.: el 3D se queda en negro al abrirlo"></textarea>
    <div class="ed-acciones">
      ${puedeDictar() ? '<button data-diag-dictar>🎙 Dictar</button>' : ''}
      <button class="primary" data-diag-enviar${con ? '' : ' disabled'}>Enviar a Claude</button>
      <button data-diag-copiar>Copiar</button>
      <button class="ghost" data-diag-cerrar>Cerrar</button>
    </div>
    ${con ? '' : '<p class="hint">Para enviarlo hace falta tener GitHub conectado (Resumen › Tus datos). Mientras, «Copiar» y lo pegas en el chat.</p>'}
  </div>`;
  d.hidden = false;
  setTimeout(() => $('[data-diag-nota]')?.focus(), 50);
}
async function informeAhora() {
  return informeDiagnostico({ nota: $('[data-diag-nota]')?.value || '', version: await versionApp(), build: enApk() ? String(versionInstalada() || '') : '', apk: enApk(), estado: estadoApp() });
}
const blobABase64 = b => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => res(''); fr.readAsDataURL(b); });
async function enviarDiagnostico() {
  const boton = $('[data-diag-enviar]');
  if (boton) { boton.disabled = true; boton.textContent = 'Enviando…'; }
  const cfg = configPerfil();
  try {
    const inf = await informeAhora();
    const base = `perfil/diagnostico/${marcaDiagnostico()}`;
    const ficheros = [{ ruta: `${base}.json`, base64: aBase64(JSON.stringify(inf, null, 1)) }];
    // la captura: el 3D si está a la vista; si no, el plano (un SVG que se ve solo)
    if (vista === 'plano' && planta === '3d' && vista3d) {
      const b = await vista3d.captura(1200);
      if (b) ficheros.push({ ruta: `${base}.jpg`, base64: await blobABase64(b) });
    } else if (vista === 'plano' && !$('#plano-svg').hidden) {
      let css = '';
      try { css = await (await fetch('assets/css/casa.css')).text(); } catch { /* sin estilos */ }
      ficheros.push({ ruta: `${base}.svg`, base64: aBase64(svgSuelto($('#plano-svg'), css)) });
    }
    const nota = inf.nota ? `: ${inf.nota.slice(0, 60)}` : '';
    await subirFicheros(cfg, ficheros, `Diagnóstico desde ${enApk() ? 'el móvil' : 'la web'}${nota}`);
    $('#diag').hidden = true;
    toast('Enviado: lo leo en tu repositorio', 3000);
  } catch (e) {
    toast(`No se ha podido enviar: ${e?.message || e}. Prueba «Copiar»`, 4000);
    if (boton) { boton.disabled = false; boton.textContent = 'Enviar a Claude'; }
  }
}
$('#diagnostico')?.addEventListener('click', () => pintarDiagnostico());
document.addEventListener('click', async ev => {
  if (!ev.target.closest?.('#diag')) return;
  if (ev.target.closest('[data-diag-cerrar]') || ev.target.id === 'diag') { $('#diag').hidden = true; return; }
  if (ev.target.closest('[data-diag-enviar]')) { enviarDiagnostico(); return; }
  if (ev.target.closest('[data-diag-copiar]')) {
    const inf = await informeAhora();
    toast(await copiarTexto(JSON.stringify(inf, null, 1)) ? 'Copiado: pégalo en el chat con Claude' : 'No se ha podido copiar', 3000);
    return;
  }
  if (ev.target.closest('[data-diag-dictar]')) {
    const t = await dictar().catch(() => '');
    const a = $('[data-diag-nota]');
    if (t && a) a.value = (a.value ? `${a.value} ` : '') + t;
  }
});

// ══════════════════ ENERGÍA ══════════════════
const vistaEnergia = crearVistaEnergia($('#energia'), {
  estado: () => s,
  resultado: energiaActual,
  toast,
  cambiar: fn => {
    const antes = r.resumen[esc_()].total;
    fn(s);
    recalcular();
    const d = r.resumen[esc_()].total - antes;
    if (Math.abs(d) >= 1) toast(`Presupuesto: ${d > 0 ? '+' : ''}${fmtEur(d)}`, 2200);
    vistaEnergia.pintar();
  },
});

// ══════════════════ NAVEGACIÓN ══════════════════
function pintar() {
  cabecera();
  if (vista === 'resumen') pintarResumen();
  else if (vista === 'plano') pintarPlano();
  else if (vista === 'calidades') pintarCalidades();
  else if (vista === 'presupuesto') pintarPresupuesto();
  else if (vista === 'mantenimiento') pintarMantenimiento();
  else if (vista === 'materiales') pintarMateriales();
  else if (vista === 'energia') vistaEnergia.pintar();
  else if (vista === 'pasos') pintarPasos();
  else if (vista === 'consultas') pintarConsultas();
}

// Calidades, Partidas y Mantenimiento viven juntas en la pestaña Obra.
const pestana = v => (['calidades', 'presupuesto', 'materiales', 'mantenimiento'].includes(v) ? 'obra' : v === 'consultas' ? 'pasos' : v);

function irA(v) {
  if (v === 'obra') v = obra;
  if (pestana(v) === 'obra') obra = v;
  const cambia = vista !== v;
  vista = v;
  if (v !== 'plano') vista3d?.activar(false);
  // El enlace dice dónde estás: al recargar, o al volver desde Terreno, se abre aquí.
  try { history.replaceState(null, '', v === 'resumen' ? location.pathname : `#${v}`); } catch { /* nada */ }
  $$('.view').forEach(x => x.classList.toggle('active', x.id === 'view-' + v));
  $$('#tabbar .tab').forEach(x => x.classList.toggle('active', x.dataset.view === pestana(v)));
  pintar();
  if (cambia) $(`#view-${v} .scroll`)?.scrollTo(0, 0);
}

$('#tabbar').addEventListener('click', ev => {
  const b = ev.target.closest('[data-view]');
  if (b) irA(b.dataset.view);
});
document.addEventListener('click', ev => {
  const be = ev.target.closest('[data-esc]');
  if (be) { s.escenario = +be.dataset.esc; recalcular(); pintar(); return; }
  const ir = ev.target.closest('[data-ir]');
  if (ir) irA(ir.dataset.ir);
});
window.addEventListener('resize', debounce(() => { if (vista === 'plano') plano.pintar(); }, 150));

// ══════════════════ VERSIÓN NUEVA ══════════════════
// Igual que la app de topografía: la versión nueva espera hasta que aceptas.
// En el APK no hay service worker: la app ya está entera en el teléfono, y uno
// serviría la versión de antes después de cada actualización.
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !enApk()) {
  let recargando = false;
  const avisar = w => {
    $('#nueva-version').hidden = false;
    $('#actualizar').onclick = () => w.postMessage('SKIP_WAITING');
  };
  navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) avisar(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nuevo = reg.installing;
      nuevo?.addEventListener('statechange', () => {
        if (nuevo.state === 'installed' && navigator.serviceWorker.controller) avisar(nuevo);
      });
    });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recargando) return;
    recargando = true;
    location.reload();
  });
}

// En el APK se abre donde lo dejaste (ver index.html).
try { localStorage.setItem('navata.pagina', 'casa'); sessionStorage.setItem('navata.abierta', '1'); } catch { /* nada */ }
vigilarApk();
setTimeout(() => sincronizar(), 1200);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && versionPendiente) guardarVersionSola();
  if (document.visibilityState === 'visible') sincronizar();
  else if (configPerfil().token) sincronizar();
  // el 3D no pinta con la app en segundo plano
  vista3d?.activar(!document.hidden && vista === 'plano' && planta === '3d');
});

// El historial empieza con el plano tal como está la primera vez que se abre.
if (!versionesDe(s).length && !sinTocar() && versionar(s, { auto: true, origen: origenVersion })) guardarCambio();

// Se abre en la vista del enlace (casa.html#obra, desde la barra de Terreno); si no, en Resumen.
const VISTAS = ['resumen', 'plano', 'obra', 'calidades', 'presupuesto', 'materiales', 'mantenimiento', 'energia', 'pasos', 'consultas'];
const deEnlace = decodeURIComponent(location.hash.slice(1));
if (VISTAS.includes(deEnlace)) irA(deEnlace); else pintar();
