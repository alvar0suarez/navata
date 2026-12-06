// El terreno del levantamiento dentro de la casa: la rasante bajo la casa, el vaciado
// del sótano, los rellenos y lo que sobra. Con tu libreta (es pública: revision.html) y
// una parcela inventada.
import { crearTerreno, tierrasDe, agrandar, curvasEnLocal, TIERRAS } from '../assets/js/casa/terreno.js';
import { proyectoDeLibreta } from '../assets/js/libreta.js';
import { estadoInicial } from '../assets/js/casa/estado.js';
import { presupuesto, ponerTerreno, enParcela } from '../assets/js/casa/calculo.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};

const rad = g => g * Math.PI / 180;
const o = [Math.sin(rad(30)), Math.cos(rad(30))], w = [o[1], -o[0]];
const P = (a, b) => [500000 + o[0] * a + w[0] * b, 4500000 + o[1] * a + w[1] * b];
const CAT = { vertices: [P(15.8, 8), P(15.8, -8), P(-15.8, -8), P(-15.8, 8)], entrada: P(15.9, 0.5), convergencia: 0 };
const conParcela = (parcela = {}) => { const s = estadoInicial(); s.parcela = { catastro: JSON.parse(JSON.stringify(CAT)), ...parcela }; return s; };

ok('sin cotas no hay terreno', crearTerreno(null) === null && crearTerreno({ points: [{ x: 0, y: 0, z: 0 }] }) === null);
const T = crearTerreno(proyectoDeLibreta());
ok('con la libreta, 28 cotas y sus curvas', T.n === 28 && T.curvas.length >= 8 && T.zmin === -0.91 && T.zmax === 0);
ok('la cota en un punto medido es la medida', Math.abs(T.cota(13.4, 0) - (-0.01)) < 0.02 && Math.abs(T.cota(4.1, 20) - (-0.85)) < 0.02,
  `${T.cota(13.4, 0).toFixed(3)} · ${T.cota(4.1, 20).toFixed(3)}`);
ok('fuera de lo medido, la del borde (sin inventar pendiente)', Math.abs(T.cota(7, 31.5) - T.cota(7, 30)) < 0.05);

// ── agrandar un rectángulo girado ──
const rect = [[0, 0], [4, 0], [4, 2], [0, 2]].map(([x, y]) => [x * Math.cos(0.5) - y * Math.sin(0.5), x * Math.sin(0.5) + y * Math.cos(0.5)]);
const g1 = agrandar(rect, 1);
const lado = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
ok('agrandar 1 m un rectángulo girado: 6 × 4', Math.abs(lado(g1[0], g1[1]) - 6) < 1e-9 && Math.abs(lado(g1[1], g1[2]) - 4) < 1e-9);
ok('y da igual el sentido de giro', Math.abs(lado(...agrandar([...rect].reverse(), 1).slice(0, 2)) - 6) < 1e-9);

// ── las tierras ──
const s0 = conParcela({ desdeCalle: 6 });
const t0 = tierrasDe(s0, T.cota);
ok('la rasante es la media del terreno bajo la casa', t0.rasante < 0 && t0.rasante > -0.91 && t0.bajoCasa.desnivel > 0.3, JSON.stringify(t0.bajoCasa));
ok('la planta baja, 30 cm sobre la rasante', Math.abs(t0.plantaBaja - t0.rasante - 0.3) < 0.011);
ok('el vaciado: unos 3,5-4 m de profundidad', t0.profundidad.media > 3.2 && t0.profundidad.max < 4.6, JSON.stringify(t0.profundidad));
ok('y unos cientos de m³', t0.excavar > 400 && t0.excavar < 1400, String(t0.excavar));
ok('lo que sobra = vaciado + desmonte − rellenos', t0.sobra === Math.round(t0.excavar + t0.desmonte - t0.relleno) || Math.abs(t0.sobra - (t0.excavar + t0.desmonte - t0.relleno)) <= 2);
ok('esponjado y en camiones de 12 m³', t0.vertedero === Math.round(Math.max(0, t0.sobra) * TIERRAS.esponjamiento) || Math.abs(t0.vertedero - Math.max(0, t0.sobra) * 1.25) <= 2,
  `${t0.sobra} → ${t0.vertedero} → ${t0.camiones}`);
ok('el talud cabe en la parcela', t0.lados.every(l => l.cabeTalud) && t0.fueraDeParcela === 0, JSON.stringify(t0.lados));
const t1 = tierrasDe(conParcela({ desdeCalle: 6, subida: 1 }), T.cota);
ok('subir la casa 1 m: menos vaciado, más relleno de plataforma y menos camiones',
  t1.excavar < t0.excavar && t1.rellenoPlataforma > t0.rellenoPlataforma && t1.camiones < t0.camiones, `${t0.excavar}→${t1.excavar} · ${t0.camiones}→${t1.camiones}`);
ok('y la planta baja sube con ella', Math.abs(t1.plantaBaja - t0.plantaBaja - 1) < 0.011);
const tPegada = tierrasDe(conParcela({ desdeCalle: 6, desdeIzquierda: 0.5 }), T.cota);
ok('pegada a un lindero, el talud no cabe y lo dice', tPegada.lados.some(l => !l.cabeTalud), JSON.stringify(tPegada.lados.map(l => l.tipo + ':' + l.holgura)));
ok('sin parcela no hay tierras', tierrasDe(estadoInicial(), T.cota) === null);

// ── en el presupuesto ──
ponerTerreno(null);
const aOjo = presupuesto(s0);
ok('sin levantamiento, el vaciado a ojo', aOjo.linea.excavacion.cantidad === Math.round(aOjo.sup.sotano * 5.5 / 10) * 10 && !aOjo.linea.plataforma.activa);
ponerTerreno(T);
const conT = presupuesto(s0);
ok('con levantamiento, el vaciado de verdad', conT.linea.excavacion.cantidad === t0.excavar + t0.desmonte && /tu levantamiento/.test(conT.linea.excavacion.origen),
  `${conT.linea.excavacion.cantidad} · ${conT.linea.excavacion.origen}`);
const conSubida = presupuesto(conParcela({ desdeCalle: 6, subida: 1 }));
ok('y subir la casa trae su relleno de plataforma', conSubida.linea.plataforma.activa && conSubida.linea.plataforma.cantidad === t1.rellenoPlataforma);
ok('la caché no se equivoca de casa', T.tierras(s0).excavar === t0.excavar && T.tierras(conParcela({ desdeCalle: 6, subida: 1 })).excavar === t1.excavar);
const ep = enParcela(s0);
const enLocal = curvasEnLocal(T, ep.g);
ok('las curvas pasan a coordenadas locales', enLocal.length === T.curvas.length && enLocal[0].lineas[0][0].length === 2);
// ── la altura para el 3D ──
const { alturaRelativa } = await import('../assets/js/casa/terreno.js');
const alt = alturaRelativa(s0, T);
const ep0 = enParcela(s0);
const centroCasa = ep0.c.esquinas.reduce((t, e) => [t[0] + e[0] / 4, t[1] + e[1] / 4], [0, 0]);
ok('en la plataforma de la casa, llano (y = 0)', alt(centroCasa) === 0);
const { deUV } = await import('../assets/js/casa/volumen.js');
const lejos = deUV(ep0.g, 1, 31);   // al fondo, a más de 1,5 m de la plataforma
ok('lejos de la casa, el terreno de verdad sobre la plataforma', Math.abs(alt(lejos) - (T.cota(1, 31) - t0.suelo)) < 1e-9, alt(lejos).toFixed(3));
ok('sin levantamiento, nada', alturaRelativa(s0, null) === null);
ok('el terreno tiene firma (el 3D se rehace si cambia)', typeof T.firma === 'string' && T.firma !== crearTerreno({ ...proyectoDeLibreta(), points: proyectoDeLibreta().points.slice(1) }).firma);
ponerTerreno(null);

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
