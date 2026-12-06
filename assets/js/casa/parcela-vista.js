// parcela-vista.js — la casa en su parcela, con el norte arriba: la calle y la
// entrada, los retranqueos, lo que se puede construir, la casa con sus estancias de
// la planta baja, hacia dónde mira cada fachada, el sol a la hora que elijas y la
// sombra que da la casa. Debajo, lo que se decide (dónde va la casa, cómo va la
// cumbrera) y lo que sale de ello, en frases.

import { esc } from '../util.js';
import { enParcela, fmtN } from './calculo.js';
import { parcelaDe, normativaDe, solA, sombra, conclusionesParcela, rumboLargo, MES, LUGAR } from './parcela.js';
import { sol as produccionSolar } from './energia.js';
import { curvasEnLocal, TIERRAS, REFERENCIAS } from './terreno.js';

const MARGEN = 4;  // m de aire alrededor de la parcela
const n1 = v => fmtN(v, Math.abs(v % 1) > 0.05 ? 1 : 0);
const pts = arr => arr.map(([x, y]) => `${x.toFixed(2)},${(-y).toFixed(2)}`).join(' ');
const ANIO = 2027;
const recibidorDe = s => s.plano.plantas.find(p => p.id === 'baja')?.estancias
  .find(e => /recib|entrada|vest[ií]bulo/i.test(e.nombre)) || null;

/**
 * @param {{svg: SVGSVGElement, panel: HTMLElement, estado: () => object,
 *          cambiar: (fn: (s: object) => void) => void}} o
 */
export function crearVistaParcela({ svg, panel, estado, cambiar, terreno = () => null, conectado = () => false, sincronizar = () => {} }) {
  // La hora del sol es de la vista: no se guarda en el proyecto.
  const sol = { mes: 12, hora: 13 };

  function pintarDibujo() {
    const s = estado();
    const p = enParcela(s);
    if (!p) { svg.innerHTML = ''; svg.removeAttribute('viewBox'); return; }
    const { g, c, t } = p;
    const n = normativaDe(s);
    const xs = g.pts.map(q => q[0]), ys = g.pts.map(q => q[1]);
    const X0 = Math.min(...xs) - MARGEN, X1 = Math.max(...xs) + MARGEN;
    const Y0 = Math.min(...ys) - MARGEN, Y1 = Math.max(...ys) + MARGEN;
    svg.setAttribute('viewBox', `${X0.toFixed(2)} ${(-Y1).toFixed(2)} ${(X1 - X0).toFixed(2)} ${(Y1 - Y0).toFixed(2)}`);
    svg.classList.remove('vertical');
    svg.dataset.verify = 'parcela';
    svg.dataset.giro = String(c.giro);
    svg.dataset.cabe = String(c.cabe);

    let h = '';
    // parcelas de alrededor: su número del Catastro
    for (const v of g.vecinas) {
      const [x, y] = v.punto;
      if (x < X0 || x > X1 || y < Y0 || y > Y1) continue;
      h += `<text class="p-vecina" x="${x.toFixed(2)}" y="${(-y).toFixed(2)}">${esc(String(v.etiqueta ?? ''))}</text>`;
    }
    // la parcela, lo edificable y la calle
    h += `<polygon class="p-parcela" points="${pts(g.pts)}"/>`;
    // el terreno de tu levantamiento: sus curvas de nivel, cada 10 cm (la de cada 50, más marcada)
    const T = terreno();
    if (T) {
      h += '<g class="p-curvas" data-verify="curvas">';
      for (const cv of curvasEnLocal(T, g)) {
        const maestra = Math.abs(Math.round(cv.nivel / T.intervalo)) % 5 === 0;
        for (const l of cv.lineas) h += `<polyline class="p-curva${maestra ? ' maestra' : ''}" points="${pts(l)}"/>`;
      }
      h += '</g>';
    }
    h += `<polygon class="p-edificable" points="${pts(c.edificable)}"/>`;
    const cl = g.calle;
    h += `<line class="p-calle" x1="${cl.a[0].toFixed(2)}" y1="${(-cl.a[1]).toFixed(2)}" x2="${cl.b[0].toFixed(2)}" y2="${(-cl.b[1]).toFixed(2)}"/>`;
    const mid = [(cl.a[0] + cl.b[0]) / 2 + cl.fuera[0] * 1.6, (cl.a[1] + cl.b[1]) / 2 + cl.fuera[1] * 1.6];
    let ang = -Math.atan2(cl.b[1] - cl.a[1], cl.b[0] - cl.a[0]) * 180 / Math.PI;
    if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
    h += `<text class="p-calle-txt" x="${mid[0].toFixed(2)}" y="${(-mid[1]).toFixed(2)}" transform="rotate(${ang.toFixed(1)} ${mid[0].toFixed(2)} ${(-mid[1]).toFixed(2)})">CALLE</text>`;
    h += `<circle class="p-entrada" cx="${g.entrada[0].toFixed(2)}" cy="${(-g.entrada[1]).toFixed(2)}" r="0.45"/>`;
    // los retranqueos, junto a cada lado
    for (const l of g.lados) {
      const r = l.tipo === 'calle' ? n.retCalle : l.tipo === 'fondo' ? n.retFondo : n.retLindero;
      // a un cuarto del lado, para no pisar el rumbo de la fachada, que va en el centro
      const m = [l.a[0] + (l.b[0] - l.a[0]) * 0.22 - l.fuera[0] * r / 2, l.a[1] + (l.b[1] - l.a[1]) * 0.22 - l.fuera[1] * r / 2];
      h += `<text class="p-ret" x="${m[0].toFixed(2)}" y="${(-m[1]).toFixed(2)}">${n1(r)} m</text>`;
    }

    // la sombra de la casa a esa hora
    const sl = solA(ANIO, sol.mes, 21, sol.hora, g.lat ?? LUGAR.lat, g.lon ?? LUGAR.lon);
    const sb = sombra(c.esquinas, n.altura, sl);
    if (sb) h += `<polygon class="p-sombra" points="${pts(sb.poligono)}"/>`;

    // la casa y sus estancias de la planta baja
    h += `<polygon class="p-casa" points="${pts(c.esquinas)}"/>`;
    for (const e of s.plano.plantas.find(q => q.id === 'baja')?.estancias || []) {
      const q = [[e.x, e.y], [e.x + e.w, e.y], [e.x + e.w, e.y + e.h], [e.x, e.y + e.h]].map(([x, y]) => c.aLocalPlano(x, y));
      const cx = q.reduce((a, b) => a + b[0], 0) / 4, cy = q.reduce((a, b) => a + b[1], 0) / 4;
      const nombre = e.nombre.replace(/\s*\(.*\)$/, '');
      h += `<g class="sala t-${e.tipo}"><polygon points="${pts(q)}"/>${Math.min(e.w, e.h) >= 2.2
        ? `<text class="p-sala" x="${cx.toFixed(2)}" y="${(-cy).toFixed(2)}">${esc(nombre.length > 14 ? nombre.slice(0, 13) + '…' : nombre)}</text>` : ''}</g>`;
    }
    // la cota del terreno en cada esquina de la casa
    if (T) {
      for (const q of c.esquinas) {
        const [u, v] = [(q[0] - g.origen[0]) * g.w[0] + (q[1] - g.origen[1]) * g.w[1], (q[0] - g.origen[0]) * g.d[0] + (q[1] - g.origen[1]) * g.d[1]];
        const z = T.cota(u, v);
        h += `<text class="p-cota-terreno" x="${q[0].toFixed(2)}" y="${(-q[1]).toFixed(2)}">${z >= 0 ? '+' : '−'}${fmtN(Math.abs(z), 2)}</text>`;
      }
    }
    // hacia dónde mira cada fachada
    for (const f of c.fachadas) {
      const m = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
      const d = [Math.sin(f.acimut * Math.PI / 180), Math.cos(f.acimut * Math.PI / 180)];
      const q = [m[0] + d[0] * 1.5, m[1] + d[1] * 1.5];
      h += `<text class="p-fachada${f === t.fachada ? ' solar' : ''}" data-fachada="${f.id}" x="${q[0].toFixed(2)}" y="${(-q[1]).toFixed(2)}">${f.rumbo}</text>`;
    }
    // el sol: una flecha desde la casa hacia donde está
    if (sl.altura > 0) {
      const cx = c.esquinas.reduce((a, b) => a + b[0], 0) / 4, cy = c.esquinas.reduce((a, b) => a + b[1], 0) / 4;
      const d = [Math.sin(sl.acimut * Math.PI / 180), Math.cos(sl.acimut * Math.PI / 180)];
      const a = [cx + d[0] * 6, cy + d[1] * 6], b = [cx + d[0] * 11, cy + d[1] * 11];
      h += `<line class="p-sol" x1="${a[0].toFixed(2)}" y1="${(-a[1]).toFixed(2)}" x2="${b[0].toFixed(2)}" y2="${(-b[1]).toFixed(2)}"/>
        <circle class="p-sol-disco" cx="${b[0].toFixed(2)}" cy="${(-b[1]).toFixed(2)}" r="0.9"/>`;
    }
    // norte y escala
    h += `<g class="norte" transform="translate(${(X1 - 1.5).toFixed(2)} ${(-Y1 + 2.4).toFixed(2)}) scale(1.6)">
      <circle class="norte-fondo" r="0.95" cy="-0.2"/><path d="M0 -0.55 L0.28 0.3 L0 0.15 L-0.28 0.3 Z"/><text x="0" y="-0.7">N</text></g>`;
    const ex = X0 + 1, ey = -Y0 - 1.2;
    h += `<g class="p-escala"><line x1="${ex}" y1="${ey}" x2="${ex + 5}" y2="${ey}"/><text x="${ex + 2.5}" y="${ey - 0.5}">5 m</text></g>`;
    svg.innerHTML = h;
  }

  function pintarPanel() {
    const s = estado();
    const p = enParcela(s);
    if (!p) {
      panel.innerHTML = `<div class="parcela-vacia" data-verify="parcela-vacia">
        <p><b>Falta la forma de tu parcela.</b> Viene del Catastro y va en tus datos privados, no en la app${conectado()
          ? ': tu repositorio está conectado, tráela.</p><div class="btn-row"><button class="primary" data-par-traer>Traer mis datos de GitHub</button></div>'
          : ': con tu repositorio conectado (Resumen › Tus datos en GitHub) aparece aquí sola.</p>'}
        <p class="hint">Con ella, la app sabe dónde está la calle, el norte y el sur, si la casa cabe con los
        retranqueos, hacia dónde mira cada fachada y el tejado, y la sombra que da la casa.</p></div>`;
      return;
    }
    const { g, c, t } = p;
    const P = parcelaDe(s);
    const n = normativaDe(s);
    const salon = c.fachadas[3];
    // Lo que produce cada opción de cumbrera, con los ajustes del tejado de Energía.
    const so = s.energia.solar;
    const kwp = x => produccionSolar({ inclinacion: so.inclinacion, orientacion: x.desdeSur, perdidas: so.perdidas, sombras: so.sombras }).anual;
    const conc = conclusionesParcela(s, g, c, t, { anio: ANIO, recibidor: recibidorDe(s),
      produccion: { larga: kwp(t.larga), corta: kwp(t.corta) } });
    const sl = solA(ANIO, sol.mes, 21, sol.hora, g.lat, g.lon);
    const hora = h => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
    const ICO = { ok: '✓', aviso: '!', info: 'i' };
    panel.innerHTML = `
      <div class="parcela-cab"><b>Tu parcela</b><span>${fmtN(g.area)} m² · ${n1(g.frente)} × ${n1(g.fondo)} m</span></div>
      <div class="btn-row"><button class="ghost" data-par-girar>⟳ Girar la casa</button>
        <button class="ghost" data-par-centrar${Number.isFinite(P.desdeIzquierda) ? '' : ' disabled'}>Centrar</button></div>
      <p class="hint">El extremo del salón (x = 0) mira al ${esc(rumboLargo(salon.acimut))}, hacia ${salon.delante === 'fondo' ? 'el jardín' : salon.delante === 'calle' ? 'la calle' : 'un lateral'}.</p>
      <div class="dos-campos">
        <label>Desde la calle (m)<input type="number" step="0.1" inputmode="decimal" data-par="desdeCalle" value="${c.v0}" min="0"></label>
        <label>Desde la izquierda (m)<input type="number" step="0.1" inputmode="decimal" data-par="desdeIzquierda" value="${c.u0}" min="0"></label>
      </div>
      <p class="hint">Mínimos: ${n1(n.retCalle)} m a la calle y ${n1(n.retLindero)} m a los lados. Izquierda, mirando desde la calle hacia dentro.</p>
      <div class="seg seg-mini" data-par-cumbrera>${[['auto', 'Tejado: el mejor'], ['larga', 'Cumbrera a lo largo'], ['corta', 'A lo ancho']].map(([v, txt]) =>
        `<button data-v="${v}" class="${(P.cumbrera || 'auto') === v ? 'on' : ''}">${txt}</button>`).join('')}</div>
      <div class="parcela-sol">
        <label>Sol el 21 de<select data-sol="mes">${MES.map((m, i) => `<option value="${i + 1}"${i + 1 === sol.mes ? ' selected' : ''}>${m}</option>`).join('')}</select></label>
        <label>a las <b id="sol-hora">${hora(sol.hora)}</b><input type="range" min="6" max="21.5" step="0.25" value="${sol.hora}" data-sol="hora"></label>
        <p class="hint" id="sol-txt">${sl.altura > 0 ? `Sol al ${esc(rumboLargo(sl.acimut))}, a ${Math.round(sl.altura)}° de altura.` : 'De noche.'}</p>
      </div>
      ${terrenoHTML(s)}
      <ul class="normas" data-verify="parcela-conclusiones">${conc.map(x => `<li class="${x.nivel}" data-conc="${x.id}">
        <span class="ico">${ICO[x.nivel]}</span><div>${esc(x.texto)}</div></li>`).join('')}</ul>
      <p class="hint">Forma y número de las parcelas de alrededor: Catastro. La casa se dibuja con la planta baja del plano; la sombra, con ${n1(n.altura)} m de altura sobre suelo llano.</p>`;
  }

  /** El terreno de tu levantamiento bajo la casa: la subida y lo que se mueve de tierra. */
  function terrenoHTML(s) {
    const T = terreno();
    if (!T) return `<div class="terreno-parcela" data-verify="terreno-vacio"><b>El terreno</b>
      <p class="hint">Sin tu levantamiento, el vaciado del sótano se estima a ojo. Cárgalo en
      <a href="index.html">Terreno</a> › Datos y aquí salen las curvas, la rasante y las tierras.</p></div>`;
    const x = T.tierras(s);
    if (!x) return '';
    const m3 = v => `${fmtN(v)} m³`;
    const z = v => `${v >= 0 ? '+' : '−'}${fmtN(Math.abs(v), 2)} m`;
    const cm = v => `${fmtN(Math.round(v * 100))} cm`;
    const malos = x.lados.filter(l => !l.cabeTalud);
    const lado = { calle: 'la calle', fondo: 'el fondo', izquierda: 'el lindero izquierdo', derecha: 'el lindero derecho' };
    const n = normativaDe(s);
    const R = x.referencias;
    const valores = Object.keys(REFERENCIAS).map(id => R[id]);
    const seguro = x.subida <= TIERRAS.subidaSegura + 1e-9;
    const ep = enParcela(s);
    const sitio = T.mejorSitio(s);
    let moverla = '';
    if (sitio && ep && sitio.gana >= 0.02) {
      const dc = sitio.desdeCalle - ep.c.v0, di = sitio.desdeIzquierda - ep.c.u0;
      const partes = [];
      if (Math.abs(dc) >= 0.05) partes.push(`${fmtN(Math.abs(dc), 2)} m ${dc < 0 ? 'más cerca de la calle' : 'más hacia el fondo'}`);
      if (Math.abs(di) >= 0.05) partes.push(`${fmtN(Math.abs(di), 2)} m ${di < 0 ? 'a la izquierda' : 'a la derecha'}`);
      moverla = `<div class="sitio" data-verify="mejor-sitio" data-gana="${sitio.gana}">
        <p>Colocándola ${partes.join(' y ')}, la rasante sube ${cm(sitio.gana)}: lo que se sube la casa sale de más arriba y hay menos que excavar.</p>
        <button class="ghost mini" data-par-sitio data-calle="${sitio.desdeCalle}" data-izq="${sitio.desdeIzquierda}">Ponerla ahí</button></div>`;
    } else if (sitio) {
      moverla = '<p class="hint" data-verify="mejor-sitio" data-gana="0">Tomada así la rasante, la casa ya está donde queda más alta.</p>';
    }
    return `<div class="terreno-parcela" data-verify="terreno" data-excavar="${x.excavar}" data-camiones="${x.camiones}" data-subida="${x.subida}" data-referencia="${x.referencia}" data-rasante="${x.rasante}">
      <div class="parcela-cab"><b>El terreno</b><span>${T.n} cotas${T.fecha ? ` · ${esc(T.fecha.split('-').reverse().join('/'))}` : ''}</span></div>
      <p class="hint">Bajo la casa, de ${z(x.bajoCasa.min)} a ${z(x.bajoCasa.max)}: ${fmtN(x.bajoCasa.desnivel, 2)} m de desnivel (cotas de tu libreta, con el fondo a 0).</p>
      <div class="rasantes" data-verify="rasantes">
        <b>La rasante, según cómo se mida</b>
        ${Object.entries(REFERENCIAS).map(([id, r]) => `<label class="rasante-op${id === x.referencia ? ' on' : ''}">
          <input type="radio" name="referencia" data-referencia value="${id}"${id === x.referencia ? ' checked' : ''}>
          <span>${esc(r.nombre)}${r.supuesto ? ' <small>supuesto</small>' : ''}</span><b>${z(R[id])}</b></label>`).join('')}
        <p class="hint">La norma dice «${fmtN(n.altura, 2)} m sobre rasante» y no cómo se toma con pendiente: de una forma a otra van ${fmtN(Math.max(...valores) - Math.min(...valores), 2)} m. Va en la consulta al Ayuntamiento (Pasos › Consultas); mientras, la media.</p>
      </div>
      <div class="subida"><span>Subir la casa y lo de alrededor sobre la rasante</span>
        <div class="paso-num"><button class="ghost mini" data-subida="-0.1" aria-label="Bajar 10 cm">−</button>
          <b>${fmtN(x.subida, 2)} m</b><button class="ghost mini" data-subida="0.1" aria-label="Subir 10 cm"${x.subida >= TIERRAS.subidaMax - 1e-9 ? ' disabled' : ''}>+</button></div></div>
      <p class="hint" data-verify="subida-nota" data-segura="${seguro ? 1 : 0}">${seguro
        ? `Hasta ${fmtN(TIERRAS.subidaSegura, 0)} m te lo dijo el arquitecto municipal; se puede probar hasta ${fmtN(TIERRAS.subidaMax, 1)} m.`
        : `<b class="por-confirmar">Por confirmar.</b> El arquitecto municipal te dijo ${fmtN(TIERRAS.subidaSegura, 0)} m; ${fmtN(x.subida, 2)} m va en la consulta al Ayuntamiento.`}
        La planta baja queda a ${z(x.plantaBaja)}, ${fmtN(x.plantaBaja - x.rasante, 2)} m sobre la rasante.${x.subeMax > x.subida + 0.05
        ? ` En lo más bajo junto a la casa, el terreno sube ${fmtN(x.subeMax, 2)} m sobre el natural${x.subeMax > TIERRAS.subidaSegura + 0.005
          ? ': si el Ayuntamiento contara el metro punto por punto, y no desde la rasante, ahí se pasaría' : ''}.` : ''}</p>
      <p class="hint" data-verify="cornisa" data-desde-rasante="${x.cornisa.desdeRasante}">Medida desde el terreno ya subido, la cornisa queda a ${fmtN(x.cornisa.desdeSuelo, 2)} m (la norma, ${fmtN(n.altura, 2)}).${x.subida > 0
        ? ` Desde la rasante sin subir, a ${fmtN(x.cornisa.desdeRasante, 2)} m${x.cornisa.desdeRasante > n.altura + 1e-9 ? ': así no cabrían las dos plantas' : ''}. Desde dónde se mide también va en la consulta.` : ''}</p>
      ${moverla}
      <ul class="tierras">
        <li><span>Vaciado del sótano</span><b>${m3(x.excavar + x.desmonte)}</b><small>${fmtN(x.profundidad.media, 1)} m de media, ${fmtN(x.profundidad.max, 1)} m como mucho</small></li>
        <li><span>Relleno de los muros (trasdós)</span><b>${m3(x.trasdos)}</b></li>
        <li><span>Relleno de la plataforma</span><b>${m3(x.rellenoPlataforma)}</b><small>${fmtN(TIERRAS.plataforma, 0)} m alrededor de la casa, a la misma cota</small></li>
        ${x.falta > 0 ? `<li class="aviso"><span>Faltan</span><b>${m3(x.falta)}</b><small>hay que traer tierra</small></li>`
          : `<li><span>Sobran</span><b>${m3(x.sobra)}</b><small>${m3(x.vertedero)} esponjados: ${x.camiones} camiones a vertedero</small></li>`}
      </ul>
      <p class="hint">${malos.length ? `En ${malos.map(l => lado[l.tipo]).join(' y ')} no cabe el talud del vaciado: hará falta entibar o un muro pantalla.`
        : `El talud del vaciado (${fmtN(x.alcanceTalud, 1)} m por fuera) cabe en la parcela por los cuatro lados.`} El vaciado va en el presupuesto con estas cifras.</p>
    </div>`;
  }

  // ── lo que se decide ──
  panel.addEventListener('click', ev => {
    const t = ev.target;
    const st = t.closest('[data-par-sitio]');
    if (st) {
      cambiar(s => { s.parcela = { ...(s.parcela || {}), desdeCalle: +st.dataset.calle, desdeIzquierda: +st.dataset.izq }; });
      return;
    }
    // Solo los botones: la tarjeta del terreno lleva data-subida para la verificación, y
    // con un closest('[data-subida]') cualquier toque en ella la repintaba (y un radio
    // perdía su cambio, que llega después del clic, sobre el nodo ya quitado).
    const sb = t.closest('button[data-subida]');
    if (sb) {
      cambiar(s => {
        const P = parcelaDe(s);
        const v = Math.round(((Number(P.subida) || 0) + Number(sb.dataset.subida)) * 10) / 10;
        s.parcela = { ...(s.parcela || {}), subida: Math.max(0, Math.min(TIERRAS.subidaMax, v)) };
      });
      return;
    }
    if (t.closest('[data-par-traer]')) { sincronizar(); return; }
    if (t.closest('[data-par-girar]')) {
      cambiar(s => { const P = parcelaDe(s); s.parcela = { ...(s.parcela || {}), giro: (P.giro + 1) % 4, desdeIzquierda: null }; });
      return;
    }
    if (t.closest('[data-par-centrar]')) {
      cambiar(s => { s.parcela = { ...(s.parcela || {}), desdeIzquierda: null }; });
      return;
    }
    const b = t.closest('[data-par-cumbrera] [data-v]');
    if (b) cambiar(s => { s.parcela = { ...(s.parcela || {}), cumbrera: b.dataset.v }; });
  });
  panel.addEventListener('change', ev => {
    const t = ev.target;
    if (t.matches('input[data-referencia]')) {
      cambiar(s => { s.parcela = { ...(s.parcela || {}), referencia: t.value }; });
    } else if (t.dataset.par) {
      const v = parseFloat(String(t.value).replace(',', '.'));
      if (!Number.isFinite(v) || v < 0) return;
      cambiar(s => { s.parcela = { ...(s.parcela || {}), [t.dataset.par]: Math.round(v * 10) / 10 }; });
    } else if (t.dataset.sol === 'mes') {
      sol.mes = +t.value;
      pintarDibujo(); pintarPanel();
    }
  });
  // La hora se mueve sin repintar el panel entero: así el dedo no pierde el control.
  panel.addEventListener('input', ev => {
    if (ev.target.dataset.sol !== 'hora') return;
    sol.hora = +ev.target.value;
    pintarDibujo();
    const s = estado(), p = enParcela(s);
    if (!p) return;
    const sl = solA(ANIO, sol.mes, 21, sol.hora, p.g.lat, p.g.lon);
    const hh = document.getElementById('sol-hora'), tx = document.getElementById('sol-txt');
    if (hh) hh.textContent = `${Math.floor(sol.hora)}:${String(Math.round((sol.hora % 1) * 60)).padStart(2, '0')}`;
    if (tx) tx.textContent = sl.altura > 0 ? `Sol al ${rumboLargo(sl.acimut)}, a ${Math.round(sl.altura)}° de altura.` : 'De noche.';
  });

  return { pintar() { pintarDibujo(); pintarPanel(); }, pintarDibujo };
}
