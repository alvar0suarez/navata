// entorno.js — las casas y parcelas de alrededor, del Catastro (servicio INSPIRE).
//
// Para ver la casa con las de sus vecinos hace falta la huella de cada edificio y sus
// plantas. El Catastro las da por un recuadro (WFS de edificios y de parcelas). Lo que
// llega se guarda en el proyecto (parcela.catastro.entorno), que viaja a tu
// repositorio privado: así se lee una vez y no hay que volver a pedirlo.
//
// La lectura del GML no usa DOMParser para poder probarla sin navegador
// (test/entorno.test.mjs): basta con encontrar cada elemento por su nombre, sea cual
// sea el prefijo del espacio de nombres.

const r2 = v => Math.round(v * 100) / 100;
const URL_BU = 'https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx';
const URL_CP = 'https://ovc.catastro.meh.es/INSPIRE/wfsCP.aspx';
export const RADIO = 110; // m alrededor del centro de la parcela

/** El recuadro (UTM, EPSG:25830) alrededor de la parcela: [xmin, ymin, xmax, ymax]. */
export function recuadro(cat, r = RADIO) {
  const n = cat.vertices.length;
  const x = cat.vertices.reduce((t, p) => t + p[0], 0) / n, y = cat.vertices.reduce((t, p) => t + p[1], 0) / n;
  return [Math.round(x - r), Math.round(y - r), Math.round(x + r), Math.round(y + r)];
}

export const urlsEntorno = b => ({
  edificios: `${URL_BU}?service=wfs&version=2&request=getfeature&typenames=BU.BUILDINGPART&bbox=${b.join(',')}&srsname=EPSG::25830`,
  parcelas: `${URL_CP}?service=wfs&version=2&request=getfeature&typenames=CP.CADASTRALPARCEL&bbox=${b.join(',')}&srsname=EPSG::25830`,
});

/** Los elementos `nombre` (con cualquier prefijo), enteros, como texto. */
function elementos(xml, nombre) {
  const re = new RegExp(`<(?:[\\w.-]+:)?${nombre}(?=[\\s>/])[^>]*>([\\s\\S]*?)</(?:[\\w.-]+:)?${nombre}>`, 'g');
  const out = [];
  let m;
  while ((m = re.exec(xml))) out.push(m[1]);
  return out;
}
const valor = (xml, nombre) => {
  const m = new RegExp(`<(?:[\\w.-]+:)?${nombre}(?=[\\s>])[^>]*>\\s*([^<]*?)\\s*</`).exec(xml);
  return m ? m[1] : null;
};

/** Los anillos exteriores de un elemento: [[[E, N], …], …]. */
function anillos(xml) {
  return elementos(xml, 'exterior').map(ext => {
    const lista = valor(ext, 'posList');
    const nums = lista ? lista.split(/\s+/).map(Number)
      : elementos(ext, 'pos').flatMap(p => p.trim().split(/\s+/).map(Number));
    const pts = [];
    for (let i = 0; i + 1 < nums.length; i += 2) if (Number.isFinite(nums[i]) && Number.isFinite(nums[i + 1])) pts.push([r2(nums[i]), r2(nums[i + 1])]);
    // sin el punto repetido del final
    if (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
    return pts;
  }).filter(p => p.length >= 3);
}

function excepcion(xml) {
  if (!/ExceptionReport|ExceptionText/.test(xml)) return null;
  return (valor(xml, 'ExceptionText') || 'el Catastro devolvió un error').slice(0, 200);
}

/** Las partes de edificio: [{p: plantas sobre rasante, b: bajo rasante, pts}]. */
export function leerEdificios(xml) {
  const err = excepcion(xml);
  if (err) throw new Error(err);
  return elementos(xml, 'BuildingPart').flatMap(b => {
    const p = parseInt(valor(b, 'numberOfFloorsAboveGround'), 10);
    const sb = parseInt(valor(b, 'numberOfFloorsBelowGround'), 10);
    return anillos(b).map(pts => ({ p: Number.isFinite(p) ? p : 1, b: Number.isFinite(sb) ? sb : 0, pts }));
  });
}

/** Las parcelas: [{ref, pts}]. */
export function leerParcelas(xml) {
  const err = excepcion(xml);
  if (err) throw new Error(err);
  return elementos(xml, 'CadastralParcel').flatMap(b => {
    const ref = valor(b, 'nationalCadastralReference') || valor(b, 'localId') || '';
    const area = parseFloat(valor(b, 'areaValue'));
    return anillos(b).map(pts => ({ ref, ...(Number.isFinite(area) ? { area } : {}), pts }));
  });
}

/**
 * Pide al Catastro lo de alrededor. `pedir(url)` devuelve el texto de la respuesta: en
 * el APK va por el HTTP nativo (el Catastro no deja leerse desde una web de otro sitio).
 */
export async function traerEntorno(cat, pedir, hoy = new Date()) {
  const b = recuadro(cat);
  const u = urlsEntorno(b);
  const [xe, xp] = await Promise.all([pedir(u.edificios), pedir(u.parcelas)]);
  const edificios = leerEdificios(xe);
  const parcelas = leerParcelas(xp).filter(p => p.ref !== cat.refcat);
  if (!edificios.length && !parcelas.length) throw new Error('El Catastro no devolvió nada alrededor de la parcela');
  return { fecha: hoy.toISOString().slice(0, 10), recuadro: b, edificios, parcelas,
    fuente: 'Catastro, servicio INSPIRE (edificios y parcelas)' };
}

/** Cómo pedir una URL: el HTTP nativo de Capacitor si está (APK), si no fetch. */
export function pedirTexto(url) {
  const http = globalThis.Capacitor?.Plugins?.CapacitorHttp;
  if (http?.request) {
    return http.request({ url, method: 'GET', responseType: 'text', connectTimeout: 20000, readTimeout: 40000 }).then(r => {
      if (r.status >= 400) throw new Error(`El Catastro contestó ${r.status}`);
      return typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
    });
  }
  return fetch(url).then(r => {
    if (!r.ok) throw new Error(`El Catastro contestó ${r.status}`);
    return r.text();
  });
}

/** La foto aérea del IGN (PNOA) de un recuadro, como imagen de `px` × `px`. */
export const urlOrtofoto = (b, px = 1280) => 'https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap'
  + `&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:25830&BBOX=${b.join(',')}&WIDTH=${px}&HEIGHT=${px}&FORMAT=image/jpeg`;
export const RADIO_FOTO = 160;

function base64ABlob(b64, tipo) {
  const bin = atob(b64.replace(/^data:[^,]*,/, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: tipo });
}

/** Una imagen de otra web: en el APK por el HTTP nativo (sin CORS), fuera con fetch. */
export async function pedirImagen(url) {
  const http = globalThis.Capacitor?.Plugins?.CapacitorHttp;
  if (http?.request) {
    const r = await http.request({ url, method: 'GET', responseType: 'blob', connectTimeout: 20000, readTimeout: 60000 });
    if (r.status >= 400) throw new Error(`contestó ${r.status}`);
    if (r.data instanceof Blob) return r.data;
    if (r.data instanceof ArrayBuffer) return new Blob([r.data], { type: 'image/jpeg' });
    return base64ABlob(String(r.data), 'image/jpeg');
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`contestó ${r.status}`);
  return r.blob();
}

/**
 * La foto aérea alrededor de la parcela, guardada en el teléfono (caché del navegador)
 * para no volver a pedirla: {blob, recuadro}. No va al proyecto: pesa y es pública.
 */
export async function ortofoto(cat, { pedir = pedirImagen, cachear = globalThis.caches } = {}) {
  const b = recuadro(cat, RADIO_FOTO);
  const url = urlOrtofoto(b);
  const almacen = await cachear?.open?.('navata-ortofoto').catch(() => null);
  const guardada = await almacen?.match(url).catch(() => null);
  if (guardada) return { blob: await guardada.blob(), recuadro: b };
  const blob = await pedir(url);
  if (!/^image\//.test(blob.type || 'image/jpeg') || blob.size < 2000) throw new Error('el IGN no devolvió una foto');
  await almacen?.put(url, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })).catch(() => {});
  return { blob, recuadro: b };
}

/**
 * Los árboles que se saben (de Street View, de la topografía o puestos a mano), en
 * coordenadas UTM como el Catastro: [{e, n, alto, copa, tipo, nota}]. tipo: 'pino',
 * 'pino-pinonero', 'encina', 'roble', 'frondoso', 'cipres' o 'seto'.
 */
export const TIPOS_ARBOL = ['pino', 'pino-pinonero', 'encina', 'roble', 'frondoso', 'cipres', 'seto'];
export const arbolesDe = s => (Array.isArray(s.parcela?.arboles) ? s.parcela.arboles : [])
  .filter(a => a && Number.isFinite(a.e) && Number.isFinite(a.n))
  .map(a => ({ ...a, alto: Math.min(40, Math.max(1, +a.alto || 8)), copa: Math.min(30, Math.max(0.5, +a.copa || (+a.alto || 8) * 0.6)),
    tipo: TIPOS_ARBOL.includes(a.tipo) ? a.tipo : 'frondoso' }));

export const tieneEntorno = cat => !!(cat?.entorno && (cat.entorno.edificios?.length || cat.entorno.parcelas?.length));
