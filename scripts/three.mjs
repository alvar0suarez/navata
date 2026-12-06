// Genera assets/vendor/three-navata.js: three.js con solo lo que usa la vista 3D, en un
// único fichero que el navegador carga sin más (sin import maps ni dependencias).
// Lee los «T.algo» de assets/js/casa/vista3d.js, así que basta con volver a lanzarlo
// cuando la vista use algo nuevo:  node scripts/three.mjs
// (una prueba de test/volumen.test.mjs avisa si se olvida).
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

// sin los comentarios: ahí también se habla de «T.algo»
const fuente = readFileSync('assets/js/casa/vista3d.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const usados = [...new Set([...fuente.matchAll(/\bT\.([A-Za-z_]\w*)/g)].map(m => m[1]))].sort();
const ADDONS = {
  OrbitControls: 'three/addons/controls/OrbitControls.js',
  Sky: 'three/addons/objects/Sky.js',
  mergeGeometries: 'three/addons/utils/BufferGeometryUtils.js',
};
const nucleo = usados.filter(n => !ADDONS[n]);
const entrada = [`export { ${nucleo.join(', ')} } from 'three';`,
  ...usados.filter(n => ADDONS[n]).map(n => `export { ${n} } from '${ADDONS[n]}';`)].join('\n');
const version = JSON.parse(readFileSync('node_modules/three/package.json', 'utf8')).version;
await build({
  stdin: { contents: entrada, resolveDir: process.cwd(), loader: 'js' },
  bundle: true, format: 'esm', minify: true, target: 'es2020', legalComments: 'none',
  outfile: 'assets/vendor/three-navata.js',
  banner: { js: `/* three.js r${version.split('.')[1]} (MIT, © 2010-2026 three.js authors), solo lo que usa Navata: ${usados.join(', ')} */` },
});
writeFileSync('assets/vendor/LICENSE-three.txt', readFileSync('node_modules/three/LICENSE', 'utf8'));
const tam = readFileSync('assets/vendor/three-navata.js').length;
console.log(`three-navata.js: ${usados.length} piezas, ${(tam / 1024).toFixed(0)} KB`);
