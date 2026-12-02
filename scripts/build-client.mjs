/**
 * Build del cliente con esbuild (bundle ESM + hash + index.html).
 */
import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import {
    cpSync,
    existsSync,
    mkdirSync,
    readFileSync,
    writeFileSync,
    rmSync,
    readdirSync,
    statSync,
    unlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    verificarSincroniaEquipos,
    validarYEnriquecerCatalogo,
    generarCodigoModuloJS,
    generarCodigoSkinsJS,
    generarCodigoAtlasJS,
} from '../tools/generar_jugadores.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT_DIR = join(DIST, 'a');

// Verificación estricta de fuente única de verdad antes de compilar el bundle
{
    const equipos = verificarSincroniaEquipos();
    const rawJug = JSON.parse(readFileSync(join(ROOT, 'assets/jugadores.json'), 'utf8'));
    const validado = validarYEnriquecerCatalogo(rawJug, equipos);
    if (readFileSync(join(ROOT, 'assets/jugadores.js'), 'utf8') !== generarCodigoModuloJS(validado)) {
        throw new Error('[build] assets/jugadores.js desincronizado con assets/jugadores.json. Ejecutá: node tools/generar_jugadores.mjs');
    }
    if (readFileSync(join(ROOT, 'assets/skins.js'), 'utf8') !== generarCodigoSkinsJS(validado, equipos)) {
        throw new Error('[build] assets/skins.js desincronizado con assets/jugadores.json. Ejecutá: node tools/generar_jugadores.mjs');
    }
    if (readFileSync(join(ROOT, 'assets/sprites/atlas.js'), 'utf8') !== generarCodigoAtlasJS(validado, equipos)) {
        throw new Error('[build] assets/sprites/atlas.js desincronizado con assets/jugadores.json. Ejecutá: node tools/generar_jugadores.mjs');
    }
}

rmSync(DIST, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

await esbuild.build({
    entryPoints: [join(ROOT, 'client/main.js')],
    bundle: true,
    format: 'esm',
    sourcemap: true,
    minify: true,
    target: ['es2020'],
    outfile: join(OUT_DIR, 'main.js'),
    logLevel: 'info',
});

const raw = readFileSync(join(OUT_DIR, 'main.js'));
const hash = createHash('sha256').update(raw).digest('hex').slice(0, 10);
const hashedName = `main-${hash}.js`;
writeFileSync(join(OUT_DIR, hashedName), raw);
if (existsSync(join(OUT_DIR, 'main.js.map'))) {
    writeFileSync(join(OUT_DIR, `main-${hash}.js.map`), readFileSync(join(OUT_DIR, 'main.js.map')));
    unlinkSync(join(OUT_DIR, 'main.js.map'));
}
unlinkSync(join(OUT_DIR, 'main.js'));

let html = readFileSync(join(ROOT, 'index.html'), 'utf8');
html = html.replace(/src="\/?client\/main\.js"/, `src="/a/${hashedName}"`);

// Copiar media de assets (imágenes, audio, json); omitir .js empaquetados
function copyMedia(src, dest) {
    mkdirSync(dest, { recursive: true });
    for (const name of readdirSync(src)) {
        const from = join(src, name);
        const to = join(dest, name);
        const st = statSync(from);
        if (st.isDirectory()) copyMedia(from, to);
        else if (!name.endsWith('.js')) cpSync(from, to);
    }
}
if (existsSync(join(ROOT, 'assets'))) copyMedia(join(ROOT, 'assets'), join(DIST, 'assets'));

// CSS con hash de contenido en /a/ (inmutable): el navegador y el SW nunca mezclan CSS viejo con JS nuevo.
// Las rutas relativas `../assets/...` siguen resolviendo igual desde /a/ que desde /css/.
// También se deja una copia estable en /css/ como respaldo para clientes con index.html viejo.
const cssHashes = [];
if (existsSync(join(ROOT, 'css'))) {
    mkdirSync(join(DIST, 'css'), { recursive: true });
    for (const name of readdirSync(join(ROOT, 'css'))) {
        if (!name.endsWith('.css')) continue;
        const rawCss = readFileSync(join(ROOT, 'css', name));
        writeFileSync(join(DIST, 'css', name), rawCss);
        const h = createHash('sha256').update(rawCss).digest('hex').slice(0, 10);
        const hashedCss = `${name.slice(0, -4)}-${h}.css`;
        writeFileSync(join(OUT_DIR, hashedCss), rawCss);
        const re = new RegExp(`href="/?css/${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g');
        html = html.replace(re, `href="/a/${hashedCss}"`);
        cssHashes.push(hashedCss);
    }
}
if (/href="\/?css\//.test(html)) {
    throw new Error('[build] quedó un <link> a /css/ sin hashear en dist/index.html');
}
writeFileSync(join(DIST, 'index.html'), html);

// PWA: manifest y service worker (el server también los sirve desde la raíz como respaldo)
for (const f of ['manifest.json', 'sw.js']) {
    if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(DIST, f));
}

console.log(`[build] cliente → dist/a/${hashedName} (${(raw.length / 1024).toFixed(1)} KB) · css: ${cssHashes.join(', ')}`);
