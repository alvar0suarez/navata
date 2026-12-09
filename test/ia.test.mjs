// Pruebas de la pasada con IA: qué se le cuenta, cómo se pide y qué se hace con lo que vuelve
// (con un fetch falso: aquí no se llama a nadie).
import { mensajeIA, peticionIA, pedirIA, leerPropuesta, pareceClave, HERRAMIENTA, MODELOS, ErrorIA } from '../assets/js/casa/ia.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const E = (id, nombre, tipo, x, y, w, h, de) => ({ id, nombre, tipo, x, y, w, h, ...(de ? { de } : {}) });
const plano = { nombre: 'Tu boceto', plantas: [
  { id: 'sotano', nombre: 'Sótano', estancias: [E('s1', 'Garaje', 'garaje', 0, 0, 6, 5)] },
  { id: 'baja', nombre: 'Planta baja', estancias: [E('b1', 'Salón (doble altura)', 'estar', 0, 0, 8, 3.5), E('b2', 'Dormitorio', 'dormir', 0, 3.5, 4, 3), E('b3', 'Baño', 'bano', 4, 3.5, 2, 3)] },
  { id: 'alta', nombre: 'Planta alta', estancias: [E('a1', 'Hueco del salón', 'hueco', 0, 0, 8, 3.5)] },
] };
const fach = [{ delante: 'izquierda', rumbo: 'ESE' }, { delante: 'calle', rumbo: 'NNE' }, { delante: 'derecha', rumbo: 'ONO' }, { delante: 'fondo', rumbo: 'SSO' }];

// ── qué se le cuenta ──
const msg = mensajeIA(plano, { fachadas: fach, limites: '248 de 252,5 m²', deseos: ['Cocina con isla'], avisos: ['«Dormitorio» no tiene puerta a un pasillo'],
  patrones: [{ titulo: 'Pasos de 1,20 m', texto: 'todo bien', cumple: true }] });
ok('le dice qué hay a cada lado, con la calle', /x = 8,00 \(lado x mayor\) da a la calle/.test(msg) && /jardín/.test(msg), msg.slice(0, 400));
ok('y que no agrande la casa', /no la agrandes/.test(msg));
ok('y la edificabilidad, los deseos, las reglas y lo que vio la revisión', /252,5/.test(msg) && /Cocina con isla/.test(msg) && /✓ Pasos/.test(msg) && /no tiene puerta/.test(msg));
ok('y el plano entero, pieza a pieza', (msg.match(/"id":"/g) || []).length === 5);
const pet = peticionIA(plano, { fachadas: fach });
ok('pide el plano con la herramienta, obligada', pet.tool_choice.name === HERRAMIENTA.name && pet.tools[0].name === 'proponer_plano' && pet.model === MODELOS[0]);
ok('con sitio para contestar', pet.max_tokens >= 8000);
ok('una clave de Anthropic se reconoce', pareceClave('sk-ant-api03-abcdefghijklmnopqrstuvwxyz') && !pareceClave('ghp_xxx') && !pareceClave(''));

// ── cómo se pide ──
let vista = null;
const responde = (status, cuerpo) => async (url, op) => { vista = { url, op }; return { ok: status < 300, status, json: async () => cuerpo }; };
const buena = { content: [{ type: 'tool_use', name: 'proponer_plano', input: { resumen: 'Le doy entrada al dormitorio.', plantas: [
  { id: 'baja', estancias: [{ id: 'b1', nombre: 'Salón (doble altura)', tipo: 'estar', x: 0, y: 0, w: 8, h: 3.5 },
    { id: 'b2', nombre: 'Dormitorio', tipo: 'dormir', x: 0, y: 3.5, w: 4, h: 3 }, { id: 'b2b', nombre: 'Dormitorio', tipo: 'dormir', x: 4, y: 3.5, w: 1.5, h: 1, de: 'b2' },
    { id: 'b3', nombre: 'Baño', tipo: 'bano', x: 4, y: 4.5, w: 2, h: 2 }, { id: 'b3', nombre: 'Copia', tipo: 'bano', x: 6, y: 4.5, w: 1, h: 1 },
    { id: 'x', nombre: 'Rota', tipo: 'estar', x: 'a', y: 0, w: 1, h: 1 }, { id: 'z', nombre: 'Huérfana', tipo: 'cosa', x: 7, y: 5, w: 1, h: 1, de: 'nadie' }] }],
  cambios: [{ planta: 'baja', estancias: ['b2', 'b3'], texto: 'Dormitorio: entrada de 1,50 m; el baño pasa a 2 m' }, { texto: '' }] } }], stop_reason: 'tool_use' };
const r = await pedirIA('sk-ant-prueba', plano, {}, { buscar: responde(200, buena) });
ok('va a la API de mensajes de Anthropic', vista.url === 'https://api.anthropic.com/v1/messages' && vista.op.method === 'POST');
ok('con la clave, la versión y el permiso para llamar desde el navegador', vista.op.headers['x-api-key'] === 'sk-ant-prueba'
  && vista.op.headers['anthropic-version'] === '2023-06-01' && vista.op.headers['anthropic-dangerous-direct-browser-access'] === 'true');
const prop = leerPropuesta(r, plano);
const baja = prop.plano.plantas.find(p => p.id === 'baja').estancias;
ok('lo que vuelve se lee: la pieza nueva, con su principal', baja.some(e => e.id === 'b2b' && e.de === 'b2'));
ok('un id repetido no pisa al otro', baja.filter(e => e.id.startsWith('b3')).length === 2 && new Set(baja.map(e => e.id)).size === baja.length);
ok('lo que no son medidas se tira', !baja.some(e => e.nombre === 'Rota'));
ok('un tipo que no existe y una pieza sin principal se arreglan', baja.some(e => e.id === 'z' && e.tipo === 'estar' && !e.de));
ok('las plantas que no devuelve se quedan como estaban', JSON.stringify(prop.plano.plantas.find(p => p.id === 'alta')) === JSON.stringify(plano.plantas[2]));
ok('los cambios, explicados (y los vacíos fuera)', prop.cambios.length === 1 && prop.cambios[0].ids.join() === 'b2,b3' && prop.cambios[0].aplicado && prop.resumen.startsWith('Le doy'));

// ── lo que puede fallar, dicho para entenderlo ──
const falla = async (status, cuerpo) => { try { await pedirIA('k', plano, {}, { buscar: responde(status, cuerpo) }); return null; } catch (e) { return e; } };
ok('una clave que no vale', (await falla(401, { error: { type: 'authentication_error' } }))?.message.includes('La clave no vale'));
ok('sin saldo', (await falla(400, { error: { message: 'Your credit balance is too low' } }))?.message.includes('saldo'));
ok('saturado', (await falla(529, { error: { type: 'overloaded_error' } }))?.message.includes('saturado'));
let pedidos = [];
const modelos = async (url, op) => { const m = JSON.parse(op.body).model; pedidos.push(m); return m === MODELOS[0] ? { ok: false, status: 404, json: async () => ({ error: { message: `model: ${m}` } }) } : { ok: true, status: 200, json: async () => buena }; };
await pedirIA('k', plano, {}, { buscar: modelos });
ok('si no conoce el modelo, prueba el siguiente', pedidos.join() === MODELOS.join());
const sinRed = await (async () => { try { await pedirIA('k', plano, {}, { buscar: async () => { throw new TypeError('Failed to fetch'); } }); } catch (e) { return e; } })();
ok('sin red, lo dice', sinRed instanceof ErrorIA && /conexión/.test(sinRed.message));
let cortada = null;
try { leerPropuesta({ content: [{ type: 'text', text: '…' }], stop_reason: 'max_tokens' }, plano); } catch (e) { cortada = e; }
ok('si la respuesta se corta, lo dice', /cortó/.test(cortada?.message || ''));

if (fails) { console.log(`\n${fails} fallos`); process.exit(1); }
console.log('\ntodo bien');
