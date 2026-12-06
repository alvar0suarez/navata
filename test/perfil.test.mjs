// Pruebas de la sincronización con el repositorio privado y del detector del APK.
// localStorage y la API de GitHub van en memoria.
const almacen = new Map();
globalThis.localStorage = {
  getItem: k => (almacen.has(k) ? almacen.get(k) : null),
  setItem: (k, v) => almacen.set(k, String(v)),
  removeItem: k => almacen.delete(k),
};

const { fundir, canon, aBase64, deBase64, sincronizarFichero, guardarConfig, config } = await import('../assets/js/perfil.js');
const { leerVersionCode, debeDescargarSola, buscarApk, consultarApk, textoComprobacion } = await import('../assets/js/actualizacion.js');

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};

// ── fundir a tres bandas ──
const base = { calidades: { a: 'si', b: 'no' }, pasos: { p1: { estado: 'pendiente' } }, plano: { x: 1 } };
let r = fundir(base, { ...base, calidades: { a: 'no', b: 'no' } }, { ...base, pasos: { p1: { estado: 'hecho' } } });
ok('cambios en sitios distintos se juntan', r.valor.calidades.a === 'no' && r.valor.pasos.p1.estado === 'hecho' && !r.conflictos.length);
r = fundir(base, { ...base, calidades: { a: 'no', b: 'no' } }, { ...base, calidades: { a: 'si', b: 'si' } });
ok('dos calidades distintas, una en cada móvil, se juntan', r.valor.calidades.a === 'no' && r.valor.calidades.b === 'si' && !r.conflictos.length);
r = fundir(base, { ...base, plano: { x: 2 } }, { ...base, plano: { x: 3 } });
ok('lo mismo en los dos lados: gana este teléfono y se apunta', r.valor.plano.x === 2 && r.conflictos.length === 1 && r.conflictos[0].ruta === 'plano.x');
r = fundir(undefined, undefined, base);
ok('sin nada aquí, se trae lo de GitHub', canon(r.valor) === canon(base));
r = fundir(undefined, base, undefined);
ok('sin nada en GitHub, se sube lo de aquí', canon(r.valor) === canon(base));
ok('el orden de las claves no cuenta', canon({ a: 1, b: { c: 2, d: 3 } }) === canon({ b: { d: 3, c: 2 }, a: 1 }));

// Una versión vieja de la app tira al cargar lo que no conoce (la parcela, las
// ofertas). Sin cuidado, su siguiente sincronización lo borraba de GitHub: pasó
// el 6-12-2026 con la parcela, a los diez segundos de subirla.
const conParcela = { ...base, parcela: { catastro: { vertices: [1, 2, 3] } } };
r = fundir(conParcela, base, conParcela);
ok('lo que esta versión no conoce no se borra de GitHub', r.valor.parcela?.catastro?.vertices?.length === 3 && !r.conflictos.length);
r = fundir(conParcela, { ...base, calidades: { a: 'no', b: 'si' } }, conParcela);
ok('y lo que sí tocaste sigue ganando', r.valor.calidades.a === 'no' && r.valor.parcela !== undefined);
const conCant = { ...base, cantidades: { cocina: 3 } };
r = fundir(conCant, { ...base, cantidades: {} }, conCant);
ok('más abajo, borrar sí es borrar (volver un precio al de partida)', r.valor.cantidades && !('cocina' in r.valor.cantidades), JSON.stringify(r.valor.cantidades));

// ── texto con acentos, ida y vuelta ──
const texto = '{"nombre":"Baño de planta baja accesible","€":"ñandú"}';
ok('base64 con acentos va y vuelve', deBase64(aBase64(texto)) === texto);

// ── GitHub en memoria ──
function githubFalso() {
  const ficheros = new Map();
  let n = 0;
  const peticiones = [];
  const buscar = async (url, op = {}) => {
    const m = /repos\/([^/]+\/[^/]+)(?:\/contents\/(.+))?$/.exec(url);
    peticiones.push(`${op.method || 'GET'} ${m?.[2] || '(repo)'}`);
    const resp = (status, cuerpo) => ({ ok: status < 300, status, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) });
    if (!m[2]) return resp(200, { full_name: m[1] });
    const ruta = decodeURIComponent(m[2]);
    if ((op.method || 'GET') === 'GET') {
      const f = ficheros.get(ruta);
      return f ? resp(200, { sha: f.sha, size: 10, content: aBase64(f.texto) }) : resp(404, {});
    }
    const cuerpo = JSON.parse(op.body);
    const actual = ficheros.get(ruta);
    if ((actual?.sha || undefined) !== cuerpo.sha) return resp(409, {});
    const sha = 'sha' + (++n);
    ficheros.set(ruta, { sha, texto: deBase64(cuerpo.content) });
    return resp(201, { content: { sha } });
  };
  return { ficheros, buscar, peticiones };
}

const cfg = { repo: 'alvar0suarez/navata-perfil', token: 't' };
const gh = githubFalso();
let movil = { calidades: { a: 'si' }, pasos: { p1: 'pendiente' } };
const local = { leer: () => movil, escribir: v => { movil = v; } };

let res = await sincronizarFichero(cfg, 'casa', local, { buscar: gh.buscar });
ok('la primera vez sube lo de aquí', res.subido && JSON.parse(gh.ficheros.get('perfil/casa.json').texto).calidades.a === 'si');

// otro móvil cambia un paso en GitHub; aquí se cambia una calidad
const remoto = JSON.parse(gh.ficheros.get('perfil/casa.json').texto);
remoto.pasos.p1 = 'hecho';
gh.ficheros.set('perfil/casa.json', { sha: 'otro', texto: JSON.stringify(remoto) });
movil = { ...movil, calidades: { a: 'no' } };
res = await sincronizarFichero(cfg, 'casa', local, { buscar: gh.buscar });
const enGitHub = JSON.parse(gh.ficheros.get('perfil/casa.json').texto);
ok('se trae lo del otro móvil', res.traido && movil.pasos.p1 === 'hecho', JSON.stringify(movil));
ok('y se sube lo de aquí, sin pisar lo de allí', enGitHub.calidades.a === 'no' && enGitHub.pasos.p1 === 'hecho');

// los dos cambian lo mismo: gana este teléfono y lo de GitHub queda en conflictos/
const r2 = JSON.parse(gh.ficheros.get('perfil/casa.json').texto);
r2.calidades.a = 'opcional';
gh.ficheros.set('perfil/casa.json', { sha: 'otro2', texto: JSON.stringify(r2) });
movil = { ...movil, calidades: { a: 'si' } };
res = await sincronizarFichero(cfg, 'casa', local, { buscar: gh.buscar });
const copias = [...gh.ficheros.keys()].filter(k => k.startsWith('perfil/conflictos/'));
ok('en un choque gana este teléfono', JSON.parse(gh.ficheros.get('perfil/casa.json').texto).calidades.a === 'si' && res.conflictos === 1);
ok('y lo de GitHub se guarda aparte', copias.length === 1 && JSON.parse(gh.ficheros.get(copias[0]).texto).calidades.a === 'opcional');

// sin cambios en ningún lado no se escribe nada
const antes = gh.peticiones.length;
res = await sincronizarFichero(cfg, 'casa', local, { buscar: gh.buscar });
ok('sin cambios no se sube nada', !res.subido && !gh.peticiones.slice(antes).some(p => p.startsWith('PUT')));

// soloSubir no pisa lo que GitHub tiene nuevo
const r3 = JSON.parse(gh.ficheros.get('perfil/casa.json').texto);
r3.pasos.p1 = 'pendiente';
gh.ficheros.set('perfil/casa.json', { sha: 'otro3', texto: JSON.stringify(r3) });
movil = { ...movil, calidades: { a: 'no' } };
res = await sincronizarFichero(cfg, 'casa', local, { buscar: gh.buscar, soloSubir: true });
ok('con soloSubir, si GitHub cambió no se toca nada', !res.subido && JSON.parse(gh.ficheros.get('perfil/casa.json').texto).calidades.a === 'si');

// lo que tocas mientras llega la respuesta de GitHub no se pierde al fundir
const r4 = JSON.parse(gh.ficheros.get('perfil/casa.json').texto);
r4.pasos.p1 = 'marcha'; // el otro móvil cambió algo: lo de allí se trae y se escribe aquí
gh.ficheros.set('perfil/casa.json', { sha: 'otro4', texto: JSON.stringify(r4) });
const tocaMientras = async (url, op) => {
  const resp = await gh.buscar(url, op);
  if (!op?.method && /contents\/perfil%2Fcasa|contents\/perfil\/casa/.test(url)) movil = { ...movil, calidades: { a: 'opcional' } };
  return resp;
};
res = await sincronizarFichero(cfg, 'casa', local, { buscar: tocaMientras });
const r5 = JSON.parse(gh.ficheros.get('perfil/casa.json').texto);
ok('lo que tocas mientras se sincroniza se queda', movil.calidades.a === 'opcional' && movil.pasos.p1 === 'marcha', JSON.stringify(movil));
ok('y sube con lo de GitHub', r5.calidades.a === 'opcional' && r5.pasos.p1 === 'marcha', JSON.stringify(r5));

// un token que no ve el repo se explica
const ciego = async (url) => ({ ok: false, status: 404, json: async () => ({}) });
try { await sincronizarFichero(cfg, 'topografia', local, { buscar: ciego }); ok('un 404 del repo da error', false); }
catch (e) { ok('un 404 del repo se explica', /no ve/.test(e.message), e.message); }

guardarConfig({ repo: 'a/b', token: 'x' });
ok('la configuración se guarda', config().token === 'x' && config().repo === 'a/b');

// ── detector del APK ──
ok('lee el versionCode de la Release', leerVersionCode('versionCode=37\n\nInstala encima') === 37);
ok('sin versionCode, nada', leerVersionCode('hola') === null);
ok('se descarga sola una versión nueva', debeDescargarSola(40, 1000, null));
ok('no insiste con la misma antes de 6 h', !debeDescargarSola(40, 1000 + 3600e3, { version: 40, cuando: 1000 }));
ok('sí con otra versión', debeDescargarSola(41, 1000 + 60e3, { version: 40, cuando: 1000 }));
const release = async () => ({ ok: true, json: async () => ({ name: 'Navata build 9', body: 'versionCode=9', assets: [{ name: 'navata.apk', url: 'u' }] }) });
let a = await buscarApk({ repo: 'a/b', token: 't', instalado: 5, buscar: release });
ok('encuentra la versión nueva', a?.disponible === 9 && a.assetApiUrl === 'u');
a = await buscarApk({ repo: 'a/b', token: 't', instalado: 9, buscar: release });
ok('la misma versión no es nueva', a === null);
a = await buscarApk({ repo: 'a/b', token: '', instalado: 5, buscar: release });
ok('sin token no se mira', a === null);

// «Buscar actualización» en el APK: tiene que distinguir «al día» de «no se pudo mirar»
let c = await consultarApk({ repo: 'a/b', token: 't', instalado: 5, buscar: release });
ok('consulta: hay una nueva', c.estado === 'nueva' && c.disponible === 9 && c.a.assetApiUrl === 'u');
c = await consultarApk({ repo: 'a/b', token: 't', instalado: 9, buscar: release });
ok('consulta: al día', c.estado === 'al-dia' && c.instalado === 9);
c = await consultarApk({ repo: 'a/b', token: '', instalado: 5, buscar: release });
ok('consulta: sin token', c.estado === 'sin-token');
c = await consultarApk({ repo: 'a/b', token: 't', instalado: 5, buscar: async () => ({ ok: false, status: 404 }) });
ok('consulta: un 404 es «no se pudo», no «al día»', c.estado === 'error');
c = await consultarApk({ repo: 'a/b', token: 't', instalado: 5, buscar: async () => { throw new TypeError('Failed to fetch'); } });
ok('consulta: sin red es «no se pudo»', c.estado === 'error');
c = await consultarApk({ repo: 'a/b', token: 't', instalado: 5, buscar: async () => ({ ok: true, json: async () => ({ body: 'hola', assets: [] }) }) });
ok('consulta: una Release sin versionCode es «no se pudo»', c.estado === 'error');
ok('texto: al día dice el build', /última versión \(build 9\)/.test(textoComprobacion({ estado: 'al-dia', instalado: 9 })));
ok('texto: nueva y descargando', /build 12\): se está descargando/.test(textoComprobacion({ estado: 'nueva', disponible: 12, descargando: true })));
ok('texto: nueva sin descargar manda al aviso', /Actualizar/.test(textoComprobacion({ estado: 'nueva', disponible: 12 })));
ok('texto: sin token dice dónde conectarlo', /Tus datos en GitHub/.test(textoComprobacion({ estado: 'sin-token' })));
ok('texto: nunca habla del service worker', !/service worker/i.test(['nueva', 'al-dia', 'sin-token', 'error'].map(e => textoComprobacion({ estado: e, instalado: 1, disponible: 2 })).join(' ')));

console.log(fails ? `\n${fails} fallos` : '\ntodo bien');
process.exit(fails ? 1 : 0);
