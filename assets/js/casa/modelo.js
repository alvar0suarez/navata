// modelo.js — datos de partida del proyecto de la casa.
//
// Son los mismos números que la hoja «Estimación casa Madrid · 250 m² + sótano»:
// supuestos, partidas del presupuesto, calidades, plano por plantas y pasos.
// Lo que cambias en la app se guarda aparte (estado.js) y se mezcla con esto al
// cargar, así que actualizar estos valores no pisa tus cambios.
//
// Cada partida tiene tres precios: [recomendada, contenida, alta].

export const ESCENARIOS = [
  { id: 'rec', nombre: 'Recomendada' },
  { id: 'cont', nombre: 'Contenida' },
  { id: 'alta', nombre: 'Alta' },
];

export const SUPUESTOS = {
  // Si es true, construida, sótano y pavimento salen del plano.
  superficiesDelPlano: true,
  construida: 250,        // m² construidos sobre rasante (a mano)
  sotano: 145,            // m² de sótano (a mano)
  pavimento: 211,         // m² útiles sobre rasante (a mano)
  factorConstruido: 1.18, // útil → construido: muros con aislamiento
  parcela: 505,
  vidrio: 80,             // m² de ventanas
  proteccion: 45,         // m² de protección solar exterior
  ivaObra: 0.10,
  ivaHonorarios: 0.21,
  ggbi: 0.19,             // gastos generales + beneficio: contrata → PEM
  honorarios: [0.085, 0.07, 0.10],
  icio: 0.04,
  tasas: 0.01,
  ajd: 0.0075,
  notaria: [2000, 2000, 2500],
  estudios: [3000, 3000, 3000],
  acometidas: [9000, 6000, 12000],
  seguros: [3000, 2500, 4000],
  seguridad: [0.03, 0.03, 0.03],
  contingencia: [0.08, 0.08, 0.08],
};

// Ordenanza Residencial Unifamiliar U3 de las Normas Subsidiarias de La Navata
// (1988), en la unidad de actuación 4, según la información urbanística del
// Ayuntamiento. Lo que significa cada punto, en explicaciones.js (ORDENANZA).
export const NORMATIVA = {
  ordenanza: 'U3 (UA4) · Normas Subsidiarias de La Navata, 1988',
  edificabilidad: 0.5,   // m² construidos sobre rasante por m² de parcela
  ocupacion: 0.50,       // huella máxima sobre la parcela
  plantas: 2,            // sobre rasante
  altura: 6.5,           // m sobre rasante
  retCalle: 4,           // m de separación a la calle
  retLindero: 3,         // m a los lados
  retFondo: 3,           // m al fondo
  pendienteMin: 20,      // grados de los faldones; prohibida la cubierta plana
  pendienteMax: 45,
  plazas: 1.5,           // plazas de aparcamiento por cada 100 m² construidos
  m2PorPlaza: 20,        // en un garaje
  parcelaMinima: 500,
  frenteMinimo: 10,
  muro: 0.30,            // espesor de fachada para pasar del interior a la huella
  anchoMinDormitorio: 2.5,
};

// Lo que traía la normativa antes de la información urbanística: si un proyecto
// guardado lo tiene igual, no lo tocaste y pasa a lo de ahora (estado.js).
export const NORMATIVA_ANTERIOR = { ordenanza: 'U3, por confirmar con la cédula urbanística', ocupacion: 0.30 };

// La energía: lo que se gasta, lo que da el tejado y cuánto cuesta. Los números
// de partida son los míos (ver energia.js para el cálculo); todos se cambian en
// la pestaña Energía. Porcentajes en tanto por uno.
export const ENERGIA = {
  solar: {
    tecnologia: 'mono',   // 'mono' (143 Wp/m²) o 'cigs' (102 Wp/m²)
    area: null,           // m² de teja solar; null = todo el faldón sur aprovechable
    inclinacion: 30,      // grados
    orientacion: 32,      // grados desde el sur: − hacia el este, + hacia el oeste. El fondo de
                          // la parcela (Catastro) mira al sur-suroeste, 32° hacia el oeste.
    faldon: 0.6,          // parte del fondo de la casa que cubre el faldón sur (el largo)
    alero: 0.6,           // m
    aprovechable: 0.85,   // parte del faldón donde cabe teja solar (bordes, cumbrera, salidas)
    perdidas: 0.14,       // cables, inversor, suciedad y diferencias entre tejas
    sombras: 0.03,        // árboles y chimeneas
    inversor: 15,         // kW: hasta 15, sin permisos de acceso y conexión
  },
  bateria: { kwh: 15, reserva: 0.2 },  // la reserva se guarda para los apagones
  casa: {
    personas: 4,
    calefaccion: 30,      // kWh/m²·año de calor que pide la casa (muy bien aislada)
    refrigeracion: 10,    // kWh/m²·año de frío
    scop: 4, seer: 5, copAcs: 2.8,
    electro: 3200,        // electrodomésticos, cocina e iluminación (kWh/año)
    despacho: 700,        // ordenadores y pantallas
    siempre: 900,         // ventilación, red, domótica y lo que nunca se apaga
    climaConSol: true,    // la aerotermia trabaja sobre todo con sol (el suelo guarda el calor)
    aprovechaCalor: 0.3,  // parte del calor del huerto y del clúster que calienta la casa en invierno
  },
  coches: [
    { activo: true, nombre: 'Coche 1', km: 25000, consumo: 18, enCasa: 0.85, deDia: 0.4 },
    { activo: true, nombre: 'Coche 2', km: 20000, consumo: 18, enCasa: 0.85, deDia: 0.4 },
  ],
  huerto: {
    hoja: 2, fruto: 1,     // m² de cultivo (sumando todas las alturas)
    eficacia: 2.8,         // µmol/J de las LED de cultivo
    clima: 0.3,            // deshumidificar, ventilar y bombear, sobre lo que gastan las luces
    horario: 'sol',        // 'sol': luces de 6 a 22 · 'noche': de 22 a 14, con la tarifa valle
    rendHoja: 45, rendFruto: 25,     // kg al año por m²
    precioHoja: 6, precioFruto: 4,   // €/kg en la tienda
    comeHoja: 15, comeFruto: 25,     // kg al año por persona
  },
  ia: { kw: 1.5, kwMax: 6, uso: 0.3, pue: 1.2, deDia: 0.3 },  // kW de los equipos, ahora y como mucho
  tarifa: {
    punta: 0.20, llano: 0.13, valle: 0.10,  // €/kWh sin impuestos (2.0TD, tres periodos)
    excedentes: 0.06,       // €/kWh que te compensan por lo que viertes
    bateriaVirtual: false,  // si sí, lo que sobra un mes se guarda para el siguiente
    impuestos: 0.22,        // IVA (21 %) e impuesto eléctrico
    potencia: 40,           // €/kW·año sin impuestos
    publica: 0.45,          // €/kWh en cargadores de la calle
  },
  combustible: { precio: 1.48, consumo: 6.5 },  // gasolina 95 (dic. 2026) y L/100 km
};

export const GRUPOS = [
  { id: 'vivienda', nombre: 'Vivienda sobre rasante', base: 'construida' },
  { id: 'sotano', nombre: 'Sótano y garaje', base: 'sotano' },
  { id: 'exterior', nombre: 'Exterior y urbanización' },
];

const sup = k => c => c.sup[k];
export const CIGS_MENOS = 50; // €/m² que cuesta menos la teja solar CIGS que la monocristalina
const S = k => c => c.s.supuestos[k];

// Una partida es: cantidad × precio, si está activa.
//  cantidad: número (editable) o función del estado (sale de otro sitio).
//  calidad:  la activa o desactiva lo que marques en Calidades.
//  activa / precio / porcentaje: reglas especiales.
export const PARTIDAS = [
  // ── 1 · vivienda ──
  { id: 'estructura', grupo: 'vivienda', nombre: 'Estructura y envolvente prefabricada', ud: 'm²',
    cantidad: sup('construida'), origen: 'superficie construida', precios: [700, 600, 850],
    nota: 'Muros, forjados, cubierta inclinada de teja con un faldón grande al sur, fachada revocada y aislamiento, con transporte, grúa y montaje. Para el máximo silencio, panel de hormigón o CLT.' },
  { id: 'ventanas', grupo: 'vivienda', nombre: 'Ventanales y ventanas (base)', ud: 'm²',
    cantidad: S('vidrio'), origen: 'm² de vidrio', precios: [780, 560, 950],
    nota: 'Aluminio con rotura de puente térmico (madera-aluminio en Alta), doble vidrio bajo emisivo con control solar, oscilobatientes y elevables muy estancas.' },
  { id: 'triple', grupo: 'vivienda', nombre: 'Sobrecoste: triple vidrio con laminado acústico', ud: 'm²',
    cantidad: S('vidrio'), origen: 'm² de vidrio', precios: [120, 100, 150], calidad: 'triple',
    nota: 'Triple vidrio con laminado acústico y herrajes más robustos, sobre la ventana base.' },
  { id: 'minimalistas', grupo: 'vivienda', nombre: 'Sobrecoste: ventanas minimalistas', ud: 'm²',
    cantidad: S('vidrio'), origen: 'm² de vidrio', precios: [250, 190, 310], calidad: 'minimalistas',
    nota: 'Perfiles mínimos en toda la casa. Casi todas son correderas: en dormitorios aíslan menos del ruido que una oscilobatiente.' },
  { id: 'proteccion', grupo: 'vivienda', nombre: 'Protección solar exterior motorizada', ud: 'm²',
    cantidad: S('proteccion'), origen: 'm² a proteger', precios: [380, 300, 480], calidad: 'proteccion',
    nota: 'Screen ZIP o lamas orientables en fachadas sur y oeste.' },
  { id: 'escalera', grupo: 'vivienda', nombre: 'Escalera y barandillas de vidrio', ud: 'ud',
    cantidad: 1, precios: [18000, 12000, 28000],
    nota: 'Escalera abierta de acero y madera; vidrio en la pasarela de la doble altura.' },
  { id: 'aerotermia', grupo: 'vivienda', nombre: 'Aerotermia + suelo radiante/refrescante + ACS', ud: 'ud',
    cantidad: 1, precios: [27000, 22000, 34000], calidad: 'aerotermia',
    nota: 'Bomba de calor aire-agua, depósito de agua caliente y control por zonas. Unidad exterior silenciosa, lejos de dormitorios y vecinos.' },
  { id: 'fancoils', grupo: 'vivienda', nombre: 'Apoyo de frío (fancoils)', ud: 'ud',
    cantidad: 1, precios: [8000, 4500, 12000], calidad: 'fancoils',
    nota: 'Salón y dormitorios: el suelo refrescante solo no basta en olas de calor.' },
  { id: 'vmc', grupo: 'vivienda', nombre: 'Ventilación con recuperador de calor', ud: 'ud',
    cantidad: 1, precios: [10000, 6000, 12000], calidad: 'vmc',
    nota: 'Doble flujo con filtros y silenciadores; conductos amplios para que no se oiga.' },
  { id: 'tejaSolar', grupo: 'vivienda', nombre: 'Teja solar en el faldón sur', ud: 'm²',
    cantidad: c => c.energia.area, origen: 'Energía (todo el faldón sur o lo que pongas)', precios: [290, 290, 300], calidad: 'tejaSolar',
    // La tecnología se elige en Energía, que es donde cambia lo que produce: la
    // CIGS (102 Wp/m²) cuesta unos 50 €/m² menos en todos los escenarios.
    precio: (c, e, pr) => pr[e] - (c.s.energia.solar.tecnologia === 'cigs' ? CIGS_MENOS : 0),
    nota: 'Teja Borja SOLAR FLAT-5XL, monocristalina (143 Wp/m²) o CIGS (102 Wp/m²), según elijas en Energía. Precio: sobrecoste frente a la teja plana normal, ya incluida en la envolvente.' },
  { id: 'inversor', grupo: 'vivienda', nombre: 'Inversor híbrido con respaldo', ud: 'ud',
    cantidad: 1, precios: [3500, 3500, 4500],
    activa: c => c.si('tejaSolar'),
    nota: 'Trifásico, de 15 kW como máximo (sin permisos de acceso y conexión), con salida de respaldo para los circuitos críticos. Sin teja solar, nada.' },
  { id: 'bateria', grupo: 'vivienda', nombre: 'Batería', ud: 'kWh',
    cantidad: c => c.energia.bateria, origen: 'Energía', precios: [600, 450, 900],
    activa: c => c.si('tejaSolar') && c.si('bateria'),
    nota: 'Litio-ferrofosfato, ampliable por módulos. El tamaño, en Energía. Si no la quieres de momento, quítala en Calidades: el inversor ya la admite.' },
  { id: 'cargadores', grupo: 'vivienda', nombre: 'Cargadores de coche eléctrico', ud: 'ud',
    cantidad: c => c.energia.coches, origen: 'Energía: uno por coche eléctrico', precios: [1500, 900, 2500], calidad: 'cargadores',
    nota: 'Trifásicos de 11 kW con gestión dinámica de potencia y modo solar.' },
  { id: 'electricidad', grupo: 'vivienda', nombre: 'Electricidad, iluminación y red', ud: 'ud',
    cantidad: 1, precios: [32000, 23000, 44000],
    nota: 'Suministro trifásico, cuadro con reserva, LED, red Cat6 con wifi en techo y tubos libres del tejado al cuarto de instalaciones y al garaje.' },
  { id: 'domotica', grupo: 'vivienda', nombre: 'Domótica completa (la montas tú)', ud: 'ud',
    cantidad: 1, precios: [12000, 6000, 25000], calidad: 'domotica',
    nota: 'Material y preinstalación: cableado en estrella al cuadro, neutro en todas las cajas, bus KNX y tubos libres. La programación es tuya.' },
  { id: 'fontaneria', grupo: 'vivienda', nombre: 'Fontanería y saneamiento', ud: 'ud',
    cantidad: 1, precios: [17000, 14000, 22000], nota: 'Agua, desagües, pluviales y arquetas.' },
  { id: 'tabiqueria', grupo: 'vivienda', nombre: 'Tabiquería, techos, acústica y pintura', ud: 'm²',
    cantidad: sup('construida'), origen: 'superficie construida', precios: [125, 95, 160],
    nota: 'Suelo flotante con lámina acústica entre plantas, tabiques de doble placa con lana mineral y puertas macizas.' },
  { id: 'pavimentos', grupo: 'vivienda', nombre: 'Pavimentos interiores', ud: 'm²',
    cantidad: sup('pavimento'), origen: 'superficie útil', precios: [95, 70, 140],
    nota: 'Porcelánico de gran formato o tarima multicapa, compatibles con suelo radiante.' },
  { id: 'carpinteria', grupo: 'vivienda', nombre: 'Carpintería interior y armarios', ud: 'ud',
    cantidad: 1, precios: [30000, 20000, 45000], nota: 'Puertas a techo, armarios empotrados y vestidor.' },
  { id: 'cocina', grupo: 'vivienda', nombre: 'Cocina con electrodomésticos', ud: 'ud',
    cantidad: 1, precios: [35000, 22000, 55000], nota: 'Muebles, encimera, isla y electrodomésticos de gama media-alta.' },
  { id: 'banos', grupo: 'vivienda', nombre: 'Baños completos', ud: 'ud',
    cantidad: 3, precios: [9000, 6000, 14000], nota: 'Planta baja, planta alta y baño principal.' },
  { id: 'banoAccesible', grupo: 'vivienda', nombre: 'Extra: baño de planta baja accesible', ud: 'ud',
    cantidad: 1, precios: [1000, 800, 1500], calidad: 'banoAccesible',
    nota: 'Ducha a ras de suelo, puerta ancha y refuerzos para barras.' },
  { id: 'ascensor', grupo: 'vivienda', nombre: 'Extra: hueco para ascensor futuro', ud: 'ud',
    cantidad: 1, precios: [4000, 3000, 5000], calidad: 'ascensor',
    nota: 'Hueco y foso preparados; el ascensor completo costaría 10.000-25.000 € más.' },
  { id: 'descalcificador', grupo: 'vivienda', nombre: 'Extra: descalcificador', ud: 'ud',
    cantidad: 1, precios: [2000, 1500, 3000], calidad: 'descalcificador',
    nota: 'El agua del Canal es blanda: no suele hacer falta.' },
  { id: 'chimenea', grupo: 'vivienda', nombre: 'Extra: chimenea de leña', ud: 'ud',
    cantidad: 1, precios: [7000, 5000, 10000], calidad: 'chimenea',
    nota: 'Estanca y con toma de aire exterior.' },
  { id: 'lujo', grupo: 'vivienda', nombre: 'Extra: acabados de lujo', ud: 'ud',
    cantidad: 1, precios: [25000, 15000, 50000], calidad: 'lujo',
    nota: 'Partida orientativa para mármol, grifería de diseño y similares.' },
  { id: 'preinstalaciones', grupo: 'vivienda', nombre: 'Preinstalaciones para más adelante', ud: 'ud',
    cantidad: () => 1, origen: 'lo que marcas «Dejar preparado» en Calidades', precios: [0, 0, 0], calculada: true,
    // Sale de preparar.js: el punto medio de cada preinstalación en Recomendada, el mínimo
    // en Contenida y el máximo en Alta (lo calcula presupuesto(), en c.preparado).
    precio: (c, e) => c.preparado[e], activa: c => c.preparadas.length > 0,
    texto: c => c.preparadas.map(p => p.nombre).join(' · '),
    nota: 'Lo que dices que no (o «Opcional») pero quieres poder poner sin obras: tubos, huecos y circuitos que se dejan hechos con la obra abierta.' },
  { id: 'seguridad', grupo: 'vivienda', nombre: 'Seguridad, residuos y control de calidad', ud: '% obra',
    porcentaje: S('seguridad'), nota: 'Seguridad y salud, gestión de residuos, limpieza y ensayos.' },

  // ── 2 · sótano ──
  { id: 'excavacion', grupo: 'sotano', nombre: 'Excavación y transporte a vertedero', ud: 'm³',
    // Con tu levantamiento, el vaciado de verdad: del terreno medido al fondo del sótano,
    // con holgura y taludes (terreno.js). Sin él, a ojo: la superficie del sótano × 5,5 m.
    cantidad: c => (c.tierras ? c.tierras.excavar + c.tierras.desmonte : Math.round(c.sup.sotano * 5.5 / 10) * 10),
    origen: 'sótano × 5,5 m (sin tu levantamiento)',
    origenDe: c => c.tierras && `tu levantamiento: vaciado del sótano con holgura y taludes (${c.tierras.profundidad.media.toFixed(1).replace('.', ',')} m de media)`,
    precios: [22, 18, 28], nota: 'Vaciado de unos 3,5 m de profundidad con taludes.' },
  { id: 'plataforma', grupo: 'sotano', nombre: 'Relleno de la plataforma alrededor de la casa', ud: 'm³',
    cantidad: c => c.tierras?.rellenoPlataforma ?? 0, origen: 'tu levantamiento: allanar alrededor de la casa a la cota que elijas',
    activa: c => !!c.tierras && c.tierras.rellenoPlataforma > 0, precios: [12, 9, 18],
    nota: 'Extender y compactar por tongadas, con la tierra del propio vaciado: subir o allanar la terraza y los caminos de alrededor. El relleno del trasdós de los muros va en la impermeabilización.' },
  { id: 'muros', grupo: 'sotano', nombre: 'Muros de sótano de hormigón armado', ud: 'm²',
    cantidad: c => Math.round(4 * Math.sqrt(c.sup.sotano) * 3.3), origen: 'perímetro × altura',
    precios: [230, 200, 270], nota: 'Junto a medianeras o con agua harían falta muros pantalla, más caros.' },
  { id: 'losa', grupo: 'sotano', nombre: 'Losa de cimentación', ud: 'm²',
    cantidad: sup('sotano'), origen: 'superficie de sótano', precios: [100, 85, 120] },
  { id: 'forjado', grupo: 'sotano', nombre: 'Forjado techo del sótano', ud: 'm²',
    cantidad: sup('sotano'), origen: 'superficie de sótano', precios: [95, 85, 110],
    nota: 'Es la base sobre la que se monta la casa prefabricada.' },
  { id: 'impermeabilizacion', grupo: 'sotano', nombre: 'Impermeabilización y drenaje', ud: 'm²',
    cantidad: c => c.q.muros, origen: 'm² de muros', precios: [50, 40, 60],
    nota: 'Lámina, drenaje perimetral y relleno.' },
  { id: 'acabadosSotano', grupo: 'sotano', nombre: 'Acabados e instalaciones del sótano', ud: 'm²',
    cantidad: sup('sotano'), origen: 'superficie de sótano', precios: [150, 110, 230],
    nota: 'Pavimento, pintura, luz, ventilación del garaje, puerta motorizada, escalera y patio inglés.' },
  { id: 'roca', grupo: 'sotano', nombre: 'Roca o bolos de granito (provisión)', ud: 'ud',
    cantidad: 1, precios: [15000, 15000, 15000],
    nota: 'Hasta tener el geotécnico: en el borde de la sierra puede salir granito. Si el estudio sale limpio, ponla a 0.' },
  { id: 'rampa', grupo: 'sotano', nombre: 'Rampa de acceso al garaje', ud: 'ud',
    cantidad: 1, precios: [25000, 18000, 35000], activa: c => !c.si('montacoches'),
    nota: 'Unos 15-18 m de rampa con muros y drenaje. Desaparece si eliges el montacoches.' },
  { id: 'montacoches', grupo: 'sotano', nombre: 'Montacoches (en vez de rampa)', ud: 'ud',
    cantidad: 1, precios: [30000, 25000, 40000], calidad: 'montacoches',
    nota: 'Plataforma con foso y puerta: libera ≈60 m² de jardín y necesita contrato de mantenimiento.' },
  { id: 'huerto', grupo: 'sotano', nombre: 'Huerto hidropónico: estanterías, canales y luces', ud: 'm²',
    cantidad: c => c.energia.huerto, origen: 'Energía: m² de cultivo', precios: [350, 250, 550], calidad: 'huerto',
    nota: 'Canales NFT de PVC (una lámina de agua con nutrientes por las raíces) o aeroponía, en varias alturas, con LED de cultivo, bombas, depósitos y control de pH y conductividad. Precio orientativo por m² de cultivo.' },
  { id: 'cuartoHuerto', grupo: 'sotano', nombre: 'Cuarto de cultivo: aislamiento, humedad y clima', ud: 'ud',
    cantidad: 1, precios: [4500, 3000, 7000], calidad: 'huerto',
    nota: 'Cerrado y aislado, con barrera de vapor, deshumidificador, extracción, desagüe y toma de agua. Mejor junto al garaje que dentro: los coches no quieren humedad.' },
  { id: 'cuartoIA', grupo: 'sotano', nombre: 'Cuarto de servidores para IA', ud: 'ud',
    cantidad: 1, precios: [6000, 3500, 10000], calidad: 'cuartoIA',
    nota: 'Circuitos trifásicos propios con reserva en el cuadro para la potencia máxima que prevés, split inverter dedicado, rack, SAI y fibra hasta el cuadro de red. Los ordenadores no entran.' },

  // ── 3 · exterior ──
  { id: 'vallado', grupo: 'exterior', nombre: 'Vallado y puertas de parcela', ud: 'ud',
    cantidad: 1, precios: [14000, 10000, 20000], nota: 'Puerta peatonal y puerta de coches motorizada.' },
  { id: 'terraza', grupo: 'exterior', nombre: 'Terraza y pavimentos exteriores', ud: 'm²',
    cantidad: 80, precios: [90, 70, 130] },
  { id: 'jardin', grupo: 'exterior', nombre: 'Jardín y riego automático', ud: 'm²',
    cantidad: c => c.s.supuestos.parcela - c.sup.sotano - c.q.terraza - (c.si('montacoches') ? 0 : 60),
    origen: 'parcela − sótano − terraza − rampa', precios: [30, 20, 45],
    nota: 'Resto de parcela, descontando casa, terraza y unos 60 m² de rampa si no hay montacoches.' },
  { id: 'drenaje', grupo: 'exterior', nombre: 'Drenaje, pluviales e iluminación exterior', ud: 'ud',
    cantidad: 1, precios: [5000, 3000, 8000], nota: 'Piscina no incluida (llevaría IVA del 21 %).' },
];

// Calidades: lo que marques «Sí» entra en el presupuesto; «No» y «Opcional», no.
//  partida:  cuesta lo que esa partida (aunque esté en «No», para que decidas).
//  incluido: va dentro de otra partida y no cambia el total.
//  recomendado: lo que yo marcaría.
export const CALIDADES = [
  { id: 'aerotermia', nombre: 'Aerotermia + suelo radiante/refrescante', partida: 'aerotermia', recomendado: 'si', inicial: 'si',
    porque: 'Calor, frío suave y agua caliente con un solo equipo muy eficiente. En la doble altura, el calor del suelo no se acumula arriba como con aire.' },
  { id: 'fancoils', nombre: 'Apoyo de frío con fancoils', partida: 'fancoils', recomendado: 'si', inicial: 'si',
    porque: 'Con tanto vidrio, el suelo refrescante se queda corto en las olas de calor de Madrid.' },
  { id: 'vmc', nombre: 'Ventilación con recuperador de calor', partida: 'vmc', recomendado: 'si', inicial: 'si',
    porque: 'Aire filtrado sin abrir ventanas (clave para el silencio) y sin perder calor; evita humedad y CO₂ alto en el despacho.' },
  { id: 'tejaSolar', nombre: 'Teja solar en el faldón sur', partida: 'tejaSolar', recomendado: 'si', inicial: 'si',
    porque: 'Cubre buena parte de una casa que gastará mucho: coches, huerto, IA. Cuánto produce y cuánto ahorra, en Energía. Con placas normales se paga antes: la diferencia es la estética.' },
  { id: 'bateria', nombre: 'Batería con respaldo (el tamaño, en Energía)', partida: 'bateria', recomendado: 'si', inicial: 'si',
    porque: 'Por ahorro tarda mucho en pagarse. Compensa por el respaldo en apagones (despacho, red, frigorífico, domótica, servidores). Necesita la teja solar.' },
  { id: 'proteccion', nombre: 'Protección solar exterior motorizada', partida: 'proteccion', recomendado: 'si', inicial: 'si',
    porque: 'Sin ella, los ventanales recalientan la casa en verano. Parar el sol por fuera es mucho más eficaz que una cortina.' },
  { id: 'aleros', nombre: 'Aleros o voladizos a sur', incluido: 'Incluido en la estructura', recomendado: 'si', inicial: 'si',
    porque: 'Sombra en verano, sol en invierno y cero mantenimiento.' },
  { id: 'bajoEmisivo', nombre: 'Vidrio bajo emisivo con control solar', incluido: 'Incluido en las ventanas', recomendado: 'si', inicial: 'si',
    porque: 'Con 80 m² de vidrio, es lo que más decide el confort.' },
  { id: 'minimalistas', nombre: 'Ventanas minimalistas en toda la casa', partida: 'minimalistas', recomendado: 'opcional', inicial: 'si',
    porque: 'Lucen en salón y cocina. Casi todas son correderas: en dormitorios aíslan menos del ruido que una oscilobatiente.' },
  { id: 'triple', nombre: 'Triple vidrio con laminado acústico', partida: 'triple', recomendado: 'si', inicial: 'si',
    porque: 'La Navata es más fría que Madrid y quieres silencio. Contra el ruido manda el laminado acústico y la estanqueidad.' },
  { id: 'acustico', nombre: 'Aislamiento acústico entre plantas y despacho', incluido: 'Incluido en tabiquería', recomendado: 'si', inicial: 'si',
    porque: 'Suelo flotante, tabiques con lana mineral y puertas macizas: la doble altura y las videollamadas propagan mucho el sonido.' },
  { id: 'red', nombre: 'Red cableada y wifi en techo', incluido: 'Incluida en electricidad', recomendado: 'si', inicial: 'si',
    porque: 'Barato en obra, caro y feo después.' },
  { id: 'domotica', nombre: 'Domótica completa (la montas tú)', partida: 'domotica', recomendado: 'si', inicial: 'si',
    porque: 'Lo crítico es la preinstalación: cableado en estrella, neutro en todas las cajas, tubos libres y bus si vas a KNX.' },
  { id: 'cargadores', nombre: 'Dos cargadores con gestión dinámica de potencia', partida: 'cargadores', recomendado: 'si', inicial: 'si',
    porque: 'Trifásicos de 11 kW con modo solar: reparten la potencia con la casa sin subir la potencia contratada.' },
  { id: 'banoAccesible', nombre: 'Baño de planta baja accesible', partida: 'banoAccesible', recomendado: 'si', inicial: 'si',
    porque: 'Ducha a ras de suelo y puerta ancha: podrías vivir en planta baja sin obras.' },
  { id: 'ascensor', nombre: 'Hueco para ascensor futuro', partida: 'ascensor', recomendado: 'opcional', inicial: 'no',
    porque: 'Con dormitorio y baño abajo quizá no haga falta. El ascensor completo cuesta 10.000-25.000 €.' },
  { id: 'montacoches', nombre: 'Montacoches en vez de rampa', recomendado: 'opcional', inicial: 'si',
    coste: (r, e) => r.linea.montacoches.cantidad * r.linea.montacoches.precios[e]
      - r.linea.rampa.cantidad * r.linea.rampa.precios[e] + 60 * r.linea.jardin.precios[e],
    porque: 'Sustituye a la rampa: la cifra es la diferencia, contando los ≈60 m² de jardín que ganas. Necesita mantenimiento.' },
  { id: 'descalcificador', nombre: 'Descalcificador', partida: 'descalcificador', recomendado: 'no', inicial: 'no',
    porque: 'El agua del Canal de Isabel II es blanda.' },
  { id: 'chimenea', nombre: 'Chimenea de leña', partida: 'chimenea', recomendado: 'opcional', inicial: 'no',
    porque: 'Es ambiente, no calefacción: con suelo radiante apenas se usa. Si la quieres, estanca y con toma de aire exterior.' },
  { id: 'lujo', nombre: 'Acabados de lujo (mármol, grifería de diseño)', partida: 'lujo', recomendado: 'no', inicial: 'no',
    porque: 'No mejoran el día a día: mejor invertir en envolvente, sol y aire.' },
  { id: 'unidadExterior', nombre: 'Unidad exterior de aerotermia silenciosa', incluido: 'Incluida en la aerotermia', recomendado: 'si', inicial: 'si',
    porque: 'Modelo de bajo ruido, lejos de dormitorios y del vecino: en una urbanización tranquila se nota.' },
  { id: 'radon', nombre: 'Protección frente al radón', incluido: 'Incluida en la losa y la impermeabilización', recomendado: 'si', inicial: 'si',
    porque: 'Galapagar es zona II de radón (CTE DB HS6): barrera bajo la losa y por los muros, y además cámara ventilada o despresurización del terreno. En un sótano con gimnasio y huerto es lo que mantiene sano el aire.' },
  { id: 'huerto', nombre: 'Huerto hidropónico en el sótano', recomendado: 'si', inicial: 'si',
    coste: (r, e) => r.linea.huerto.cantidad * r.linea.huerto.efectivo[e] + r.linea.cuartoHuerto.efectivo[e],
    porque: 'Verdura de hoja todo el año a un paso de la cocina. Gasta mucha luz: en Energía ves cuántos m² necesitas para lo que coméis y lo que cuesta cada kilo.' },
  { id: 'cuartoIA', nombre: 'Cuarto de servidores para IA', partida: 'cuartoIA', recomendado: 'si', inicial: 'si',
    porque: 'Preparado en obra cuesta poco: circuitos con reserva, frío y tubos. Hacerlo después obliga a abrir paredes y cambiar el cuadro.' },
];

// Tipos de estancia, para colores y comprobaciones del plano.
export const TIPOS = {
  estar: 'Estar',
  dormir: 'Dormitorio',
  bano: 'Baño',
  servicio: 'Servicio',
  circulacion: 'Paso',
  garaje: 'Garaje',
  hueco: 'Hueco (doble altura)',
};

// Distribución de partida. Coordenadas en metros, interior de la casa:
// x a lo largo (0 = extremo del salón), y a lo ancho (0 = fachada sur).
// Respeta los m² del programa: 122 en planta baja y 89 en planta alta (211 útiles).
const e = (id, nombre, tipo, x, y, w, h) => ({ id, nombre, tipo, x, y, w, h });

export const PLANO = {
  plantas: [
    { id: 'sotano', nombre: 'Sótano', estancias: [
      e('s1', 'Garaje', 'garaje', 0, 0, 6, 7.5),
      e('s2', 'Instalaciones', 'servicio', 6, 0, 4, 2.5),
      e('s3', 'Lavandería y tendedero', 'servicio', 6, 2.5, 4, 2.5),
      e('s4', 'Escalera y vestíbulo', 'circulacion', 6, 5, 4.8, 2.5),
      e('s5', 'Servidores (IA)', 'servicio', 10, 0, 1.6, 5),
      e('s6', 'Gimnasio', 'estar', 11.6, 0, 5.2, 4),
      e('s7', 'Cuarto de cultivo (huerto)', 'servicio', 11.6, 4, 5.2, 3.5),
    ] },
    { id: 'baja', nombre: 'Planta baja', estancias: [
      e('b1', 'Salón (doble altura)', 'estar', 0, 0, 6, 7.5),
      e('b2', 'Cocina-comedor', 'estar', 6, 0, 7, 5),
      e('b3', 'Dormitorio', 'dormir', 13, 0, 3, 5),
      e('b4', 'Escalera y distribuidor', 'circulacion', 6, 5, 4.8, 2.5),
      e('b5', 'Despensa', 'servicio', 10.8, 5, 1.6, 2.5),
      e('b6', 'Recibidor', 'circulacion', 12.4, 5, 2.4, 2.5),
      e('b7', 'Baño accesible', 'bano', 14.8, 5, 2, 2.5),
    ] },
    { id: 'alta', nombre: 'Planta alta', estancias: [
      e('a1', 'Hueco del salón', 'hueco', 0, 0, 6, 5),
      e('a1b', 'Hueco del salón', 'hueco', 0, 5, 4.8, 2.5),
      e('a2', 'Despacho (2 personas)', 'estar', 6, 0, 4, 5),
      e('a3', 'Dormitorio principal', 'dormir', 10, 0, 3.2, 5),
      e('a4', 'Dormitorio 2', 'dormir', 13.2, 0, 2.2, 5),
      e('a5', 'Dormitorio 3', 'dormir', 15.4, 0, 2.2, 5),
      e('a6', 'Pasarela y escalera', 'circulacion', 4.8, 5, 4.8, 2.5),
      e('a7', 'Vestidor', 'servicio', 9.6, 5, 2.4, 2.5),
      e('a8', 'Baño principal', 'bano', 12, 5, 3.2, 2.5),
      e('a9', 'Baño', 'bano', 15.2, 5, 2, 2.5),
    ] },
  ],
};

// Lo que hay que ir haciendo, por fases.
export const PASOS = [
  { fase: 'Parcela y normativa', pasos: [
    { id: 'cedula', titulo: 'Información urbanística (cédula)',
      detalle: 'Por escrito al Ayuntamiento (Urbanismo). Confirma ordenanza, edificabilidad, ocupación, altura, retranqueos, cubierta y materiales. Lo que dice, en Resumen › Superficies y normativa.' },
    { id: 'topografia', titulo: 'Levantamiento topográfico',
      detalle: 'Con la app de topografía de al lado: cotas, árboles y fotos. El arquitecto lo necesitará para el encaje y el vaciado.' },
    { id: 'geotecnico', titulo: 'Estudio geotécnico',
      detalle: 'Unos 1.500-3.000 €. Dice si hay roca o agua bajo el sótano, cuánto cuesta excavar y cómo cimentar. Con sótano, es lo primero: la roca puede mover el presupuesto decenas de miles de euros.' },
    { id: 'acometidas', titulo: 'Comprobar acometidas',
      detalle: 'Agua del Canal, saneamiento y luz trifásica: distancia a las redes y coste de enganche.' },
    { id: 'arboles', titulo: 'Árboles: qué se queda y qué no',
      detalle: 'Talar o trasplantar necesita licencia; pueden condicionar dónde va la casa.' },
  ] },
  { fase: 'Diseño y presupuesto', pasos: [
    { id: 'programa', titulo: 'Cerrar programa y distribución',
      detalle: 'En el plano de esta app: estancias, superficies y orientación.' },
    { id: 'sistema', titulo: 'Elegir sistema prefabricado',
      detalle: 'Panel de hormigón, CLT o entramado de madera. Para el silencio, mejor masa: hormigón o CLT.' },
    { id: 'ofertas', titulo: 'Pedir tres ofertas con las mismas partidas',
      detalle: 'Comprueba qué deja fuera el «llave en mano»: sótano, licencias, acometidas, urbanización, cocina.' },
    { id: 'arquitecto', titulo: 'Elegir arquitecto',
      detalle: 'Proyecto básico, de ejecución y dirección de obra. Algunos fabricantes incluyen parte.' },
    { id: 'anteproyecto', titulo: 'Anteproyecto',
      detalle: 'Encaje en la parcela con los retranqueos, cubierta inclinada de 20 a 45° (una o dos aguas, o volúmenes con faldones a distinta altura) con un faldón grande hacia el sur para la teja solar.' },
    { id: 'energia', titulo: 'Cerrar la energía: tejado, batería, huerto e IA',
      detalle: 'En Energía: cuánto gastas, cuánto da el tejado y qué potencia contratar. Al instalador, el cuadro con reserva para el clúster y el huerto, y tubos libres del tejado al cuarto de instalaciones.' },
  ] },
  { fase: 'Financiación', pasos: [
    { id: 'hipoteca', titulo: 'Hipoteca de autopromotor',
      detalle: 'Pagan por certificaciones de obra; el fabricante cobra buena parte antes del montaje. Cuadra los calendarios antes de firmar.' },
  ] },
  { fase: 'Licencias', pasos: [
    { id: 'basico', titulo: 'Proyecto básico y licencia de obra',
      detalle: 'Pagas ICIO y tasas. Pide la bonificación del ICIO de la parte solar.' },
    { id: 'ejecucion', titulo: 'Proyecto de ejecución',
      detalle: 'Con estudio de seguridad y salud y plan de control de calidad.' },
    { id: 'seguros', titulo: 'Seguros de obra',
      detalle: 'Todo riesgo de construcción. El decenal no es obligatorio si eres autopromotor de tu vivienda.' },
  ] },
  { fase: 'Obra', pasos: [
    { id: 'sotano', titulo: 'Excavación y sótano',
      detalle: '3-4 meses, mientras se fabrica la casa.' },
    { id: 'montaje', titulo: 'Montaje de la casa', detalle: '2-6 semanas.' },
    { id: 'instalaciones', titulo: 'Instalaciones y acabados',
      detalle: '4-6 meses: aerotermia, suelo radiante, ventilación, electricidad trifásica, domótica y teja solar.' },
    { id: 'autoconsumo', titulo: 'Legalizar el autoconsumo',
      detalle: 'Hasta 15 kW, trámite simplificado. Comercializadora con compensación y batería virtual.' },
  ] },
  { fase: 'Final', pasos: [
    { id: 'ocupacion', titulo: 'Certificado final y primera ocupación', detalle: 'Lo tramita la dirección de obra con el Ayuntamiento.' },
    { id: 'obraNueva', titulo: 'Declaración de obra nueva',
      detalle: 'Notaría, Registro y AJD; después, alta en Catastro.' },
    { id: 'suministros', titulo: 'Contratar suministros definitivos', detalle: 'Agua, luz y telecomunicaciones.' },
  ] },
];
