// Cuánto material lleva la casa: del plano, de la parcela (inventada) y de tu libreta.
import { materialesDe, RATIOS } from '../assets/js/casa/materiales.js';
import { crearTerreno } from '../assets/js/casa/terreno.js';
import { proyectoDeLibreta } from '../assets/js/libreta.js';
import { estadoInicial } from '../assets/js/casa/estado.js';
import { presupuesto, ponerTerreno, huella } from '../assets/js/casa/calculo.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const linea = (m, id) => m.grupos.flatMap(g => g.lineas).find(l => l.id === id);

// ── sin parcela ni levantamiento ──
ponerTerreno(null);
const s = estadoInicial();
const m0 = materialesDe(s);
ok('sin parcela ni levantamiento, lo dice', !m0.conTerreno && !m0.conParcela);
ok('las tierras, a ojo, como el presupuesto', linea(m0, 'vaciado').cant === presupuesto(s).linea.excavacion.cantidad);
const hs = huella(s, ['sotano']);
const A = hs.largo * hs.ancho, P = 2 * (hs.largo + hs.ancho);
ok('el hormigón: losa, muros y techo del sótano',
  Math.abs(m0.hormigon - (A * RATIOS.losa + P * RATIOS.alturaMuro * RATIOS.muro + A * RATIOS.forjado)) < 0.11, String(m0.hormigon));
ok('las cubas, de 7 m³', m0.pedir.find(x => x.id === 'cubas').cant === Math.ceil(m0.hormigon / RATIOS.cuba));
ok('el acero, con sus cuantías', Math.abs(m0.acero - (A * RATIOS.losa * 90 + P * RATIOS.alturaMuro * RATIOS.muro * 70 + A * RATIOS.forjado * 100) / 1000) < 0.06, String(m0.acero));
ok('el vidrio, del supuesto de Obra', linea(m0, 'vidrio').cant === s.supuestos.vidrio);
ok('tabiques y puertas, del plano', linea(m0, 'tabiques').cant > 50 && linea(m0, 'puertas').cant >= 5);
ok('el suelo radiante, con la aerotermia', linea(m0, 'radiante')?.cant > 100);
ok('sin parcela no hay valla', !m0.grupos.some(g => g.id === 'fuera'));
ok('cada línea dice de dónde sale', m0.grupos.flatMap(g => g.lineas).every(l => l.como && l.como.length > 5 && Number.isFinite(l.cant)));
ok('los números, a la española', !/\d\.\d/.test(m0.grupos.flatMap(g => g.lineas).map(l => l.como).join(' ')));

// ── con parcela y tu libreta ──
const rad = g => g * Math.PI / 180;
const o = [Math.sin(rad(30)), Math.cos(rad(30))], w = [o[1], -o[0]];
const PT = (a, b) => [500000 + o[0] * a + w[0] * b, 4500000 + o[1] * a + w[1] * b];
const s1 = estadoInicial();
s1.parcela = { catastro: { vertices: [PT(15.8, 8), PT(15.8, -8), PT(-15.8, -8), PT(-15.8, 8)], entrada: PT(15.9, 0.5), convergencia: 0 }, desdeCalle: 6 };
ponerTerreno(crearTerreno(proyectoDeLibreta()));
const r1 = presupuesto(s1);
const m1 = materialesDe(s1, r1);
ok('con levantamiento, las tierras de verdad', m1.conTerreno && linea(m1, 'vaciado').cant === r1.tierras.excavar + r1.tierras.desmonte);
ok('y los camiones a vertedero', m1.pedir.find(x => x.id === 'camiones')?.cant === r1.tierras.camiones);
ok('con parcela, el vidrio de los huecos de cada fachada', /huecos/.test(linea(m1, 'vidrio').como) && linea(m1, 'vidrio').cant > 20);
ok('la cubierta, de los dos faldones', linea(m1, 'cubierta').cant > huella(s1).area, `${linea(m1, 'cubierta').cant} > ${huella(s1).area}`);
ok('teja solar y normal suman la cubierta', Math.abs(linea(m1, 'tejaSolar').cant + linea(m1, 'teja').cant - linea(m1, 'cubierta').cant) < 0.15);
ok('la valla y las cancelas', linea(m1, 'valla').cant > 60 && linea(m1, 'cancelas').cant >= 1);
ponerTerreno(null);

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
