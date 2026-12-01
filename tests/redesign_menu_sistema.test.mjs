// Regresión Bloques 2, 3 y 4 (Etapas 5 a 24):
// - Etapa 5: tokens.css + components.css + accesibilidad (fontScale, highContrast, reduceMotion).
// - Etapas 6, 7 y 10: Menú Principal PC (2 columnas + Dashboard vivo) y Móvil (vertical + barra inferior).
// - Etapa 8: Selector de Modos en tarjetas reales con badges dinámicos.
// - Etapa 9: Selector de Equipos con stepper numerado, matchup preview y estrellas/favorito.
// - Etapas 12, 13, 14 y 16: Controles táctiles sin recorte, Post-Partido 2 cols/1 col, barras con líder y Conferencia visual.
// - Etapas 15, 17, 18, 19, 20, 21 y 24: Diario con portada destacada, Mi Club, Liga móvil priorizada, Copa camino a la final y CSS modular.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { EQUIPOS } from '../assets/equipos.js';
import { LigaCore } from '../liga.js';
import { CopaCore } from '../copa.js';
import { construirModeloDashboardMenu } from '../game/menu_dashboard.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const leer = (f) => readFileSync(join(ROOT, f), 'utf8');

describe('Etapa 5 y 24 — arquitectura CSS modular, tokens y componentes', () => {
    test('tokens.css define tipografía dual, colores Chaquito y hooks de accesibilidad', () => {
        const css = leer('css/tokens.css');
        assert.match(css, /--font-display:/);
        assert.match(css, /--font-ui:/);
        assert.match(css, /--accent-gold:\s*#ffcc00/i);
        assert.match(css, /body\.a11y-font-large/);
        assert.match(css, /body\.a11y-high-contrast/);
        assert.match(css, /body\.a11y-reduce-motion/);
    });

    test('components.css, menu.css, postmatch.css y universe.css están enlazados en index.html', () => {
        const html = leer('index.html');
        for (const href of ['/css/tokens.css', '/css/components.css', '/css/menu.css', '/css/postmatch.css', '/css/universe.css']) {
            assert.ok(html.includes(`href="${href}"`), `Falta enlace a ${href}`);
        }
        const comp = leer('css/components.css');
        for (const cls of ['.ui-btn', '.ui-card', '.ui-stat-card', '.ui-badge', '.ui-tabs', '.ui-progress', '.ui-empty-state']) {
            assert.ok(comp.includes(cls), `Falta componente ${cls}`);
        }
    });
});

describe('Etapas 6, 7, 8 y 9 — estructura HTML real sin hitboxes invisibles', () => {
    test('index.html conserva todos los IDs interactivos y agrega shell PC/Móvil, ModeCards y Stepper', () => {
        const html = leer('index.html');
        for (const id of [
            'main-menu', 'menu-dashboard', 'menu-mobile-next',
            'play-hit', 'rank-hit', 'settings-hit', 'news-hit', 'hub-hit', 'social-hit',
            'mode-menu', 'mode-solo-hit', 'mode-online-hit', 'mode-league-hit',
            'mode-copa-hit', 'mode-supercopa-hit', 'mode-arcade-hit', 'mode-desafios-hit', 'mode-historia-hit', 'mode-club-hit', 'mode-back-hit',
            'team-select', 'ts-stepper', 'ts-matchup', 'ts-grid', 'ts-weather', 'ts-kit', 'ts-random', 'ts-back',
        ]) {
            assert.ok(html.includes(`id="${id}"`), `Falta #${id} en index.html`);
        }
        assert.doesNotMatch(html, /id="mode-menu-art"/, 'El selector de modos ya no debe depender de la imagen plana con hitboxes');
        assert.doesNotMatch(leer('css/social.css'), /left:\s*83%/, 'social.css no debe conservar hitboxes porcentuales obsoletas');
    });
});

describe('Etapa 10 — Dashboard vivo del menú principal con datos reales', () => {
    test('sin torneo activo muestra tarjeta de bienvenida y editorial sin inventar partidos', () => {
        const m = construirModeloDashboardMenu({
            catalogo: EQUIPOS,
            liga: null,
            copa: null,
            supercopaDisponible: false,
            carrera: { reputacion: { general: 54 }, palmares: { ligas: 1, copas: 0, supercopas: 0 }, noticias: [], noticiasSinLeer: 0 },
            perfilLocal: { partidas: 0, efectividad: 0, rachaActual: 0, partidosInvicto: 0 },
            desafiosCompletados: 2,
            totalDesafios: 5,
            favoritoId: 'retoneta',
            sesionNombre: 'Dalton',
        });
        assert.equal(m.proximoPartido.tipo, 'bienvenida');
        assert.equal(m.usuario.logueado, true);
        assert.equal(m.usuario.nombre, 'Dalton');
        assert.equal(m.usuario.favorito.elegido, true);
        assert.equal(m.badges.desafios, '2/5');
        assert.equal(m.resumen.palmares.total, 1);
        assert.equal(m.ultimaNoticia.real, false);
    });

    test('con Liga activa construye el próximo partido real, puesto, puntos y titular del Diario', () => {
        const ids = EQUIPOS.map((e) => e.id);
        const liga = LigaCore.crear({ ids, miEquipo: 'retoneta', dificultad: 'normal', formato: 'ida' });
        const m = construirModeloDashboardMenu({
            catalogo: EQUIPOS,
            liga,
            copa: null,
            supercopaDisponible: false,
            carrera: {
                reputacion: { general: 68 },
                palmares: { ligas: 2, copas: 1, supercopas: 0 },
                noticiasSinLeer: 3,
                noticias: [{ categoria: 'LIGA', titular: 'La Retoneta pisa fuerte en el arranque', bajada: 'Triunfo clave de local.', destacada: true }],
            },
            perfilLocal: { partidas: 6, efectividad: 67, rachaActual: 3, partidosInvicto: 4 },
            desafiosCompletados: 4,
            totalDesafios: 5,
            favoritoId: 'retoneta',
        });
        assert.ok(m.proximoPartido.tipo === 'liga_partido' || m.proximoPartido.tipo === 'liga_libre');
        assert.match(m.proximoPartido.torneo, /LIGA CHAQUITO · FECHA 1/);
        assert.equal(m.badges.liga, 'FECHA 1');
        assert.equal(m.badges.noticias, '3 NUEVAS');
        assert.equal(m.resumen.racha.valor, '+3 G');
        assert.equal(m.ultimaNoticia.real, true);
        assert.match(m.ultimaNoticia.titular, /Retoneta/);
    });

    test('con Copa activa (sin Liga) prioriza el cruce eliminatorio actual', () => {
        const ids = EQUIPOS.slice(0, 8).map((e) => e.id);
        const copa = CopaCore.crear({ ids, miEquipo: ids[0], dificultad: 'normal', formato: 'unico' });
        const m = construirModeloDashboardMenu({
            catalogo: EQUIPOS,
            liga: null,
            copa,
            supercopaDisponible: true,
        });
        assert.ok(m.proximoPartido.tipo === 'copa_partido' || m.proximoPartido.tipo === 'copa_en_curso');
        assert.equal(m.badges.copa, 'EN CURSO');
        assert.equal(m.badges.supercopa, '¡LISTA!');
    });
});

describe('Etapas 12 a 21 — Táctil, Post-Partido, Conferencia, Diario, Liga, Copa y Modos Extra', () => {
    test('postmatch.css aplica escala táctil por esquina (sin recortar #touch-controls) y grilla de 2 columnas', () => {
        const pmCss = leer('css/postmatch.css');
        assert.match(pmCss, /#touch-controls\.tc-scale-grande[\s\S]*?transform:\s*none/);
        assert.match(pmCss, /\.pm-resumen-grid/);
        assert.match(pmCss, /\.pm-conf-scene/);
        assert.match(pmCss, /\.pm-stat-vals b\.l\.lead/);
    });

    test('noticias_ui, liga, copa y modos_extra exponen las nuevas estructuras visuales responsivas', () => {
        assert.match(leer('game/noticias_ui.js'), /nw-hero-card/);
        assert.match(leer('game/noticias_ui.js'), /nw-secondary-grid/);
        assert.match(leer('liga.js'), /lg-main-split/);
        assert.match(leer('liga.js'), /col-wdl/);
        assert.match(leer('copa.js'), /cp-path-strip/);
        assert.match(leer('game/modos_extra_ui.js'), /ex-challenge-card/);
        assert.match(leer('game/modos_extra_ui.js'), /ex-arcade-lab/);
        assert.match(leer('game/modos_extra_ui.js'), /ex-story-card/);
    });
});
