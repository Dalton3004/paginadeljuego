/**
 * Genera el paquete estático listo para GitHub Pages en `dist/pages/`
 * (rutas relativas `./` para funcionar bajo `/<repo>/`, `.nojekyll`, `404.html`
 * y URL por defecto del servidor online gratuito en Render).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const PAGES = join(DIST, 'pages');

const SERVIDOR_DEFAULT = String(
    process.env.LIGA_SERVIDOR || 'https://liga-chaquito-f8.onrender.com'
)
    .trim()
    .replace(/\/+$/, '');

// 1. Ejecutar el build principal (valida planteles, compila JS/CSS con hash en dist/)
execFileSync(process.execPath, [join(ROOT, 'scripts/build-client.mjs')], {
    cwd: ROOT,
    stdio: 'inherit',
});

// 2. Preparar carpeta limpia dist/pages/
rmSync(PAGES, { recursive: true, force: true });
mkdirSync(PAGES, { recursive: true });

for (const dir of ['a', 'assets', 'css']) {
    const srcDir = join(DIST, dir);
    if (existsSync(srcDir)) {
        cpSync(srcDir, join(PAGES, dir), { recursive: true });
    }
}
if (existsSync(join(DIST, 'sw.js'))) {
    cpSync(join(DIST, 'sw.js'), join(PAGES, 'sw.js'));
}

// 3. Adaptar index.html a subruta relativa (./) e inyectar servidor online por defecto
let html = readFileSync(join(DIST, 'index.html'), 'utf8');
html = html
    .replace(/href="\/manifest\.json"/g, 'href="./manifest.json"')
    .replace(/href="\/assets\//g, 'href="./assets/')
    .replace(/href="\/a\//g, 'href="./a/')
    .replace(/src="\/a\//g, 'src="./a/');

const inlineCfg = `<script>window.LIGA_SERVIDOR=window.LIGA_SERVIDOR||${JSON.stringify(SERVIDOR_DEFAULT)};</script>\n    `;
html = html.replace('<script type="module" src="./a/', `${inlineCfg}<script type="module" src="./a/`);

writeFileSync(join(PAGES, 'index.html'), html);
writeFileSync(join(PAGES, '404.html'), html);
writeFileSync(join(PAGES, '.nojekyll'), '');

// 4. Adaptar manifest.json a subruta relativa (./) para instalación PWA desde GitHub Pages
const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.json'), 'utf8'));
manifest.start_url = './';
manifest.scope = './';
if (Array.isArray(manifest.icons)) {
    manifest.icons = manifest.icons.map((ic) => ({
        ...ic,
        src: String(ic.src || '').replace(/^\//, './'),
    }));
}
writeFileSync(join(PAGES, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

console.log(`[build:pages] GitHub Pages listo en dist/pages/ · servidor online: ${SERVIDOR_DEFAULT}`);
