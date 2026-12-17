// perfil.js — tus datos en tu repositorio PRIVADO de GitHub (navata-perfil).
//
// La app sigue funcionando sin red y guardando en el teléfono; esto sube y trae
// una copia para tenerla en cualquier móvil y para que Claude pueda leerla y
// trabajar sobre ella. Este repositorio (navata) es público: tus datos nunca van
// aquí, van al tuyo privado, con un token que pegas tú y que no sale del teléfono.
//
// Se funde ANTES de subir, a tres bandas: lo último que se sincronizó (la base),
// lo de este teléfono y lo de GitHub. Lo que solo cambió en un lado gana; si
// cambió en los dos, gana este teléfono y lo de GitHub se guarda aparte en
// perfil/conflictos/. Nada se pierde.

export const REPO_POR_DEFECTO = 'alvar0suarez/navata-perfil';
export const FICHEROS = { casa: 'perfil/casa.json', topografia: 'perfil/topografia.json' };
const CFG = 'navata.perfil';
const BASES = 'navata.perfil.base';

// ── configuración ──
export function config() {
  let c = {};
  try { c = JSON.parse(localStorage.getItem(CFG) || '{}') || {}; } catch { /* vacía */ }
  return { repo: REPO_POR_DEFECTO, token: '', ultima: null, error: null, ...c };
}
export function guardarConfig(c) {
  try { localStorage.setItem(CFG, JSON.stringify(c)); } catch { /* sin espacio */ }
}
export const conectado = (c = config()) => !!(c.token && c.repo);

function bases() {
  try { return JSON.parse(localStorage.getItem(BASES) || '{}') || {}; } catch { return {}; }
}
function guardarBases(b) {
  try { localStorage.setItem(BASES, JSON.stringify(b)); } catch { /* sin espacio */ }
}
export function olvidarBases() { try { localStorage.removeItem(BASES); } catch { /* nada */ } }

// ── texto ↔ base64, pasando por UTF-8 (btoa con acentos revienta) ──
export function aBase64(texto) {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function deBase64(b64) {
  const bin = atob(String(b64).replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// ── fundir ──
const esObjeto = v => v !== null && typeof v === 'object' && !Array.isArray(v);
/** JSON con las claves ordenadas: dos objetos iguales en otro orden son iguales. */
export const canon = v => JSON.stringify(v, (k, x) => esObjeto(x)
  ? Object.fromEntries(Object.keys(x).sort().map(c => [c, x[c]])) : x);
const igual = (a, b) => canon(a) === canon(b);

/**
 * Fusión a tres bandas. Devuelve { valor, conflictos }: en un conflicto gana lo
 * local y se apunta qué decía lo remoto. Baja dos niveles en los objetos, así que
 * dos teléfonos que tocan calidades distintas, o pasos distintos, no chocan.
 */
export function fundir(base, local, remoto, nivel = 0, ruta = '') {
  // Arriba del todo, una clave que falta aquí y está allí no es algo que se borró:
  // es algo que esta versión de la app no conoce (una más vieja lo tira al cargar).
  // Se queda lo de allí; si no, la primera sincronización lo borraría de GitHub.
  if (nivel === 0 && esObjeto(local) && esObjeto(remoto)) {
    const faltan = Object.keys(remoto).filter(k => !(k in local));
    if (faltan.length) local = { ...local, ...Object.fromEntries(faltan.map(k => [k, remoto[k]])) };
  }
  if (igual(local, remoto)) return { valor: local, conflictos: [] };
  if (local === undefined) return { valor: remoto, conflictos: [] };
  if (remoto === undefined) return { valor: local, conflictos: [] };
  if (base !== undefined) {
    if (igual(local, base)) return { valor: remoto, conflictos: [] };
    if (igual(remoto, base)) return { valor: local, conflictos: [] };
  }
  if (esObjeto(local) && esObjeto(remoto) && nivel < 2) {
    const valor = {};
    const conflictos = [];
    const claves = [...new Set([...Object.keys(local), ...Object.keys(remoto)])];
    for (const k of claves) {
      const r = fundir(esObjeto(base) ? base[k] : undefined, local[k], remoto[k], nivel + 1, ruta ? `${ruta}.${k}` : k);
      if (r.valor !== undefined) valor[k] = r.valor;
      conflictos.push(...r.conflictos);
    }
    return { valor, conflictos };
  }
  return { valor: local, conflictos: [{ ruta: ruta || '(todo)', remoto }] };
}

// ── GitHub ──
export class ErrorGitHub extends Error {
  constructor(mensaje, estado) { super(mensaje); this.estado = estado; }
}

function cliente(cfg, buscar = fetch) {
  const pedir = (ruta, opciones = {}) => buscar(`https://api.github.com/repos/${cfg.repo}${ruta}`, {
    ...opciones,
    headers: {
      authorization: `Bearer ${cfg.token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      ...(opciones.headers || {}),
    },
  });

  async function explicar(r) {
    if (r.status === 401) return new ErrorGitHub('GitHub no acepta el token: puede haber caducado.', 401);
    if (r.status === 403) return new ErrorGitHub('El token no tiene permiso para escribir en el repositorio.', 403);
    if (r.status === 404) {
      // Un 404 no distingue «no está el fichero» de «el token no ve el repo».
      const repo = await pedir('');
      if (!repo.ok) return new ErrorGitHub(`El token no ve ${cfg.repo}: ¿existe y tiene acceso a él?`, 404);
    }
    return new ErrorGitHub(`GitHub contesta ${r.status}`, r.status);
  }

  return {
    async leer(ruta) {
      const r = await pedir(`/contents/${ruta}`);
      if (r.status === 404) {
        const repo = await pedir('');
        if (!repo.ok) throw await explicar(repo);
        return { existe: false, sha: null, texto: null };
      }
      if (!r.ok) throw await explicar(r);
      const j = await r.json();
      // Más de 1 MB: la API no trae el contenido y hay que pedirlo en crudo.
      if (j.content === '' && j.size > 0) {
        const crudo = await pedir(`/contents/${ruta}`, { headers: { accept: 'application/vnd.github.raw' } });
        if (!crudo.ok) throw await explicar(crudo);
        return { existe: true, sha: j.sha, texto: await crudo.text() };
      }
      return { existe: true, sha: j.sha, texto: deBase64(j.content) };
    },
    async escribir(ruta, texto, sha, mensaje) {
      return this.escribirCrudo(ruta, aBase64(texto), sha, mensaje);
    },
    async escribirCrudo(ruta, base64, sha, mensaje) {
      const r = await pedir(`/contents/${ruta}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: mensaje, content: base64, ...(sha ? { sha } : {}) }),
      });
      if (r.status === 409 || r.status === 422) throw new ErrorGitHub('Ha cambiado en GitHub mientras tanto', 409);
      if (!r.ok) throw await explicar(r);
      return (await r.json()).content?.sha || null;
    },
  };
}

const marca = () => new Date().toISOString().replace(/[:.]/g, '-');

/**
 * Sube ficheros nuevos (el diagnóstico: perfil/diagnostico/…), sin fundir: cada uno con
 * su nombre de fecha y hora, no pisa nada. `ficheros`: [{ruta, base64}]. Devuelve las rutas.
 */
export async function subirFicheros(cfg, ficheros, mensaje, { buscar = fetch } = {}) {
  const gh = cliente(cfg, buscar);
  const hechas = [];
  for (const f of ficheros) {
    await gh.escribirCrudo(f.ruta, f.base64, null, mensaje);
    hechas.push(f.ruta);
  }
  return hechas;
}

/**
 * Sincroniza un fichero: trae, funde, escribe aquí si cambió y sube si hace falta.
 * `local` es { leer: () => valor|undefined, escribir: valor => void } o, con
 * `soloSubir`, sin escribir: entonces solo sube si GitHub no ha cambiado desde
 * la última vez (la otra página ya lo traerá).
 */
export async function sincronizarFichero(cfg, clave, local, { buscar = fetch, soloSubir = false, intentos = 2 } = {}) {
  const gh = cliente(cfg, buscar);
  const ruta = FICHEROS[clave];
  const remoto = await gh.leer(ruta);
  // Lo de aquí se lee DESPUÉS de esperar a GitHub, y de aquí a escribirlo no hay más
  // esperas: leído antes, lo que tocaras mientras llegaba la respuesta se perdía al
  // escribir lo fundido encima (abres la app, se sincroniza, tocas algo… y nada).
  const todas = bases();
  const base = todas[clave];
  const aqui = local.leer();
  const alla = remoto.existe ? JSON.parse(remoto.texto) : undefined;
  const antes = base?.texto ? JSON.parse(base.texto) : undefined;

  if (soloSubir) {
    if (remoto.sha !== (base?.sha ?? null) || aqui === undefined || igual(aqui, antes)) return { subido: false, traido: false, conflictos: 0 };
  }

  const fusion = fundir(antes, aqui, alla);
  // Un reinicio explícito de diseño es una frontera de historial. No mezclar
  // planos, bocetos ni versiones de generaciones distintas; las demás claves
  // siguen usando la fusión habitual. El conflicto conserva copia remota.
  const generacion = o => Number.isSafeInteger(o?.generacionDiseno) ? o.generacionDiseno : 0;
  if (clave === 'casa' && aqui && alla && generacion(aqui) !== generacion(alla)) {
    const nuevo = generacion(alla) > generacion(aqui) ? alla : aqui;
    const viejo = nuevo === alla ? aqui : alla;
    for (const k of ['plano', 'distribuciones', 'versiones', 'generacionDiseno']) {
      if (Object.hasOwn(nuevo, k)) fusion.valor[k] = nuevo[k];
      else delete fusion.valor[k];
    }
    fusion.conflictos.push({ ruta: 'generacionDiseno', remoto: alla.generacionDiseno });
    // Guardar también el lado local si es el anterior: puede contener ediciones
    // sin sincronizar. Si falla la copia, no se escribe ni se sustituye el estado.
    if (viejo === aqui) {
      await gh.escribir(`perfil/conflictos/casa-local-generacion-${marca()}.json`,
        JSON.stringify(aqui, null, 1), null, 'Copia local antes de reiniciar diseño');
    }
  }
  const { valor, conflictos } = fusion;
  const texto = JSON.stringify(valor, null, 1);
  const traido = valor !== undefined && !igual(valor, aqui);
  if (traido && !soloSubir) local.escribir(valor);

  let sha = remoto.sha;
  let subido = false;
  try {
    if (conflictos.length && remoto.existe) {
      await gh.escribir(`perfil/conflictos/${clave}-${marca()}.json`, remoto.texto, null,
        `${clave}: lo que había en GitHub antes de fundir`);
    }
    if (valor !== undefined && !igual(valor, alla)) {
      sha = await gh.escribir(ruta, texto, remoto.sha, `${clave}: cambios desde ${local.origen || 'la app'}`);
      subido = true;
    }
  } catch (e) {
    if (e.estado === 409 && intentos > 1) return sincronizarFichero(cfg, clave, local, { buscar, soloSubir, intentos: intentos - 1 });
    throw e;
  }
  todas[clave] = { texto, sha };
  guardarBases(todas);
  return { subido, traido, conflictos: conflictos.length };
}

// ── la topografía: vive en el mismo almacén que usa la app de medir ──
const LS_TOPO = 'navata.project.v1';
export const topografia = {
  origen: 'la app',
  leer() {
    try { const t = localStorage.getItem(LS_TOPO); return t ? JSON.parse(t) : undefined; } catch { return undefined; }
  },
  escribir(valor) {
    try { localStorage.setItem(LS_TOPO, JSON.stringify(valor)); } catch { /* sin espacio */ }
  },
};
