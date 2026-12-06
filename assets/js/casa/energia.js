// energia.js — la energía de la casa, sin pantalla: cuánto gasta cada parte, cuánto
// da el tejado mes a mes y hora a hora, qué hace la batería y cuánto se ahorra.
// Funciones puras: se prueban en test/energia.test.mjs.
//
// Cómo se calcula (lo cuenta también la tarjeta «Cómo se calcula» de la pantalla):
//  · Un día tipo por mes, hora a hora, laborable y de fin de semana.
//  · El sol: la radiación media de cada mes sobre horizontal (global y difusa) se
//    reparte por horas (Collares-Pereira y Rabl; Liu y Jordan) y se lleva al plano
//    del tejado con el modelo HDKR. Las tejas van pegadas a la cubierta y se
//    calientan más que un panel al aire: NOCT de 55 °C y −0,35 % por grado.
//  · La batería carga con lo que sobra y descarga cuando falta, y guarda siempre
//    una reserva para los apagones.
//  · Lo que no se ve en el día tipo (días nublados seguidos) baja un poco el
//    autoconsumo real: las cifras son para decidir, no para el contrato.

import { superficies, faldon, areaSolar, orientacionSolar, enParcela, fmtN } from './calculo.js';
import { parcelaDe } from './parcela.js';

const suma = a => a.reduce((t, v) => t + v, 0);
const rad = g => g * Math.PI / 180;
const norm = w => { const t = suma(w); return w.map(v => v / t); };
const horas = (de, a) => Array.from({ length: 24 }, (_, h) => (h >= de && h <= a ? 1 : 0));

export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const DIA_TIPO = [17, 47, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344]; // Klein
const LABORABLES = 365 * 5 / 7;

export const CLIMA = {
  lugar: 'La Navata (Galapagar), 880 m',
  lat: 40.58,
  // Radiación sobre horizontal (kWh/m² en el mes): media de PVGIS, NASA SSE y
  // Meteonorm para Las Rozas (40,53 N · 3,93 O), a 8 km. 1.741 kWh/m² al año.
  global: [66.48, 89.68, 132.72, 166.82, 205.02, 226.97, 242.43, 212.20, 157.97, 111.69, 70.59, 58.92],
  difusa: [25.03, 33.29, 53.05, 58.64, 69.94, 64.20, 56.96, 52.38, 49.27, 41.22, 27.82, 22.10],
  // Temperatura media del aire (°C), aproximada para Galapagar.
  temp: [4.5, 5.8, 8.8, 11.0, 15.0, 20.5, 24.5, 24.0, 19.5, 13.8, 8.2, 5.2],
  // Agua de la red (°C), para el agua caliente: los valores de Madrid.
  agua: [6, 7, 9, 11, 14, 17, 20, 19, 17, 13, 9, 6],
};

export const TECNOLOGIAS = {
  mono: { nombre: 'Monocristalina', wpm2: 143.26, nota: 'Borja SOLAR FLAT-5XL: 23 Wp por teja, 143 Wp/m².' },
  cigs: { nombre: 'CIGS', wpm2: 102, nota: 'Borja SOLAR FLAT-5XL CIGS: 17 Wp por teja, 102 Wp/m². Más barata y más mate.' },
};

// Los cuatro bloques que se pintan, en este orden (y con estos colores) siempre.
export const BLOQUES = [
  { id: 'casa', nombre: 'Casa' },
  { id: 'coches', nombre: 'Coches' },
  { id: 'huerto', nombre: 'Huerto' },
  { id: 'ia', nombre: 'IA' },
];

// Lo que pide el cultivo: µmol/m²·s durante 16 h (hoja ≈ 14 mol/m²·día; fruto ≈ 26).
export const LUZ = { hoja: 250, fruto: 450, horas: 16 };

// ── perfiles de un día: qué parte del día va en cada hora ──
const P = {
  electro: norm([1.2, 1, .9, .9, .9, 1, 1.4, 2.2, 2.4, 2, 1.8, 1.8, 2, 2.8, 3, 2.4, 1.9, 1.9, 2.1, 2.5, 3, 3.4, 3, 2]),
  plano: norm(Array(24).fill(1)),
  despacho: norm([0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0]),
  calorSol: norm(Array.from({ length: 24 }, (_, h) => (h >= 10 && h <= 17 ? 3 : 1))),
  calorNoche: norm(Array.from({ length: 24 }, (_, h) => (h <= 6 ? 1.2 : h <= 9 ? 1.5 : h <= 17 ? .8 : 1.2))),
  frio: norm(Array.from({ length: 24 }, (_, h) => (h >= 12 && h <= 20 ? 1 : .15))),
  acsSol: norm(Array.from({ length: 24 }, (_, h) => (h >= 11 && h <= 15 ? 1 : .05))),
  acsNoche: norm(Array.from({ length: 24 }, (_, h) => (h >= 1 && h <= 5 ? 1 : .05))),
  deDia: norm(horas(10, 16)),
  deNoche: norm(horas(1, 7)),
  lucesSol: norm(horas(6, 21)),
  lucesNoche: norm(Array.from({ length: 24 }, (_, h) => (h >= 22 || h <= 13 ? 1 : 0))),
};
// La iluminación pesa más en invierno. Reparto que suma un año exacto.
const F_ELECTRO = (() => {
  const f = [1.12, 1.08, 1, .95, .92, .9, .92, .92, .95, 1, 1.08, 1.14];
  const k = 365 / suma(f.map((v, m) => v * DIAS[m]));
  return f.map(v => v * k);
})();

// Periodos de la 2.0TD en un día laborable (península); el fin de semana, todo valle.
const PERIODO_LAB = Array.from({ length: 24 }, (_, h) =>
  h < 8 ? 'valle' : (h >= 10 && h < 14) || (h >= 18 && h < 22) ? 'punta' : 'llano');

// ══════════════════ EL SOL ══════════════════

/**
 * Lo que da 1 kWp en el tejado: por meses (kWh) y por horas de un día tipo de
 * cada mes (kWh en esa hora). Ya descuenta pérdidas, sombras y temperatura.
 */
let ultimoSol = { clave: '', valor: null };
export function sol({ inclinacion = 30, orientacion = 0, perdidas = 0.14, sombras = 0, noct = 55, albedo = 0.2 } = {}) {
  const clave = [inclinacion, orientacion, perdidas, sombras, noct, albedo].join('|');
  if (ultimoSol.clave === clave) return ultimoSol.valor;
  const valor = calcularSol({ inclinacion, orientacion, perdidas, sombras, noct, albedo });
  ultimoSol = { clave, valor };
  return valor;
}

function calcularSol({ inclinacion, orientacion, perdidas, sombras, noct, albedo }) {
  const phi = rad(CLIMA.lat), beta = rad(Math.min(90, Math.max(0, inclinacion))), gam = rad(orientacion);
  const rendimiento = (1 - perdidas) * (1 - sombras);
  const porHora = [], mensual = [], plano = [];
  for (let m = 0; m < 12; m++) {
    const n = DIA_TIPO[m];
    const dec = rad(23.45 * Math.sin(rad(360 * (284 + n) / 365)));
    const ws = Math.acos(Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(dec))));
    const H = CLIMA.global[m] / DIAS[m], Hd = CLIMA.difusa[m] / DIAS[m];
    const a = 0.409 + 0.5016 * Math.sin(ws - rad(60)), b = 0.6609 - 0.4767 * Math.sin(ws - rad(60));
    const den = Math.sin(ws) - ws * Math.cos(ws);
    const gon = 1.367 * (1 + 0.033 * Math.cos(rad(360 * n / 365)));
    // reparto por horas (en el centro de cada hora solar), normalizado al día
    const crudo = [];
    for (let h = 0; h < 24; h++) {
      const w = rad(15 * (h + 0.5 - 12));
      if (Math.abs(w) >= ws) { crudo.push(null); continue; }
      const c = Math.cos(w) - Math.cos(ws);
      crudo.push({ w, g: Math.PI / 24 * (a + b * Math.cos(w)) * c / den, d: Math.PI / 24 * c / den });
    }
    const kg = H / suma(crudo.map(x => x?.g || 0)), kd = Hd / suma(crudo.map(x => x?.d || 0));
    const dia = [];
    let enPlano = 0;
    for (let h = 0; h < 24; h++) {
      const x = crudo[h];
      if (!x) { dia.push(0); continue; }
      const I = x.g * kg, Id = Math.min(x.d * kd, I), Ib = I - Id, w = x.w;
      const czen = Math.cos(phi) * Math.cos(dec) * Math.cos(w) + Math.sin(phi) * Math.sin(dec);
      const cth = Math.sin(dec) * Math.sin(phi) * Math.cos(beta)
        - Math.sin(dec) * Math.cos(phi) * Math.sin(beta) * Math.cos(gam)
        + Math.cos(dec) * Math.cos(phi) * Math.cos(beta) * Math.cos(w)
        + Math.cos(dec) * Math.sin(phi) * Math.sin(beta) * Math.cos(gam) * Math.cos(w)
        + Math.cos(dec) * Math.sin(beta) * Math.sin(gam) * Math.sin(w);
      const Rb = czen > 0.05 ? Math.max(0, cth) / czen : 0;
      const Ai = Math.min(1, Ib / (gon * Math.max(czen, 0.05)));
      const f = I > 0 ? Math.sqrt(Ib / I) : 0;
      const It = (Ib + Id * Ai) * Rb
        + Id * (1 - Ai) * (1 + Math.cos(beta)) / 2 * (1 + f * Math.sin(beta / 2) ** 3)
        + I * albedo * (1 - Math.cos(beta)) / 2;
      const aire = CLIMA.temp[m] + 5 * Math.cos(2 * Math.PI * (h + 0.5 - 15) / 24);
      const celula = aire + (noct - 20) / 0.8 * It;
      enPlano += It;
      dia.push(Math.max(0, It * rendimiento * (1 - 0.0035 * (celula - 25))));
    }
    porHora.push(dia);
    mensual.push(suma(dia) * DIAS[m]);
    plano.push(enPlano * DIAS[m]);
  }
  return { porHora, mensual, anual: suma(mensual), plano: suma(plano) };
}

// ══════════════════ LO QUE SE GASTA ══════════════════

const mesesCalor = base => CLIMA.temp.map((t, m) => Math.max(0, base - t) * DIAS[m]);
const mesesFrio = base => CLIMA.temp.map((t, m) => Math.max(0, t - base) * DIAS[m]);

/** Potencia de luz del huerto (kW) y lo que gasta en un día (kWh), con su clima. */
export function huertoPotencia(h) {
  const luces = (h.hoja * LUZ.hoja + h.fruto * LUZ.fruto) / h.eficacia / 1000;
  return { luces, total: luces * (1 + h.clima), dia: luces * (1 + h.clima) * LUZ.horas };
}

/**
 * Cada bloque, mes a mes: kWh de un día laborable y de uno de fin de semana,
 * repartidos por horas. Devuelve también las partes de la casa por meses.
 */
export function demanda(s, { iaMax = false } = {}) {
  const E = s.energia;
  const si = id => s.calidades[id] === 'si';
  const sup = superficies(s);
  const C = E.casa;
  const coches = E.coches.filter(c => c.activo);
  const huerto = si('huerto') ? huertoPotencia(E.huerto) : { luces: 0, total: 0, dia: 0 };
  const iaKw = si('cuartoIA') ? (iaMax ? Math.max(E.ia.kw, E.ia.kwMax) : E.ia.kw) : 0;
  const iaDia = iaKw * E.ia.uso * E.ia.pue * 24;

  // calor y frío que pide la casa (kWh térmicos), repartidos por grados-día
  const gdCalor = mesesCalor(16), gdFrio = mesesFrio(18);
  const calorAnual = C.calefaccion * sup.utilSobre, frioAnual = C.refrigeracion * sup.utilSobre;
  const tCalor = suma(gdCalor), tFrio = suma(gdFrio);

  const partes = { calefaccion: [], refrigeracion: [], acs: [], electro: [], despacho: [], siempre: [] };
  const lab = { casa: [], coches: [], huerto: [], ia: [] };
  const fin = { casa: [], coches: [], huerto: [], ia: [] };
  const calorAprovechado = [];
  const pc = C.climaConSol ? P.calorSol : P.calorNoche;
  const pa = C.climaConSol ? P.acsSol : P.acsNoche;

  for (let m = 0; m < 12; m++) {
    const d = DIAS[m];
    // el calor de las luces del huerto y del clúster calienta la casa en invierno
    const calorMes = tCalor ? calorAnual * gdCalor[m] / tCalor : 0;
    const desecho = (huerto.dia + iaDia) * d;
    const aprovechado = calorMes > 0 ? Math.min(calorMes, desecho * C.aprovechaCalor) : 0;
    calorAprovechado.push(aprovechado);
    const calef = (calorMes - aprovechado) / C.scop / d;
    const refri = (tFrio ? frioAnual * gdFrio[m] / tFrio : 0) / C.seer / d;
    const acs = C.personas * 28 * 4.186 * (60 - CLIMA.agua[m]) / 3600 * 1.15 / C.copAcs;
    const electro = C.electro * F_ELECTRO[m] / 365;
    const siempre = C.siempre / 365;
    const despacho = C.despacho / LABORABLES;

    partes.calefaccion.push(calef * d);
    partes.refrigeracion.push(refri * d);
    partes.acs.push(acs * d);
    partes.electro.push(electro * d);
    partes.siempre.push(siempre * d);
    partes.despacho.push(despacho * d * 5 / 7);

    const casaHora = (conDespacho) => Array.from({ length: 24 }, (_, h) =>
      calef * pc[h] + refri * P.frio[h] + acs * pa[h] + electro * P.electro[h] + siempre * P.plano[h]
      + (conDespacho ? despacho * P.despacho[h] : 0));
    lab.casa.push(casaHora(true));
    fin.casa.push(casaHora(false));

    const cocheHora = Array.from({ length: 24 }, (_, h) => suma(coches.map(c => {
      const dia = c.km / 365 * c.consumo / 100 * c.enCasa * 1.1;
      return dia * (c.deDia * P.deDia[h] + (1 - c.deDia) * P.deNoche[h]);
    })));
    lab.coches.push(cocheHora);
    fin.coches.push(cocheHora);

    const luces = E.huerto.horario === 'noche' ? P.lucesNoche : P.lucesSol;
    const huertoHora = luces.map(f => huerto.dia * f);
    lab.huerto.push(huertoHora);
    fin.huerto.push(huertoHora);

    const iaHora = Array.from({ length: 24 }, (_, h) =>
      iaDia * ((1 - E.ia.deDia) * P.plano[h] + E.ia.deDia * P.deDia[h]));
    lab.ia.push(iaHora);
    fin.ia.push(iaHora);
  }
  return { lab, fin, partes, calorAprovechado, huerto, iaKw };
}

// ══════════════════ EL BALANCE ══════════════════

function diaConBateria(pv, carga, bat) {
  let soc = bat.util / 2;
  let r;
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    const inicio = soc;
    r = { importa: [], exporta: [] };
    for (let h = 0; h < 24; h++) {
      const neto = pv[h] - carga[h];
      if (neto >= 0) {
        const entra = Math.max(0, Math.min(neto, bat.potencia, (bat.util - soc) / bat.eta));
        soc += entra * bat.eta;
        r.exporta.push(neto - entra); r.importa.push(0);
      } else {
        const sale = Math.max(0, Math.min(-neto, bat.potencia, soc * bat.eta));
        soc -= sale / bat.eta;
        r.importa.push(-neto - sale); r.exporta.push(0);
      }
    }
    if (Math.abs(soc - inicio) < 1e-6) break;
  }
  return r;
}

/**
 * Mes a mes: lo que se gasta (por bloques), lo que da el tejado, lo que se
 * compra y lo que se vierte, y lo que cuesta. `opciones` sirve para comparar:
 * sin batería, o con el clúster al máximo.
 */
export function balance(s, { sinBateria = false, iaMax = false, sin = null } = {}) {
  const E = s.energia;
  const si = id => s.calidades[id] === 'si';
  const area = si('tejaSolar') ? areaSolar(s) : 0;
  const tec = TECNOLOGIAS[E.solar.tecnologia] || TECNOLOGIAS.mono;
  const kWp = area * tec.wpm2 / 1000;
  const S = sol({ ...E.solar, orientacion: orientacionSolar(s) });
  const D = demanda(s, { iaMax });
  const kwh = si('tejaSolar') && si('bateria') && !sinBateria ? E.bateria.kwh : 0;
  const bat = { util: kwh * (1 - E.bateria.reserva), potencia: Math.max(3, kwh * 0.5), eta: 0.95 };
  const T = E.tarifa;
  const precioLab = PERIODO_LAB.map(p => T[p]);
  const impuestos = 1 + T.impuestos;

  const meses = [];
  for (let m = 0; m < 12; m++) {
    const d = DIAS[m], dLab = d * 5 / 7, dFin = d * 2 / 7;
    const pv = S.porHora[m].map(v => Math.min(v * kWp, E.solar.inversor));
    const mes = { bloques: {}, consumo: 0, produccion: suma(pv) * d, importa: 0, exporta: 0,
      costeSin: 0, costeCon: 0, compensable: 0 };
    for (const [tipo, dias, precios] of [['lab', dLab, precioLab], ['fin', dFin, PERIODO_LAB.map(() => T.valle)]]) {
      const cuentan = BLOQUES.filter(b => b.id !== sin);
      const carga = Array.from({ length: 24 }, (_, h) => suma(cuentan.map(b => D[tipo][b.id][m][h])));
      for (const b of BLOQUES) mes.bloques[b.id] = (mes.bloques[b.id] || 0) + (b.id === sin ? 0 : suma(D[tipo][b.id][m]) * dias);
      const r = diaConBateria(pv, carga, bat);
      mes.consumo += suma(carga) * dias;
      mes.importa += suma(r.importa) * dias;
      mes.exporta += suma(r.exporta) * dias;
      mes.costeSin += suma(carga.map((c, h) => c * precios[h])) * dias;
      mes.costeCon += suma(r.importa.map((c, h) => c * precios[h])) * dias;
      mes.compensable += suma(r.exporta) * T.excedentes * dias;
    }
    // compensación simplificada: como mucho, lo que se paga de energía ese mes
    mes.compensado = T.bateriaVirtual ? mes.compensable : Math.min(mes.compensable, mes.costeCon);
    mes.perdido = mes.compensable - mes.compensado;
    for (const k of ['costeSin', 'costeCon', 'compensado', 'perdido', 'compensable']) mes[k] *= impuestos;
    mes.neto = mes.costeCon - mes.compensado;
    mes.cubre = mes.consumo ? (mes.consumo - mes.importa) / mes.consumo : 0;
    meses.push(mes);
  }
  const total = k => suma(meses.map(x => x[k]));
  const anual = {
    consumo: total('consumo'), produccion: total('produccion'), importa: total('importa'), exporta: total('exporta'),
    costeSin: total('costeSin'), costeCon: total('costeCon'), compensado: total('compensado'),
    perdido: total('perdido'), neto: total('neto'),
    bloques: Object.fromEntries(BLOQUES.map(b => [b.id, suma(meses.map(x => x.bloques[b.id]))])),
  };
  anual.autosuficiencia = anual.consumo ? (anual.consumo - anual.importa) / anual.consumo : 0;
  anual.autoconsumo = anual.produccion ? (anual.produccion - anual.exporta) / anual.produccion : 0;
  anual.ahorro = anual.costeSin - anual.neto;
  return { meses, anual, kWp, area, tecnologia: tec, sol: S, demanda: D, bateria: kwh, especifica: S.anual };
}

// ══════════════════ TODO JUNTO ══════════════════

// Para la potencia: lo que puede coincidir en el peor momento (una cena de invierno).
// Cocina y electrodomésticos, la aerotermia a tope (40 W/m² de calor con COP 2,5 en
// una helada) y los coches cargando al mínimo, que es lo que hace la gestión
// dinámica de potencia cuando la casa pide.
const PICOS = { base: 3, cargaMinima: 1.4, calorPorM2: 0.04, copHelada: 2.5 };

/** El resultado completo de la pestaña Energía: balance, dinero, potencia y conclusiones. */
export function energia(s, r) {
  const E = s.energia;
  const si = id => s.calidades[id] === 'si';
  const e = s.escenario;
  const b = balance(s);
  const sinBat = b.bateria ? balance(s, { sinBateria: true }) : null;
  const iaMasAlla = si('cuartoIA') && E.ia.kwMax > E.ia.kw ? balance(s, { iaMax: true }) : null;
  const a = b.anual;
  const costeMedio = a.consumo ? a.neto / a.consumo : 0;
  const precioRed = a.consumo ? a.costeSin / a.consumo : 0;
  // Lo que cuesta cada bloque es lo que sube la factura por tenerlo: el huerto o el
  // clúster gastan de noche, cuando el tejado no da, y el reparto medio lo escondería.
  const sinCada = Object.fromEntries(BLOQUES.filter(x => a.bloques[x.id] > 0)
    .map(x => [x.id, balance(s, { sin: x.id }).anual.neto]));
  const costeDe = id => (id in sinCada ? a.neto - sinCada[id] : 0);

  // ── dinero: lo que cuesta el tejado y lo que devuelve ──
  const imp = id => r?.linea[id]?.importes[e] || 0;
  const ivaObra = s.supuestos.ivaObra;
  const inversion = (imp('tejaSolar') + imp('inversor') + imp('bateria')) * (1 + ivaObra);
  const ahorroBateria = sinBat ? a.ahorro - sinBat.anual.ahorro : 0;
  const costeBateria = imp('bateria') * (1 + ivaObra);

  // ── coches ──
  const coches = E.coches.filter(c => c.activo);
  const km = suma(coches.map(c => c.km));
  const kwhCasa = a.bloques.coches;
  const kwhFuera = suma(coches.map(c => c.km * c.consumo / 100 * (1 - c.enCasa)));
  const costeFuera = kwhFuera * E.tarifa.publica;
  const gasolina = km * E.combustible.consumo / 100 * E.combustible.precio;
  const costeCasa = costeDe('coches');
  const costeElectrico = costeCasa + costeFuera;

  // ── huerto ──
  const H = E.huerto;
  const hp = b.demanda.huerto;
  const kgHoja = si('huerto') ? H.hoja * H.rendHoja : 0;
  const kgFruto = si('huerto') ? H.fruto * H.rendFruto : 0;
  const comeHoja = E.casa.personas * H.comeHoja, comeFruto = E.casa.personas * H.comeFruto;
  const porM2 = (ppfd, rend) => ppfd / H.eficacia / 1000 * LUZ.horas * 365 * (1 + H.clima) / rend;
  const huerto = {
    kwh: a.bloques.huerto, kw: hp.total, kgHoja, kgFruto, comeHoja, comeFruto,
    kwhKgHoja: porM2(LUZ.hoja, H.rendHoja), kwhKgFruto: porM2(LUZ.fruto, H.rendFruto),
    valor: Math.min(kgHoja, comeHoja) * H.precioHoja + Math.min(kgFruto, comeFruto) * H.precioFruto,
    coste: costeDe('huerto'),
    m2Hoja: H.rendHoja ? comeHoja / H.rendHoja : 0, m2Fruto: H.rendFruto ? comeFruto / H.rendFruto : 0,
    calor: suma(b.demanda.calorAprovechado),
  };
  huerto.precioLuz = huerto.kwh ? huerto.coste / huerto.kwh : costeMedio;
  huerto.ahorraCalefaccion = huerto.calor / E.casa.scop;

  // ── potencia: lo que puede coincidir a la vez ──
  const sup = superficies(s);
  const aerotermia = sup.utilSobre * PICOS.calorPorM2 / PICOS.copHelada;
  const iaHoy = si('cuartoIA') ? E.ia.kw * E.ia.pue : 0;
  const iaTope = si('cuartoIA') ? Math.max(E.ia.kw, E.ia.kwMax) * E.ia.pue : 0;
  const fijo = PICOS.base + aerotermia + hp.total + coches.length * PICOS.cargaMinima;
  const potencia = { hoy: fijo + iaHoy, tope: fijo + iaTope, aerotermia, huerto: hp.total, ia: iaTope };

  const f = faldon(s);
  const res = {
    ...b, sinBateria: sinBat, iaMax: iaMasAlla, costeMedio, precioRed,
    dinero: {
      inversion, ahorro: a.ahorro, retorno: a.ahorro > 0 ? inversion / a.ahorro : null,
      ahorroBateria, costeBateria, retornoBateria: ahorroBateria > 0 ? costeBateria / ahorroBateria : null,
      terminoPotencia: Math.max(3.45, potencia.tope) * E.tarifa.potencia * (1 + E.tarifa.impuestos),
    },
    coches: { n: coches.length, km, kwhCasa, kwhFuera, costeCasa, costeFuera, gasolina, costeElectrico, ahorro: gasolina - costeElectrico },
    huerto,
    ia: {
      kwh: a.bloques.ia, coste: costeDe('ia'),
      kwhMax: iaMasAlla?.anual.bloques.ia || a.bloques.ia,
      costeMax: iaMasAlla && 'ia' in sinCada ? iaMasAlla.anual.neto - sinCada.ia : costeDe('ia'),
    },
    casa: { coste: costeDe('casa') },
    potencia,
    faldon: f,
    // De dónde sale la orientación de la teja solar: de la parcela (con su tejado) o de aquí.
    orientacion: { grados: orientacionSolar(s), tejado: parcelaDe(s).orientarTejado ? enParcela(s)?.t || null : null,
      hayParcela: !!enParcela(s) },
  };
  res.conclusiones = conclusiones(s, res);
  return res;
}

// ══════════════════ LO QUE SALE DE ESTO ══════════════════

const n0 = v => fmtN(v);
const fmt1 = v => fmtN(v, Math.abs(v) < 100 && Math.round(v * 10) % 10 ? 1 : 0);
const fmt2 = v => fmtN(v, 2);
const pc = v => Math.round(v * 100) + ' %';

function conclusiones(s, x) {
  const E = s.energia;
  const si = id => s.calidades[id] === 'si';
  const a = x.anual;
  const out = [];
  const add = (nivel, texto) => out.push({ nivel, texto });

  if (!si('tejaSolar')) {
    add('aviso', 'Sin teja solar, toda la luz viene de la red. Actívala en Obra › Calidades.');
  } else {
    const peor = x.meses.reduce((m, v, i) => (v.cubre < x.meses[m].cubre ? i : m), 0);
    const mejor = x.meses.reduce((m, v, i) => (v.cubre > x.meses[m].cubre ? i : m), 0);
    add('ok', `Tu tejado cubre el ${pc(a.autosuficiencia)} de lo que gastas: del ${pc(x.meses[peor].cubre)} en ${MESES_LARGOS[peor]} al ${pc(x.meses[mejor].cubre)} en ${MESES_LARGOS[mejor]}.`);
    if (a.exporta > a.produccion * 0.35)
      add('info', `Vuelcas a la red ${n0(a.exporta)} kWh al año (el ${pc(a.exporta / a.produccion)} de lo que produces). Cargar los coches o la aerotermia a mediodía te lo ahorra.`);
    if (a.perdido > 20)
      add('info', `Hay ${n0(a.perdido)} € de excedentes al año que no se compensan (pasan del coste de la energía de ese mes). Una tarifa con batería virtual los guarda.`);
    if (x.sinBateria) {
      add('info', `Con la batería de ${n0(x.bateria)} kWh el tejado cubre el ${pc(a.autosuficiencia)} en vez del ${pc(x.sinBateria.anual.autosuficiencia)}, y ahorras ${n0(x.dinero.ahorroBateria)} € más al año`
        + (x.dinero.retornoBateria ? `: por ahorro se paga en ${Math.round(x.dinero.retornoBateria)} años. Lo que compra de verdad es el respaldo en los apagones.` : '.'));
    }
    if (x.faldon.util > 0 && x.area > x.faldon.area + 0.5)
      add('aviso', `Pides ${n0(x.area)} m² de teja solar y el faldón sur mide ${n0(x.faldon.area)} m².`);
    if (E.solar.inversor > 15)
      add('aviso', 'Con más de 15 kW de inversor necesitas permisos de acceso y conexión de la distribuidora.');
  }

  if (si('huerto')) {
    const h = x.huerto;
    if (h.kgHoja > h.comeHoja * 1.5 && h.comeHoja > 0)
      add('info', `Con ${n0(E.huerto.hoja)} m² de hoja sacas unos ${n0(h.kgHoja)} kg al año y en casa coméis unos ${n0(h.comeHoja)}: con ${fmt1(h.m2Hoja)} m² os basta.`);
    if (E.huerto.fruto > 0)
      add('info', `El fruto con luz artificial gasta ${n0(h.kwhKgFruto)} kWh por kilo (${fmt2(h.kwhKgFruto * h.precioLuz)} € de luz, y en la tienda está a ${fmt2(E.huerto.precioFruto)} €); la hoja, ${n0(h.kwhKgHoja)}. Tomates y pimientos salen mejor en el jardín en verano.`);
    if (h.kwh > a.bloques.casa)
      add('aviso', `El huerto gasta más que la casa entera (${n0(h.kwh)} kWh al año).`);
    if (h.ahorraCalefaccion > 20)
      add('ok', `En invierno, el calor de las luces del huerto y del clúster calienta la casa: unos ${n0(h.ahorraCalefaccion)} kWh menos de aerotermia al año.`);
  }

  if (si('cuartoIA') && x.iaMax) {
    const extra = x.ia.kwhMax - x.ia.kwh;
    const m2 = x.especifica > 0 ? extra / x.especifica / (x.tecnologia.wpm2 / 1000) : 0;
    add('info', `Con el clúster a ${fmt1(Math.max(E.ia.kw, E.ia.kwMax))} kW gastaría ${n0(x.ia.kwhMax)} kWh al año (${fmt1(x.ia.kwhMax / Math.max(1, a.bloques.casa))} veces la casa) y te costaría unos ${n0(x.ia.costeMax)} € al año de luz. Para cubrir ese extra harían falta unos ${n0(m2)} m² más de tejado solar.`);
  }

  if (x.potencia.tope > 15)
    add('aviso', `En el peor momento se juntarían unos ${fmt1(x.potencia.tope)} kW. Con más de 15 kW contratados pasas a la tarifa 3.0TD: la batería y la gestión de carga de los coches pueden recortar esos picos.`);
  else
    add('ok', `Te basta con contratar unos ${fmt1(Math.max(x.potencia.tope, 3.45))} kW (trifásica), dentro de la tarifa doméstica.`);

  if (x.coches.n)
    add('ok', `Los coches en eléctrico te ahorran unos ${n0(x.coches.ahorro)} € al año frente a gasolina.`);
  return out;
}

export { DIAS, PERIODO_LAB };
