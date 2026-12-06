// Pruebas de la parcela: la forma, la calle, los retranqueos, dónde cabe la casa,
// hacia dónde miran las fachadas y el tejado, el sol y la sombra. Con una parcela
// inventada (la de verdad es un dato del dueño y no vive en el código).
import { geometria, colocar, tejadoSolar, edificable, solA, recorrido, sombra, horasDeSol, desfaseMadrid,
  conclusionesParcela, fachadasDe, tieneParcela, desdeSur, rumbo, parcelaDe } from '../assets/js/casa/parcela.js';
import { huella, enParcela, faldon, orientacionSolar, presupuesto } from '../assets/js/casa/calculo.js';
import { estadoInicial, mezclar } from '../assets/js/casa/estado.js';
import { NORMATIVA } from '../assets/js/casa/modelo.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const cerca = (a, b, tol) => Math.abs(a - b) <= tol;

// Una parcela de 16 × 31,6 m cuya calle mira a 30° (nor-noreste), en una cuadrícula inventada.
const rad = g => g * Math.PI / 180;
const o = [Math.sin(rad(30)), Math.cos(rad(30))], w = [o[1], -o[0]];
const P = (a, b) => [500000 + o[0] * a + w[0] * b, 4500000 + o[1] * a + w[1] * b];
const CAT = {
  vertices: [P(15.8, 8), P(15.8, -8), P(-15.8, -8), P(-15.8, 8)],
  entrada: P(15.9, 0.5),
  vecinas: [{ etiqueta: '12', punto: P(0, 20) }],
  convergencia: 0, lat: 40.59, lon: -3.98,
};
const conParcela = () => { const s = estadoInicial(); s.parcela = { catastro: JSON.parse(JSON.stringify(CAT)) }; return s; };

// ── la parcela ──
const g = geometria(CAT);
ok('la calle es el lado de la entrada y mira a 30°', cerca(g.calle.acimut, 30, 0.5), g.calle.acimut.toFixed(1));
ok('el fondo mira a 210°', cerca(g.lados.find(l => l.tipo === 'fondo').acimut, 210, 0.5));
ok('un lado izquierdo y uno derecho', g.lados.filter(l => l.tipo === 'izquierda').length === 1 && g.lados.filter(l => l.tipo === 'derecha').length === 1);
ok('16 m de frente y 31,6 de fondo', cerca(g.frente, 16, 0.01) && cerca(g.fondo, 31.6, 0.01), `${g.frente} × ${g.fondo}`);
ok('505,6 m²', cerca(g.area, 505.6, 0.1), g.area.toFixed(1));
const gc = geometria({ ...CAT, convergencia: -0.64 });
ok('la convergencia gira el norte de la cuadrícula', cerca(gc.calle.acimut, 30 - 0.64, 0.05), gc.calle.acimut.toFixed(2));
const ed = edificable(g, { calle: 4, lindero: 3, fondo: 3 });
const lado = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const medidas = [lado(ed[0], ed[1]), lado(ed[1], ed[2])].sort((a, b) => a - b);
ok('edificable: 10 × 24,6 m con 4, 3 y 3', cerca(medidas[0], 10, 0.01) && cerca(medidas[1], 24.6, 0.01), medidas.map(v => v.toFixed(2)).join(' × '));

// ── la casa en la parcela ──
const s = conParcela();
ok('sin forma de parcela no hay parcela', !tieneParcela(estadoInicial()) && tieneParcela(s));
const h = huella(s);
const c = colocar(s, g, h, NORMATIVA);
ok('giro 3: el eje x del plano apunta a la calle', cerca(c.phi, 300, 0.01), c.phi);
ok('la casa cabe con los retranqueos de la U3', c.cabe, JSON.stringify(c.lindes));
ok('a 4 m de la calle y centrada', cerca(c.lindes.calle, 4, 0.01) && cerca(c.lindes.izquierda, c.lindes.derecha, 0.01), JSON.stringify(c.lindes));
ok('el salón (x = 0) da al fondo, al SSO', c.fachadas[3].delante === 'fondo' && rumbo(c.fachadas[3].acimut) === 'SSO', c.fachadas[3].rumbo);
ok('la fachada y = 0 mira al ESE', rumbo(c.fachadas[0].acimut) === 'ESE');
const g0 = colocar({ ...s, parcela: { ...s.parcela, giro: 0 } }, g, h, NORMATIVA);
ok('atravesada en la parcela, no cabe', !g0.cabe && g0.fuera.length > 0);
const lejos = colocar({ ...s, parcela: { ...s.parcela, desdeCalle: 11 } }, g, h, NORMATIVA);
ok('demasiado al fondo, tampoco', !lejos.cabe && lejos.lindes.fondo < 3, String(lejos.lindes.fondo));

// ── el tejado ──
const t = tejadoSolar(s, c);
ok('a lo ancho, el faldón miraría al SSO, 30° al oeste', t.corta.rumbo === 'SSO' && cerca(t.corta.desdeSur, 30, 0.1), String(t.corta.desdeSur));
ok('a lo largo, al ESE, 60° al este', cerca(t.larga.desdeSur, -60, 0.1), String(t.larga.desdeSur));
ok('y cuánto sube cada uno', cerca(t.corta.subida, 6.7, 0.1) && cerca(t.larga.subida, 3.2, 0.1), `${t.corta.subida} / ${t.larga.subida}`);
ok('sola, elige a lo largo: a lo ancho subiría 6,7 m', t.cumbrera === 'larga' && t.auto && t.motivo === 'subida', `${t.cumbrera} ${t.motivo}`);
const corto = { ...s, energia: { ...s.energia, solar: { ...s.energia.solar, faldon: 0.3 } } };
const tc = tejadoSolar(corto, c);
ok('con un faldón corto que cabe, elige el que mira al sur', tc.cumbrera === 'corta' && tc.subida <= 4 && tc.motivo === 'sur', `${tc.cumbrera} ${tc.subida}`);
const forzada = tejadoSolar({ ...s, parcela: { ...s.parcela, cumbrera: 'corta' } }, c);
ok('se puede forzar la cumbrera', forzada.cumbrera === 'corta' && !forzada.auto && forzada.motivo === 'sur');
ok('desde el sur: + al oeste', desdeSur(210) === 30 && desdeSur(150) === -30);

// ── con el presupuesto y la energía ──
const f = faldon(s);
ok('el faldón con la cumbrera a lo largo: 19,4 × 5,46 m', cerca(f.largo, 19.4, 0.01) && cerca(f.fondo, 5.46, 0.01), `${f.largo} × ${f.fondo}`);
const fa = faldon({ ...s, parcela: { ...s.parcela, cumbrera: 'corta' } });
ok('y a lo ancho: 9,3 × 11,52 m', cerca(fa.largo, 9.3, 0.01) && cerca(fa.fondo, 11.52, 0.01), `${fa.largo} × ${fa.fondo}`);
ok('la teja solar mira a donde dice la parcela', orientacionSolar(s) === -60, String(orientacionSolar(s)));
const aMano = conParcela(); aMano.parcela.orientarTejado = false; aMano.energia.solar.orientacion = 12;
ok('o a donde digas tú en Energía', orientacionSolar(aMano) === 12);
ok('sin parcela, la de Energía', orientacionSolar(estadoInicial()) === estadoInicial().energia.solar.orientacion);
ok('el presupuesto sale con la parcela', presupuesto(s).resumen[0].total > 0);
ok('enParcela sin forma: null', enParcela(estadoInicial()) === null);

// ── el sol ──
ok('hora de invierno y de verano en Madrid', desfaseMadrid(2027, 12, 21) === 1 && desfaseMadrid(2027, 7, 1) === 2
  && desfaseMadrid(2027, 3, 27) === 1 && desfaseMadrid(2027, 3, 29) === 2);
const maxAlt = (m, d) => Math.max(...recorrido(2027, m, d, 40.4, -3.7).map(p => p.altura));
ok('21 de junio en Madrid: el sol sube a 73°', cerca(maxAlt(6, 21), 73.0, 0.6), maxAlt(6, 21).toFixed(1));
ok('21 de diciembre: a 26°', cerca(maxAlt(12, 21), 26.2, 0.6), maxAlt(12, 21).toFixed(1));
const mediodia = solA(2027, 12, 21, 13.25, 40.4, -3.7);
ok('a mediodía de invierno, el sol está al sur', cerca(mediodia.acimut, 180, 6), mediodia.acimut.toFixed(1));
const sb = sombra(c.esquinas, 6.5, { acimut: 180, altura: 26.2 });
ok('6,5 m de casa dan 13 m de sombra en invierno, hacia el norte', cerca(sb.largo, 13.2, 0.1) && cerca(sb.acimut, 0, 0.01), sb.largo.toFixed(1));
ok('de noche no hay sombra', sombra(c.esquinas, 6.5, { acimut: 0, altura: -5 }) === null);
const sur = horasDeSol(180, 2027, 12, 21, 40.6, -3.98), norte = horasDeSol(0, 2027, 12, 21, 40.6, -3.98);
ok('en invierno, a una fachada sur le da el sol casi todo el día y a una norte nada', sur >= 8 && norte === 0, `${sur} h / ${norte} h`);

// ── en frases ──
const recibidor = s.plano.plantas.find(p => p.id === 'baja').estancias.find(e => e.nombre === 'Recibidor');
const frases = conclusionesParcela(s, g, c, t, { recibidor });
const frase = id => frases.find(x => x.id === id);
ok('dice dónde está la calle', frase('calle').texto.includes('nor-noreste'), frase('calle').texto);
ok('el recibidor del plano de partida da a un lateral: avisa', frase('puerta').nivel === 'aviso', frase('puerta').texto);
const alFrente = { ...recibidor, x: 15.2, w: 2.4 };
ok('un recibidor en el testero de la calle sí mira a la calle', fachadasDe(alFrente, c).some(fa => fa.delante === 'calle'));
ok('la sombra y las horas de sol, en frases', frase('sombra') && frase('horas').texto.includes('SSO'));
const conProd = conclusionesParcela(s, g, c, t, { produccion: { larga: 1493, corta: 1573 } });
const otra = conProd.find(x => x.id === 'tejado-otra').texto;
ok('dice cuánto se pierde por no mirar al sur, y por qué', otra.includes('5 % menos') && otra.includes('6,7 m') && otra.includes('dientes de sierra'), otra);

// ── guardar ──
ok('la parcela no viene de partida', !('parcela' in estadoInicial()));
const vuelta = mezclar(JSON.parse(JSON.stringify(s)));
ok('lo guardado con parcela la conserva', tieneParcela(vuelta) && parcelaDe(vuelta).giro === 3);
ok('una parcela rota no rompe nada', enParcela(mezclar({ ...JSON.parse(JSON.stringify(s)), parcela: { catastro: { vertices: 'x' } } })) === null);

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
