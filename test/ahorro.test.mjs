// Pruebas de lo que te ahorras haciendo tú cada paso: las cuentas con su IVA, lo
// que no se puede ahorrar, las bonificaciones, llave en mano o por gremios, las
// tareas y lo que se sabe de cada paso. Con el proyecto de partida, no con el del dueño.
import { AHORRO, TARIFAS, ahorroDe, contexto, gremiosDe, pasoAhorro, alternarTarea, expedienteDe, fechaLarga } from '../assets/js/casa/ahorro.js';
import { PASOS } from '../assets/js/casa/modelo.js';
import { QUIEN } from '../assets/js/casa/explicaciones.js';
import { presupuesto } from '../assets/js/casa/calculo.js';
import { estadoInicial } from '../assets/js/casa/estado.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};

const ids = PASOS.flatMap(f => f.pasos).map(p => p.id);
const s = estadoInicial();
const r = presupuesto(s);
const A = ahorroDe(s, r, { autosuficiencia: 0.65 });

// ── cada paso tiene sus cuentas y su forma de hacerse ──
ok('todos los pasos tienen sus cuentas', ids.every(id => AHORRO[id]), ids.filter(id => !AHORRO[id]).join());
ok('y no sobra ninguno', Object.keys(AHORRO).every(id => ids.includes(id)));
ok('cada paso tiene al menos dos tareas', ids.every(id => AHORRO[id].tareas.length >= 2));
ok('sin tareas repetidas dentro de un paso', ids.every(id => new Set(AHORRO[id].tareas.map(t => t.id)).size === AHORRO[id].tareas.length));
ok('cada paso dice por qué ahorra o por qué no', ids.every(id => A.pasos[id].texto.length > 20));
ok('nada en negativo', ids.every(id => A.pasos[id].otro >= 0 && (A.pasos[id].bonificacion?.importe ?? 0) >= 0));
ok('lo que hace una empresa no se ahorra', ids.filter(id => QUIEN[id]?.lo === 'empresa').every(id => A.pasos[id].otro === 0));
ok('tus horas, siempre', ids.every(id => A.pasos[id].horas > 0));

ok('los enlaces, todos https y con texto', ids.every(id => (AHORRO[id].enlaces || []).every(l => /^https:\/\//.test(l.url) && l.texto.length > 5)));
ok('el geotécnico enlaza al Código Técnico', A.pasos.geotecnico.enlaces[0]?.url.includes('codigotecnico.org'));

// ── las cuentas, con su IVA ──
const ced = A.pasos.cedula;
ok('la cédula: lo que cobraría otro más el IVA de los servicios', ced.base === 225 && ced.ivaPct === 0.21 && ced.otro === 272, `${ced.otro}`);
ok('y se dice que es una estimación', ced.estimado);
ok('la hipoteca, sin IVA: la intermediación financiera está exenta', A.pasos.hipoteca.ivaPct === 0 && A.pasos.hipoteca.otro === 4000);
const c = contexto(s, r);
ok('las ofertas, un 1 % de la ejecución material más IVA', A.pasos.ofertas.otro === Math.round(Math.round(c.pem * 0.01) * 1.21), `${A.pasos.ofertas.otro}`);
ok('la ejecución material es el contrato sin gastos generales ni beneficio', Math.abs(c.pem * (1 + s.supuestos.ggbi) - r.resumen[s.escenario].contrato) < 0.01);
ok('el euro por hora sale de lo que ahorras entre tus horas', A.pasos.hipoteca.porHora === Math.round(4000 / A.pasos.hipoteca.horas));
ok('la topografía no se ahorra: el plano del topógrafo hace falta igual', A.pasos.topografia.otro === 0 && /topógrafo/.test(A.pasos.topografia.texto));

// ── la domótica depende del escenario y de si la quieres ──
const dom = e => ahorroDe({ ...s, escenario: e }, presupuesto({ ...s, escenario: e })).pasos.instalaciones;
ok('programar la domótica: más horas de integrador en la alta', dom(2).otro > dom(0).otro && dom(0).otro > dom(1).otro);
const sinDom = { ...s, calidades: { ...s.calidades, domotica: 'no' } };
const xSinDom = ahorroDe(sinDom, presupuesto(sinDom)).pasos.instalaciones;
ok('sin domótica no hay nada que programar', xSinDom.otro === 0 && /Sin domótica/.test(xSinDom.texto));

// ── las bonificaciones que pides tú ──
const icio = A.pasos.basico.bonificacion;
const solar = r.linea.tejaSolar.importes[s.escenario] + r.linea.inversor.importes[s.escenario];
const esperado = Math.round(solar / (1 + s.supuestos.ggbi) * s.supuestos.icio * TARIFAS.icioSolar);
ok('ICIO: el 95 % de la parte solar, sobre la ejecución material', icio.importe === esperado, `${icio.importe} / ${esperado}`);
const sinSol = { ...s, calidades: { ...s.calidades, tejaSolar: 'no' } };
const Asin = ahorroDe(sinSol, presupuesto(sinSol), { autosuficiencia: 0.65 });
ok('sin teja solar no hay bonificación del ICIO ni del IBI',
  Asin.pasos.basico.bonificacion.importe === 0 && Asin.pasos.autoconsumo.bonificacion.importe === 0);
ok('IBI: la mitad del recibo durante cinco años', A.pasos.autoconsumo.bonificacion.importe === 2500 && A.pasos.autoconsumo.bonificacion.estimado);
const poco = ahorroDe(s, r, { autosuficiencia: 0.3 }).pasos.autoconsumo.bonificacion;
ok('si el sol no llega al 40 %, no hay bonificación del IBI, y se dice por qué', poco.importe === 0 && /30 %/.test(poco.texto));
let preguntas = 0;
ahorroDe(s, r, { autosuficiencia: () => (preguntas++, 0.5) });
ok('lo que cubre el tejado se calcula solo si hace falta, y una vez', preguntas === 1);

// ── los totales ──
const suma = k => ids.reduce((t, id) => t + k(A.pasos[id]), 0);
ok('por ahorrar = lo de los pasos sin hacer', A.porHacer === suma(x => (!x.hecho && !x.delego ? x.otro : 0)));
ok('el total suma también las bonificaciones', A.total === A.ya + A.porHacer + A.bonificaciones);
ok('de partida no hay nada hecho ni ahorrado', A.ya === 0);
const conHecho = { ...s, pasos: { ...s.pasos, cedula: { ...s.pasos.cedula, estado: 'hecho' } } };
const B = ahorroDe(conHecho, r);
ok('un paso hecho pasa a «ya ahorrado»', B.ya === 272 && B.porHacer === A.porHacer - 272);
const delegado = { ...s, pasos: { ...s.pasos, hipoteca: { ...s.pasos.hipoteca, delego: true } } };
const D = ahorroDe(delegado, r);
ok('lo que delegas no suma, y se cuenta aparte', D.porHacer === A.porHacer - 4000 && D.delegado === 4000);
ok('las horas son las de lo que queda por hacer', A.horas === suma(x => (!x.hecho && !x.delego && x.otro > 0 ? x.horas : 0)));

// ── llave en mano o por gremios ──
const g = gremiosDe(c);
ok('el margen de la constructora es su 19 % con el IVA de obra', g.margen === Math.round(c.pem * 0.19 * 1.1));
ok('un gestor de obra, del 10 al 15 % con el IVA de servicios', g.gestor[0] === Math.round(c.pem * 0.10 * 1.21) && g.gestor[1] === Math.round(c.pem * 0.15 * 1.21));
ok('con gestor se ahorra menos que el margen, y nunca en negativo', g.conGestor[0] >= 0 && g.conGestor[0] <= g.conGestor[1] && g.conGestor[1] < g.margen);
ok('y no entra en el total', !Object.values(A).includes(g.conGestor[0]) && A.total === A.ya + A.porHacer + A.bonificaciones);

// ── las tareas ──
let st = { estado: 'pendiente', nota: '' };
st = alternarTarea(st, 'geotecnico', 'pedir');
ok('marcar una tarea la apunta', st.tareas.join() === 'pedir');
ok('y pone en marcha un paso pendiente', st.estado === 'marcha');
st = alternarTarea(st, 'geotecnico', 'que');
ok('las tareas se guardan en su orden, no en el de marcarlas', st.tareas.join() === 'que,pedir');
st = alternarTarea(st, 'geotecnico', 'pedir');
ok('desmarcar la quita', st.tareas.join() === 'que');
ok('desmarcar no devuelve el paso a pendiente', st.estado === 'marcha');
ok('una tarea que no existe no se apunta', alternarTarea(st, 'geotecnico', 'inventada') === st);
const hecho = alternarTarea({ estado: 'hecho', nota: '' }, 'cedula', 'pedir');
ok('en un paso hecho, marcar una tarea no lo cambia de estado', hecho.estado === 'hecho');
const conTareas = { ...s, pasos: { ...s.pasos, geotecnico: st } };
const xg = pasoAhorro('geotecnico', contexto(conTareas, r));
ok('el paso cuenta las tareas hechas', xg.hechas === 1 && xg.tareas.find(t => t.id === 'que').hecha);

// ── lo que sabemos de cada paso ──
ok('fecha de un día', fechaLarga('2025-12-16') === '16-12-2025');
ok('fecha de un mes', fechaLarga('2026-08') === 'agosto de 2026');
ok('una fecha rara no se pinta', fechaLarga('mañana') === '' && fechaLarga('2026-13-01') === '');
const sx = { expediente: {
  hipoteca: {
    conclusiones: ['Un banco presta hasta 400.000 €.', '', 7, '  '],
    siguiente: 'Pedir oferta en firme.',
    documentos: [
      { nombre: 'Oferta del banco', fecha: '2026-02-20', donde: 'Correo', enlace: 'https://mail.google.com/mail/?authuser=x#all/thread-f:1' },
      { nombre: 'Enlace raro', enlace: 'javascript:alert(1)' },
      { nombre: 'Con comillas', enlace: 'https://x.es/"onmouseover=' },
      { fecha: '2026-01-01' },
      'texto suelto',
    ],
    actualizado: '2026-12-06',
  },
  vacio: { conclusiones: [], documentos: [] },
  malo: ['no es un objeto'],
} };
const ex = expedienteDe(sx, 'hipoteca');
ok('las conclusiones, solo las que son texto', ex.conclusiones.length === 1);
ok('lo siguiente y la fecha', ex.siguiente === 'Pedir oferta en firme.' && ex.actualizado === '6-12-2026');
ok('los documentos con nombre, y nada más', ex.documentos.length === 3);
ok('un enlace https se queda', ex.documentos[0].enlace.startsWith('https://mail.google.com/'));
ok('un enlace javascript: no se pinta como enlace', ex.documentos[1].enlace === '');
ok('un enlace con comillas tampoco', ex.documentos[2].enlace === '');
ok('un paso sin nada que contar no trae expediente', expedienteDe(sx, 'vacio') === null && expedienteDe(sx, 'malo') === null && expedienteDe(sx, 'cedula') === null);
ok('sin expediente, nada', expedienteDe({}, 'hipoteca') === null && expedienteDe(null, 'hipoteca') === null);

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
