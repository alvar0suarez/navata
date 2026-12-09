// Pruebas de la revisión al dar a «Listo»: rendijas, solapes, la escalera y el hueco con
// la planta de abajo, lo de arriba dentro de la de abajo, y lo que solo se avisa.
import { revisar, resumen } from '../assets/js/casa/ajuste.js';
import { interseccion, piezasDe } from '../assets/js/casa/piezas.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const E = (id, nombre, tipo, x, y, w, h, de) => ({ id, nombre, tipo, x, y, w, h, ...(de ? { de } : {}) });
const planta = (rev, id) => rev.plano.plantas.find(p => p.id === id).estancias;
const de = (rev, pl, id) => planta(rev, pl).find(e => e.id === id);
const pisan = es => es.some((a, i) => es.some((b, j) => j > i && (a.de || a.id) !== (b.de || b.id) && interseccion(a, b)?.w * interseccion(a, b)?.h > 0.01));

// ── una casa sencilla de dos plantas, bien hecha: no hay nada que tocar ──
const bien = () => ({ plantas: [
  { id: 'baja', nombre: 'Planta baja', estancias: [
    E('s', 'Salón (doble altura)', 'estar', 0, 0, 6, 4), E('e', 'Escalera', 'circulacion', 6, 0, 2, 4),
    E('p', 'Pasillo', 'circulacion', 0, 4, 8, 1.3), E('d', 'Dormitorio', 'dormir', 0, 5.3, 4, 3), E('b', 'Baño', 'bano', 4, 5.3, 4, 3)] },
  { id: 'alta', nombre: 'Planta alta', estancias: [
    E('h', 'Hueco del salón', 'hueco', 0, 0, 6, 4), E('ea', 'Escalera', 'circulacion', 6, 0, 2, 4),
    E('pa', 'Pasillo', 'circulacion', 0, 4, 8, 1.3), E('d2', 'Dormitorio 2', 'dormir', 0, 5.3, 4, 3), E('ba', 'Baño', 'bano', 4, 5.3, 4, 3)] },
] });
const r0 = revisar(bien());
ok('una casa bien hecha no tiene nada que revisar', r0.cambios.length === 0, JSON.stringify(r0.cambios));
ok('y la revisión lo dice', resumen(r0) === 'Todo encaja: nada que ajustar');
ok('no toca el plano que se le da', revisar(bien()).plano !== bien());

// ── la escalera de arriba, encima de la de abajo ──
const c1 = bien();
Object.assign(c1.plantas[1].estancias[1], { x: 6.2, y: 0.1 });
const r1 = revisar(c1);
ok('la escalera de arriba se pone encima de la de abajo', de(r1, 'alta', 'ea').x === 6 && de(r1, 'alta', 'ea').y === 0
  && r1.cambios.some(c => c.tipo === 'escalera' && c.planta === 'alta' && c.aplicado), JSON.stringify(r1.cambios.map(c => c.texto)));
const c1b = bien();
c1b.plantas[1].estancias.splice(1, 1);
const r1b = revisar(c1b);
ok('si arriba falta la escalera, la pone', planta(r1b, 'alta').some(e => /Escalera/.test(e.nombre) && e.x === 6 && e.w === 2));
const c1c = bien();
Object.assign(c1c.plantas[1].estancias[1], { x: 6.3 });
const r1c = revisar(c1c, { foco: 'ea' });
ok('si la que mueves es la de arriba, la de abajo la sigue', de(r1c, 'baja', 'e').x === 6.3 && de(r1c, 'alta', 'ea').x === 6.3);

// ── el hueco, encima del salón ──
const c2 = bien();
Object.assign(c2.plantas[1].estancias[0], { x: 0, y: 0, w: 4.2, h: 5.4 }); // el hueco, mal puesto y pisando el pasillo
c2.plantas[1].estancias[2].x = 0;
const r2 = revisar(c2);
const h2 = de(r2, 'alta', 'h');
ok('el hueco vuelve encima del salón', h2.x === 0 && h2.y === 0 && h2.w === 6 && h2.h === 4, JSON.stringify(h2));
ok('y lo dice', r2.cambios.some(c => c.tipo === 'hueco'));
const c2b = bien();
c2b.plantas[1].estancias.push(E('of', 'Despacho', 'estar', 0, 0, 2, 4));
Object.assign(c2b.plantas[1].estancias[0], { x: 2, w: 4 });
const r2b = revisar(c2b);
ok('si arriba hay algo sobre parte del salón (un despacho), el hueco es lo demás', de(r2b, 'alta', 'h').x === 2 && de(r2b, 'alta', 'h').w === 4
  && !r2b.cambios.some(c => c.tipo === 'hueco'), JSON.stringify(r2b.cambios));

// ── rendijas y solapes pequeños ──
const c3 = bien();
c3.plantas[0].estancias[4].x = 4.1; c3.plantas[0].estancias[4].w = 3.9; // el baño, a 10 cm del dormitorio
const r3 = revisar(c3);
ok('una rendija de 10 cm se cierra', de(r3, 'baja', 'b').x === 4 || de(r3, 'baja', 'd').w === 4.1, JSON.stringify(r3.cambios.map(c => c.texto)));
ok('y lo cuenta', r3.cambios.some(c => c.tipo === 'rendija' && /10 cm/.test(c.texto)));
const c4 = bien();
c4.plantas[0].estancias[3].w = 4.2; // el dormitorio pisa 20 cm el baño
const r4 = revisar(c4, { foco: 'd' });
ok('lo que acabas de tocar se queda como lo dejaste', de(r4, 'baja', 'd').w === 4.2);
ok('y el otro se ajusta: ya no se pisan', de(r4, 'baja', 'b').x === 4.2 && de(r4, 'baja', 'b').w === 3.8 && !pisan(planta(r4, 'baja')),
  JSON.stringify(de(r4, 'baja', 'b')));
const c5 = bien();
c5.plantas[0].estancias[3].h = 2.8; // el dormitorio se queda a 20 cm de la fachada
const r5 = revisar(c5);
ok('lo que se queda a menos de 30 cm de la fachada llega a ella', de(r5, 'baja', 'd').h === 3, JSON.stringify(de(r5, 'baja', 'd')));

// ── lo que se pisa mucho: el baño en la esquina del dormitorio, el dormitorio queda en L ──
const c6 = bien();
c6.plantas[0].estancias[4] = E('b', 'Baño', 'bano', 2.5, 6.3, 1.5, 2); // dentro del dormitorio, en su esquina
c6.plantas[0].estancias.push(E('x', 'Despensa', 'servicio', 4, 5.3, 4, 3));
const r6 = revisar(c6, { foco: 'b' });
const dorm = piezasDe(planta(r6, 'baja'), 'd');
ok('el dormitorio se recorta alrededor del baño y queda en L', dorm.length === 2 && !pisan(planta(r6, 'baja')), JSON.stringify(dorm));
ok('y lo dice con lo que pierde', r6.cambios.some(c => c.tipo === 'recorte' && /queda en L/.test(c.texto) && /m²/.test(c.texto)));
const c7 = bien();
c7.plantas[0].estancias.push(E('g', 'Gimnasio', 'estar', 0.5, 5.4, 3.5, 2.8)); // casi encima del dormitorio
const r7 = revisar(c7);
ok('si recortar se comería más de la mitad, solo lo avisa', r7.cambios.some(c => c.tipo === 'solape' && !c.aplicado && /muévelas tú/.test(c.texto)),
  JSON.stringify(r7.cambios.map(c => c.texto)));

// ── lo de arriba, dentro de la planta de abajo ──
const c8 = bien();
c8.plantas[1].estancias[3].x = -0.2; // el dormitorio 2 sale 20 cm por detrás
const r8 = revisar(c8);
ok('lo que sale de la planta de abajo se ajusta a la fachada', de(r8, 'alta', 'd2').x === 0 && r8.cambios.some(c => c.tipo === 'fuera' && c.aplicado));
const c9 = bien();
c9.plantas[1].estancias.push(E('t', 'Terraza', 'estar', 8.5, 0, 3, 3));
const r9 = revisar(c9);
ok('lo que está del todo fuera se avisa, no se borra', de(r9, 'alta', 't') && r9.cambios.some(c => c.tipo === 'fuera' && !c.aplicado));

// ── sin puerta: se avisa ──
const c10 = bien();
c10.plantas[0].estancias = [E('s', 'Salón', 'estar', 0, 0, 6, 4), E('r', 'Recibidor', 'circulacion', 6, 0, 2, 4), E('d', 'Dormitorio', 'dormir', 0, 4, 3, 3), E('b', 'Baño', 'bano', 3, 4, 3, 3)];
const r10 = revisar(c10);
ok('un cuarto sin puerta a un pasillo se avisa', r10.cambios.some(c => c.tipo === 'acceso' && !c.aplicado), JSON.stringify(r10.cambios.map(c => c.texto)));
ok('cada cambio va numerado', r10.cambios.every((c, i) => c.n === i + 1));
ok('la revisión de una estancia solo trae lo suyo', revisar(c4, { foco: 'd', ids: ['p'] }).cambios.length === 0);

// ── lo que queda sin usar ──
const c11 = bien();
c11.plantas[0].estancias[3] = E('d', 'Dormitorio', 'dormir', 1, 5.3, 3, 3); // deja 1 × 3 m vacíos detrás
const r11 = revisar(c11);
ok('un trozo grande sin usar se avisa, con lo que tiene al lado', r11.cambios.some(c => c.tipo === 'libre' && !c.aplicado && /3,0 m²/.test(c.texto) && /Dormitorio/.test(c.texto)),
  JSON.stringify(r11.cambios.map(c => c.texto)));

ok('y dice dónde: la zona es el trozo vacío', r11.cambios.some(c => c.tipo === 'libre' && c.zona && c.zona.x === 0 && c.zona.w === 1 && c.zona.h === 3),
  JSON.stringify(r11.cambios.map(c => c.zona)));

// ── la escalera no se recorta nunca, ni frente a lo que acabas de tocar ──
const c12 = bien();
c12.plantas[0].estancias[1] = E('e', 'Escalera', 'circulacion', 6, 0, 2, 5.3); // la escalera llega al fondo
c12.plantas[1].estancias[1] = E('ea', 'Escalera', 'circulacion', 6, 0, 2, 5.3);
c12.plantas[0].estancias[2] = E('p', 'Pasillo', 'circulacion', 0, 4, 6, 1.3);
c12.plantas[1].estancias[2] = E('pa', 'Pasillo', 'circulacion', 0, 4, 6, 1.3);
c12.plantas[0].estancias[0].w = 6.7; // estiras el salón 70 cm sobre la escalera
const r12 = revisar(c12, { foco: 's' });
ok('estirar algo sobre la escalera: se recorta lo tuyo, no la escalera', de(r12, 'baja', 'e').w === 2 && de(r12, 'baja', 'e').x === 6
  && piezasDe(planta(r12, 'baja'), 'e').length === 1 && de(r12, 'baja', 's').w === 6 && !pisan(planta(r12, 'baja')),
  JSON.stringify(planta(r12, 'baja').filter(e => e.id === 's' || e.id === 'e' || e.de)));
ok('y lo dice: la escalera va igual en todas las plantas', r12.cambios.some(c => c.tipo === 'recorte' && /no se mueve/.test(c.texto) && c.zona),
  JSON.stringify(r12.cambios.map(c => c.texto)));
ok('la escalera de arriba sigue encima', de(r12, 'alta', 'ea').x === 6 && de(r12, 'alta', 'ea').w === 2 && de(r12, 'alta', 'ea').h === 5.3);
const c13 = bien();
c13.plantas[0].estancias[0].w = 6.2; // 20 cm: un solape pequeño, que se cierra solo
const r13 = revisar(c13, { foco: 's' });
ok('un solape pequeño con la escalera lo cierra la tuya, no la escalera', de(r13, 'baja', 'e').x === 6 && de(r13, 'baja', 'e').w === 2 && de(r13, 'baja', 's').w === 6,
  JSON.stringify([de(r13, 'baja', 's'), de(r13, 'baja', 'e')]));

// ── el resumen: los retoques de centímetros, juntos ──
ok('el resumen separa cambios, retoques y avisos', resumen({ cambios: [
  { tipo: 'recorte', aplicado: true }, { tipo: 'rendija', aplicado: true }, { tipo: 'rendija', aplicado: true },
  { tipo: 'solape', aplicado: true }, { tipo: 'acceso', aplicado: false }] }) === '1 cambio, 3 retoques de centímetros y 1 cosa que mirar');
ok('y con solo retoques, solo eso', resumen({ cambios: [{ tipo: 'rendija', aplicado: true }] }) === '1 retoque de centímetros');

if (fails) { console.log(`\n${fails} fallos`); process.exit(1); }
console.log('\ntodo bien');
