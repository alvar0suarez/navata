// patrones.js — reglas de diseño que la casa cumple o no, comprobadas solas.
//
// No son normas (esas están en calculo.js): son las cosas que hacen que una casa se
// viva bien, como que desde la cocina se vea quién llega. Cada una dice si se cumple,
// por qué y, si no, qué habría que mover. Lo que pide el dueño con sus palabras va
// aparte (deseos): eso no se comprueba solo, lo lee Claude.

import { claseDe, tramos, enFachada, deUV } from './volumen.js';
import { horasDeSol, rumboLargo, desdeSur } from './parcela.js';
import { anchosDePaso } from './visor.js';

// Lo que necesita un robot que lleve cosas, una silla de ruedas o una mudanza (CTE DB SUA:
// 1,20 m de paso). Los robots de limpieza pasan por menos; los que vendrán, no.
export const PASO_ROBOT = 1.2;

const rad = g => g * Math.PI / 180;
const dir = az => [Math.sin(rad(az)), Math.cos(rad(az))];
const f1 = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
const f2 = v => v.toFixed(2).replace('.', ',');

/** ¿Comparten pared dos estancias de la misma planta? (al menos `min` m de pared en común) */
export function juntas(a, b, min = 0.8, tol = 0.15) {
  const solapeY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const solapeX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const enX = (Math.abs(a.x + a.w - b.x) < tol || Math.abs(b.x + b.w - a.x) < tol) && solapeY >= min;
  const enY = (Math.abs(a.y + a.h - b.y) < tol || Math.abs(b.y + b.h - a.y) < tol) && solapeX >= min;
  return enX || enY;
}

/**
 * Desde qué estancias se ve un punto de fuera (la cancela): las que tienen un trozo de
 * fachada que lo mira, a menos de `angulo` grados de frente. [{e, clase, f, rumbo}]
 */
export function vistasA(s, c, objetivo, { plantas = ['baja'], angulo = 65 } = {}) {
  const out = [];
  for (const id of plantas) {
    for (const e of s.plano.plantas.find(p => p.id === id)?.estancias || []) {
      for (const t of tramos(e, c)) {
        if (t.hasta - t.desde < 0.9) continue;
        const fa = c.fachadas[t.f];
        const n = dir(fa.acimut);
        const ve = [t.desde + 0.45, (t.desde + t.hasta) / 2, t.hasta - 0.45].some(a => {
          const p = enFachada(c, t.f, a);
          const v = [objetivo[0] - p[0], objetivo[1] - p[1]];
          const L = Math.hypot(v[0], v[1]);
          return L > 0.5 && (v[0] * n[0] + v[1] * n[1]) / L > Math.cos(rad(angulo));
        });
        if (ve) { out.push({ e, clase: claseDe(e), f: t.f, rumbo: fa.rumbo }); break; }
      }
    }
  }
  return out;
}

/**
 * Las reglas, con lo que dice cada una: [{id, titulo, cumple: true|false|null, texto}].
 * `vol` es volumenDe(): sin parcela, las que dependen de ella salen sin saber (null).
 */
export function patronesDe(s, vol, { anio = 2027 } = {}) {
  const out = [];
  const add = (id, titulo, cumple, texto) => out.push({ id, titulo, cumple, texto });
  const est = id => s.plano.plantas.find(p => p.id === id)?.estancias || [];
  const baja = est('baja'), alta = est('alta');
  const de = (lista, clase) => lista.filter(e => claseDe(e) === clase);
  const c = vol?.c, g = vol?.g;

  // 1. Ver quién llega: desde la cocina o el salón se ve la cancela.
  if (vol) {
    const can = vol.accesos.cancelas.find(x => x.tipo === 'peatonal');
    const punto = deUV(g, (can.u0 + can.u1) / 2, 0);
    const ven = vistasA(s, c, punto);
    const cocina = ven.find(x => x.clase === 'cocina'), salon = ven.find(x => x.clase === 'salon');
    const calle = c.fachadas.find(f => f.delante === 'calle');
    add('ver-entrada', 'Desde la cocina o el salón se ve la entrada', !!(cocina || salon),
      cocina ? `La cocina tiene ventana al ${rumboLargo(c.fachadas[cocina.f].acimut)}: desde ella ves la cancela y quién llega.`
        + (salon ? ' Desde el salón también.' : '')
        : salon ? `Desde el salón, por su ventana al ${rumboLargo(c.fachadas[salon.f].acimut)}, ves la cancela. Desde la cocina, no.`
          : `Ni la cocina ni el salón tienen una ventana que mire a la cancela. Para verla, la cocina tiene que tocar la fachada de la calle (${calle ? calle.rumbo : 'la de la entrada'}) o una esquina que dé a ella.`);
  } else add('ver-entrada', 'Desde la cocina o el salón se ve la entrada', null, 'Hace falta la forma de la parcela (Plano › Parcela) para saber dónde está la entrada.');

  // 2. La puerta, a la calle.
  const rec = baja.find(e => claseDe(e) === 'recibidor');
  if (vol && rec) {
    const fs = tramos(rec, c).map(t => c.fachadas[t.f]);
    const ok = fs.some(f => f.delante === 'calle');
    add('puerta-calle', 'La puerta da a la calle', ok, ok
      ? `El recibidor está en la fachada de la calle: entras de frente, a ${f1(vol.accesos.fondoDelante)} m de la cancela.`
      : 'El recibidor no toca la fachada de la calle: la puerta quedaría a un lado y el camino rodearía la casa.');
  } else add('puerta-calle', 'La puerta da a la calle', vol ? false : null, vol ? 'No hay recibidor en la planta baja: pon uno en la fachada de la calle.' : 'Hace falta la parcela.');

  // 3. El salón, al jardín y con sol de invierno.
  const salon = de(baja, 'salon')[0];
  if (vol && salon) {
    const fs = tramos(salon, c).map(t => c.fachadas[t.f]);
    const jardin = fs.some(f => f.delante === 'fondo');
    add('salon-jardin', 'El salón da al jardín', jardin, jardin
      ? 'El salón está en el lado del fondo de la parcela: sale directo al jardín, lejos de la calle.'
      : 'El salón no toca la fachada del fondo: el jardín queda detrás de otras estancias.');
    const sol = fs.map(f => ({ f, h: horasDeSol(f.acimut, anio, 12, 21, g.lat, g.lon) })).sort((a, b) => b.h - a.h)[0];
    const ok = sol && sol.h >= 3;
    add('salon-sol', 'El salón tiene sol en invierno', !!ok, sol
      ? `Su fachada al ${rumboLargo(sol.f.acimut)} (${Math.abs(Math.round(desdeSur(sol.f.acimut)))}° del sur) recibe ${f1(sol.h)} h de sol el 21 de diciembre.`
        + (ok ? '' : ' Poco: el salón calienta y alegra la casa si mira al sur.')
      : 'El salón no toca ninguna fachada.');
  } else if (!salon) add('salon-jardin', 'El salón da al jardín', false, 'No hay salón en la planta baja.');

  // 4. La cocina, junto al comedor.
  const cocina = de(baja, 'cocina')[0], comedor = de(baja, 'comedor')[0];
  if (cocina && comedor) {
    const ok = juntas(cocina, comedor);
    add('cocina-comedor', 'La cocina está junto al comedor', ok, ok
      ? 'Comparten pared: se puede abrir una a otra o poner una puerta corredera.'
      : 'La cocina y el comedor no se tocan: cada plato cruza la casa.');
  } else if (cocina) add('cocina-comedor', 'La cocina está junto al comedor', true, 'No hay comedor aparte: se come en la cocina o en el salón.');

  // 5. Luz natural en todo lo que se vive.
  if (vol) {
    const vivideras = ['salon', 'comedor', 'cocina', 'estancia', 'lectura', 'despacho', 'dormitorio', 'principal'];
    // una estancia en varias piezas tiene luz si la tiene cualquiera de ellas
    const conLuz = new Set([...baja, ...alta].filter(e => tramos(e, c).some(t => t.hasta - t.desde >= 0.9)).map(e => e.de || e.id));
    const oscuras = [...baja, ...alta].filter(e => !e.de && vivideras.includes(claseDe(e)) && !conLuz.has(e.id));
    add('luz', 'Todo lo que se vive tiene ventana', !oscuras.length, oscuras.length
      ? `Sin fachada (sin ventana): ${oscuras.map(e => e.nombre).join(', ')}.`
      : 'Cada estancia donde se está, se duerme o se trabaja toca una fachada.');
  }

  // 6. Un baño en cada planta con dormitorios.
  const sinBano = [['baja', baja], ['alta', alta]].filter(([, l]) =>
    l.some(e => ['dormitorio', 'principal'].includes(claseDe(e))) && !l.some(e => claseDe(e) === 'bano'));
  add('bano-planta', 'Hay baño en cada planta con dormitorios', !sinBano.length, sinBano.length
    ? `Falta en la planta ${sinBano.map(([id]) => id).join(' y ')}.`
    : 'Nadie tiene que cambiar de planta para ir al baño de noche.');

  // 7. La escalera, a mano desde la entrada.
  const esc = baja.find(e => claseDe(e) === 'escalera');
  if (esc && rec) {
    const cerca = juntas(esc, rec, 0.6) || Math.hypot((esc.x + esc.w / 2) - (rec.x + rec.w / 2), (esc.y + esc.h / 2) - (rec.y + rec.h / 2)) < 4.5;
    add('escalera-entrada', 'La escalera está a mano desde la entrada', cerca, cerca
      ? 'Se sube a los dormitorios sin cruzar el salón ni la cocina.'
      : 'Para subir hay que cruzar la casa: la escalera está lejos del recibidor.');
  }

  // 8. Ver la puerta desde dentro: la cocina o el salón dan a la entrada o a su pasillo.
  if (rec) {
    const entrada = [rec, ...baja.filter(e => claseDe(e) === 'pasillo' && juntas(e, rec, 0.6))];
    const cerca = x => Math.hypot((x.x + x.w / 2) - (rec.x + rec.w / 2), (x.y + x.h / 2) - (rec.y + rec.h / 2)) <= 7;
    const da = x => x && entrada.some(h => juntas(x, h)) && cerca(x);
    const coc = de(baja, 'cocina').find(da), sal = de(baja, 'salon').find(da);
    add('ver-puerta', 'Desde la cocina o el salón se ve la puerta', !!(coc || sal), coc
      ? `La cocina da ${entrada.find(h => juntas(coc, h)) === rec ? 'a la entrada' : 'al pasillo de la entrada'}: con un frente de cristal o un hueco, ves la puerta y quién llega.`
      : sal ? 'El salón da a la entrada o a su pasillo: desde él se ve la puerta.'
        : 'Ni la cocina ni el salón dan a la entrada ni a su pasillo: desde dentro no se ve quién llega.');
  }

  // 9. Pasos para lo que viene: robots, silla de ruedas, mudanzas.
  const pasos = [['abajo', baja], ['arriba', alta]].flatMap(([donde, l]) => anchosDePaso(l).map(a => ({ ...a, donde })));
  if (pasos.length) {
    const justos = pasos.filter(a => a.libre < PASO_ROBOT - 1e-9);
    const nombre = a => (pasos.filter(b => b.nombre === a.nombre).length > 1 ? `${a.nombre} de ${a.donde}` : a.nombre);
    add('paso-robot', `Pasos de ${f2(PASO_ROBOT)} m: robots, silla y mudanzas`, !justos.length, justos.length
      ? `Por debajo de ${f2(PASO_ROBOT)} m: ${justos.map(a => `${nombre(a)} (${f2(a.libre)} m)`).join(', ')}. Un robot aspirador pasa; uno que lleve cosas, una silla o un sofá, justo.`
      : `Todos los pasos tienen ${f2(PASO_ROBOT)} m o más: un robot que lleve cosas, una silla de ruedas o un sofá pasan sin rozar.`);
  }

  // 10. Vivir en una sola planta: dormitorio y baño completo abajo.
  const bajaDorm = baja.some(e => ['dormitorio', 'principal'].includes(claseDe(e)));
  const bajaBano = baja.some(e => claseDe(e) === 'bano' && !/aseo/i.test(e.nombre));
  add('una-planta', 'Se puede vivir en una sola planta', bajaDorm && bajaBano, bajaDorm && bajaBano
    ? 'Abajo hay dormitorio y baño completo: si un día no se puede subir (una lesión, la edad, una visita mayor), la casa sigue sirviendo sin obras.'
    : `Abajo falta ${!bajaDorm && !bajaBano ? 'un dormitorio y un baño completo' : !bajaDorm ? 'un dormitorio' : 'un baño completo'}: si un día no se puede subir, habría que hacer obra.`);

  // 11. Sitio para un ascensor: puesto, o el hueco previsto desde la obra.
  const ascensor = s.calidades?.ascensor;
  const previsto = ascensor === 'si' || s.apuntes?.ascensor?.preparar === true
    || s.plano.plantas.every(p => (p.estancias || []).some(e => /ascensor/i.test(e.nombre)));
  add('ascensor', 'Hay sitio para un ascensor', previsto, previsto
    ? (ascensor === 'si' ? 'Va con ascensor.' : 'El hueco del ascensor queda previsto: ponerlo un día es una obra pequeña.')
    : 'No hay hueco previsto: ponerlo después es obra mayor. En Obra › Calidades, «Ascensor» deja preparado el hueco (un armario apilado en cada planta).');
  return out;
}

/** Lo que pide el dueño con sus palabras (lo lee Claude): [{id, texto, fecha}]. */
export const deseosDe = s => (Array.isArray(s.deseos) ? s.deseos.filter(d => d && typeof d.texto === 'string' && d.texto.trim()) : []);
