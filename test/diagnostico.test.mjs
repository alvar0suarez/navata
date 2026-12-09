// Pruebas del diagnóstico: sin secretos, con los errores apuntados y el nombre del fichero.
import { sinSecretos, apuntar, errores, borrarErrores, informe, marca } from '../assets/js/diagnostico.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};
const almacen = new Map([['navata.perfil', '{"token":"ghp_abcdefghijklmnopqrstuvwxyz0123"}'], ['navata.casa.v1', '{"plano":{}}'], ['navata.ia.clave', 'sk-ant-api03-secretisimo-123456']]);
globalThis.localStorage = { get length() { return almacen.size; }, key: i => [...almacen.keys()][i], getItem: k => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, String(v)), removeItem: k => almacen.delete(k) };

ok('quita tokens de GitHub y claves de Anthropic', sinSecretos('token ghp_abcdefghijklmnopqrstuvwxyz0123 y sk-ant-api03-xxxxxxxxxxxx') === 'token «oculto» y «oculto»');
borrarErrores();
apuntar('error', 'TypeError: T.Color is not a constructor', 'at ponerSol');
apuntar('error', 'fallo con ghp_abcdefghijklmnopqrstuvwxyz0123 dentro');
ok('los errores se apuntan, con su hora y sin secretos', errores().length === 2 && errores()[0].t && !JSON.stringify(errores()).includes('ghp_'));
for (let i = 0; i < 60; i++) apuntar('warn', `aviso ${i}`);
ok('solo los últimos', errores().length === 40 && errores().at(-1).texto === 'aviso 59');
const w = { innerWidth: 412, innerHeight: 870, devicePixelRatio: 2.6, navigator: { userAgent: 'Prueba', onLine: true }, localStorage: globalThis.localStorage, screen: {} };
const inf = informe({ nota: ' el 3D se queda negro ', version: '2026.12.06-23', estado: { vista: 'plano', planta: '3d', texto: 'con sk-ant-api03-otraclave-12345678' }, w });
ok('lleva la nota, la versión, la pantalla y lo que mira', inf.nota === 'el 3D se queda negro' && inf.version === '2026.12.06-23' && inf.pantalla.ancho === 412 && inf.estado.planta === '3d');
ok('sin el token ni la clave, ni en lo guardado ni en el texto', !JSON.stringify(inf).includes('ghp_') && !JSON.stringify(inf).includes('sk-ant-')
  && inf.almacen['navata.perfil'] === '«no se manda»' && inf.almacen['navata.ia.clave'] === '«no se manda»');
ok('de lo demás guardado, solo cuánto ocupa', inf.almacen['navata.casa.v1'] === '12 caracteres');
ok('el nombre del fichero, con la fecha y la hora de aquí', marca(new Date(2026, 11, 6, 18, 35, 7)) === '2026-12-06-183507');

if (fails) { console.log(`\n${fails} fallos`); process.exit(1); }
console.log('\ntodo bien');
