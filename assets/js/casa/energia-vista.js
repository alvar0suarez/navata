// energia-vista.js — la pestaña Energía: en qué se va la luz, lo que da el tejado
// mes a mes, qué sale de eso y, debajo, los ajustes de cada parte. Recibe el estado
// y el resultado ya calculado (energia.js) y avisa de los cambios con `cambiar`.

import { esc } from '../util.js';
import { fmtN, fmtEur } from './calculo.js';
import { BLOQUES, MESES, MESES_LARGOS, TECNOLOGIAS, CLIMA } from './energia.js';

const r1 = v => Math.round(v * 10) / 10;
const kwh = v => `${fmtN(v)} kWh`;
const pc = v => `${Math.round(v * 100)} %`;
const dec = (v, d = 1) => fmtN(v, Math.abs(v % 1) > 0.001 ? d : 0);
const leer = (o, ruta) => ruta.split('.').reduce((x, k) => x?.[k], o);
function poner(o, ruta, valor) {
  const k = ruta.split('.');
  let x = o;
  for (let i = 0; i < k.length - 1; i++) x = x[k[i]];
  x[k.at(-1)] = valor;
}

// ── piezas ──
const fila = (k, v) => `<div class="fila"><span>${k}</span><span>${v}</span></div>`;
function num(s, ruta, etiqueta, { pct = false, min = 0, max = null, ud = '' } = {}) {
  const v = leer(s.energia, ruta);
  return `<label><span>${etiqueta}${ud ? ` <small>· ${ud}</small>` : ''}</span><input type="number" step="any" inputmode="decimal"
    data-e="${ruta}"${pct ? ' data-pct="1"' : ''} data-min="${min}"${max != null ? ` data-max="${max}"` : ''}
    value="${pct ? r1(v * 100) : v}"></label>`;
}
const seg = (s, ruta, opciones) => {
  const actual = String(leer(s.energia, ruta));
  return `<div class="seg seg-mini" data-e-seg="${ruta}">${opciones.map(([v, t]) =>
    `<button data-v="${v}" class="${String(v) === actual ? 'on' : ''}">${t}</button>`).join('')}</div>`;
};
const enProyecto = (s, id, texto) => `<div class="en-proyecto"><span>${texto}</span>
  <div class="seg seg-cal seg-mini" data-cal-e="${id}">${[['si', 'Sí'], ['no', 'No']].map(([v, t]) =>
    `<button data-v="${v}" class="${s.calidades[id] === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
const NIVEL = { ok: ['✓', 'Bien'], info: ['ℹ', 'Dato'], aviso: ['⚠', 'Ojo'] };

// ══════════════════ GRÁFICOS ══════════════════

/** Barra partida: en qué se va la luz en el año. */
function barraBloques(en) {
  const total = BLOQUES.reduce((t, b) => t + en.anual.bloques[b.id], 0) || 1;
  const partes = BLOQUES.map((b, i) => ({ ...b, i, v: en.anual.bloques[b.id], f: en.anual.bloques[b.id] / total }));
  return `<div class="partida" role="img" aria-label="${esc(partes.map(p => `${p.nombre}: ${kwh(p.v)}, ${pc(p.f)}`).join('; '))}">
      ${partes.filter(p => p.v > 0).map(p => `<div class="parte s${p.i + 1}" style="flex-grow:${p.f.toFixed(4)}" title="${esc(`${p.nombre}: ${kwh(p.v)}`)}">
        ${p.f >= 0.12 ? `<span>${pc(p.f)}</span>` : ''}</div>`).join('')}
    </div>
    <div class="leyenda">${partes.map(p => `<div class="ley"><i class="s${p.i + 1}"></i><span>${p.nombre}</span>
      <b>${kwh(p.v)}</b><small>${pc(p.f)}</small></div>`).join('')}</div>`;
}

/** Columnas por mes (lo que se gasta, por bloques) y la línea de lo que da el tejado. */
function graficoMeses(en, elegido) {
  const W = 360, H = 190, izq = 34, abajo = 20, arriba = 8;
  const alto = H - abajo - arriba, ancho = W - izq - 4;
  const meses = en.meses;
  const tope = Math.max(...meses.map(m => Math.max(m.consumo, m.produccion)), 1);
  const paso = tope > 3000 ? 1000 : tope > 1500 ? 500 : tope > 600 ? 200 : 100;
  const maxY = Math.ceil(tope / paso) * paso;
  const y = v => arriba + alto - v / maxY * alto;
  const banda = ancho / 12, barra = Math.min(18, banda - 8);
  const xc = i => izq + banda * i + banda / 2;
  let g = '';
  for (let v = 0; v <= maxY; v += paso) {
    g += `<line class="rejilla" x1="${izq}" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}"/>`;
    g += `<text class="eje" x="${izq - 5}" y="${y(v) + 3.5}" text-anchor="end">${v >= 1000 ? fmtN(v / 1000, v % 1000 ? 1 : 0) + ' mil' : fmtN(v)}</text>`;
  }
  meses.forEach((m, i) => {
    let base = 0;
    const vivos = BLOQUES.map((b, k) => ({ k, v: m.bloques[b.id] })).filter(p => p.v > 0);
    const apagado = elegido !== null && elegido !== i ? ' apagado' : '';
    vivos.forEach((p, j) => {
      const y0 = y(base), y1 = y(base + p.v);
      const h = Math.max(0, y0 - y1 - (j ? 2 : 0)); // 2 px de hueco entre trozos
      const x = xc(i) - barra / 2;
      if (j === vivos.length - 1) {
        const rr = Math.min(4, h);
        g += `<path class="s${p.k + 1}${apagado}" d="M${x},${y0 - (j ? 2 : 0)} v${-(h - rr)} q0,${-rr} ${rr},${-rr} h${barra - 2 * rr} q${rr},0 ${rr},${rr} v${h - rr} z"/>`;
      } else g += `<rect class="s${p.k + 1}${apagado}" x="${x}" y="${y1}" width="${barra}" height="${h}"/>`;
      base += p.v;
    });
    g += `<text class="eje" x="${xc(i)}" y="${H - 6}" text-anchor="middle">${MESES[i][0].toUpperCase()}</text>`;
  });
  if (en.kWp > 0) {
    g += `<polyline class="linea-sol" points="${meses.map((m, i) => `${xc(i)},${y(m.produccion)}`).join(' ')}"/>`;
    meses.forEach((m, i) => { g += `<circle class="punto-sol${elegido === i ? ' on' : ''}" cx="${xc(i)}" cy="${y(m.produccion)}" r="4"/>`; });
  }
  meses.forEach((m, i) => {
    g += `<rect class="toque" data-mes="${i}" x="${izq + banda * i}" y="0" width="${banda}" height="${H}"><title>${esc(textoMes(en, i))}</title></rect>`;
  });
  return `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Lo que gastas y lo que da el tejado, mes a mes">${g}</svg>`;
}

function textoMes(en, i) {
  const m = en.meses[i];
  return `${MESES_LARGOS[i]}: gastas ${kwh(m.consumo)} y el tejado da ${kwh(m.produccion)}; cubre el ${pc(m.cubre)}`;
}

function detalleMes(en, i) {
  if (i === null) return '<p class="hint">Toca un mes para ver el detalle.</p>';
  const m = en.meses[i];
  return `<div class="det-mes"><b>${MESES_LARGOS[i][0].toUpperCase() + MESES_LARGOS[i].slice(1)}</b>
    <span>Gastas ${kwh(m.consumo)}: ${BLOQUES.filter(b => m.bloques[b.id] > 0).map(b => `${b.nombre.toLowerCase()} ${fmtN(m.bloques[b.id])}`).join(' · ')}</span>
    <span>El tejado da ${kwh(m.produccion)} y cubre el ${pc(m.cubre)}. Compras ${kwh(m.importa)} y viertes ${kwh(m.exporta)}.</span>
    <span>Luz: ${fmtEur(m.neto)} (sin el tejado, ${fmtEur(m.costeSin)})</span></div>`;
}

function tablaMeses(en) {
  return `<div class="tabla-scroll"><table class="tabla">
    <thead><tr><th>Mes</th>${BLOQUES.map(b => `<th>${b.nombre}</th>`).join('')}<th>Gastas</th><th>Tejado</th><th>Cubre</th><th>€</th></tr></thead>
    <tbody>${en.meses.map((m, i) => `<tr><td>${MESES[i]}</td>${BLOQUES.map(b => `<td>${fmtN(m.bloques[b.id])}</td>`).join('')}
      <td>${fmtN(m.consumo)}</td><td>${fmtN(m.produccion)}</td><td>${pc(m.cubre)}</td><td>${fmtN(m.neto)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Año</td>${BLOQUES.map(b => `<td>${fmtN(en.anual.bloques[b.id])}</td>`).join('')}
      <td>${fmtN(en.anual.consumo)}</td><td>${fmtN(en.anual.produccion)}</td><td>${pc(en.anual.autosuficiencia)}</td><td>${fmtN(en.anual.neto)}</td></tr></tfoot>
  </table></div>`;
}

// ══════════════════ LA PANTALLA ══════════════════

/** Hacia dónde mira la teja solar: de la parcela (con su plano) o a mano. */
function orientacionHTML(s, en) {
  const o = en.orientacion;
  const lado = g => `${Math.abs(Math.round(g))}° ${g >= 0 ? 'al oeste' : 'al este'} del sur`;
  const seg = o.hayParcela ? `<div class="seg seg-mini" data-orient>
      <button data-v="parcela" class="${o.tejado ? 'on' : ''}">De la parcela</button>
      <button data-v="mano" class="${o.tejado ? '' : 'on'}">A mano</button></div>` : '';
  if (o.tejado) return `${seg}<p class="hint" data-verify="orientacion-parcela">Mira al ${esc(o.tejado.rumbo)}, ${lado(o.tejado.desdeSur)}:
    sale de cómo está la casa en la parcela, con la cumbrera ${o.tejado.cumbrera === 'larga' ? 'a lo largo' : 'a lo ancho'}. Se cambia en Plano › Parcela.</p>`;
  return `${seg}<p class="hint">Orientación: 0 es el sur; positivo, hacia el oeste.${o.hayParcela ? '' : ' Con la forma de tu parcela en tus datos, sale sola de cómo esté la casa.'}</p>`;
}

export function crearVistaEnergia(el, { estado, resultado, cambiar, toast }) {
  let elegido = null;
  const abiertos = new Set();
  const det = (id, resumen, cuerpo) => `<details class="card ajustes" data-sec="${id}"${abiertos.has(id) ? ' open' : ''}>
    <summary><span class="aj-tit">${resumen[0]}</span><span class="aj-sub">${resumen[1]}</span></summary>${cuerpo}</details>`;

  function pintar() {
    // Lo abierto se lee del DOM justo antes de repintar: el evento «toggle» llega
    // tarde (en otra tarea) y, si el repintado va antes, se pierde con el nodo viejo.
    for (const d of el.querySelectorAll('details[data-sec]')) d.open ? abiertos.add(d.dataset.sec) : abiertos.delete(d.dataset.sec);
    const fino = (id, resumen, cuerpo) => `<details class="finos" data-sec="${id}"${abiertos.has(id) ? ' open' : ''}><summary>${resumen}</summary>${cuerpo}</details>`;
    const s = estado(), en = resultado();
    const E = s.energia, a = en.anual;
    const si = id => s.calidades[id] === 'si';
    const f = en.faldon;
    const coches = E.coches;

    const tejado = det('tejado', ['Tejado y batería', si('tejaSolar')
      ? `${dec(en.kWp)} kWp · ${fmtN(en.area)} m² · batería ${si('bateria') ? fmtN(E.bateria.kwh) + ' kWh' : 'no'}` : 'sin teja solar'], `
      ${enProyecto(s, 'tejaSolar', 'Teja solar en el proyecto')}
      ${si('tejaSolar') ? `
      ${seg(s, 'solar.tecnologia', Object.entries(TECNOLOGIAS).map(([k, t]) => [k, `${t.nombre} · ${fmtN(t.wpm2)} Wp/m²`]))}
      <p class="hint">${esc(en.tecnologia.nota)}</p>
      <div class="seg seg-mini" data-area>
        <button data-v="auto" class="${E.solar.area == null ? 'on' : ''}">Todo el faldón · ${fmtN(f.util)} m²</button>
        <button data-v="mano" class="${E.solar.area != null ? 'on' : ''}">A mano</button></div>
      ${E.solar.area != null ? `<div class="row3">${num(s, 'solar.area', 'Teja solar', { ud: 'm²' })}</div>` : ''}
      <p class="hint">El faldón de la teja solar sale del plano: ${dec(f.largo)} m de largo × ${dec(f.inclinado)} m en inclinado (${fmtN(f.area)} m²);
        con el ${pc(E.solar.aprovechable)} aprovechable, ${fmtN(f.util)} m².</p>
      ${orientacionHTML(s, en)}
      <div class="row3">${num(s, 'solar.inclinacion', 'Inclinación', { ud: '°', max: 70 })}
        ${en.orientacion.tejado ? '' : num(s, 'solar.orientacion', 'Orientación', { ud: '° desde el sur', min: -90, max: 90 })}
        ${num(s, 'solar.inversor', 'Inversor', { ud: 'kW' })}</div>
      <p class="hint">Inclinación: la ordenanza pide faldones de 20 a 45°.</p>
      ${fino('tejado-mas', 'Más ajustes del tejado', `
        <div class="row3">${num(s, 'solar.faldon', 'Fondo que cubre el faldón', { pct: true, ud: '%', max: 100 })}
          ${num(s, 'solar.alero', 'Alero', { ud: 'm' })}${num(s, 'solar.aprovechable', 'Aprovechable', { pct: true, ud: '%', max: 100 })}</div>
        <div class="row3">${num(s, 'solar.perdidas', 'Pérdidas', { pct: true, ud: '%', max: 60 })}
          ${num(s, 'solar.sombras', 'Sombras', { pct: true, ud: '%', max: 90 })}</div>`)}
      <div class="filas">${fila('Potencia', `${dec(en.kWp)} kWp`)}${fila('Produce', `${kwh(a.produccion)} al año · ${fmtN(en.especifica)} kWh por kWp`)}</div>
      ${enProyecto(s, 'bateria', 'Batería')}
      ${si('bateria') ? `<div class="row3">${num(s, 'bateria.kwh', 'Capacidad', { ud: 'kWh' })}
        ${num(s, 'bateria.reserva', 'Reserva para apagones', { pct: true, ud: '%', max: 90 })}</div>` : ''}` : ''}`);

    const p = en.demanda.partes;
    const sumaP = k => p[k].reduce((t, v) => t + v, 0);
    const casa = det('casa', ['La casa', `${kwh(a.bloques.casa)} al año · ${fmtN(E.casa.personas)} personas`], `
      <div class="filas">
        ${fila('Calefacción (aerotermia)', kwh(sumaP('calefaccion')))}${fila('Refrigeración', kwh(sumaP('refrigeracion')))}
        ${fila('Agua caliente', kwh(sumaP('acs')))}${fila('Electrodomésticos, cocina y luz', kwh(sumaP('electro')))}
        ${fila('Despacho', kwh(sumaP('despacho')))}${fila('Ventilación, red y domótica', kwh(sumaP('siempre')))}
        ${fila('<b>Total</b>', `<b>${kwh(a.bloques.casa)}</b>`)}
      </div>
      <div class="row3">${num(s, 'casa.personas', 'Personas', { min: 1 })}
        ${num(s, 'casa.calefaccion', 'Calor que pide', { ud: 'kWh/m²·año' })}${num(s, 'casa.refrigeracion', 'Frío que pide', { ud: 'kWh/m²·año' })}</div>
      <p class="hint">Una casa muy bien aislada, con triple vidrio y ventilación con recuperador, pide 20-35 kWh/m² al año de calor; una que solo cumple el mínimo, 45-60.</p>
      <div class="en-proyecto"><span>La aerotermia trabaja</span>${seg(s, 'casa.climaConSol', [['true', 'Con el sol'], ['false', 'Repartida']])}</div>
      <p class="hint">Con suelo radiante, el suelo guarda el calor: calentar a mediodía aprovecha el tejado.</p>
      ${fino('casa-mas', 'Más ajustes de la casa', `
        <div class="row3">${num(s, 'casa.scop', 'SCOP calor')}${num(s, 'casa.seer', 'SEER frío')}${num(s, 'casa.copAcs', 'COP agua caliente')}</div>
        <div class="row3">${num(s, 'casa.electro', 'Electrodomésticos y luz', { ud: 'kWh/año' })}
          ${num(s, 'casa.despacho', 'Despacho', { ud: 'kWh/año' })}${num(s, 'casa.siempre', 'Siempre encendido', { ud: 'kWh/año' })}</div>
        <div class="row3">${num(s, 'casa.aprovechaCalor', 'Calor del sótano que llega a la casa', { pct: true, ud: '%', max: 100 })}</div>`)}`);

    const c = en.coches;
    const cochesHTML = det('coches', ['Coches', c.n ? `${c.n} · ${fmtN(c.km)} km al año · ${kwh(a.bloques.coches)} en casa` : 'ninguno'], `
      ${coches.map((x, i) => `<div class="coche">
        <div class="en-proyecto"><input type="text" class="nombre-coche" data-e="coches.${i}.nombre" value="${esc(x.nombre)}" aria-label="Nombre">
          ${seg(s, `coches.${i}.activo`, [['true', 'Sí'], ['false', 'No']])}</div>
        ${x.activo ? `<div class="row3">${num(s, `coches.${i}.km`, 'Km al año')}${num(s, `coches.${i}.consumo`, 'Consumo', { ud: 'kWh/100 km' })}</div>
        <div class="row3">${num(s, `coches.${i}.enCasa`, 'Carga en casa', { pct: true, ud: '%', max: 100 })}
          ${num(s, `coches.${i}.deDia`, 'De eso, con sol', { pct: true, ud: '%', max: 100 })}</div>` : ''}
      </div>`).join('')}
      <p class="hint">«Con sol»: la parte que cargas a mediodía, con el coche en casa. El resto va de madrugada, con la tarifa valle.</p>
      ${c.n ? `<div class="filas">
        ${fila('En gasolina gastarías', `${fmtEur(c.gasolina)} al año`)}
        ${fila('En eléctrico, en casa', `${fmtEur(c.costeCasa)} al año`)}
        ${fila('En eléctrico, fuera', `${fmtEur(c.costeFuera)} al año · ${kwh(c.kwhFuera)}`)}
        ${fila('<b>Ahorras</b>', `<b>${fmtEur(c.ahorro)} al año</b>`)}</div>` : ''}
      ${fino('coches-mas', 'Precios de los coches', `
        <div class="row3">${num(s, 'combustible.precio', 'Gasolina', { ud: '€/L' })}${num(s, 'combustible.consumo', 'Un coche de gasolina', { ud: 'L/100 km' })}
          ${num(s, 'tarifa.publica', 'Cargar fuera', { ud: '€/kWh' })}</div>`)}`);

    const h = en.huerto, H = E.huerto;
    const huerto = det('huerto', ['Huerto', si('huerto') ? `${dec(H.hoja + H.fruto)} m² · ${kwh(h.kwh)} · ${fmtN(h.kgHoja + h.kgFruto)} kg al año` : 'no'], `
      ${enProyecto(s, 'huerto', 'Huerto en el proyecto')}
      ${si('huerto') ? `
      <div class="row3">${num(s, 'huerto.hoja', 'Hoja y aromáticas', { ud: 'm²' })}${num(s, 'huerto.fruto', 'Fruto (tomate, pimiento, fresa)', { ud: 'm²' })}</div>
      <p class="hint">m² de cultivo sumando todas las alturas de la estantería. Mejor en un cuarto cerrado junto al garaje que en el propio garaje: necesita humedad y temperatura controladas.</p>
      <div class="en-proyecto"><span>Luces</span>${seg(s, 'huerto.horario', [['sol', 'De 6 a 22, con el sol'], ['noche', 'De 22 a 14, tarifa valle']])}</div>
      <div class="filas">
        ${fila('Hoja', `${fmtN(h.kgHoja)} kg al año · coméis unos ${fmtN(h.comeHoja)}`)}
        ${fila('Fruto', `${fmtN(h.kgFruto)} kg al año · coméis unos ${fmtN(h.comeFruto)}`)}
        ${fila('Para lo que coméis bastan', `${dec(h.m2Hoja)} m² de hoja y ${dec(h.m2Fruto)} m² de fruto`)}
        ${fila('Luz por kilo', `hoja ${fmtN(h.kwhKgHoja)} kWh · fruto ${fmtN(h.kwhKgFruto)} kWh`)}
        ${fila('Te cuesta en luz', `${fmtEur(h.coste)} al año · ${dec(h.kw, 2)} kW encendido`)}
        ${fila('Lo que no compras', `${fmtEur(h.valor)} al año`)}
      </div>
      ${fino('huerto-mas', 'Más ajustes del huerto', `
        <div class="row3">${num(s, 'huerto.eficacia', 'LED', { ud: 'µmol/J' })}${num(s, 'huerto.clima', 'Clima y bombas', { pct: true, ud: '% de las luces', max: 200 })}</div>
        <div class="row3">${num(s, 'huerto.rendHoja', 'Hoja', { ud: 'kg/m²·año' })}${num(s, 'huerto.rendFruto', 'Fruto', { ud: 'kg/m²·año' })}</div>
        <div class="row3">${num(s, 'huerto.precioHoja', 'Hoja en la tienda', { ud: '€/kg' })}${num(s, 'huerto.precioFruto', 'Fruto en la tienda', { ud: '€/kg' })}</div>
        <div class="row3">${num(s, 'huerto.comeHoja', 'Hoja por persona', { ud: 'kg/año' })}${num(s, 'huerto.comeFruto', 'Fruto por persona', { ud: 'kg/año' })}</div>
        <p class="hint">Las granjas verticales comerciales sacan 60-105 kg de lechuga por m² y año. En casa, con NFT o aeroponía, 40-50 es razonable.</p>`)}` : ''}`);

    const ia = en.ia, I = E.ia;
    const iaHTML = det('ia', ['IA en casa', si('cuartoIA') ? `${dec(I.kw)} kW ahora · hasta ${dec(I.kwMax)} kW · ${kwh(ia.kwh)}` : 'no'], `
      ${enProyecto(s, 'cuartoIA', 'Cuarto de servidores en el proyecto')}
      ${si('cuartoIA') ? `
      <div class="row3">${num(s, 'ia.kw', 'Equipos al empezar', { ud: 'kW' })}${num(s, 'ia.kwMax', 'Lo máximo que prevés', { ud: 'kW' })}
        ${num(s, 'ia.uso', 'Uso medio', { pct: true, ud: '%', max: 100 })}</div>
      <div class="row3">${num(s, 'ia.pue', 'Refrigeración (PUE)', { min: 1 })}${num(s, 'ia.deDia', 'Trabajo que puedes mover al sol', { pct: true, ud: '%', max: 100 })}</div>
      <div class="filas">
        ${fila('Al empezar', `${kwh(ia.kwh)} al año · ${fmtEur(ia.coste)}`)}
        ${fila('Al máximo', `${kwh(ia.kwhMax)} al año · ${fmtEur(ia.costeMax)}`)}
      </div>
      <p class="hint">PUE: por cada kWh de los equipos, lo que suma el frío del cuarto. La instalación (cuadro, cables y frío) se prepara para lo máximo; las cuentas del año van con lo de empezar.</p>` : ''}`);

    const T = E.tarifa, d = en.dinero;
    const tarifa = det('tarifa', ['Tarifa y dinero', `${fmtEur(a.neto)} al año de luz · ahorras ${fmtEur(d.ahorro)}`], `
      <div class="filas">
        ${fila('Todo de la red, sin tejado', `${fmtEur(a.costeSin)} al año`)}
        ${fila('Lo que compras', `${fmtEur(a.costeCon)} al año · ${kwh(a.importa)}`)}
        ${fila('Te compensan lo que viertes', `−${fmtEur(a.compensado)} · ${kwh(a.exporta)}`)}
        ${fila('<b>Pagas de energía</b>', `<b>${fmtEur(a.neto)} al año</b>`)}
        ${fila('Término de potencia', `${fmtEur(d.terminoPotencia)} al año, con o sin tejado`)}
        ${si('tejaSolar') ? fila('Tejado, inversor y batería', `${fmtEur(d.inversion)} con IVA · ${d.retorno ? `se pagan en ${fmtN(d.retorno)} años` : 'no se pagan'}`) : ''}
      </div>
      <div class="row3">${num(s, 'tarifa.punta', 'Punta', { ud: '€/kWh' })}${num(s, 'tarifa.llano', 'Llano', { ud: '€/kWh' })}${num(s, 'tarifa.valle', 'Valle', { ud: '€/kWh' })}</div>
      <p class="hint">Sin impuestos, como vienen en las ofertas. Punta: de 10 a 14 y de 18 a 22; llano: de 8 a 10, de 14 a 18 y de 22 a 24; valle: de noche y todo el fin de semana.</p>
      <div class="row3">${num(s, 'tarifa.excedentes', 'Excedentes', { ud: '€/kWh' })}${num(s, 'tarifa.impuestos', 'Impuestos', { pct: true, ud: '%', max: 60 })}
        ${num(s, 'tarifa.potencia', 'Potencia', { ud: '€/kW·año' })}</div>
      <div class="en-proyecto"><span>Batería virtual</span>${seg(s, 'tarifa.bateriaVirtual', [['true', 'Sí'], ['false', 'No']])}</div>
      <p class="hint">Sin batería virtual, lo que viertes solo descuenta hasta lo que pagas de energía ese mes; con ella, lo que sobra se guarda para los siguientes.</p>`);

    const como = det('como', ['Cómo se calcula', 'datos y supuestos'], `
      <p class="hint">Un día tipo de cada mes, hora a hora, laborable y de fin de semana. El sol: la radiación media de cada mes sobre horizontal
        (media de PVGIS, NASA y Meteonorm en Las Rozas, a 8 km: ${fmtN(CLIMA.global.reduce((t, v) => t + v, 0))} kWh/m² al año) repartida por horas y llevada
        al plano del tejado (modelo HDKR). Las tejas van pegadas a la cubierta y se calientan: se cuenta. La batería carga con lo que sobra, descarga cuando falta
        y guarda la reserva. La calefacción se reparte por grados-día con las temperaturas de Galapagar; el agua caliente, 28 L por persona y día a 60 °C.</p>
      <p class="hint">Lo que cuesta cada parte (huerto, IA, coches) es lo que sube la factura por tenerla, no un reparto a partes iguales.
        Los días nublados seguidos no salen en el día tipo: el autoconsumo real será algo menor. Son cifras para decidir, no para el contrato.</p>`);

    el.innerHTML = `
      <div class="card hero">
        <div class="hero-total">${pc(a.autosuficiencia)}</div>
        <p class="hint">de lo que gastas lo pone tu tejado</p>
        <div class="cifras">
          <div><b>${fmtN(a.consumo)}</b><span>kWh al año que gastas</span></div>
          <div><b>${fmtN(a.produccion)}</b><span>kWh que da el tejado</span></div>
          <div><b>${fmtEur(d.ahorro)}</b><span>menos de luz al año</span></div>
        </div>
      </div>
      <div class="card"><h2>En qué se va la luz</h2>${barraBloques(en)}</div>
      <div class="card">
        <div class="card-head"><h2>Mes a mes</h2><span class="ley-linea"><i></i>Tejado</span></div>
        <div class="leyenda en-linea">${BLOQUES.map((b, i) => `<div class="ley"><i class="s${i + 1}"></i><span>${b.nombre}</span></div>`).join('')}</div>
        ${graficoMeses(en, elegido)}
        <div id="det-mes">${detalleMes(en, elegido)}</div>
        ${fino('tabla', 'Ver la tabla', tablaMeses(en))}
      </div>
      <div class="card"><h2>Lo que sale de esto</h2>
        <ul class="conclusiones">${en.conclusiones.map(x => `<li class="${x.nivel}"><span class="ico" aria-label="${NIVEL[x.nivel][1]}">${NIVEL[x.nivel][0]}</span><span>${esc(x.texto)}</span></li>`).join('')}</ul>
      </div>
      ${tejado}${casa}${cochesHTML}${huerto}${iaHTML}${tarifa}${como}`;
  }

  // ── lo que toca el dedo ──
  el.addEventListener('click', ev => {
    const t = ev.target;
    const mes = t.closest('[data-mes]');
    if (mes) {
      const i = +mes.dataset.mes;
      elegido = elegido === i ? null : i;
      pintar();
      return;
    }
    const b = t.closest('button[data-v]');
    if (!b) return;
    const cont = b.parentElement;
    if (cont.dataset.calE) {
      const id = cont.dataset.calE;
      if (estado().calidades[id] === b.dataset.v) return;
      cambiar(s => { s.calidades[id] = b.dataset.v; });
    } else if (cont.dataset.eSeg) {
      const ruta = cont.dataset.eSeg;
      const v = b.dataset.v === 'true' ? true : b.dataset.v === 'false' ? false : b.dataset.v;
      if (leer(estado().energia, ruta) === v) return;
      cambiar(s => poner(s.energia, ruta, v));
    } else if ('orient' in cont.dataset) {
      const auto = b.dataset.v === 'parcela';
      cambiar(s => {
        s.parcela = { ...(s.parcela || {}), orientarTejado: auto };
        // Al pasar a mano se parte de lo que daba la parcela, no de un número viejo.
        if (!auto) s.energia.solar.orientacion = resultado().orientacion.grados;
      });
    } else if ('area' in cont.dataset) {
      cambiar(s => {
        s.energia.solar.area = b.dataset.v === 'auto' ? null : Math.round(resultado().faldon.util);
      });
    }
  });

  el.addEventListener('change', ev => {
    const t = ev.target, ruta = t.dataset.e;
    if (!ruta) return;
    if (t.type === 'text') {
      const v = t.value.trim();
      if (v) cambiar(s => poner(s.energia, ruta, v));
      return;
    }
    const n = parseFloat(String(t.value).replace(',', '.'));
    const min = parseFloat(t.dataset.min ?? '0'), max = t.dataset.max ? parseFloat(t.dataset.max) : Infinity;
    if (!Number.isFinite(n) || n < min || n > max) {
      toast(`Escribe un número${Number.isFinite(max) ? ` entre ${fmtN(min)} y ${fmtN(max)}` : ''}`);
      t.value = t.dataset.pct ? r1(leer(estado().energia, ruta) * 100) : leer(estado().energia, ruta);
      return;
    }
    cambiar(s => poner(s.energia, ruta, t.dataset.pct ? n / 100 : n));
  });

  return { pintar };
}
