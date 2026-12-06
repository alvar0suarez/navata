// Notas y «Dejar preparado» de cada calidad, y lo que pedirá la casa de mantenimiento.
import { CALIDADES } from '../assets/js/casa/modelo.js';
import { estadoInicial, mezclar } from '../assets/js/casa/estado.js';
import { presupuesto } from '../assets/js/casa/calculo.js';
import { PREPARAR, preparadas, costePreparado, sePuedePreparar, ponerNota, anadirDictado, alternarPreparar, notasDe, apunteDe }
  from '../assets/js/casa/preparar.js';
import { ELEMENTOS, planMantenimiento, mantenimientoDe, calendarioMantenimiento, frecuencia } from '../assets/js/casa/mantenimiento.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const T = '2026-12-06T12:00:00.000Z';

// ── lo que se puede dejar preparado ──
const ids = new Set(CALIDADES.map(c => c.id));
ok('cada preinstalación es de una calidad que existe', Object.keys(PREPARAR).every(id => ids.has(id)));
ok('cada una dice qué, dónde, cuánto y lo que viene', Object.values(PREPARAR).every(p =>
  p.titulo && p.que.length >= 2 && p.donde?.length > 20 && p.futuro?.length > 40 && p.coste[0] > 0 && p.coste[0] < p.coste[1]));
ok('los enlaces son https', Object.values(PREPARAR).flatMap(p => p.enlaces || []).every(l => l.url.startsWith('https://')));

let s = estadoInicial();
ok('de partida no hay nada preparado', !preparadas(s).length && costePreparado(s).every(v => v === 0) && s.apuntes === undefined);
ok('lo que está en «Sí» no se prepara', !sePuedePreparar(s, 'bateria'));
alternarPreparar(s, 'bateria', true, T);
ok('marcarlo con «Sí» se guarda, pero no cuenta', !preparadas(s).length);
s.calidades.bateria = 'no';
ok('en «No» sí cuenta', preparadas(s).map(p => p.id).join() === 'bateria');
ok('y cuesta el punto medio en Recomendada, el mínimo en Contenida y el máximo en Alta', costePreparado(s).join('/') === '650/400/900', costePreparado(s).join('/'));
const r0 = presupuesto(estadoInicial());
const r1 = presupuesto(s);
ok('va al presupuesto como su propia partida', r1.linea.preinstalaciones.activa && r1.linea.preinstalaciones.importes.join('/') === '650/400/900');
ok('dice qué lleva', r1.linea.preinstalaciones.texto.includes('Batería'));
ok('sin nada marcado, la partida está fuera', !r0.linea.preinstalaciones.activa && r0.linea.preinstalaciones.importes.every(v => v === 0));
ok('una calidad sin preinstalación no se deja preparada', (alternarPreparar(s, 'lujo', true, T), !preparadas(s).some(p => p.id === 'lujo') && !apunteDe(s, 'lujo').preparar));

// ── notas ──
ponerNota(s, 'minimalistas', 'Solo en salón y cocina', T);
ok('la nota se guarda con su fecha', apunteDe(s, 'minimalistas').nota === 'Solo en salón y cocina' && apunteDe(s, 'minimalistas').actualizado === T);
anadirDictado(s, 'minimalistas', 'en dormitorios oscilobatientes', T);
ok('lo dictado es otra frase, con su mayúscula y su punto', apunteDe(s, 'minimalistas').nota === 'Solo en salón y cocina. En dormitorios oscilobatientes.', apunteDe(s, 'minimalistas').nota);
anadirDictado(s, 'aleros', '  ', T);
ok('dictar nada no crea nada', !apunteDe(s, 'aleros').nota);
ok('las notas salen en el orden de las calidades', notasDe(s).map(n => n.id).join() === 'minimalistas');
ponerNota(s, 'minimalistas', '   ', T);
ok('vaciar la nota la quita', !apunteDe(s, 'minimalistas').nota && !s.apuntes.minimalistas);
alternarPreparar(s, 'bateria', false, T);
ok('sin nota ni preparar no queda nada guardado', s.apuntes === undefined, JSON.stringify(s.apuntes));
const m = mezclar({ apuntes: { bateria: { nota: 'hola', preparar: true }, roto: 'texto', lista: [1] } });
ok('al abrir se conservan las notas y se tira lo que no lo es', m.apuntes.bateria.nota === 'hola' && !('roto' in m.apuntes) && !('lista' in m.apuntes));
ok('un «apuntes» que no es un objeto no se cuela', mezclar({ apuntes: 'x' }).apuntes === undefined);

// ── mantenimiento ──
const base = estadoInicial();
const plan = planMantenimiento(base);
const de = id => plan.elementos.find(e => e.id === id);
ok('lo que tiene toda casa está siempre', ['vidrios', 'cubierta', 'fachada', 'jardin', 'agua'].every(id => de(id)));
ok('lo que no has marcado, no', !de('chimenea') && !de('descalcificador'));
ok('horas tuyas y euros al año', plan.horas > 20 && plan.euros > 1000 && plan.reposicion > 500, `${plan.horas.toFixed(1)} h · ${Math.round(plan.euros)} €`);
ok('automatizando bajan las horas', plan.horasAuto < plan.horas && plan.inversionAuto[0] <= plan.inversionAuto[1]);
ok('ninguna automatización quita más de lo que hay', plan.elementos.every(e => e.horasAuto >= 0 && e.eurosAuto >= 0));
ok('las cuentas de una tarea: minutos × veces', Math.abs(de('vidrios').tareas[0].horas - 6 * Math.round(80 * 1.2) / 60) < 1e-9);
ok('el vidrio autolimpiable se paga con lo que no cobra el limpiacristales', de('vidrios').auto.find(a => a.id === 'autolimpiable').pagaEn > 0);
ok('y el robot dice lo que cuesta cada hora que te ahorra', de('vidrios').auto.find(a => a.id === 'robot').porHora > 0);
ok('lo que conviene decidir en obra', plan.decidir.length >= 5 && plan.decidir.some(d => /autolimpiable/.test(d.texto)));
const mm = mantenimientoDe(base, 'montacoches');
ok('el montacoches trae su contrato de mantenimiento', mm.euros === 1500 && mm.reposicion > 0, JSON.stringify(mm));
ok('el triple vidrio no añade mantenimiento', Object.values(mantenimientoDe(base, 'triple')).every(v => !v));
const mi = mantenimientoDe(base, 'minimalistas');
ok('las minimalistas: los carriles del suelo', Math.abs(mi.horas - 3) < 1e-9 && mi.euros === 75, JSON.stringify(mi));
ok('las calidades con mantenimiento son calidades que existen', ELEMENTOS.every(e => typeof e.si === 'function'));
ok('frecuencias dichas como se dicen', [12, 6, 2, 1, 0.5, 0.2, 52, 300].map(frecuencia).join('|')
  === 'cada mes|cada 2 meses|cada 6 meses|una vez al año|cada 2 años|cada 5 años|cada semana|casi a diario',
  [12, 6, 2, 1, 0.5, 0.2, 52, 300].map(frecuencia).join('|'));
const cal = calendarioMantenimiento(plan);
ok('lo de temporada va en su mes', cal.meses[10].some(t => /canalones/.test(t.que)) && cal.meses[9].some(t => /técnico/.test(t.que)));
ok('lo de cada mes, aparte', cal.cadaMes.some(t => /carriles/.test(t.que)));
ok('lo de cada pocos años, con cada cuánto', cal.cadaPocosAnos.some(t => /fachada|revoco/.test(t.que) && /años/.test(t.cada)));
const tareas = plan.elementos.reduce((n, e) => n + e.tareas.filter(t => t.veces >= 1 && t.veces < 12 && !t.meses).length, 0);
ok('lo que no tiene temporada se reparte por el año', tareas === 0 || cal.meses.some(l => l.length));

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
