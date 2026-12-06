// Pruebas del historial del plano: guardar una versión solo si hay cambios, volver sin
// perder la de ahora, podar las viejas, y lo que cambia de un plano a otro.
import { versionesDe, ultimaVersion, versionar, volverA, podar, limpiar, diferencias, diferenciasPlanta,
  lineasCambio, resumenCambios, mismoPlano, MAX_VERSIONES } from '../assets/js/casa/versiones.js';
import { fundir } from '../assets/js/perfil.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const E = (id, nombre, tipo, x, y, w, h) => ({ id, nombre, tipo, x, y, w, h });
const plano = (...es) => ({ nombre: 'La mía', plantas: [{ id: 'baja', nombre: 'Planta baja', estancias: es }] });
const copia = o => JSON.parse(JSON.stringify(o));
const t0 = new Date('2026-12-06T10:00:00Z');
const en = min => new Date(t0.getTime() + min * 60000);

// ── guardar ──
const s = { plano: plano(E('a', 'Salón', 'estar', 0, 0, 5, 4), E('b', 'Cocina', 'estar', 5, 0, 3, 4)) };
const v1 = versionar(s, { origen: 'el móvil', ahora: t0 });
ok('la primera versión: «como estaba»', v1 && /empezar/.test(v1.mensaje) && v1.origen === 'el móvil');
ok('sin cambios no se guarda otra', versionar(s, { ahora: en(1) }) === null && versionesDe(s).length === 1);
s.plano.plantas[0].estancias[1].w = 3.5;
const v2 = versionar(s, { ahora: en(2), auto: true });
ok('con un cambio sí, y dice qué cambió', v2 && v2.mensaje.includes('Cocina') && v2.mensaje.includes('12,0 → 14,0'), v2?.mensaje);
ok('una versión es una copia: cambiar el plano no la cambia', ultimaVersion(s).plano.plantas[0].estancias[1].w === 3.5
  && (s.plano.plantas[0].estancias[1].w = 3.6, ultimaVersion(s).plano.plantas[0].estancias[1].w === 3.5));
const v3 = versionar(s, { ahora: en(3), mensaje: 'Cocina un poco más ancha' });
ok('con tu mensaje, el tuyo', v3.mensaje === 'Cocina un poco más ancha' && !v3.auto);
ok('de la más nueva a la más vieja', versionesDe(s).map(v => v.id).join() === [v3.id, v2.id, v1.id].join());
ok('el plano igual da igual cómo se llame', mismoPlano(s.plano, { ...copia(s.plano), nombre: 'Otro' }));

// ── volver ──
s.plano.plantas[0].estancias.push(E('c', 'Despensa', 'servicio', 8, 0, 1.5, 2));
const vuelta = volverA(s, v1.id, { ahora: en(10) });
ok('volver devuelve el plano de entonces', vuelta && mismoPlano(s.plano, v1.plano));
const vs = versionesDe(s);
ok('la de antes de volver queda guardada', vs[1].auto && vs[1].plano.plantas[0].estancias.some(e => e.id === 'c'));
ok('y la vuelta es una versión más, como un «revert»', vs[0].mensaje.startsWith('Vuelves a') && mismoPlano(vs[0].plano, v1.plano));
ok('volver a una que no existe no hace nada', volverA(s, 'v-nada') === null);

// ── podar ──
const muchas = { plano: plano(E('a', 'Salón', 'estar', 0, 0, 5, 4)), versiones: {} };
for (let i = 0; i < MAX_VERSIONES + 5; i++) {
  muchas.versiones['v-' + String(i).padStart(3, '0')] = { fecha: en(i).toISOString(), auto: i % 2 === 0, mensaje: 'v' + i, plano: plano() };
}
const quitadas = podar(muchas);
ok('pasadas de ' + MAX_VERSIONES + ', se quitan las sobrantes', versionesDe(muchas).length === MAX_VERSIONES && quitadas.length === 5);
ok('primero las automáticas más viejas', quitadas.every(id => Number(id.slice(2)) % 2 === 0) && quitadas.includes('v-000'));
ok('las tuyas se quedan', ['v-001', 'v-003', 'v-005'].every(id => id in muchas.versiones));
ok('lo que no es una versión no se guarda', Object.keys(limpiar({ a: { fecha: 'x', plano: { plantas: [] } }, b: 'nada', c: { fecha: 1 } })).join() === 'a');

// ── fundir: dos móviles que guardan versiones a la vez no se pisan ──
const base = { versiones: { v1: { fecha: en(0).toISOString(), mensaje: '1', plano: plano() } } };
const movil = copia(base); movil.versiones.va = { fecha: en(5).toISOString(), mensaje: 'a', plano: plano() };
const github = copia(base); github.versiones.vb = { fecha: en(6).toISOString(), mensaje: 'b', plano: plano() };
const f = fundir(base, movil, github);
ok('al fundir quedan las de los dos lados', Object.keys(f.valor.versiones).sort().join() === 'v1,va,vb' && f.conflictos.length === 0);

// ── qué cambia ──
const A = plano(E('a', 'Salón', 'estar', 0, 0, 5, 4), E('b', 'Cocina', 'estar', 5, 0, 3, 4), E('c', 'Lectura', 'estar', 0, 4, 2, 2));
const B = plano(E('a', 'Salón', 'estar', 0, 0, 5, 4), E('b', 'Cocina', 'estar', 5.5, 0, 3, 4.5), E('d', 'Despensa', 'servicio', 0, 4, 1.5, 2));
const d = diferencias(A, B);
const p = d.plantas[0];
ok('una nueva, una quitada y una cambiada', p.nuevas.map(e => e.id).join() === 'd' && p.quitadas.map(e => e.id).join() === 'c' && p.cambiadas.map(c => c.ahora.id).join() === 'b');
ok('lo que no cambia, igual', p.iguales.join() === 'a');
ok('la cambiada: movida y con otro tamaño', p.cambiadas[0].movida === 0.5 && p.cambiadas[0].tam && p.cambiadas[0].area.join() === '12,13.5');
ok('los m² útiles de antes y de ahora', d.util[0] === 36 && d.util[1] === 36.5, d.util.join());
const l = lineasCambio(d).map(x => x.texto);
ok('dicho en líneas', l.includes('+ Despensa, 3,0 m²') && l.includes('− Lectura') && l.some(x => x.startsWith('Cocina: 12,0 → 13,5 m² (+1,5), movida 0,50 m')), l.join(' | '));
ok('el resumen corto', resumenCambios(A, B, 2).endsWith('y 1 más'));
ok('sin cambios lo dice', resumenCambios(A, copia(A)) === 'Sin cambios en las estancias' && diferencias(A, copia(A)).iguales);
// dos distribuciones distintas no comparten ids: se emparejan por nombre
const otra = diferenciasPlanta([E('x1', 'Cocina', 'estar', 0, 0, 3, 3)], [E('b5', 'Cocina', 'estar', 0, 0, 3.5, 3)]);
ok('sin el mismo id, se emparejan por el nombre', otra.cambiadas.length === 1 && !otra.nuevas.length && !otra.quitadas.length);
const renombrada = diferenciasPlanta([E('b', 'Cocina', 'estar', 0, 0, 3, 3)], [E('b', 'Cocina-comedor', 'estar', 0, 0, 3, 3)]);
ok('mismo id con otro nombre: renombrada', renombrada.cambiadas[0]?.nombre === true);
const dosPlantas = diferencias(
  { plantas: [{ id: 'baja', nombre: 'Planta baja', estancias: [] }, { id: 'alta', nombre: 'Planta alta', estancias: [E('d1', 'Dormitorio', 'dormir', 0, 0, 3, 3)] }] },
  { plantas: [{ id: 'baja', nombre: 'Planta baja', estancias: [] }, { id: 'alta', nombre: 'Planta alta', estancias: [] }] });
ok('si solo cambia una planta, no hace falta decir cuál', lineasCambio(dosPlantas)[0].texto === '− Dormitorio');
const tresCambios = diferencias(
  { plantas: [{ id: 'baja', nombre: 'Planta baja', estancias: [] }, { id: 'alta', nombre: 'Planta alta', estancias: [E('d1', 'Dormitorio', 'dormir', 0, 0, 3, 3)] }] },
  { plantas: [{ id: 'baja', nombre: 'Planta baja', estancias: [E('b9', 'Aseo', 'bano', 0, 0, 1.5, 2)] }, { id: 'alta', nombre: 'Planta alta', estancias: [] }] });
ok('si cambian varias, cada cambio dice dónde', lineasCambio(tresCambios).map(x => x.texto).join(' | ') === 'Baja: + Aseo, 3,0 m² | Alta: − Dormitorio',
  lineasCambio(tresCambios).map(x => x.texto).join(' | '));

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
