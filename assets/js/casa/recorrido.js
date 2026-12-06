// recorrido.js — la casa por dentro en 3D y andar por ella.
//
// levantarDentro() levanta lo de dentro con lo que decide interior.js: suelos y techos,
// tabiques con sus puertas, la barandilla de la doble altura, la escalera, los muebles y
// el sótano. Se construye en coordenadas del plano (x a lo largo, y a lo ancho, z arriba)
// y una sola matriz lo lleva a su sitio en la parcela.
//
// crearPaseo() es andar: con un dedo a la izquierda de la pantalla se anda (como un
// mando) y con otro a la derecha se mira; en el ordenador, con las flechas o WASD y el
// ratón. Las paredes paran el paso (interior.js, chocar). Se cambia de planta con los
// botones, y cada estancia tiene su sitio para asomarse a su ventana.

import * as T from '../../vendor/three-navata.js';
import { caja, Cubos, lienzo, textura, ruido } from './tres.js';
import { claseDe, puertaDe } from './volumen.js';
import { tabiquesDe, peldanosDe, mueblesDe, miradoresDe, paredesDe, chocar } from './interior.js';

const r2 = v => Math.round(v * 100) / 100;

/** La matriz que lleva coordenadas del plano (x, z arriba, −y) a su sitio en la escena. */
export function matrizPlano(c) {
  const o = c.aLocalPlano(0, 0), px = c.aLocalPlano(1, 0), py = c.aLocalPlano(0, 1);
  const xv = [px[0] - o[0], px[1] - o[1]], yv = [py[0] - o[0], py[1] - o[1]];
  return new T.Matrix4().set(xv[0], 0, -yv[0], o[0], 0, 1, 0, 0, -xv[1], 0, yv[1], -o[1], 0, 0, 0, 1);
}

/** Una caja en el plano: centro (x, y), w a lo largo de `giro`, d de través, de z0 a z1. */
function cajaPlano(x, y, w, d, z0, z1, giro = 0) {
  const g = caja(w, z1 - z0, d);
  g.rotateY(giro);
  g.translate(x, (z0 + z1) / 2, -y);
  return g;
}

function materialesDentro() {
  const M = o => new T.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.2, ...o });
  const madera = textura(lienzo(256, 256, (c, w, h) => {
    ruido(c, w, h, '#b08a5f', 0.12, 3000, 21, 2);
    c.fillStyle = 'rgba(70,45,25,.35)';
    for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 1.5);
    for (let y = 0, f = 0; y < h; y += 32, f++) for (let x = (f % 3) * 70; x < w; x += 210) c.fillRect(x, y, 1.5, 32);
  }), 1.6);
  const baldosa = textura(lienzo(128, 128, (c, w, h) => {
    ruido(c, w, h, '#d8d4cc', 0.06, 800, 22, 2);
    c.fillStyle = 'rgba(120,115,108,.5)';
    for (let i = 0; i < w; i += 64) { c.fillRect(i, 0, 1.5, h); c.fillRect(0, i, w, 1.5); }
  }), 1.2);
  const hormigon = textura(lienzo(128, 128, (c, w, h) => ruido(c, w, h, '#9c9a95', 0.1, 2500, 23, 2)), 2);
  return {
    sueloMadera: M({ map: madera, roughness: 0.6 }),
    sueloBaldosa: M({ map: baldosa, roughness: 0.4 }),
    hormigon: M({ map: hormigon, roughness: 0.95 }),
    techo: M({ color: 0xf6f4ef, roughness: 0.95 }),
    tabique: M({ color: 0xf2efe9, roughness: 0.92 }),
    vidrio: new T.MeshStandardMaterial({ color: 0xcfe3ee, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.25, depthWrite: false }),
    acero: M({ color: 0x33373c, roughness: 0.4, metalness: 0.6 }),
    peldano: M({ map: madera, roughness: 0.55 }),
    textil: M({ color: 0x9aa0a6, roughness: 1 }),
    madera: M({ color: 0xa47c52, roughness: 0.6 }),
    blanco: M({ color: 0xf4f4f2, roughness: 0.35 }),
    encimera: M({ color: 0x3b3d40, roughness: 0.6, envMapIntensity: 0.05 }),
    oscuro: M({ color: 0x2c2f33, roughness: 0.5, metalness: 0.4 }),
    verde: M({ color: 0x5a8a3c, roughness: 0.9 }),
    coche: M({ color: 0x4a5560, roughness: 0.35, metalness: 0.5, envMapIntensity: 0.6 }),
    alfombra: M({ color: 0xcdbfa8, roughness: 1 }),
    cama: M({ color: 0xf1efea, roughness: 1 }),
  };
}

/** Cada mueble, en cajas. */
function mueble(m, add) {
  const { x, y, w, d, h, z, giro } = m;
  const enM = (u, v) => [x + Math.cos(giro) * u - Math.sin(giro) * v, y + Math.sin(giro) * u + Math.cos(giro) * v];
  const pieza = (u, v, pw, pd, z0, z1, mat) => { const p = enM(u, v); add(mat, cajaPlano(p[0], p[1], pw, pd, z0, z1, giro)); };
  switch (m.tipo) {
    case 'cama':
      pieza(0, 0, w, d, z, z + 0.3, 'madera');
      pieza(0, 0, w - 0.04, d - 0.04, z + 0.3, z + h + 0.05, 'cama');
      for (const s of w > 1 ? [-1, 1] : [0]) pieza(s * w / 4, -d / 2 + 0.25, w > 1 ? w / 2 - 0.12 : w - 0.2, 0.32, z + h + 0.05, z + h + 0.17, 'cama');
      break;
    case 'mesa': case 'escritorio':
      pieza(0, 0, w, d, z + h - 0.04, z + h, 'madera');
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pieza(su * (w / 2 - 0.06), sv * (d / 2 - 0.06), 0.05, 0.05, z, z + h - 0.04, 'oscuro');
      break;
    case 'silla':
      pieza(0, 0, w, d, z + 0.42, z + 0.47, 'textil');
      pieza(0, d / 2 - 0.03, w, 0.05, z + 0.47, z + 0.9, 'textil');
      pieza(0, 0, 0.04, 0.04, z, z + 0.42, 'oscuro');
      break;
    case 'encimera':
      pieza(0, 0, w, d, z, z + h - 0.04, 'blanco');
      pieza(0, 0.01, w, d + 0.02, z + h - 0.04, z + h, 'encimera');
      break;
    case 'isla':
      pieza(0, 0, w, d, z, z + h - 0.04, 'madera');
      pieza(0, 0, w + 0.04, d + 0.04, z + h - 0.04, z + h, 'encimera');
      break;
    case 'coche':
      pieza(0, 0, w, d, z + 0.18, z + 0.85, 'coche');
      pieza(0, 0.15, w - 0.12, d * 0.5, z + 0.85, z + h, 'coche');
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pieza(su * (w / 2 - 0.12), sv * (d / 2 - 0.75), 0.22, 0.62, z, z + 0.62, 'oscuro');
      break;
    case 'ducha':
      pieza(0, 0, w, d, z, z + 0.05, 'blanco');
      pieza(-w / 2 + 0.01, 0, 0.02, d, z + 0.05, z + 2.0, 'vidrio');
      break;
    case 'cultivo':
      pieza(0, 0, w, d, z, z + h, 'oscuro');
      for (const k of [0.5, 1.1, 1.7]) pieza(0, 0, w - 0.1, d - 0.1, z + k, z + k + 0.2, 'verde');
      break;
    case 'alfombra':
      pieza(0, 0, w, d, z, z + 0.012, 'alfombra');
      break;
    default: {
      const mat = { textil: 'textil', madera: 'madera', blanco: 'blanco', oscuro: 'oscuro', verde: 'verde' }[m.mat] || 'madera';
      pieza(0, 0, w, d, z, z + h, mat);
    }
  }
}

/**
 * Lo de dentro de la casa, en un grupo ya colocado en la parcela, con lo que hace falta
 * para andar: las paredes de cada planta, los sitios para asomarse y la altura de cada suelo.
 */
export function levantarDentro(s, vol) {
  const { c, alt, huecos } = vol;
  const muro = s.normativa?.muro ?? 0.3;
  const mat = materialesDentro();
  const cubos = new Cubos();
  const add = (k, g) => cubos.add(mat[k], g);
  const grupo = new T.Group();
  grupo.matrixAutoUpdate = false;
  grupo.matrix.copy(matrizPlano(c));
  const suelo = { sotano: alt.sotano, baja: alt.suelo, alta: alt.sueloAlta };
  const techo = { sotano: -0.05, baja: alt.techoBaja, alta: alt.techoAlta };
  const est = id => s.plano.plantas.find(p => p.id === id)?.estancias || [];
  const paredes = {};
  const tabiquesPor = {};
  const xi = c.x0 + muro, xf = c.x0 + c.L - muro, yi = c.y0 + muro, yf = c.y0 + c.A - muro;
  const puerta = puertaDe(huecos);

  for (const p of s.plano.plantas) {
    if (!suelo.hasOwnProperty(p.id)) continue;
    const es = p.estancias;
    const { tabiques } = tabiquesDe(es);
    tabiquesPor[p.id] = tabiques;
    paredes[p.id] = paredesDe(c, tabiques, { muro, puerta: p.id === 'baja' && puerta ? puerta : null });
    const z0 = suelo[p.id], z1 = techo[p.id];
    // suelos
    for (const e of es) {
      const k = claseDe(e);
      if (k === 'hueco') continue;
      const tipo = p.id === 'sotano' || k === 'garaje' ? 'hormigon' : ['cocina', 'bano', 'servicio'].includes(k) ? 'sueloBaldosa' : 'sueloMadera';
      add(tipo, cajaPlano(e.x + e.w / 2, e.y + e.h / 2, e.w + 0.1, e.h + 0.1, z0 - 0.04, z0));
    }
    // tabiques, con el dintel sobre las puertas; la barandilla, de vidrio
    for (const t of tabiques) {
      if (t.tipo === 'abierto') continue;
      const dx = t.b[0] - t.a[0], dy = t.b[1] - t.a[1], L = Math.hypot(dx, dy);
      const giro = Math.atan2(dy, dx);
      const en = u => [t.a[0] + dx * u / L, t.a[1] + dy * u / L];
      const trozo = (u0, u1, za, zb, m = 'tabique', grosor = 0.1) => {
        if (u1 - u0 < 0.02) return;
        const q = en((u0 + u1) / 2);
        add(m, cajaPlano(q[0], q[1], u1 - u0, grosor, za, zb, giro));
      };
      if (t.tipo === 'barandilla') {
        trozo(0, L, z0, z0 + 1.0, 'vidrio', 0.02);
        trozo(0, L, z0 + 1.0, z0 + 1.05, 'acero', 0.05);
      } else if (t.tipo === 'muro') trozo(0, L, z0, z1);
      else {
        const [h0, h1] = t.hueco;
        trozo(0, h0, z0, z1); trozo(h1, L, z0, z1);
        trozo(h0, h1, z0 + (t.tipo === 'paso' ? 2.3 : 2.1), z1);
      }
    }
    // muebles
    for (const m of mueblesDe(s, c, p.id, { huecos, tabiques })) mueble(m, add);
  }
  // Techos y forjados: el de la baja, salvo la doble altura y la escalera; el de arriba, entero.
  const sinHueco = id => est(id).filter(e => !['hueco', 'escalera'].includes(claseDe(e)));
  for (const e of sinHueco('alta')) add('techo', cajaPlano(e.x + e.w / 2, e.y + e.h / 2, e.w + 0.1, e.h + 0.1, alt.techoBaja, alt.sueloAlta - 0.04));
  const arriba = new Cubos();
  arriba.add(mat.techo, cajaPlano((xi + xf) / 2, (yi + yf) / 2, xf - xi, yf - yi, alt.techoAlta, alt.techoAlta + 0.3));
  // El sótano: muros de hormigón, su suelo y el forjado de encima (sin la escalera).
  if (est('sotano').length) {
    for (const e of est('baja').filter(x => claseDe(x) !== 'escalera'))
      add('techo', cajaPlano(e.x + e.w / 2, e.y + e.h / 2, e.w + 0.1, e.h + 0.1, -0.05, alt.suelo - 0.04));
    const h0 = alt.sotano - 0.3, h1 = 0;
    add('hormigon', cajaPlano((xi + xf) / 2, yi - muro / 2, xf - xi + 2 * muro, muro, h0, h1));
    add('hormigon', cajaPlano((xi + xf) / 2, yf + muro / 2, xf - xi + 2 * muro, muro, h0, h1));
    add('hormigon', cajaPlano(xi - muro / 2, (yi + yf) / 2, muro, yf - yi, h0, h1));
    add('hormigon', cajaPlano(xf + muro / 2, (yi + yf) / 2, muro, yf - yi, h0, h1));
  }
  // La escalera: del sótano a la baja y de la baja a la alta.
  for (const [de, a] of [['sotano', 'baja'], ['baja', 'alta']]) {
    const e = est(de).find(x => claseDe(x) === 'escalera');
    if (!e || !est(a).length) continue;
    const rec = est('baja').find(x => claseDe(x) === 'recibidor');
    const largoX = e.w >= e.h, centro = x => [x.x + x.w / 2, x.y + x.h / 2];
    const ini = largoX ? [e.x, e.y + e.h / 2] : [e.x + e.w / 2, e.y];
    const fin = largoX ? [e.x + e.w, e.y + e.h / 2] : [e.x + e.w / 2, e.y + e.h];
    const lejos = p => (rec ? Math.hypot(p[0] - centro(rec)[0], p[1] - centro(rec)[1]) : 0);
    const alReves = lejos(fin) < lejos(ini) - 1e-6;  // que arranque del lado de la entrada
    const voladaE = /volada|abierta/i.test(e.nombre || '');
    for (const st of peldanosDe(e, suelo[de], suelo[a] - suelo[de], alReves))
      add('peldano', cajaPlano(st.x, st.y, st.w, st.d, voladaE ? st.z1 - 0.07 : suelo[de], st.z1));
  }
  for (const m of cubos.mallas()) {
    if (m.material === mat.vidrio) m.castShadow = false;
    grupo.add(m);
  }
  const techoAlto = new T.Group();
  techoAlto.matrixAutoUpdate = false;
  techoAlto.matrix.copy(grupo.matrix);
  for (const m of arriba.mallas()) techoAlto.add(m);
  return { grupo, techoAlto, paredes, tabiques: tabiquesPor, miradores: miradoresDe(s, c, huecos, alt), suelo,
    casa: { xi, xf, yi, yf }, matriz: grupo.matrix.clone() };
}

/**
 * Andar por dentro. `o`: {contenedor, camera, controles, dentro (de levantarDentro), avisar(estado)}.
 * Devuelve {entrar(mirador), salir(), paso(dt) → si se ha movido, activo()}.
 */
export function crearPaseo(o) {
  const { contenedor, camera, controles } = o;
  const canvas = () => contenedor.querySelector('canvas');
  let d = o.dentro;
  let yo = null;            // {x, y, planta, yaw, pitch}
  let antes = null;         // la cámara de fuera, para volver
  const mando = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 };
  const mirar = { id: null, x: 0, y: 0 };
  const teclas = new Set();
  const capa = document.createElement('div');
  capa.className = 'v3-mando';
  capa.innerHTML = '<div class="v3-palanca"><i></i></div><span>Izquierda: anda · derecha: mira</span>';
  capa.hidden = true;
  contenedor.append(capa);

  const dentroDeCasa = (x, y) => x > d.casa.xi - 0.05 && x < d.casa.xf + 0.05 && y > d.casa.yi - 0.05 && y < d.casa.yf + 0.05;
  const altura = () => (dentroDeCasa(yo.x, yo.y) ? d.suelo[yo.planta] : 0) + 1.6;
  function colocar() {
    const m = d.matriz;
    const p = new T.Vector3(yo.x, altura(), -yo.y).applyMatrix4(m);
    const dir = new T.Vector3(Math.cos(yo.yaw) * Math.cos(yo.pitch), Math.sin(yo.pitch), -Math.sin(yo.yaw) * Math.cos(yo.pitch));
    dir.applyMatrix4(new T.Matrix4().extractRotation(m));
    camera.position.copy(p);
    camera.lookAt(p.clone().add(dir));
    contenedor.dataset.donde = `${yo.planta}:${r2(yo.x)},${r2(yo.y)}`;
    o.avisar?.(yo);
  }

  function entrar(mi) {
    if (!yo) {
      antes = { pos: camera.position.clone(), mira: controles.target.clone(), fov: camera.fov };
      controles.enabled = false;
      camera.fov = 72;
      camera.updateProjectionMatrix();
      capa.hidden = false;
      contenedor.dataset.modo = 'dentro';
    }
    yo = { x: mi.x, y: mi.y, planta: mi.planta, yaw: Math.atan2(mi.mira[1], mi.mira[0]), pitch: -0.06 };
    colocar();
  }

  function salir() {
    if (!yo) return;
    yo = null;
    capa.hidden = true;
    controles.enabled = true;
    camera.position.copy(antes.pos);
    controles.target.copy(antes.mira);
    camera.fov = antes.fov;
    camera.updateProjectionMatrix();
    controles.update();
    contenedor.dataset.modo = 'fuera';
  }

  // ── el dedo (o el ratón) ──
  const enIzquierda = ev => ev.clientX - contenedor.getBoundingClientRect().left < contenedor.clientWidth * 0.45;
  const palanca = capa.querySelector('.v3-palanca');
  contenedor.addEventListener('pointerdown', ev => {
    if (!yo || ev.target.closest('button')) return;
    ev.preventDefault();
    if (enIzquierda(ev) && mando.id === null) {
      Object.assign(mando, { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, dx: 0, dy: 0 });
      const r = contenedor.getBoundingClientRect();
      palanca.style.left = `${ev.clientX - r.left}px`; palanca.style.top = `${ev.clientY - r.top}px`;
      palanca.classList.add('on');
    } else if (mirar.id === null) Object.assign(mirar, { id: ev.pointerId, x: ev.clientX, y: ev.clientY });
    canvas()?.setPointerCapture?.(ev.pointerId);
  });
  contenedor.addEventListener('pointermove', ev => {
    if (!yo) return;
    if (ev.pointerId === mando.id) {
      mando.dx = Math.max(-60, Math.min(60, ev.clientX - mando.x0));
      mando.dy = Math.max(-60, Math.min(60, ev.clientY - mando.y0));
      palanca.querySelector('i').style.transform = `translate(${mando.dx * 0.6}px, ${mando.dy * 0.6}px)`;
    } else if (ev.pointerId === mirar.id) {
      yo.yaw -= (ev.clientX - mirar.x) * 0.0055;
      yo.pitch = Math.max(-1.1, Math.min(1.1, yo.pitch - (ev.clientY - mirar.y) * 0.0045));
      mirar.x = ev.clientX; mirar.y = ev.clientY;
      colocar();
    }
  });
  const soltar = ev => {
    if (ev.pointerId === mando.id) {
      Object.assign(mando, { id: null, dx: 0, dy: 0 });
      palanca.classList.remove('on');
      palanca.querySelector('i').style.transform = '';
    }
    if (ev.pointerId === mirar.id) mirar.id = null;
  };
  contenedor.addEventListener('pointerup', soltar);
  contenedor.addEventListener('pointercancel', soltar);
  window.addEventListener('keydown', ev => { if (yo && !/input|textarea|select/i.test(ev.target.tagName)) { teclas.add(ev.key.toLowerCase()); } });
  window.addEventListener('keyup', ev => teclas.delete(ev.key.toLowerCase()));

  /** Un paso de `dt` segundos: true si se ha movido. */
  function paso(dt) {
    if (!yo) return false;
    let adelante = -mando.dy / 60, lado = mando.dx / 60;
    if (teclas.has('w') || teclas.has('arrowup')) adelante += 1;
    if (teclas.has('s') || teclas.has('arrowdown')) adelante -= 1;
    if (teclas.has('a')) lado -= 1;
    if (teclas.has('d')) lado += 1;
    if (teclas.has('arrowleft')) yo.yaw += 1.6 * dt;
    if (teclas.has('arrowright')) yo.yaw -= 1.6 * dt;
    const giro = teclas.has('arrowleft') || teclas.has('arrowright');
    if (Math.abs(adelante) < 0.05 && Math.abs(lado) < 0.05) { if (giro) colocar(); return giro; }
    const v = 1.4 * Math.min(1, Math.hypot(adelante, lado)) * dt;
    const n = Math.hypot(adelante, lado) || 1;
    const fx = Math.cos(yo.yaw), fy = Math.sin(yo.yaw);
    // derecha de la mirada, en el plano: (sin, −cos)
    const mx = (fx * adelante + fy * lado) / n, my = (fy * adelante - fx * lado) / n;
    const [x, y] = chocar([yo.x + mx * v, yo.y + my * v], d.paredes[yo.planta] || []);
    yo.x = x; yo.y = y;
    colocar();
    return true;
  }

  return {
    entrar, salir, paso,
    activo: () => !!yo,
    donde: () => (yo ? { ...yo } : null),
    rehacer(nuevo) { d = nuevo; if (yo) { const [x, y] = chocar([yo.x, yo.y], d.paredes[yo.planta] || []); yo.x = x; yo.y = y; colocar(); } },
  };
}
