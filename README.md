# Navata

Aplicación web para levantar el **mapa topográfico de una parcela** con material de
ferretería, y guardar el resultado como un repositorio de información reutilizable.

Está pensada para usarse **en el campo, desde el móvil y sin cobertura**: se instala como
app (PWA), todo se guarda en el propio dispositivo y al terminar se exporta a los formatos
que entienden Google Earth, QGIS, AutoCAD, SketchUp o Blender.

👉 **[Abrir la aplicación](https://alvar0suarez.github.io/navata/)** ·
📄 **[Material y procedimiento](https://alvar0suarez.github.io/navata/procedimiento.html)** ·
📐 **[Revisar las cotas](https://alvar0suarez.github.io/navata/revision.html)**

Ábrela en el móvil y añádela a la pantalla de inicio: se precarga entera y funciona
sin cobertura. Hazlo **con conexión, antes de ir a la parcela**.

---

## Proyecto de la casa

👉 **[Abrir la casa](https://alvar0suarez.github.io/navata/casa.html)**

**Una sola app**: la misma barra abajo en todas partes — Resumen · **Terreno** · Plano · Obra ·
Energía · Pasos. Terreno es la topografía (sus secciones, Mapa, Medir, Árboles, Fotos, 3D,
Datos y Guía, van arriba, como las de Obra); lo demás, el proyecto de la vivienda sobre la
parcela. Lo que se mide en Terreno llega a la casa: las curvas, la rasante y las tierras del
vaciado (Plano › Parcela y el presupuesto). Los enlaces llevan a cada vista
(`casa.html#obra`), y al recargar se vuelve a donde estabas. Funciona igual en las dos
partes: sin cobertura, con los datos en el propio teléfono y copia en `.json`.

| | |
|---|---|
| **Resumen** | Total todo incluido en tres escenarios (recomendada, contenida y alta), en qué se va el dinero (barras de más a menos), **cómo lo pagas** (tus ahorros, el préstamo y tu tope: lo que falta al final y en el peor momento, con la gráfica de lo pagado frente a lo que tienes y los pagos mes a mes; o, con un **plan de dinero** —lo que ahorras al mes, lo que te dan, el colchón, tu sueldo y lo que ya debes—, lo más pronto que llega, lo que puedes gastar si empiezas en enero de cada año, qué lo acerca y cuándo llega cada distribución; las estimaciones salen marcadas «por confirmar»), la comparación con las ofertas que te han hecho (apartado por apartado y lo que dejan fuera), la ordenanza con sus comprobaciones y los próximos pasos. |
| **Plano** | Estancias por planta (sótano, baja y alta), ajustadas a 10 cm. **El editor, a pantalla completa** (✏️): el plano ocupa la pantalla y se mira siempre desde la calle — la calle abajo (⟳ la pone a la izquierda, y se queda así), la **Puerta** rotulada y en cada lado lo que hay y a cuánto (Calle, Jardín, los linderos) con hacia dónde mira; la flecha del norte, pequeña, en una esquina. Tocar una estancia la elige: se mueve con el dedo, y **asas** en cada lado y cada esquina la estiran; se pega a lo de al lado y a los muros de la otra planta (que se ve en fantasma) con una **guía**, y mientras se mueve dice a cuánto queda de cada cosa. Debajo, su nombre, el ancho y el alto como se ven, Duplicar, Quitar y ↶ / ↷ para deshacer; «+ Añadir» pone de un toque un dormitorio, un baño, un gimnasio, una sauna, un vestidor… en el primer hueco libre (`editor.js`). **Estancias que no son rectángulos**: una estancia puede ser varias piezas sin tabique entre ellas (en L, o una entrada estrecha que luego se ensancha), con «+ Pieza» y «Recortar» la que se pisa (`piezas.js`). **«Listo» revisa la casa entera** (`ajuste.js`): la escalera en el mismo sitio en las tres plantas, el hueco de la doble altura encima del salón, lo de arriba dentro de la planta de abajo, las rendijas y los solapes de centímetros cerrados, lo que se pisa de verdad recortado en L (nunca la escalera ni el hueco), y avisa de lo que es de diseño: dormitorios o baños sin puerta a un pasillo y trozos sin usar. Cada cambio sale numerado en el dibujo, en ámbar (y a trazos dónde estaba), para **aplicarlo, descartarlo o guardarlo como boceto**. **Pedir a la IA** (`ia.js`): Claude mira las tres plantas, los lados de la casa, la edificabilidad, las reglas, tus deseos y lo que ha visto la revisión, y propone el plano ajustado, que se enseña igual, cambio a cambio, antes de aplicar nada; la clave de la API de Anthropic se pega a mano y se queda en el móvil, nunca en tus datos. Avisa si dos estancias se pisan o si un dormitorio sale estrecho. Las superficies del plano alimentan el presupuesto. **Visor**: capas (cotas, anchos de paso con su aviso, muros y tabiques con sus puertas, ventanas, muebles…), medir con el dedo y zoom con dos dedos. **Versiones**, como en GitHub: se guardan solas al cambiar el plano o cuando quieras, con tu mensaje; se compara cualquiera con la de ahora, una debajo de otra y con lo que cambia en colores, y se vuelve a cualquiera sin perder ninguna. **Bocetos**: varias casas guardadas, cada una con lo que sale (superficies, si cumple, si cabe, dónde da la puerta y lo que cuesta) y con sus versiones, a mano desde el editor; se cambia de uno a otro, o se vuelve a una versión de uno, sin perder ninguno. **Parcela**: la casa en su sitio con el norte arriba, la calle, los retranqueos, si cabe, hacia dónde mira cada fachada y el tejado, y el sol y la sombra a la hora que elijas. La forma de la parcela (del Catastro) va en tus datos privados, no en la app. **3D**: la casa levantada en su parcela (three.js): ventanas según lo que hay detrás de cada fachada, la puerta con su piedra y su marquesina, el tejado con la teja solar, la valla con sus dos cancelas, el camino y el montacoches; las distancias a cada lindero y las alturas; las casas de alrededor del Catastro (huella y plantas), la foto aérea del IGN en el suelo y los árboles que se sepan; el sol de verdad con sus sombras (de noche, luz de luna y las ventanas encendidas; si se abre de noche, enseña el mediodía); vistas desde la calle, la cancela, el jardín y arriba, y **foto** de lo que se ve. **Entrar en la casa**: se anda por dentro con el dedo (tabiques con sus puertas, escalera y muebles de un primer tanteo: la escalera arranca del lado de la entrada y no abre puertas a mitad de tramo; si se llama «volada», sus peldaños son finos y queda abierta al salón; un dormitorio «con baño» o «suite» tiene puerta a su baño, que puede tener otra al pasillo) y cada estancia lleva a asomarse a su ventana. Alrededor, los árboles estimados de la foto aérea y, en las parcelas que se van a construir, dónde se podría levantar una casa con la misma ordenanza. **Cómo se vive la casa**: reglas que se comprueban solas (desde la cocina o el salón se ve la entrada y, por dentro, la puerta; el salón al jardín y al sur; luz en todo lo que se vive; la escalera a mano; pasos de 1,20 m para robots, sillas y mudanzas; vivir en una sola planta; sitio para un ascensor…), tus deseos con tus palabras y una nota en cada boceto: Claude los lee de tu repositorio. **Parcela con tu terreno**: las curvas de nivel de tu levantamiento bajo la casa, la cota en cada esquina, la rasante según cómo se mida (la norma dice «6,50 m sobre rasante» y no cómo se toma con pendiente: la media bajo la casa, el punto medio de la fachada a la calle, la media de las esquinas o la fachada más baja), dónde colocar la casa para que quede más alta (y un toque para ponerla ahí) y cuánto se sube sobre ella: hasta 1 m, lo que dijo el arquitecto municipal, y hasta 1,5 m marcado «por confirmar», con lo que sube el terreno en lo más bajo y dónde quedaría la cornisa medida desde la rasante sin subir. Con ello, lo que se mueve de tierra: vaciado del sótano con holgura y taludes, rellenos del trasdós y de la plataforma, lo que sobra y los camiones a vertedero, y si el talud cabe en la parcela. El vaciado y el relleno van al presupuesto (`terreno.js`). En el **3D**, con tu levantamiento, la casa apoya en su plataforma y el césped, la valla (escalonada), el camino y la calle siguen el terreno de verdad. |
| **Obra** | **Calidades**: qué entra en la casa (Sí, Opcional o No), lo que cuesta y, para cada una, qué compras en Contenida, Recomendada y Alta, y qué ganas y qué pierdes. Cada una lleva su **nota**, escrita o **dictada** (en el APK, con el reconocedor de Android), cuánto **mantenimiento** añade decir que sí, y, en lo que está en No u Opcional, **«Dejar preparado»**: la preinstalación que se deja hecha, dónde va, cuánto cuesta y lo que viene (entra en el presupuesto como «Preinstalaciones para más adelante»). **Partidas**: el presupuesto partida a partida, con lo que lleva en cada escenario, cantidad y precio editables, y los supuestos (impuestos, honorarios, licencia, contingencia y normativa). **Materiales**: cuánto lleva la casa, del plano, la parcela y tu levantamiento: tierras (vaciado, rellenos, vertedero), hormigón y acero del sótano (losa, muros y techo), encofrado e impermeabilización, fachada opaca, vidrio de cada hueco, cubierta (teja solar y normal), aislamiento, tabiques, puertas, suelos y suelo radiante, valla y camino; y lo que hay que pedir (camiones de tierra, cubas de hormigón, toneladas de acero). Cada línea dice de dónde sale (`materiales.js`). **Mantenimiento**: lo que pedirá la casa cuando esté hecha, con lo que has marcado: horas tuyas y euros al año, lo que hay que reponer, qué se puede automatizar (cuánto cuesta y cuánto quita), lo que conviene decidir ya en obra y el año mes a mes. |
| **Energía** | Lo que gasta la casa, los coches, el huerto hidropónico del sótano y el clúster de IA, lo que da el tejado mes a mes (hora a hora en un día tipo), la batería, lo que pagas de luz y lo que ahorras, la potencia que hay que contratar y las conclusiones. El tamaño de la teja solar, la batería, los cargadores y el huerto van al presupuesto. |
| **Pasos** | Lo que hay que ir haciendo, por fases, con estado y notas. En cada paso: quién lo hace (tú, una empresa o a medias), cuánto te ahorras haciéndolo tú con los impuestos (y de dónde sale la cifra), las bonificaciones que pides tú, cómo se hace tarea a tarea y lo que se sabe (conclusiones, lo siguiente y los documentos, que escribe Claude en el repositorio privado). Arriba, el total y la decisión grande: llave en mano o por gremios. **Consultas**: lo que hay que preguntar fuera (el Ayuntamiento, el Canal de Isabel II y la distribuidora), cada pregunta con lo que la app supone mientras y por qué importa; una sola consulta por destino, con los datos de la parcela y las preguntas numeradas por temas, que se abre en el correo o se copia para la sede electrónica; lo enviado, lo que contestan (y entonces se cambian los supuestos), un recordatorio si a los 10 días no han contestado y tus propias preguntas, escritas o dictadas (`consultas.js`). |

Las cifras de partida y las fórmulas del presupuesto son las de la hoja de cálculo del proyecto, y
`test/casa.test.mjs` comprueba que la app da los mismos totales (con lo que tenía la hoja: 98 m² de
teja solar, sin huerto ni cuarto de IA). El modelo está en `assets/js/casa/modelo.js`; el cálculo, sin
pantalla, en `assets/js/casa/calculo.js` y `assets/js/casa/energia.js` (probado en `test/energia.test.mjs`).

## La app en el móvil (APK) y tus datos en GitHub

Además de abrirse en el navegador, Navata se instala como **APK** que se actualiza
encima de sí mismo: al abrirlo mira si hay una versión nueva y, si la hay, lo dice con
un aviso arriba y la descarga sola. Abre donde lo dejaste (la casa o la topografía).
Exportar va por el «Guardar como» del sistema, porque el WebView de Android no descarga
blobs.

Desde **Casa ▸ Resumen ▸ Tus datos en GitHub** se conecta un repositorio **privado**
tuyo (`navata-perfil`) con un token que solo puede escribir en él. Los datos de la casa
y la topografía (sin las fotos) se suben solos poco después de cada cambio y se traen al
abrir, fundiendo a tres bandas: lo que cambió en un solo lado gana; si cambió en los
dos, gana el teléfono y lo de GitHub queda guardado en `perfil/conflictos/`. Lo que
tocas mientras se sincroniza no se pierde, y si sales de la app con una subida en marcha,
lo último se sube en cuanto acaba esa. El mismo token sirve para que el APK se
actualice. Cómo se construye y se firma: `docs/apk/`.

**🩺 Mandar a Claude lo que ves** (arriba, en Casa): escribes o dictas qué falla y se sube
a tu repositorio privado, en `perfil/diagnostico/`, con la versión, la pantalla, los
últimos errores, lo que estás mirando y una captura (el 3D o el plano). Nunca lleva el
token ni la clave de la IA. Sin GitHub conectado, «Copiar» y se pega en el chat
(`diagnostico.js`).

## Qué hace

| | |
|---|---|
| **Curvas de nivel** | Interpola las cotas medidas con un *spline de placa delgada* y dibuja las curvas al intervalo que elijas (10 cm por defecto), con curvas maestras acotadas cada 5. |
| **Relieve** | Mapa hipsométrico en color, sombreado analítico y mapa de pendientes en %. |
| **Perfiles** | Traza una línea sobre el plano y obtén la sección con desnivel y pendiente. |
| **Pantalla de medir** | Es por donde abre la app: la referencia activa, un botón grande para seguir donde lo dejaste, el progreso y las últimas cotas. Todo lo demás vive plegado en *Más opciones*. |
| **Malla de estaciones** | Genera el recorrido —por líneas a lo largo o en serpiente a lo ancho— y te va marcando la siguiente estación pendiente. |
| **Medición rápida** | Pantalla completa con teclado grande: tecleas la caída de la cuerda o la lectura de la mira, la app calcula la cota —corrigiendo la flecha de la cuerda—, la asigna a la estación y salta a la siguiente. Mantiene la pantalla encendida. |
| **Árboles** | Posición, especie, diámetro de tronco y copa, altura y estado. |
| **Fotos orientadas** | Cada foto guarda desde dónde y hacia dónde se tomó; se dibujan como conos sobre el plano. |
| **Cobertura fotográfica** | Porcentaje de la parcela que ha entrado en el encuadre de alguna foto, y sugerencia de dónde colocarse para cubrir lo que falta. |
| **Vista 3D** | Modelo del terreno con exageración vertical regulable, árboles y conos de cámara. |
| **Anclaje geográfico** | Ata el origen local a coordenadas reales para exportar con georreferencia. |

## Cómo se mide

📄 **[Lista de la compra y procedimiento paso a paso](https://alvar0suarez.github.io/navata/procedimiento.html)**
— página aparte e imprimible: qué comprar, cuánto cuesta y cómo medir las 48 cotas sin ayuda.
La guía resumida está también dentro de la app, en la pestaña *Guía*.

- **Primer día, nivel de agua.** Una manguera transparente de 40 m con el extremo fijo dentro
  de una garrafa de 5 L: la garrafa hace de depósito, así la referencia no se mueve y se puede
  trabajar solo. Precisión ±5–10 mm.
- **Después, cuerda nivelada.** Se tiende hilo a lo largo de la parcela y se mide la caída al
  suelo cada 5 m; los palos se mueven 3 m y se repite. Seis tendidos, 48 estaciones.
- **Cuidado con la flecha.** Una cuerda de obra sobre 32 m pandea 7,7 cm en el centro, más que
  todo el margen de error. Se arregla con hilo de nylon de 1,5 mm, partiendo el tendido, o
  dejando que la app reste la parábola.
- **Puntos de quiebre**: bordillo, taludes, vaguadas, base de los árboles y arquetas.
  Diez de estos valen más que cien puntos de malla.

## Sistema de coordenadas

- **X, Y** en metros sobre el plano local. El origen `(0,0)` es una esquina junto a la calle;
  X corre por el frente y Y entra hacia el fondo.
- **Z** en metros **relativos** al punto de referencia (datum), que vale `0,000`.
- **Rumbos de foto**: 0° = eje +Y local, creciendo en sentido horario. Con anclaje geográfico
  se convierten a rumbos respecto al norte.

## Actualizaciones

La app se instala en el móvil y se sirve desde caché, así que hay que avisar de forma
explícita cuando cambia. El service worker **no** hace `skipWaiting` al instalarse: la
versión nueva espera, la app muestra una barra *«Hay una versión nueva»* y solo se aplica
al aceptar, recargando una única vez. Cambiar los módulos por debajo de una pantalla ya
cargada dejaría la app a medias entre dos versiones, y midiendo en el campo eso no vale.

Se comprueba al volver a la app y desde *Datos ▸ Versión ▸ Buscar actualización*.
Actualizar no toca los datos medidos. En el APK no hay service worker: ese botón mira la
Release del APK y dice si hay build nuevo, si ya tienes el último o si no pudo mirar
(sin cobertura o sin el repositorio conectado); al lado de la versión sale el build.

Al publicar una versión hay que cambiar `VERSION` en `sw.js` y `APP_VERSION` en `app.js`,
que deben coincidir.

## Copia de seguridad

Los datos viven en el teléfono. En *Datos* hay una tarjeta arriba del todo:

- **Guardar copia (.json)** — lleva el borde, la malla pendiente con la posición de cada
  estación en su tendido, todas las alturas medidas y los ajustes de medición.
- **Cargar copia** — enseña primero qué trae el fichero frente a lo que ya hay en el
  teléfono, y deja elegir entre **sustituir** o **combinar**. Combinar une dos jornadas o
  dos teléfonos sin pisar nada: ante un choque manda lo que ya estaba, y las estaciones que
  quedan medidas salen de la cola de pendientes.
- **Copias automáticas** — las últimas ocho instantáneas quedan guardadas en el propio
  teléfono, por si algo se borra sin querer. Son independientes del .json que exportes.

Las fotografías no caben en el .json; para llevárselas hay que exportar el `.zip`.

## Exportación

| Formato | Para |
|---|---|
| `.json` | Proyecto completo, se vuelve a cargar en la app |
| `.csv` | Cotas y árboles en hoja de cálculo |
| `.geojson` | QGIS, Leaflet, Mapbox |
| `.kml` | Google Earth |
| `.dxf` | AutoCAD, LibreCAD, QCAD — curvas de nivel en 3D por capas |
| `.svg` | Plano vectorial con cajetín, listo para imprimir o editar en Inkscape |
| `.obj` | Malla 3D para Blender, SketchUp o MeshLab |
| `.zip` | Todo lo anterior **más las fotografías** |

## Desarrollo

No hay compilación ni dependencias en tiempo de ejecución: son módulos ES servidos tal cual.

```bash
python3 -m http.server 8000     # y abrir http://localhost:8000
```

Comprobaciones:

```bash
npm test          # geometría: 39 comprobaciones sin navegador
npm run test:e2e  # 132 comprobaciones en Chromium; levanta el servidor él mismo
```

### Estructura

```
index.html              interfaz y pestañas
sw.js                   caché para uso sin cobertura
assets/js/
  geom.js               spline de placa delgada, marching squares, pendiente, sombreado, geodesia
  state.js              modelo de datos y superficie derivada (con caché)
  store.js              localStorage (proyecto) + IndexedDB (fotos)
  render2d.js           plano: relieve, curvas, cotas, árboles, conos de foto
  render3d.js           vista 3D sobre canvas 2D (algoritmo del pintor)
  quickmode.js          pantalla de medición a una mano
  coverage.js           cobertura fotográfica y sugerencia de estación
  photos.js             captura, compresión y brújula
  exporters.js          CSV, GeoJSON, KML, DXF, SVG, OBJ, ZIP
  zip.js                escritor ZIP sin dependencias
  guide.js              metodología de campo
  libreta.js            el levantamiento del 9 de agosto (28 cotas), para la app y revision.html
procedimiento.html      material y procedimiento, imprimible
revision.html           tabla editable de cotas, plano en vivo e informe para enviar
```

## La parcela

**El levantamiento: 15,50 m de frente a la calle × 30 m de fondo — 465 m².** Es el rectángulo
medido con cuerda, no la parcela entera (la superficie de la parcela es la del Catastro).

Levantada el 9 de agosto de 2026 con cuerda nivelada: **cuatro tendidos a lo largo** y
un punto cada 5 m, 28 cotas. Los tendidos están, desde el linde derecho, a 2,10 m,
+4 m, +5,3 m y en el linde izquierdo — `x = 13,40 · 9,40 · 4,10 · 0`, que suman los
15,50 m de ancho. Las cotas son relativas con el **fondo a 0**.

La página [revisar las cotas](https://alvar0suarez.github.io/navata/revision.html)
tiene las 28 medidas en una tabla editable con el plano recalculándose en vivo, para
depurar las que quedaron dudosas: cada tendido se autocomprueba porque `lectura + cota`
debe dar la misma altura de cuerda en toda la línea. Pasando el dedo o el ratón por el
plano se lee la cota interpolada de cualquier punto.

Las 28 cotas viven en `assets/js/libreta.js`, que leen esa página y la app: en
*Datos ▸ Importar ▸ Tu levantamiento del 9 de agosto* se cargan de un toque (con el
proyecto vacío, directamente; con algo medido, ofreciendo combinar o sustituir), y con el
repositorio conectado van a `perfil/topografia.json` al salir de la app.

De ahí sale también el **informe para enviar**: un `.html` de un solo fichero, con el
plano y los perfiles dentro como imágenes, que se abre con doble clic en cualquier
ordenador, no necesita conexión y trae su propio botón para guardarlo en PDF.

## Bitácora

- **1 de agosto de 2026** — construcción de la aplicación.
- **2 de agosto de 2026** — primera visita a la parcela y toma de datos.
- **9 de diciembre de 2026** — el plano, editor a pantalla completa: mirado desde la calle,
  asas, imanes, estancias en L, la revisión al dar a «Listo», la pasada con IA, bocetos con
  sus versiones, el 3D de noche y el diagnóstico.
