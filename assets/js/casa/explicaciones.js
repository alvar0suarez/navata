// explicaciones.js — qué compras en cada escenario, partida a partida, y qué ganas
// o pierdes con cada calidad. Solo texto: los precios viven en modelo.js.
//
// Calidades y escenarios son dos cosas distintas:
//  · Calidades: QUÉ entra en la casa (fancoils sí o no, batería sí o no…).
//  · Escenario: a qué NIVEL se hace lo que entra (Contenida, Recomendada, Alta).
// Por eso ninguna partida vale 0 € en un escenario: si algo no se quiere, se
// quita en Calidades, y el ahorro se ve en todos los escenarios a la vez.

// El orden en que se leen, de menos a más. En modelo.js van [rec, cont, alta].
export const ORDEN = [1, 0, 2];

export const IDEA_ESCENARIO = {
  cont: 'Lo necesario, bien resuelto: materiales de gama media de marcas conocidas y la envolvente que pide la norma, con poco margen. Lo que se puede añadir después sin obra se deja sencillo.',
  rec: 'Donde se nota cada día, mejor: más aislamiento y estanqueidad, ventanas y vidrios de gama alta, silencio, aire limpio y sol controlado. Acabados sobrios y duraderos: tu «lujo silencioso».',
  alta: 'Lo mejor razonable en todo: nivel Passivhaus, carpinterías y acabados de primeras marcas y más automatización. Se nota en los detalles y en el precio, poco en la factura.',
};

// Por partida: lo que compras en cada escenario, lo que de verdad cambia (clave)
// y lo que dice la norma (norma), si dice algo.
export const NIVELES = {
  // ── vivienda ──
  estructura: {
    cont: 'Sistema industrializado de serie: muro de hormigón armado de 12-16 cm con unos 10 cm de aislamiento por dentro y placa de yeso, forjados de placa alveolar y cubierta inclinada de teja sobre tablero aislado. Fachada revocada. Cumple el CTE con poco margen (muro ≈ 0,30 W/m²K).',
    rec: 'El mismo sistema con más masa y el aislamiento por fuera: muro de 16-20 cm y SATE de 10-12 cm de lana de roca con revoco mineral. Sin puentes térmicos y con prueba de estanqueidad (n50 ≤ 1). Muro ≈ 0,20 W/m²K: la casa tarda horas en enfriarse o calentarse.',
    alta: 'Nivel Passivhaus: hormigón de 20 cm o madera contralaminada (CLT) con 16-20 cm de aislamiento, n50 ≤ 0,6, detalles certificados y parte de la fachada chapada en piedra natural. Muro ≈ 0,15 W/m²K.',
    clave: 'Es lo único que no se cambia nunca: decide el confort, la factura y el silencio durante 50 años. Si hay que recortar, mejor en acabados que aquí.',
    norma: 'Ordenanza: fachada de piedra natural o revoco entre blanco y ocre, nada de ladrillo visto. El hormigón tintado y visto de algunas casas prefabricadas no vale tal cual: hay que revocarlo o chaparlo.',
  },
  ventanas: {
    cont: 'PVC de 5 cámaras (70 mm) o aluminio con rotura de puente térmico de gama media, lacado. Doble vidrio laminado bajo emisivo (4+4/14/3+3). Uw ≈ 1,3 W/m²K. Correderas de serie en los paños grandes: dejan pasar algo de aire y de ruido.',
    rec: 'Aluminio con rotura de puente térmico de gama alta (Cortizo, Technal, Schüco), lacado oscuro. Oscilobatientes y elevadoras con cierre en todo el perímetro, clase 4 al aire. Vidrio bajo emisivo con control solar. Uw ≈ 1,0.',
    alta: 'Madera por dentro y aluminio por fuera (Internorm, Rubner) o aluminio de altas prestaciones con herrajes ocultos. Uw ≈ 0,8. Cálida al tacto y sin mantenimiento por fuera.',
    clave: 'Con 80 m² de vidrio, por la ventana se pierde por m² cuatro o cinco veces más calor que por el muro. Lo que más cuenta es lo bien que cierra, no el perfil.',
    norma: 'Ordenanza: prohibido el aluminio en su color natural. Lacado o anodizado en color, PVC o madera, sí.',
  },
  triple: {
    cont: 'Triple vidrio bajo emisivo normal (4/14/4/14/4, Ug ≈ 0,6). Aísla más del frío, sin mejora acústica especial.',
    rec: 'Triple vidrio con una luna laminada acústica: Ug ≈ 0,6 y unos 40 dB de aislamiento. Herrajes reforzados por el peso.',
    alta: 'Triple vidrio con dos laminados acústicos de distinto grosor y gas kriptón: Ug ≈ 0,5 y 43-45 dB.',
    clave: 'Ganas: la mitad de pérdidas por el vidrio que con doble, nada de frío junto al ventanal y más silencio. Pierdes: un 50 % más de peso y algo menos de luz y de sol de invierno.',
  },
  minimalistas: {
    cont: 'Corredera de perfil reducido de un fabricante nacional, con el marco escondido en suelo y techo y unos 25 mm de perfil a la vista.',
    rec: 'Sistema minimalista de gama alta: hojas de hasta 3 × 3 m, rodamientos de acero y motor en las más pesadas.',
    alta: 'Marcas especialistas (Keller, Panoramah!, Vitrocsa, Sky-Frame): unos 20 mm de perfil, hojas de hasta 6 m y esquinas de vidrio sin perfil.',
    clave: 'Luce en el salón y la cocina, que dan al jardín. En los dormitorios aísla peor del ruido que una oscilobatiente: se puede poner solo abajo.',
  },
  proteccion: {
    cont: 'Estor screen exterior con guías de cable, o persiana de lama térmica motorizada. Tapa el sol, pero con viento fuerte hay que subirlo.',
    rec: 'Screen ZIP: la tela va atrapada en la guía y aguanta viento fuerte. Motor con sensor de sol y viento conectado a la domótica. Con el sol tapado se sigue viendo fuera.',
    alta: 'Lamas orientables motorizadas (brise-soleil): regulan luz y vistas grado a grado y duran décadas.',
    clave: 'Parado por fuera, el sol no llega a calentar el vidrio: entran unos 3 de cada 4 vatios menos. Una cortina por dentro para mucho menos, porque el calor ya está en casa.',
  },
  escalera: {
    cont: 'Zanca metálica con peldaño de madera o porcelánico y barandilla de vidrio con perfil en U.',
    rec: 'Acero y madera maciza, con peldaños volados o zanca central. Vidrio laminado sin perfil a la vista en la pasarela de la doble altura.',
    alta: 'Escalera a medida de hormigón o de chapa de acero plegada, vidrio empotrado en el suelo y pasamanos y luz integrados.',
  },
  aerotermia: {
    cont: 'Bomba de calor aire-agua de marca (Daikin, Panasonic, Mitsubishi) de 12-14 kW, depósito de agua caliente de 200-250 L y suelo radiante con un termostato por zona.',
    rec: 'Bomba con gas R290 (propano: más eficiente y fuera de los gases que se van prohibiendo), unidad exterior de bajo ruido, depósito de 300 L y termostato con sonda de humedad en cada estancia, para refrescar sin que el suelo condense.',
    alta: 'Equipo de gama alta (Vaillant, Viessmann) con depósito de inercia, control de cada estancia por KNX y aprovechamiento del calor del cuarto de servidores.',
    clave: 'Un SCOP de 4 son 4 kWh de calor por cada kWh de luz. Entre gamas cambian el ruido, la regulación y la vida útil más que el consumo.',
  },
  fancoils: {
    cont: 'Dos fancoils, de conductos o de pared, en el salón y en el dormitorio principal, con agua fría de la misma aerotermia.',
    rec: 'Fancoils de conductos en el salón y en todos los dormitorios, escondidos en el falso techo de un baño o del pasillo.',
    alta: 'Conductos a todas las estancias con rejillas lineales y control de cada una por separado.',
    clave: 'El suelo refrescante quita 2-3 °C y no seca el aire. En olas de calor de más de 38 °C, con mucho vidrio, no llega. Ponerlo después cuesta el doble y se ve.',
  },
  vmc: {
    cont: 'Recuperador de doble flujo centralizado de serie (recupera ≈ 80 % del calor), conductos de plástico y filtros básicos.',
    rec: 'Recuperador de alta eficiencia (≈ 90 %) con bypass para las noches de verano, filtro fino para polen y polvo, silenciadores y conductos en estrella: no se oye ni pasa el ruido de un cuarto a otro.',
    alta: 'El mismo, entálpico (recupera también la humedad) y con sensores de CO₂ y humedad que suben el caudal donde hace falta.',
    clave: 'Una casa estanca necesita aire nuevo sin abrir ventanas. Sin recuperador, ese aire entra frío en invierno y el calor se va con el que sale.',
  },
  tejaSolar: {
    cont: 'La misma teja solar que en Recomendada: es el mismo producto. Para gastar menos, en Energía elige la versión CIGS (102 Wp/m², unos 50 €/m² menos) o placas normales sobre la teja.',
    rec: 'Teja cerámica Borja SOLAR FLAT-5XL monocristalina: 143 Wp/m², con el vidrio negro integrado en la teja plana. Desde la calle se ve como un tejado negro liso.',
    alta: 'La misma teja con protecciones y monitorización por cada cadena de tejas, y tejas de repuesto para cambiar alguna rota.',
    clave: 'Con placas normales sobre la teja, la misma potencia costaría la mitad: lo que pagas de más es que no se vea. Lo que produce y lo que ahorra, en Energía.',
    norma: 'Ordenanza: teja cerámica o pizarra. La FLAT-5XL es teja cerámica con el módulo encima: confírmalo con el Ayuntamiento antes del proyecto.',
  },
  inversor: {
    cont: 'Híbrido trifásico de 10-15 kW (Huawei, Fronius, SMA) con salida de respaldo para lo crítico: nevera, red, despacho y domótica.',
    rec: 'Híbrido trifásico de 10-15 kW (Huawei, Fronius, SMA) con salida de respaldo para lo crítico: nevera, red, despacho y domótica.',
    alta: 'El mismo con respaldo de toda la casa: un conmutador automático pasa a la batería en milésimas de segundo y no se apaga nada.',
  },
  bateria: {
    cont: 'Litio-ferrofosfato (LFP) de baja tensión por módulos, de marca sencilla. Cumple, pero carga y descarga más despacio.',
    rec: 'LFP de alto voltaje modular (BYD, Huawei): rápida, ampliable de 5 en 5 kWh y con 10 años de garantía.',
    alta: 'LFP de gama alta con más ciclos y 15 años de garantía, integrada con el respaldo de toda la casa.',
    clave: 'Por ahorro tarda mucho en pagarse; compensa por los apagones y por el clúster. Se puede añadir más tarde: el inversor ya la admite y cada año bajan de precio.',
  },
  cargadores: {
    cont: 'Cargador de 7,4-11 kW con control por app, sin gestión de la potencia de la casa: hay que vigilar no pasarse de la contratada.',
    rec: '11 kW trifásico con medidor en el cuadro: reparte la potencia con la casa al momento y carga con el sol que sobra.',
    alta: 'El mismo en poste o con cable largo, preparado para carga bidireccional (el coche como batería de la casa).',
  },
  electricidad: {
    cont: 'Instalación trifásica según el reglamento, mecanismos de gama media, focos LED, de 1 a 4 enchufes por estancia y red cableada solo a los puntos principales.',
    rec: 'Cuadro grande con reserva para el huerto, el clúster y los coches, protecciones superinmunizadas, mecanismos de gama alta (Jung, Gira), LED regulables con buen color y cable de red a cada estancia, con wifi en el techo.',
    alta: 'Iluminación de diseño con perfiles empotrados y escenas, mecanismos de lujo, fibra al despacho y un SAI para la red y la domótica.',
  },
  domotica: {
    cont: 'La preinstalación bien hecha (cableado en estrella, neutro en todas las cajas, tubos libres) y relés inalámbricos con Home Assistant. Barato y suficiente.',
    rec: 'Bus KNX para luces, persianas y clima de cada estancia, con los actuadores en el cuadro y Home Assistant encima. No depende del wifi y dura décadas.',
    alta: 'KNX completo con detectores de presencia en todas las estancias, pantallas, control de accesos y audio en varias estancias.',
    clave: 'Lo que no se puede añadir después es el cableado. La programación es tuya en los tres.',
  },
  fontaneria: {
    cont: 'Tubería multicapa, desagües y bajantes de PVC, y pluviales a la red o a un pozo.',
    rec: 'Bajantes insonorizadas junto a los dormitorios, retorno de agua caliente (sale caliente al momento) y llave de corte en cada baño.',
    alta: 'Además, depósito de pluviales de 5-10 m³ para el riego y agua filtrada en la cocina.',
  },
  tabiqueria: {
    cont: 'Tabique de placa de yeso sencilla con lana mineral, techos de placa y pintura plástica. Entre dormitorios se oye una conversación en voz alta.',
    rec: 'Doble placa por cara con 70 mm de lana mineral en dormitorios y despacho (≈ 50 dB), suelo flotante con lámina anti-impacto entre plantas y puertas macizas con burlete.',
    alta: 'Doble tabique en el despacho y el dormitorio principal (≈ 60 dB), techo acústico en el salón de doble altura y pintura de gama alta.',
    clave: 'Con una doble altura y videollamadas, el ruido es lo que más se nota a diario. En obra cuesta poco; después, mucho.',
  },
  pavimentos: {
    cont: 'Porcelánico de formato medio (60×60, o 20×120 imitación madera) de gama media.',
    rec: 'Porcelánico de gran formato (120×120) con pocas juntas, o tarima multicapa de roble con 3-4 mm de capa noble, apta para suelo radiante.',
    alta: 'Porcelánico extragrande, microcemento o tarima de roble en espiga o de tabla ancha con 6 mm de capa noble (se puede lijar varias veces).',
    clave: 'Con suelo radiante, el porcelánico transmite mejor el calor; la madera es más cálida al pisarla y más blanda.',
  },
  carpinteria: {
    cont: 'Puertas lacadas semimacizas de altura normal (2,03 m) y armarios con frentes lisos.',
    rec: 'Puertas macizas hasta el techo con bisagras ocultas y burlete, armarios a medida con el interior completo y vestidor.',
    alta: 'Puertas enrasadas con la pared, sin marco a la vista, madera natural y armarios con luz interior.',
  },
  cocina: {
    cont: 'Muebles de gama media lacados o laminados, encimera de cuarzo compacto y electrodomésticos de gama media.',
    rec: 'Muebles de gama media-alta con isla, encimera sinterizada (aguanta calor y cortes), inducción con extractor integrado y electrodomésticos de gama alta.',
    alta: 'Cocina de diseño de primera marca y electrodomésticos de gama superior.',
  },
  banos: {
    cont: 'Sanitarios de marca, plato de ducha de resina, mampara y porcelánico en la zona de ducha.',
    rec: 'Inodoro suspendido (se limpia por debajo), ducha a ras de suelo con sumidero lineal, grifo termostático empotrado y porcelánico en toda la pared de la ducha.',
    alta: 'Grifería de diseño, piedra natural o sinterizada, bañera exenta en el principal y toallero eléctrico.',
  },
  banoAccesible: {
    cont: 'Plato extraplano y puerta de 80 cm.',
    rec: 'Ducha a ras de suelo, puerta corredera de 90 cm y refuerzos en la pared para poner barras.',
    alta: 'Además, lavabo sin pie para acercarse en silla e inodoro más alto.',
  },
  ascensor: {
    cont: 'Hueco y foso para un ascensor pequeño (una persona y una silla).',
    rec: 'Hueco y foso para un ascensor de 3-4 personas sin cuarto de máquinas.',
    alta: 'Hueco amplio y acabado, listo para meter la cabina.',
    clave: 'Mientras no haya ascensor, el hueco sirve de armario o despensa.',
  },
  descalcificador: {
    cont: 'Descalcificador de resina básico.',
    rec: 'Volumétrico de doble botella: no se queda sin agua blanda mientras se regenera.',
    alta: 'Además, filtro de sedimentos y ósmosis en la cocina.',
    clave: 'Con agua blanda casi nunca hace falta: gasta sal y agua.',
  },
  chimenea: {
    cont: 'Hogar de leña estanco (cassette) en un hueco revestido.',
    rec: 'Chimenea estanca de diseño, con toma de aire exterior y salida de humos aislada.',
    alta: 'Chimenea de autor, suspendida o de tres caras.',
    clave: 'En una casa estanca, una chimenea sin toma de aire propia roba aire a la ventilación y puede revocar humo.',
  },
  lujo: {
    cont: 'Algún detalle: piedra en el baño principal.',
    rec: 'Piedra en baños y escalera, grifería de diseño.',
    alta: 'Piedra natural en los suelos principales, grifería y luminarias de autor.',
  },
  preinstalaciones: {
    cont: 'Lo que marcas «Dejar preparado», con lo justo de cada preinstalación: los tubos, los huecos y la reserva en el cuadro.',
    rec: 'Lo que marcas «Dejar preparado», con tubos, huecos y circuitos como los pondría un buen instalador.',
    alta: 'Lo mismo con holgura: tubos más gruesos, más reserva en el cuadro y huecos más grandes para lo que venga.',
    clave: 'Con la obra abierta, un tubo es un tubo; con la casa hecha, es abrir paredes, techos y cambiar el cuadro.',
  },
  seguridad: {
    cont: 'Seguridad y salud, gestión de residuos, limpieza y ensayos del control de calidad.',
    rec: 'Seguridad y salud, gestión de residuos, limpieza y ensayos del control de calidad.',
    alta: 'Seguridad y salud, gestión de residuos, limpieza y ensayos del control de calidad.',
    clave: 'Lo exige la ley y no cambia con la gama: crece con lo que cuesta la obra.',
  },

  // ── sótano ──
  excavacion: {
    cont: 'Vaciado con retroexcavadora en tierra o jabre (granito descompuesto) y transporte a un vertedero cercano.',
    rec: 'Lo mismo con algo de roca que se rompe con la cuchara y taludes más tendidos.',
    alta: 'Vertedero más lejos y más maquinaria. La roca dura va aparte, en su provisión.',
    clave: 'En tierra se excava con retro; en granito sano hace falta martillo hidráulico o microvoladura, y el m³ cuesta tres a cinco veces más. Por eso el geotécnico es lo primero.',
  },  plataforma: {
    cont: 'La tierra del vaciado, extendida y compactada con la máquina de la obra alrededor de la casa.',
    rec: 'Lo mismo por tongadas de 30 cm bien compactadas, con su pendiente para que el agua se aleje de la casa.',
    alta: 'Con ensayos de compactación y una capa de grava drenante bajo la terraza.',
    clave: 'Subir la casa sobre la rasante pide rellenar alrededor; con la tierra del propio sótano, sale casi gratis y te ahorras camiones.',
  },

  muros: {
    cont: 'Muro de hormigón armado de 30 cm encofrado a dos caras.',
    rec: '30 cm con hormigón hidrófugo y banda hidroexpansiva en las juntas: no entra agua por donde se paró el hormigonado.',
    alta: '35 cm, más armadura y la cara de dentro lista para dejarla vista.',
    clave: 'Pegado a una medianera o con agua en el terreno harían falta muros pantalla o bataches, mucho más caros.',
  },
  losa: {
    cont: 'Losa de hormigón armado de unos 50 cm sobre hormigón de limpieza.',
    rec: 'Losa sobre encachado drenante, con lámina antirradón continua con la de los muros.',
    alta: 'Además, aislamiento bajo la losa para poder calentar el gimnasio y el huerto.',
    norma: 'Galapagar es zona II de radón (CTE DB HS6): hace falta barrera y, además, cámara ventilada o despresurización del terreno. Con sótano, la barrera va en losa y muros.',
  },
  forjado: {
    cont: 'Placa alveolar o losa maciza de hormigón como techo del sótano.',
    rec: 'Losa maciza con aislamiento y lámina acústica: el garaje y el gimnasio no se oyen arriba.',
    alta: 'Losa con los pasos de instalaciones dejados y el techo visto acabado.',
  },
  impermeabilizacion: {
    cont: 'Lámina bituminosa, lámina de nódulos y tubo de drenaje al pie del muro.',
    rec: 'Doble lámina de betún modificado, drenaje con grava y geotextil, y barrera antirradón soldada a la de la losa.',
    alta: 'Membrana bentonítica o de PVC con garantía y drenaje registrable para limpiarlo.',
    clave: 'Un sótano con humedad no se arregla bien desde dentro. Aquí no se recorta.',
  },
  acabadosSotano: {
    cont: 'Hormigón pulido, pintura, luz LED estanca, ventilación del garaje, puerta seccional motorizada y patio inglés.',
    rec: 'Resina en el suelo del garaje, tabiques y techos de placa en el gimnasio y los cuartos, y buena luz.',
    alta: 'Acabados de vivienda en el gimnasio y la sauna, y puerta de garaje enrasada con la fachada.',
  },
  roca: {
    cont: 'Provisión para picar granito con martillo hidráulico, hasta tener el geotécnico.',
    rec: 'Provisión para picar granito con martillo hidráulico, hasta tener el geotécnico.',
    alta: 'Provisión para picar granito con martillo hidráulico, hasta tener el geotécnico.',
    clave: 'Si el geotécnico confirma roca bajo todo el sótano, súbela a 30.000-50.000 €. Si sale limpio, ponla a 0.',
  },
  rampa: {
    cont: 'Rampa de hormigón peinado con muros a los lados.',
    rec: 'La misma con canaleta abajo, para que el agua de lluvia no entre en el garaje.',
    alta: 'Con pavimento calefactado, que no se hiela en invierno.',
    clave: 'Ocupa unos 60 m² de jardín y en invierno puede helar.',
  },
  montacoches: {
    cont: 'Plataforma hidráulica para un coche, con foso y puerta.',
    rec: 'Plataforma con tapa transitable: cuando baja, arriba queda suelo o jardín.',
    alta: 'Plataforma más rápida o de dos coches, con la tapa pavimentada a juego.',
    clave: 'Libera unos 60 m² de jardín; necesita revisión anual y, si se avería, el coche se queda dentro o fuera.',
  },
  huerto: {
    cont: 'Estanterías con canales NFT de PVC, LED de cultivo de serie, bombas y depósito.',
    rec: 'Canales NFT o aeroponía en varias alturas, LED de cultivo de alta eficiencia y control de pH y conductividad.',
    alta: 'Sistema comercial automatizado que dosifica nutrientes y riega solo.',
  },
  cuartoHuerto: {
    cont: 'Cerramiento aislado con barrera de vapor, extractor y desagüe.',
    rec: 'Además, deshumidificador fijo y toma de agua.',
    alta: 'Clima propio con bomba de calor que aprovecha el calor de las luces.',
  },
  cuartoIA: {
    cont: 'Circuitos propios con reserva en el cuadro y un split para sacar el calor.',
    rec: 'Circuitos trifásicos con reserva hasta la potencia máxima prevista, split inverter propio, rack, SAI y fibra al cuadro de red.',
    alta: 'Además, frío por agua desde la aerotermia y el calor de los equipos aprovechado para el agua caliente o el suelo.',
  },

  // ── exterior ──
  vallado: {
    cont: 'Murete de bloque chapado de piedra de 0,80 m con malla o verja encima hasta 2 m, y puerta corredera motorizada de serie.',
    rec: 'Murete chapado de granito con verja de lamas de acero lacado, puerta corredera y peatonal a juego y videoportero.',
    alta: 'Muro de mampostería de piedra con celosía de acero o madera y puertas a medida.',
    norma: 'Ordenanza: parte maciza de 0,80 m de piedra natural (o chapado de piedra) y el resto, hasta 2 m, permeable de madera o metal.',
  },
  terraza: {
    cont: 'Porcelánico antideslizante para exterior sobre solera.',
    rec: 'Porcelánico de 2 cm sobre plots: el agua cuela por las juntas y se levanta para registrar.',
    alta: 'Granito flameado o tarima de madera tropical o tratada.',
  },
  jardin: {
    cont: 'Césped en rollo y riego por aspersión.',
    rec: 'Jardín mediterráneo de poco riego (aromáticas, gramíneas, pradera seca y árboles de sombra) con goteo por sectores.',
    alta: 'Proyecto de paisajista, árboles grandes e iluminación.',
    clave: 'El césped gasta mucha agua y pide trabajo cada semana; un jardín de secano bien elegido apenas pide nada.',
  },
  drenaje: {
    cont: 'Arquetas, pluviales y unos pocos puntos de luz.',
    rec: 'Drenaje perimetral, pluviales a depósito o a pozo filtrante y luz de paso.',
    alta: 'Además, iluminación de jardín con escenas.',
  },
};

// Por calidad: qué ganas y qué pierdes. «de» dice en qué partida va lo que se
// incluye en otra, para enseñar cómo cambia en cada escenario.
export const DECISIONES = {
  aerotermia: { gana: 'Un solo equipo para calor, frío suave y agua caliente; sin gas ni humos. El suelo radiante da un calor uniforme y silencioso.', pierde: 'Más inversión que una caldera, y el suelo radiante tarda horas en reaccionar.' },
  fancoils: { gana: 'Frío de verdad y aire seco en las olas de calor, con la misma máquina.', pierde: 'Un ruido leve de ventilador y falso techo para los conductos.' },
  vmc: { gana: 'Aire filtrado sin abrir ventanas, sin perder calor y sin CO₂ alto en el despacho.', pierde: 'Conductos por el techo y cambiar filtros dos veces al año.' },
  tejaSolar: { gana: 'Buena parte de lo que gastas, sin que se vea ninguna placa.', pierde: 'Cuesta el doble que placas normales para la misma potencia.' },
  bateria: { gana: 'Luz en los apagones y el sol de mediodía para la noche.', pierde: 'Tarda mucho en pagarse; se puede añadir más tarde.' },
  proteccion: { gana: 'Ventanales sin que la casa se recaliente en verano.', pierde: 'Motores y telas que algún día habrá que cambiar.' },
  aleros: { gana: 'Sombra en verano y sol en invierno, gratis y para siempre.', pierde: 'Casi nada: marcan algo la fachada.', de: 'estructura' },
  bajoEmisivo: { gana: 'Menos frío junto al vidrio y menos calor del sol en verano.', pierde: 'Algo menos de sol en invierno.', de: 'ventanas' },
  minimalistas: { gana: 'Vidrio casi sin marco: el jardín entra en casa.', pierde: 'Son correderas: cierran algo peor contra el aire y el ruido.' },
  triple: { gana: 'La mitad de pérdidas por el vidrio y más silencio.', pierde: 'Más peso y algo menos de luz.' },
  acustico: { gana: 'Silencio entre plantas y en el despacho.', pierde: 'Tabiques algo más gruesos.', de: 'tabiqueria' },
  red: { gana: 'Internet estable en cada estancia, sin depender del wifi.', pierde: 'Nada: en obra es barato.', de: 'electricidad' },
  domotica: { gana: 'Luces, persianas y clima que se gestionan solos.', pierde: 'Tu tiempo para programarla.' },
  cargadores: { gana: 'Cargar con el sol sin subir la potencia contratada.', pierde: 'Nada, si vais a tener coches eléctricos.' },
  banoAccesible: { gana: 'Poder vivir en la planta baja si algún día hace falta.', pierde: 'Casi nada.' },
  ascensor: { gana: 'Poner ascensor algún día sin obra grande.', pierde: 'Unos 3 m² por planta.' },
  montacoches: { gana: 'Unos 60 m² más de jardín y sin rampa.', pierde: 'Mantenimiento y depender de una máquina para sacar el coche.' },
  descalcificador: { gana: 'Poco con agua blanda.', pierde: 'Sal, agua y mantenimiento.' },
  chimenea: { gana: 'El fuego y el ambiente.', pierde: 'Leña, cenizas y una entrada de aire en una casa estanca.' },
  lujo: { gana: 'Acabados que se notan al tocarlos.', pierde: 'Dinero que no mejora el confort.' },
  unidadExterior: { gana: 'No molestar a nadie de noche, tampoco a los vecinos.', pierde: 'Un poco más cara que una de serie.', de: 'aerotermia' },
  radon: { gana: 'Cumplir el CTE en zona II y un sótano sano para el gimnasio y el huerto.', pierde: 'Nada: es obligatorio.', de: 'losa' },
  huerto: { gana: 'Verdura de hoja todo el año a un paso de la cocina.', pierde: 'Mucha luz eléctrica y un rato de cuidado cada día.' },
  cuartoIA: { gana: 'Potencia, frío y red listos para crecer.', pierde: 'Un cuarto del sótano.' },
};

// La ordenanza, punto por punto, y lo que significa para la casa. Los valores
// salen de la normativa del estado (se pueden cambiar en Partidas › Supuestos).
export const ORDENANZA = n => [
  ['Parcela mínima y frente', `${n.parcelaMinima} m² y ${n.frenteMinimo} m de fachada a la calle: no se puede dividir la parcela.`],
  ['Tipología', 'Casa aislada o pareada. No se permiten volúmenes edificables separados de la casa: un estudio o un garaje aparte en el jardín, no.'],
  ['Retranqueos', `${fmt(n.retCalle)} m a la calle y ${fmt(n.retLindero)} m a los lados y al fondo. Marcan dónde cabe la casa: en una parcela de 16 m de ancho quedan unos 10 m para construir.`],
  ['Edificabilidad', `${fmt(n.edificabilidad)} m² construidos por m² de parcela. El garaje bajo rasante no cuenta; lo demás del sótano, por confirmar.`],
  ['Ocupación', `Hasta el ${fmt(n.ocupacion * 100)} % de la parcela en planta.`],
  ['Altura', `${n.plantas} plantas sobre rasante y ${fmt(n.altura)} m como máximo. Cómo se mide (hasta el alero o hasta la cumbrera) lo confirma el arquitecto: decide si cabe la doble altura con la cubierta inclinada.`],
  ['Cubierta', `Inclinada, con faldones de ${n.pendienteMin} a ${n.pendienteMax}°. Prohibida la cubierta plana. Teja cerámica o pizarra natural. Una o dos aguas, o volúmenes con faldones a distinta altura, sí.`],
  ['Fachada', 'Chapado de piedra natural, o revoco y enfoscado entre el blanco y los terrosos u ocres. Prohibido el ladrillo visto.'],
  ['Carpintería exterior', 'Prohibido el aluminio en su color natural. Lacado en color, PVC o madera, sí.'],
  ['Valla', 'Parte maciza de 0,80 m de piedra natural o chapada de piedra; el resto, hasta 2 m, permeable de madera o metal.'],
  ['Aparcamiento', `${fmt(n.plazas)} plazas por cada 100 m² construidos. Plaza abierta de 4,50 × 2,20 m, cerrada de 4,50 × 3 m; en un garaje, ${n.m2PorPlaza} m² por coche.`],
  ['Usos', 'Vivienda unifamiliar. Se admiten también oficina y comercio: el despacho en casa no es problema.'],
];

const fmt = v => String(Math.round(v * 100) / 100).replace('.', ',');

// Quién hace cada paso: tú, una empresa o a medias (tú gestionas y ellos ejecutan),
// y lo que suele costar. Cifras orientativas de la zona de Madrid.
export const QUIEN = {
  cedula: { lo: 'tu', tu: 'Por escrito al Ayuntamiento (Urbanismo), o con una instancia en su sede electrónica, con la referencia catastral. Contestan por correo.', empresa: 'El arquitecto la consulta dentro de su encargo.', coste: 'Gratis por correo; el certificado formal lleva una tasa municipal pequeña.' },
  topografia: { lo: 'medias', tu: 'Tu levantamiento con la app sirve para pensar la casa y para el anteproyecto.', empresa: 'Para el proyecto, un topógrafo: estación total o GPS, curvas cada 0,5 m y el plano en DWG para el arquitecto.', coste: '600-1.000 €.' },
  geotecnico: { lo: 'medias', tu: 'Contrátalo tú directamente a un laboratorio acreditado, con lo que pida el arquitecto: sale más barato que a través de la constructora y el informe es tuyo.', empresa: 'Sondeos o penetrómetros (2-3 puntos) e informe con la cimentación recomendada y si hay roca o agua.', coste: '1.500-3.000 €.' },
  acometidas: { lo: 'medias', tu: 'Pide tú, por internet y gratis, las condiciones de suministro al Canal de Isabel II y a la distribuidora eléctrica: te dicen dónde y cuánto.', empresa: 'Las ejecuta un instalador autorizado o la propia compañía.', coste: '3.000-12.000 € según la distancia a la red.' },
  arboles: { lo: 'medias', tu: 'Mira qué árboles hay y pregunta en el Ayuntamiento si hace falta licencia para talar o trasplantar (suele pedirse por encima de cierto grosor y con reposición).', empresa: 'Un jardinero o una empresa forestal tala o trasplanta.', coste: '300-1.500 € por árbol grande.' },
  programa: { lo: 'tu', tu: 'Es tuyo: en esta app, con el plano, las calidades y la energía. Cuanto más claro llegues al arquitecto, menos rondas de cambios pagas.', empresa: 'El arquitecto lo convierte en anteproyecto.', coste: 'Nada.' },
  sistema: { lo: 'medias', tu: 'Compara sistemas y pide visitar casas terminadas de cada uno: el ruido, el calor y los acabados se juzgan dentro.', empresa: 'Lo concreta el proyecto: el arquitecto o la industrializadora.', coste: 'Nada.' },
  ofertas: { lo: 'tu', tu: 'Manda a tres constructoras el mismo documento con las mismas partidas y compáralas apartado por apartado (Resumen › Frente a lo que te han ofrecido).', empresa: 'Hay gestores de obra que lo hacen por un porcentaje.', coste: 'Gratis haciéndolo tú; 1-3 % de la obra con un gestor.' },
  arquitecto: { lo: 'tu', tu: 'Elige y negocia: pide qué incluyen los honorarios (rondas de cambios, renders, licencias, aparejador, dirección de obra) y cómo se pagan.', empresa: 'Arquitecto (proyecto y dirección) y arquitecto técnico (dirección de ejecución y seguridad).', coste: '8-12 % del coste de la obra el arquitecto y 3-5 % el técnico, más IVA.' },
  anteproyecto: { lo: 'medias', tu: 'Lleva el programa, la parcela y lo que no quieres; revisa cada versión con la app (superficies, normativa, energía).', empresa: 'El arquitecto: distribuciones, encaje, alzados y renders.', coste: 'Dentro de los honorarios (unos 5.000 € del total).' },
  energia: { lo: 'medias', tu: 'Con Energía de esta app: tejado, batería, potencia y cuadro. Llévalo cerrado al instalador.', empresa: 'Ingeniería o instalador fotovoltaico: proyecto, boletín y legalización del autoconsumo.', coste: '500-1.500 € de proyecto y trámites.' },
  hipoteca: { lo: 'tu', tu: 'Compara tú las hipotecas de autopromotor: cómo pagan (por certificaciones), qué tasación piden y qué exigen antes de cada pago.', empresa: 'Un bróker hipotecario compara por ti.', coste: 'Gratis tú; el bróker cobra un 1-1,5 % o se lo paga el banco.' },
  basico: { lo: 'medias', tu: 'Pagas el ICIO y las tasas, y pides la bonificación del ICIO por la parte solar.', empresa: 'El arquitecto redacta el proyecto básico y lo tramita.', coste: 'ICIO y tasas: un 4-5 % del presupuesto de ejecución.' },
  ejecucion: { lo: 'empresa', tu: 'Revisa que lo que va en el proyecto es lo que has decidido aquí (calidades y partidas).', empresa: 'Arquitecto y arquitecto técnico: planos de obra, mediciones, presupuesto, seguridad y control de calidad.', coste: 'Dentro de los honorarios.' },
  seguros: { lo: 'tu', tu: 'Pide precio a dos o tres aseguradoras o a un corredor: todo riesgo construcción y responsabilidad civil. El decenal no es obligatorio si construyes tu vivienda, pero el banco puede pedirlo.', empresa: 'Un corredor de seguros.', coste: 'Todo riesgo: 0,2-0,5 % de la obra; decenal: 0,25-0,5 % del presupuesto.' },
  sotano: { lo: 'empresa', tu: 'Visita la obra y guarda fotos de cada fase antes de que se tape (impermeabilización, radón, drenaje).', empresa: 'La constructora, con la dirección de obra.', coste: 'Partidas del sótano, en Obra.' },
  montaje: { lo: 'empresa', tu: 'Comprueba fechas y pagos: el fabricante suele cobrar antes del montaje y el banco paga por certificaciones.', empresa: 'La industrializadora o la constructora.', coste: 'Dentro de la estructura y envolvente.' },
  instalaciones: { lo: 'medias', tu: 'La domótica la programas tú; revisa el cuadro, los tubos libres y la red antes de cerrar techos.', empresa: 'Instaladores: aerotermia, ventilación, electricidad, fontanería y teja solar.', coste: 'Partidas de instalaciones, en Obra.' },
  autoconsumo: { lo: 'medias', tu: 'Elige comercializadora con compensación de excedentes y, si te compensa, batería virtual.', empresa: 'El instalador legaliza el autoconsumo (hasta 15 kW, trámite simplificado).', coste: 'Dentro de la instalación; la comercializadora no cobra el alta.' },
  ocupacion: { lo: 'empresa', tu: 'Pagas la tasa y recoges la licencia.', empresa: 'La dirección de obra emite el certificado final y lo tramita con el Ayuntamiento.', coste: 'Un 1 % del presupuesto de ejecución, más o menos.' },
  obraNueva: { lo: 'tu', tu: 'Pide presupuesto a dos notarías y gestiona tú el Registro y el alta en Catastro (o con la gestoría del banco).', empresa: 'Una gestoría lo hace por ti.', coste: 'Notaría y Registro: 1.500-3.000 €, más el AJD (0,75 % del valor de la obra).' },
  suministros: { lo: 'tu', tu: 'Contratas tú luz, agua y fibra, por internet.', empresa: 'Nadie: las compañías.', coste: 'Altas y derechos de enganche según compañía.' },
};
export const QUIEN_NOMBRE = { tu: 'Lo haces tú', empresa: 'Una empresa', medias: 'A medias' };
