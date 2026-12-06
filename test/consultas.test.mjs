// Lo que hay que preguntar fuera: una consulta por destino con todas las dudas y lo que
// suponemos en cada una, lo enviado, lo contestado y las preguntas tuyas. Con una
// parcela inventada.
import { contexto, preguntasDe, porDestino, carta, marcarEnviada, responder, alternarIncluir, anadirPropia, quitarPropia,
  PREGUNTAS, DESTINOS, DIAS_RECORDAR, fechaLarga } from '../assets/js/casa/consultas.js';
import { estadoInicial, mezclar } from '../assets/js/casa/estado.js';
import { crearTerreno, TIERRAS } from '../assets/js/casa/terreno.js';
import { proyectoDeLibreta } from '../assets/js/libreta.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};

const rad = g => g * Math.PI / 180;
const o = [Math.sin(rad(30)), Math.cos(rad(30))], w = [o[1], -o[0]];
const P = (a, b) => [500000 + o[0] * a + w[0] * b, 4500000 + o[1] * a + w[1] * b];
const s = estadoInicial();
s.parcela = { desdeCalle: 6, catastro: { vertices: [P(15.8, 8), P(15.8, -8), P(-15.8, -8), P(-15.8, 8)], entrada: P(15.9, 0.5), convergencia: 0,
  direccion: 'Calle de Prueba 1, La Navata (Galapagar)', refcat: '0000000XX0000X', area: 505 } };
s.expediente = { cedula: { documentos: [{ nombre: 'Información urbanística', fecha: '2025-12-16' }] } };

// ── el catálogo ──
ok('ids sin repetir y destinos que existen', new Set(PREGUNTAS.map(q => q.id)).size === PREGUNTAS.length && PREGUNTAS.every(q => DESTINOS[q.para]));
const l0 = preguntasDe(s);
ok('cada pregunta dice qué se pregunta, lo que suponemos y por qué importa', l0.every(q => q.titulo && q.pregunta && q.supuesto && q.porque),
  l0.filter(q => !(q.titulo && q.pregunta && q.supuesto && q.porque)).map(q => q.id).join(', '));
ok('al principio, todas por enviar', l0.every(q => q.estado === 'pendiente' && q.incluir));
const d0 = porDestino(l0, '2026-12-07');
ok('por destino, el Ayuntamiento el primero', d0[0].id === 'ayuntamiento' && d0[0].pendientes === PREGUNTAS.filter(q => q.para === 'ayuntamiento').length);

// ── con tu levantamiento, las cuentas de verdad ──
const T = crearTerreno(proyectoDeLibreta());
const ctx = contexto(s, T);
ok('con el levantamiento: la rasante entre sus extremos y los camiones de cada subida', ctx.terreno && ctx.terreno.min < ctx.terreno.max
  && ctx.terreno.seguro.camiones >= ctx.terreno.alto.camiones, JSON.stringify(ctx.terreno));
const conT = preguntasDe(s, ctx);
ok('y lo dicen las preguntas de la rasante', /van? de −/.test(conT.find(q => q.id === 'rasante').porque) || /va de −/.test(conT.find(q => q.id === 'rasante').porque),
  conT.find(q => q.id === 'rasante').porque);
ok('y de subirla 1,5 m', /camiones?|ningún camión/.test(conT.find(q => q.id === 'subidaMas').porque) && new RegExp(String(TIERRAS.subidaMax).replace('.', ',')).test(conT.find(q => q.id === 'subidaMas').pregunta));

// ── la consulta ──
const k = carta(s, 'ayuntamiento', l0, { hoy: '2026-12-07' });
ok('una sola consulta con todas sus preguntas, numeradas', k.ids.length === d0[0].pendientes && (k.texto.match(/^\d+\. /gm) || []).length === k.ids.length);
ok('con la parcela, la ordenanza y la información que mandaron', /Calle de Prueba 1/.test(k.texto) && /0000000XX0000X/.test(k.texto)
  && /U3 \(UA4\) de las Normas/.test(k.texto) && /16 de diciembre de 2025/.test(k.texto));
ok('cada pregunta con lo que suponemos, para que baste confirmarlo', (k.texto.match(/Supongo: /g) || []).length === k.ids.length);
ok('agrupadas por tema', /\nAltura y rasante\n1\. /.test(k.texto) && /\nTrámites e impuestos\n/.test(k.texto));
ok('el asunto dice de qué parcela', /^Consulta urbanística: Calle de Prueba 1/.test(k.asunto) && /0000000XX0000X/.test(k.asunto));
ok('el correo va a Urbanismo, con el texto entero', k.mailto.startsWith('mailto:urbanismo@galapagar.es?subject=')
  && decodeURIComponent(k.mailto.split('&body=')[1]) === k.texto);
ok('sin los supuestos, si se prefiere', !/Supongo/.test(carta(s, 'ayuntamiento', l0, { conSupuestos: false }).texto));
ok('al Canal, otra consulta, sin la ordenanza', /^Consulta: Calle de Prueba 1/.test(carta(s, 'canal', l0).asunto) && !/ordenanza/.test(carta(s, 'canal', l0).texto));
ok('las fechas, en palabras', fechaLarga('2026-02-01') === '1 de febrero de 2026');

// ── quitar una de la consulta ──
alternarIncluir(s, 'subidaMas', false);
let l = preguntasDe(s);
ok('la que no va se queda fuera, y sigue por enviar', !carta(s, 'ayuntamiento', l).ids.includes('subidaMas') && l.find(q => q.id === 'subidaMas').estado === 'pendiente');
alternarIncluir(s, 'subidaMas', true);
ok('y vuelve sin dejar rastro', !s.consultas.subidaMas);
alternarIncluir(s, 'subidaMas', false);

// ── enviarla y lo que contestan ──
marcarEnviada(s, carta(s, 'ayuntamiento', preguntasDe(s)).ids, '2026-12-07');
l = preguntasDe(s);
let ay = porDestino(l, '2026-12-08').find(d => d.id === 'ayuntamiento');
ok('enviada: esperan respuesta', ay.esperando === ay.preguntas.length - 1 && ay.pendientes === 1 && ay.enviadaEl === '2026-12-07');
ok('al día siguiente, nada que enviar (la que quitaste no va)', carta(s, 'ayuntamiento', l, { hoy: '2026-12-08' }) === null);
responder(s, 'rasante', 'Desde la media del terreno natural en contacto con la edificación.', '2026-12-12');
responder(s, 'subida', 'Hasta 1 m.', '2026-12-12');
l = preguntasDe(s);
ok('lo contestado queda como contestado, con su fecha', l.find(q => q.id === 'rasante').estado === 'respondida' && l.find(q => q.id === 'rasante').respondida === '2026-12-12');
responder(s, 'subida', 'Hasta 1 m, contado desde la rasante.', '2026-12-13');
ok('y corregir la respuesta no cambia cuándo contestaron', preguntasDe(s).find(q => q.id === 'subida').respondida === '2026-12-12');
const rec = carta(s, 'ayuntamiento', preguntasDe(s), { hoy: `2026-12-${7 + DIAS_RECORDAR}` });
ok(`a los ${DIAS_RECORDAR} días, el recordatorio con lo que falta`, rec?.recordatorio && !rec.ids.includes('rasante') && !rec.ids.includes('subida')
  && rec.ids.length === ay.esperando - 2 && /Les escribí el 7 de diciembre de 2026/.test(rec.texto));
responder(s, 'rasante', '', '2026-12-20');
ok('borrar la respuesta la deja otra vez esperando', preguntasDe(s).find(q => q.id === 'rasante').estado === 'enviada' && !s.consultas.rasante.respondida);

// ── tus preguntas ──
ok('sin texto no se añade', anadirPropia(s, { para: 'ayuntamiento', pregunta: '  ' }, 'p-1') === null && !s.consultas['p-1']);
anadirPropia(s, { para: 'ayuntamiento', pregunta: '¿Se puede poner una pérgola en el jardín?', supuesto: 'Sí, si es desmontable.' }, 'p-2');
l = preguntasDe(s);
const mia = l.find(q => q.id === 'p-2');
ok('la tuya entra en la próxima consulta', mia?.propia && mia.estado === 'pendiente' && mia.titulo === 'Se puede poner una pérgola en el jardín'
  && carta(s, 'ayuntamiento', l, { hoy: '2026-12-08' }).ids.join() === 'p-2');
ok('a otro destino que no existe, no', anadirPropia(s, { para: 'nadie', pregunta: '¿Algo?' }, 'p-3') === null);
quitarPropia(s, 'p-2');
quitarPropia(s, 'rasante');
ok('quitarla la quita; las del catálogo no se quitan', !s.consultas['p-2'] && !!s.consultas.rasante);

// ── se guardan con el proyecto ──
const vuelta = mezclar(JSON.parse(JSON.stringify({ ...s, consultas: { ...s.consultas, roto: 'x' } })));
ok('se guardan, y lo roto se tira', vuelta.consultas.rasante?.enviada === '2026-12-07' && !('roto' in vuelta.consultas));

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
