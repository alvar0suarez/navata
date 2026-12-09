// ajuste.js — la revisión del plano al dar a «Listo»: lo que se puede arreglar solo,
// propuesto sobre una copia y explicado uno a uno, para verlo en el dibujo y aplicarlo
// o no. No decide por ti lo que es de diseño (eso lo propone la IA, ia.js): cierra
// rendijas y quita lo que se pisa, pone la escalera de cada planta encima de la de
// abajo, el hueco de la doble altura encima del salón, y lo de arriba dentro de la
// planta de abajo. Lo que no puede arreglar sin decidir por ti, lo avisa.
//
// revisar(plano, {foco}) → {plano, cambios: [{n, planta, ids, tipo, texto, aplicado, zona?}]}
// `foco`: la estancia que acabas de tocar, que se queda como la dejaste (salvo frente a lo
// fijo: la escalera y el hueco no se recortan nunca). `zona`: dónde pasa, para el dibujo.
// Funciones puras; pruebas en test/ajuste.test.mjs.

import { claseDe } from './volumen.js';
import { tabiquesDe } from './interior.js';
import { estanciaDe, mismaEstancia, piezasDe, estanciasDe, interseccion, restar, recortar, sustituir,
  cajaPiezas, areaPiezas, MIN_PIEZA } from './piezas.js';

export const TOL = 0.3;       // rendijas y solapes de hasta 30 cm se cierran solos
const SOLAPE_MIN = 0.3;       // dos piezas «se miran» si comparten al menos esto de pared
const r2 = v => Math.round(v * 100) / 100;
const copia = o => JSON.parse(JSON.stringify(o));
const cm = v => `${Math.round(Math.abs(v) * 100)} cm`;
const m = v => `${r2(v).toFixed(2).replace('.', ',')} m`;
const m2 = v => `${(Math.round(v * 10) / 10).toFixed(1).replace('.', ',')} m²`;
const NOMBRE_PLANTA = { baja: 'abajo', alta: 'arriba', sotano: 'en el sótano' };
const nombre = e => `«${e.nombre || 'Sin nombre'}»`;

/** Una revisión sin cambios: lo que devuelve si no hay nada que tocar. */
export const vacia = plano => ({ plano: copia(plano), cambios: [] });

export function revisar(plano, { foco = null, tol = TOL, ids = null } = {}) {
  const p = copia(plano);
  const cambios = [];
  let siguiente = 0;
  const nuevoId = () => `aj${Date.now().toString(36)}${(siguiente++).toString(36)}`;
  const anota = (planta, idsC, tipo, texto, aplicado = true, zona = null) => cambios.push({ planta, ids: [...new Set(idsC)], tipo, texto, aplicado,
    ...(zona ? { zona: { x: r2(zona.x), y: r2(zona.y), w: r2(zona.w), h: r2(zona.h) } } : {}) });
  const planta = id => p.plantas.find(x => x.id === id);
  const baja = planta('baja'), alta = planta('alta'), sotano = planta('sotano');

  // ── 1. la escalera, en todas las plantas en el mismo sitio ──
  const escaleraDe = pl => pl?.estancias.find(e => !e.de && claseDe(e) === 'escalera') || null;
  const ref = (() => {
    const enFoco = foco && p.plantas.find(pl => pl.estancias.some(e => e.id === foco && claseDe(e) === 'escalera'));
    return escaleraDe(enFoco) || escaleraDe(baja);
  })();
  if (ref) {
    const desde = p.plantas.find(pl => pl.estancias.includes(ref));
    for (const pl of [baja, alta, sotano]) {
      if (!pl || pl === desde || !pl.estancias.length) continue;
      const esc = escaleraDe(pl);
      const r = { x: ref.x, y: ref.y, w: ref.w, h: ref.h };
      if (!esc && pl.id === 'sotano') {
        anota(pl.id, [], 'escalera', 'En el sótano no hay escalera: ponla debajo de la de abajo', false);
        continue;
      }
      if (!esc) {
        const nueva = { id: nuevoId(), nombre: ref.nombre, tipo: ref.tipo, ...r };
        pl.estancias.push(nueva);
        anota(pl.id, [nueva.id], 'escalera', `${pl.id === 'sotano' ? 'En el sótano' : 'Arriba'} no había escalera: la pongo ${pl.id === 'sotano' ? 'debajo' : 'encima'} de la de ${NOMBRE_PLANTA[desde.id]}`);
        continue;
      }
      const d = Math.abs(esc.x - r.x) + Math.abs(esc.y - r.y) + Math.abs(esc.w - r.w) + Math.abs(esc.h - r.h);
      if (d < 0.02) continue;
      const mov = Math.max(Math.abs(esc.x - r.x), Math.abs(esc.y - r.y), Math.abs(esc.w - r.w), Math.abs(esc.h - r.h));
      if (mov > 1.5) {
        anota(pl.id, [esc.id], 'escalera', `La escalera ${NOMBRE_PLANTA[pl.id]} no está ${pl.id === 'sotano' ? 'debajo' : 'encima'} de la de ${NOMBRE_PLANTA[desde.id]} (a ${m(mov)}): ponla en su sitio, que cambia lo que hay alrededor`, false);
        continue;
      }
      pl.estancias = pl.estancias.filter(x => x.de !== esc.id);
      Object.assign(esc, r);
      anota(pl.id, [esc.id], 'escalera', `La escalera ${NOMBRE_PLANTA[pl.id]}, justo ${pl.id === 'sotano' ? 'debajo' : 'encima'} de la de ${NOMBRE_PLANTA[desde.id]} (se mueve ${cm(mov)})`);
    }
  }

  // ── 2. el hueco de la doble altura, encima del salón ──
  if (baja && alta) {
    const salones = baja.estancias.filter(e => !e.de && claseDe(e) === 'salon');
    const huecoAlta = alta.estancias.find(e => e.tipo === 'hueco');
    const salon = salones.find(e => /doble altura/i.test(e.nombre)) || (huecoAlta ? salones.sort((a, b) => b.w * b.h - a.w * a.h)[0] : null);
    if (salon) {
      const caja = cajaPiezas(piezasDe(baja.estancias, salon.id));
      let libres = [{ x: caja.x0, y: caja.y0, w: caja.x1 - caja.x0, h: caja.y1 - caja.y0 }];
      for (const o of alta.estancias) {
        if (o.tipo === 'hueco') continue;
        libres = libres.flatMap(l => restar(l, o));
      }
      const mejor = libres.sort((a, b) => b.w * b.h - a.w * a.h)[0];
      if (mejor && mejor.w * mejor.h >= 4) {
        const r = { x: r2(mejor.x), y: r2(mejor.y), w: r2(mejor.w), h: r2(mejor.h) };
        if (!huecoAlta) {
          const h = { id: nuevoId(), nombre: 'Hueco del salón', tipo: 'hueco', ...r };
          alta.estancias.push(h);
          anota('alta', [h.id], 'hueco', `El salón es de doble altura y arriba no tenía hueco: lo dejo encima (${m(r.w)} × ${m(r.h)})`);
        } else {
          const d = Math.abs(huecoAlta.x - r.x) + Math.abs(huecoAlta.y - r.y) + Math.abs(huecoAlta.w - r.w) + Math.abs(huecoAlta.h - r.h);
          if (d >= 0.05) {
            alta.estancias = alta.estancias.filter(x => x.de !== huecoAlta.id);
            Object.assign(huecoAlta, r);
            anota('alta', [huecoAlta.id], 'hueco', `El hueco de la doble altura, justo encima del salón de abajo (${m(r.w)} × ${m(r.h)})`);
          }
        }
      }
    }
  }

  // ── 3. lo de arriba, dentro de la planta de abajo ──
  if (baja?.estancias.length && alta) {
    const caja = cajaPiezas(baja.estancias);
    for (const e of [...alta.estancias]) {
      const dentro = interseccion(e, { x: caja.x0, y: caja.y0, w: caja.x1 - caja.x0, h: caja.y1 - caja.y0 });
      const fuera = r2(e.w * e.h - (dentro ? dentro.w * dentro.h : 0));
      if (fuera < 0.01) continue;
      const sale = Math.max(caja.x0 - e.x, e.x + e.w - caja.x1, caja.y0 - e.y, e.y + e.h - caja.y1);
      if (!dentro || dentro.w < MIN_PIEZA || dentro.h < MIN_PIEZA || sale > 1.5) {
        anota('alta', [e.id], 'fuera', `${nombre(e)} queda ${m(sale)} fuera de la planta de abajo: muévela o haz más grande la de abajo`, false);
        continue;
      }
      Object.assign(e, { x: r2(dentro.x), y: r2(dentro.y), w: r2(dentro.w), h: r2(dentro.h) });
      anota('alta', [estanciaDe(e)], 'fuera', `${nombre(e)} salía ${cm(sale)} de la planta de abajo: la ajusto a la fachada`);
    }
  }

  // ── 4. rendijas y solapes pequeños: se cierran moviendo una pared ──
  const rendijas = () => {
    for (const pl of p.plantas) {
      if (!pl.estancias.length) continue;
      const envolvente = pl.id === 'alta' && baja?.estancias.length ? cajaPiezas(baja.estancias) : cajaPiezas(pl.estancias);
      cerrarRendijas(pl, envolvente, { foco, tol, anota });
    }
  };
  rendijas();

  // ── 5. lo que aún se pisa: se recorta la que cede, alrededor de la otra ──
  for (const pl of p.plantas) {
    for (let vuelta = 0; vuelta < 12; vuelta++) {
      const par = primerSolape(pl.estancias, pl._ignora || []);
      if (!par) break;
      const [a, b] = par;
      let [queda, cede] = quienCede(pl.estancias, a, b, foco);
      const malo = (x, area) => !x || !x.piezas.length || x.perdido > area * 0.5;
      let rc = recortar(pl.estancias, estanciaDe(cede), estanciaDe(queda), nuevoId);
      if (!rc) break;
      // el baño dentro del dormitorio: recortar el baño se lo come; recortar el dormitorio lo deja en L
      if (malo(rc, areaPiezas(piezasDe(pl.estancias, cede.id))) && queda.tipo !== 'hueco' && claseDe(queda) !== 'escalera') {
        const otro = recortar(pl.estancias, estanciaDe(queda), estanciaDe(cede), nuevoId);
        if (!malo(otro, areaPiezas(piezasDe(pl.estancias, queda.id)))) { rc = otro; [queda, cede] = [cede, queda]; }
      }
      const area = areaPiezas(piezasDe(pl.estancias, cede.id));
      const zona = interseccion(a, b);
      if (!rc.piezas.length || rc.perdido > area * 0.5) {
        anota(pl.id, [estanciaDe(a), estanciaDe(b)], 'solape',
          `${nombre(a)} y ${nombre(b)} se pisan ${m2(solapeEstancias(pl.estancias, a, b))}: muévelas tú (recortar dejaría ${nombre(cede)} sin la mitad)`, false, zona);
        // para no volver a encontrarlo: se marcan y se sigue con el siguiente par
        pl._ignora = [...(pl._ignora || []), [a.id, b.id].sort().join('|')];
        continue;
      }
      pl.estancias = sustituir(pl.estancias, estanciaDe(cede), rc.piezas);
      const forma = rc.piezas.length > 1 ? `: queda en ${rc.piezas.length === 2 ? 'L' : 'piezas'}` : '';
      const fija = claseDe(queda) === 'escalera' ? ': la escalera no se mueve, va igual en todas las plantas' : queda.tipo === 'hueco' ? ': el hueco de la doble altura no tiene suelo' : '';
      anota(pl.id, [estanciaDe(cede), estanciaDe(queda)], 'recorte', `${nombre(cede)} se recorta alrededor de ${nombre(queda)}${forma} (${m2(rc.perdido)} menos)${fija}`, true, zona);
    }
    delete pl._ignora;
  }
  // lo que un recorte deja suelto (el baño que ya no pisa el dormitorio, a 20 cm del pasillo)
  rendijas();

  // ── 6. dormitorios y baños sin puerta a un pasillo: se avisa (darles una entrada es de diseño) ──
  for (const pl of p.plantas) {
    if (pl.estancias.length < 2) continue;
    const { tabiques } = tabiquesDe(pl.estancias);
    const porId = new Map(pl.estancias.map(e => [e.id, e]));
    const DE_PASO = ['pasillo', 'recibidor'];
    for (const { e, piezas } of estanciasDe(pl.estancias)) {
      const k = claseDe(e);
      if (!['dormitorio', 'principal', 'bano'].includes(k)) continue;
      const mias = new Set(piezas.map(x => x.id));
      const largo = x => Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]);
      const da = tabiques.filter(x => x.tipo !== 'muro' && x.tipo !== 'barandilla' && x.entre.some(id => mias.has(id)) && (x.tipo === 'abierto' || largo(x) >= 0.8))
        .map(x => porId.get(x.entre.find(id => !mias.has(id)))).filter(Boolean);
      const porSuyo = o => (k === 'bano' && claseDe(o) === 'principal')
        || (k === 'principal' && claseDe(o) === 'vestidor' && tabiques.some(x => x.tipo !== 'muro' && x.entre.includes(o.id)
          && DE_PASO.includes(claseDe(porId.get(x.entre.find(id => id !== o.id)) || {}))));
      const bien = da.some(o => DE_PASO.includes(claseDe(o)) || porSuyo(o));
      if (bien) continue;
      const por = da.find(o => !mias.has(o.id));
      anota(pl.id, [e.id], 'acceso', `${nombre(e)} no tiene puerta a un pasillo${por ? ` (se entra por ${nombre(por)})` : ''}: dale una entrada, una pieza estrecha hasta el pasillo`, false);
    }
  }

  // ── 7. lo que queda sin usar dentro de la casa: se avisa (rellenarlo o dejarlo es de diseño) ──
  for (const pl of [baja, alta]) {
    if (!pl || pl.estancias.length < 2) continue;
    const c = cajaPiezas(baja.estancias);
    let libres = [{ x: c.x0, y: c.y0, w: c.x1 - c.x0, h: c.y1 - c.y0 }];
    for (const e of pl.estancias) libres = libres.flatMap(l => restar(l, e, 0.05));
    for (const l of libres) {
      if (l.w * l.h < 1 || Math.min(l.w, l.h) < 0.4) continue;
      const junto = pl.estancias.filter(e => !e.de && Math.max(e.x - (l.x + l.w), l.x - (e.x + e.w), e.y - (l.y + l.h), l.y - (e.y + e.h)) < 0.05)
        .map(e => nombre(e)).slice(0, 2);
      anota(pl.id, pl.estancias.filter(e => junto.includes(nombre(e))).map(e => e.id), 'libre',
        `Quedan ${m2(l.w * l.h)} sin usar (${m(l.w)} × ${m(l.h)})${junto.length ? ` junto a ${junto.join(' y ')}` : ''}: estira lo de al lado o pon algo`, false, l);
    }
  }

  // solo las estancias pedidas, si se pide (la revisión de una estancia que acabas de tocar)
  const todos = ids ? cambios.filter(c => c.ids.some(i => ids.includes(i))) : cambios;
  todos.forEach((c, i) => { c.n = i + 1; });
  return { plano: p, cambios: todos };
}

/** El primer par de piezas de estancias distintas que se pisan (más de 1 cm²). */
function primerSolape(es, ignora = []) {
  for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
    const a = es[i], b = es[j];
    if (mismaEstancia(a, b)) continue;
    const s = interseccion(a, b);
    if (s && s.w * s.h > 0.01 && !ignora.includes([a.id, b.id].sort().join('|'))) return [a, b];
  }
  return null;
}

const solapeEstancias = (es, a, b) => {
  let t = 0;
  for (const x of piezasDe(es, a.id)) for (const y of piezasDe(es, b.id)) { const s = interseccion(x, y); if (s) t += s.w * s.h; }
  return t;
};

/**
 * Cuánto pesa una estancia al decidir quién cede: lo fijo nunca (la escalera, que va
 * igual en todas las plantas; el hueco, que no tiene suelo), luego la que acabas de tocar.
 */
const pesoDe = (e, foco) => (claseDe(e) === 'escalera' ? 6 : e.tipo === 'hueco' ? 5 : estanciaDe(e) === foco ? 4 : 0);

/** Quién se queda y quién cede: lo fijo y el foco no ceden; si no, cede la más pequeña. */
function quienCede(es, a, b, foco) {
  const peso = e => pesoDe(e, foco);
  const pa = peso(a), pb = peso(b);
  if (pa !== pb) return pa > pb ? [a, b] : [b, a];
  const aa = areaPiezas(piezasDe(es, a.id)), ab = areaPiezas(piezasDe(es, b.id));
  return aa >= ab ? [a, b] : [b, a];
}

/**
 * Cierra rendijas y solapes de hasta `tol` entre piezas que se miran, y pega a la
 * fachada lo que se queda a menos de `tol` de ella. Mueve la pared de la que cede.
 */
function cerrarRendijas(pl, env, { foco, tol, anota }) {
  const es = pl.estancias;
  const peso = e => pesoDe(e, foco);
  const cede = (a, b) => {
    const pa = peso(a), pb = peso(b);
    if (pa !== pb) return pa < pb ? a : b;
    return a.w * a.h <= b.w * b.h ? a : b;
  };
  const vistos = new Set();
  // mover una pared no puede hacer que se pise (más) con otra que no era del par
  const area = (x, y) => { const s = interseccion(x, y); return s ? s.w * s.h : 0; };
  const pisaria = (c, nuevo, otro) => es.some(o => o !== c && o !== otro && !mismaEstancia(o, c) && area(nuevo, o) > area(c, o) + 0.01);
  // quién cede: el que diga cede(); si no puede (se queda pequeño o pisaría a otra), el otro, si no es fijo
  const mover = (a, b, eje, hueco) => {
    const prueba = c => {
      const nuevo = eje === 'x'
        ? (c === a ? { ...a, w: r2(a.w + hueco) } : { ...b, w: r2(b.w + hueco), x: r2(b.x - hueco) })
        : (c === a ? { ...a, h: r2(a.h + hueco) } : { ...b, h: r2(b.h + hueco), y: r2(b.y - hueco) });
      if ((eje === 'x' ? nuevo.w : nuevo.h) < MIN_PIEZA || pisaria(c, nuevo, c === a ? b : a)) return null;
      return nuevo;
    };
    const c1 = cede(a, b), c2 = c1 === a ? b : a;
    let c = c1, nuevo = prueba(c1);
    if (!nuevo && peso(c2) === 0) { c = c2; nuevo = prueba(c2); }
    if (!nuevo) return null;
    Object.assign(c, { x: nuevo.x, y: nuevo.y, w: nuevo.w, h: nuevo.h });
    return c;
  };
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    let algo = false;
    for (let i = 0; i < es.length; i++) for (let j = 0; j < es.length; j++) {
      if (i === j) continue;
      const a = es[i], b = es[j];
      if (mismaEstancia(a, b)) continue;
      // a a la izquierda de b (en x)
      const solY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (solY >= SOLAPE_MIN) {
        const hueco = r2(b.x - (a.x + a.w));
        if (Math.abs(hueco) > 0.005 && Math.abs(hueco) <= tol && a.x < b.x && a.x + a.w < b.x + b.w) {
          const c = mover(a, b, 'x', hueco);
          if (!c) continue;
          algo = true;
          const clave = [estanciaDe(a), estanciaDe(b)].sort().join('|');
          if (!vistos.has(clave)) {
            vistos.add(clave);
            anota(pl.id, [estanciaDe(c), estanciaDe(c === a ? b : a)], hueco > 0 ? 'rendija' : 'solape',
              hueco > 0 ? `Cierro la rendija de ${cm(hueco)} entre ${nombre(a)} y ${nombre(b)}`
                : `${nombre(c === a ? b : a)} y ${nombre(c)} se pisaban ${cm(hueco)}: se ajusta ${nombre(c)}`);
          }
        }
      }
      // a debajo de b (en y)
      const solX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      if (solX >= SOLAPE_MIN) {
        const hueco = r2(b.y - (a.y + a.h));
        if (Math.abs(hueco) > 0.005 && Math.abs(hueco) <= tol && a.y < b.y && a.y + a.h < b.y + b.h) {
          const c = mover(a, b, 'y', hueco);
          if (!c) continue;
          algo = true;
          const clave = [estanciaDe(a), estanciaDe(b)].sort().join('|');
          if (!vistos.has(clave)) {
            vistos.add(clave);
            anota(pl.id, [estanciaDe(c), estanciaDe(c === a ? b : a)], hueco > 0 ? 'rendija' : 'solape',
              hueco > 0 ? `Cierro la rendija de ${cm(hueco)} entre ${nombre(a)} y ${nombre(b)}`
                : `${nombre(c === a ? b : a)} y ${nombre(c)} se pisaban ${cm(hueco)}: se ajusta ${nombre(c)}`);
          }
        }
      }
    }
    // a la fachada: lo que se queda cerca de la caja de la planta, hasta ella
    for (const e of es) {
      if (estanciaDe(e) === foco || pesoDe(e, foco) > 4) continue;
      const lados = [
        ['x0', e.x - env.x0], ['x1', env.x1 - (e.x + e.w)], ['y0', e.y - env.y0], ['y1', env.y1 - (e.y + e.h)],
      ];
      for (const [lado, d] of lados) {
        if (d <= 0.005 || d > tol) continue;
        // solo si no hay otra pieza entre ella y la fachada
        const tapada = es.some(o => o !== e && !mismaEstancia(o, e) && (
          lado === 'x0' ? o.x + o.w <= e.x + 0.005 && o.x + o.w > env.x0 + 0.005 && Math.min(o.y + o.h, e.y + e.h) - Math.max(o.y, e.y) > 0.05
            : lado === 'x1' ? o.x >= e.x + e.w - 0.005 && o.x < env.x1 - 0.005 && Math.min(o.y + o.h, e.y + e.h) - Math.max(o.y, e.y) > 0.05
              : lado === 'y0' ? o.y + o.h <= e.y + 0.005 && o.y + o.h > env.y0 + 0.005 && Math.min(o.x + o.w, e.x + e.w) - Math.max(o.x, e.x) > 0.05
                : o.y >= e.y + e.h - 0.005 && o.y < env.y1 - 0.005 && Math.min(o.x + o.w, e.x + e.w) - Math.max(o.x, e.x) > 0.05));
        if (tapada) continue;
        const nuevo = { ...e };
        if (lado === 'x0') { nuevo.x = r2(e.x - d); nuevo.w = r2(e.w + d); }
        else if (lado === 'x1') nuevo.w = r2(e.w + d);
        else if (lado === 'y0') { nuevo.y = r2(e.y - d); nuevo.h = r2(e.h + d); }
        else nuevo.h = r2(e.h + d);
        if (pisaria(e, nuevo, null)) continue;
        Object.assign(e, { x: nuevo.x, y: nuevo.y, w: nuevo.w, h: nuevo.h });
        algo = true;
        const clave = `${estanciaDe(e)}|fachada`;
        if (!vistos.has(clave)) {
          vistos.add(clave);
          anota(pl.id, [estanciaDe(e)], 'rendija', `${nombre(e)} se quedaba a ${cm(d)} de la fachada: llega hasta ella`);
        }
      }
    }
    if (!algo) break;
  }
}

/** Un retoque: una rendija o un solape de centímetros, cerrado solo. Se cuentan juntos, no uno a uno. */
export const esRetoque = c => c.aplicado && (c.tipo === 'rendija' || c.tipo === 'solape');

/** Lo que cambia una revisión, en pocas palabras (para la cabecera). */
export function resumen(rev) {
  if (!rev.cambios.length) return 'Todo encaja: nada que ajustar';
  const retoques = rev.cambios.filter(esRetoque).length;
  const hechos = rev.cambios.filter(c => c.aplicado && !esRetoque(c)).length;
  const avisos = rev.cambios.filter(c => !c.aplicado).length;
  const partes = [hechos ? `${hechos} cambio${hechos > 1 ? 's' : ''}` : '',
    retoques ? `${retoques} retoque${retoques > 1 ? 's' : ''} de centímetros` : '',
    avisos ? `${avisos} cosa${avisos > 1 ? 's' : ''} que mirar` : ''].filter(Boolean);
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0];
}
