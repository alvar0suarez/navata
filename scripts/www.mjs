// Junta en www/ lo que va dentro del APK: las páginas y assets/, nada más.
// Ni tests, ni node_modules, ni el service worker: en el APK la app ya está
// entera en el teléfono, y un service worker serviría la versión de antes
// después de cada actualización.
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';

const DESTINO = 'www';
const FICHEROS = ['index.html', 'casa.html', 'procedimiento.html', 'revision.html',
  'manifest.webmanifest', 'casa.webmanifest'];

rmSync(DESTINO, { recursive: true, force: true });
mkdirSync(DESTINO);
for (const f of FICHEROS) {
  if (!existsSync(f)) throw new Error(`Falta ${f}`);
  cpSync(f, `${DESTINO}/${f}`);
}
cpSync('assets', `${DESTINO}/assets`, { recursive: true });
console.log(`www/ listo: ${FICHEROS.length} páginas y assets/`);
