// Regresión Bloque 1 (Etapas 2, 3 y 4):
// - Etapa 2: teclado PC (WASD, flechas, Shift, Espacio, E, R, Q, F, Escape), foco e inputs/modales ocultos.
// - Etapa 3: stats post-partido online con carrera de paquetes + actualización de HistorialLocalStore + Perfil.
// - Etapa 4: CSS con hash en dist/, SW red-primero para CSS sin hash y aviso SW_ACTIVATED / SKIP_WAITING.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    normalizarCodigoTecla,
    escribiendoEnCampo,
    dialogoAbiertoVisible,
    elementoVisible,
    TECLAS_PARTIDO,
} from '../game/teclado.js';
import { HistorialLocalStore } from '../perfil.js';
import { EstadoPartido } from '../sim/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const leer = (f) => readFileSync(join(ROOT, f), 'utf8');

describe('Etapa 2 — normalización de teclas y visibilidad real de UI', () => {
    test('normalizarCodigoTecla soporta todas las teclas por e.code y por respaldo e.key', () => {
        const casos = [
            [{ code: 'KeyW', key: 'w' }, 'KeyW'],
            [{ code: '', key: 'W' }, 'KeyW'],
            [{ code: 'Unidentified', key: 'a' }, 'KeyA'],
            [{ code: '', key: 's' }, 'KeyS'],
            [{ code: '', key: 'D' }, 'KeyD'],
            [{ code: '', key: 'ArrowUp' }, 'ArrowUp'],
            [{ code: '', key: 'ArrowDown' }, 'ArrowDown'],
            [{ code: '', key: 'ArrowLeft' }, 'ArrowLeft'],
            [{ code: '', key: 'ArrowRight' }, 'ArrowRight'],
            [{ code: 'ShiftRight', key: 'Shift' }, 'ShiftRight'],
            [{ code: '', key: 'Shift' }, 'ShiftLeft'],
            [{ code: '', key: ' ' }, 'Space'],
            [{ code: '', key: 'e' }, 'KeyE'],
            [{ code: '', key: 'R' }, 'KeyR'],
            [{ code: '', key: 'q' }, 'KeyQ'],
            [{ code: '', key: 'f' }, 'KeyF'],
            [{ code: '', key: 'Escape' }, 'Escape'],
            [{ code: 'NumpadEnter', key: 'Enter' }, 'Enter'],
        ];
        for (const [ev, esp] of casos) {
            assert.equal(normalizarCodigoTecla(ev), esp, JSON.stringify(ev));
        }
        for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'Space', 'KeyE', 'KeyR', 'KeyQ', 'KeyF']) {
            assert.ok(TECLAS_PARTIDO.has(c), c);
        }
    });

    test('inputs ocultos, deshabilitados o tipo checkbox/range NO secuestran el teclado', () => {
        const rectVis = () => [{ width: 100, height: 30 }];
        const rectOculto = () => [];

        const inputVisible = { tagName: 'INPUT', type: 'text', getClientRects: rectVis, closest: () => null };
        assert.equal(escribiendoEnCampo(inputVisible), true);

        const inputEnPadreOculto = { tagName: 'INPUT', type: 'text', getClientRects: rectOculto, closest: () => null };
        assert.equal(escribiendoEnCampo(inputEnPadreOculto), false);

        const inputAncestroHidden = { tagName: 'INPUT', type: 'text', getClientRects: rectVis, closest: (s) => (s === '[hidden]' ? {} : null) };
        assert.equal(escribiendoEnCampo(inputAncestroHidden), false);

        const inputDisabled = { tagName: 'INPUT', type: 'text', disabled: true, getClientRects: rectVis, closest: () => null };
        assert.equal(escribiendoEnCampo(inputDisabled), false);

        const sliderVolumen = { tagName: 'INPUT', type: 'range', getClientRects: rectVis, closest: () => null };
        assert.equal(escribiendoEnCampo(sliderVolumen), false);
    });

    test('un #menu-dialog.open invisible (regresión Liga/Copa) NO cuenta como modal activo', () => {
        const clases = { contains: (c) => c === 'open' };
        const dlgOculto = { classList: clases, getClientRects: () => [], closest: () => null };
        const dlgVisible = { classList: clases, getClientRects: () => [{ width: 400, height: 300 }], closest: () => null };
        assert.equal(dialogoAbiertoVisible(dlgOculto), false);
        assert.equal(dialogoAbiertoVisible(dlgVisible), true);
        assert.equal(elementoVisible({ hidden: true, getClientRects: () => [{ width: 10 }] }), false);
    });

    test('index.html mantiene #menu-dialog fuera de #main-menu y #gameCanvas enfocable', () => {
        const html = leer('index.html');
        const cierreMenu = html.indexOf('</section>');
        const posDialog = html.indexOf('id="menu-dialog"');
        assert.ok(cierreMenu > 0 && posDialog > cierreMenu, '#menu-dialog debe vivir fuera de #main-menu');
        assert.match(html, /<canvas[^>]*id="gameCanvas"[^>]*tabindex="-1"/);
    });

    test('Game._bindInput responde a todas las teclas de partido, pausa y blur sin clic previo', async () => {
        const winListeners = {};
        const docListeners = {};
        let canvasFocused = false;
        let inputBlurred = false;
        const dialogClasses = new Set(['open']); // incluso si quedó .open pero oculto
        const elems = {
            'menu-dialog': {
                classList: {
                    contains: (c) => dialogClasses.has(c),
                    remove: (c) => dialogClasses.delete(c),
                },
                getClientRects: () => [],
                closest: () => null,
            },
            'team-select': { hidden: true, getClientRects: () => [] },
            'mode-menu': { hidden: true, getClientRects: () => [] },
        };
        const canvas = {
            addEventListener: () => {},
            focus: () => { canvasFocused = true; },
        };
        const prevWin = globalThis.window;
        const prevDoc = globalThis.document;
        const prevEst = globalThis.EstadoPartido;
        globalThis.EstadoPartido = EstadoPartido;
        globalThis.window = {
            addEventListener: (t, fn) => { (winListeners[t] ||= []).push(fn); },
        };
        globalThis.document = {
            visibilityState: 'visible',
            body: {},
            activeElement: { blur: () => { inputBlurred = true; } },
            getElementById: (id) => elems[id] || null,
            addEventListener: (t, fn) => { (docListeners[t] ||= []).push(fn); },
        };
        try {
            const { Game } = await import('../game.js');
            await import('../game/input.js');

            const acciones = [];
            const inst = Object.create(Game.prototype);
            inst.canvas = canvas;
            inst.menuVisible = false;
            inst.enLinea = false;
            inst.ball = {};
            inst.teclas = { w: false, a: false, s: false, d: false, shift: false };
            inst._playSoundtrack = () => {};
            inst._pauseOptions = () => [{ action: 'continuar' }, { action: 'salir' }];
            inst._switchPlayer = () => acciones.push('cambiar');
            inst.player = {
                keys: { up: false, down: false, left: false, right: false, shift: false },
                actionSpace: () => acciones.push('espacio'),
                actionSlide: () => acciones.push('barrer'),
                actionPass: () => acciones.push('pase'),
                actionLongPass: () => acciones.push('paseLargo'),
                releaseShotCharge: () => acciones.push('soltarTiro'),
            };
            inst.gestor = {
                estado: EstadoPartido.EN_JUEGO,
                pausado: false,
                pauseMenuSelection: 0,
                isPlaying: () => true,
                getLocalTeammates: () => [],
            };

            inst._bindInput();
            inst._prepararFocoPartido();
            assert.equal(canvasFocused, true);
            assert.equal(inputBlurred, true);
            assert.equal(dialogClasses.has('open'), false);
            acciones.length = 0;

            const kd = (ev) => {
                let prev = false;
                for (const fn of winListeners.keydown) {
                    fn({ target: canvas, repeat: false, preventDefault: () => { prev = true; }, ...ev });
                }
                return prev;
            };
            const ku = (ev) => {
                for (const fn of winListeners.keyup) {
                    fn({ target: canvas, preventDefault: () => {}, ...ev });
                }
            };

            assert.equal(kd({ code: 'KeyW', key: 'w' }), true);
            assert.equal(inst.player.keys.up, true);
            ku({ code: 'KeyW', key: 'w' });
            assert.equal(inst.player.keys.up, false);

            // Respaldo por e.key cuando e.code viene vacío
            assert.equal(kd({ code: '', key: 'ArrowLeft' }), true);
            assert.equal(inst.player.keys.left, true);
            assert.equal(kd({ code: 'ArrowDown' }), true);
            assert.equal(inst.player.keys.down, true);
            assert.equal(kd({ code: 'KeyD' }), true);
            assert.equal(inst.player.keys.right, true);
            assert.equal(kd({ code: 'ShiftLeft' }), true);
            assert.equal(inst.player.keys.shift, true);

            kd({ code: 'Space' });
            ku({ code: 'Space' });
            kd({ code: 'KeyE' });
            kd({ code: 'KeyR' });
            kd({ code: 'KeyQ' });
            kd({ code: 'KeyF' });
            assert.deepEqual(acciones, ['espacio', 'soltarTiro', 'pase', 'paseLargo', 'cambiar', 'barrer']);

            // Blur limpia todas las teclas apretadas
            for (const fn of winListeners.blur) fn();
            assert.deepEqual(inst.player.keys, { up: false, down: false, left: false, right: false, shift: false });

            // Escape pausa y vuelve a reanudar
            kd({ code: 'Escape' });
            assert.equal(inst.gestor.pausado, true);
            kd({ code: 'Escape' });
            assert.equal(inst.gestor.pausado, false);
        } finally {
            globalThis.window = prevWin;
            globalThis.document = prevDoc;
            globalThis.EstadoPartido = prevEst;
        }
    });
});

describe('Etapa 3 — stats post-partido online tardías y perfil local', () => {
    test('HistorialLocalStore.actualizarStats completa una entrada sin duplicarla', () => {
        HistorialLocalStore.limpiar();
        const e = HistorialLocalStore.registrar({
            resultado: 'win',
            gf: 2,
            gc: 1,
            modo: 'online',
            equipoLocal: 'aurora',
            equipoRival: 'huracan',
            stats: null,
        });
        assert.equal(e.stats, null);
        const ok = HistorialLocalStore.actualizarStats(e.id, {
            posesionPct: 58,
            tiros: 7,
            tirosAlArco: 5,
            pases: 18,
            pasesCompletados: 15,
            recuperaciones: 6,
            atajadas: 3,
        });
        assert.equal(ok, true);
        assert.equal(HistorialLocalStore.lista().length, 1);
        const p = HistorialLocalStore.perfil();
        assert.equal(p.partidas, 1);
        assert.equal(p.estadisticas.partidosConStats, 1);
        assert.equal(p.estadisticas.posesionPromedio, 58);
        assert.equal(p.estadisticas.tirosAlArco, 5);
        HistorialLocalStore.limpiar();
    });

    test('_esperandoResumenOnline retiene el guardado hasta recibir resumen_partido', async () => {
        HistorialLocalStore.limpiar();
        const { Game } = await import('../game.js');
        const inst = Object.create(Game.prototype);
        inst.enLinea = true;
        inst.rolEnLinea = 'Local';
        inst.seleccion = { local: 'aurora', rival: 'huracan' };
        inst.gestor = { golesLocal: 3, golesRival: 0, cartel: 'VICTORIA' };
        inst._rankingAnotado = false;
        inst._ultimoResumenOnline = null;
        inst._esperaResumenDesde = 0;

        // Llega FINALIZADO antes que resumen_partido: no debe clavar stats:null todavía
        inst._anotarResultadoRanking('VICTORIA');
        assert.equal(inst._rankingAnotado, false);
        assert.equal(HistorialLocalStore.lista().length, 0);

        // Llega resumen_partido un instante después: ahora sí persiste con stats reales
        inst._ultimoResumenOnline = {
            equipos: { local: { posesionPct: 62, tiros: 9, tirosAlArco: 6, pases: 20, pasesCompletados: 16 } },
            figura: { nombre: 'Mati', rating: 8.7 },
        };
        inst._anotarResultadoRanking('VICTORIA');
        assert.equal(inst._rankingAnotado, true);
        const guardadas = HistorialLocalStore.lista();
        assert.equal(guardadas.length, 1);
        assert.equal(guardadas[0].stats.posesionPct, 62);
        assert.equal(guardadas[0].stats.tirosAlArco, 6);
        HistorialLocalStore.limpiar();
    });
});

describe('Etapa 4 — PWA, CSS con hash y configs de despliegue', () => {
    test('sw.js usa red-primero para CSS/JS sin hash y avisa SW_ACTIVATED al activar', async () => {
        const src = leer('sw.js');
        const mensajes = [];
        const handlers = {};
        const almacen = new Map();
        const cache = {
            match: async (k) => almacen.get(typeof k === 'string' ? k : k.url)?.clone(),
            put: async (k, r) => void almacen.set(typeof k === 'string' ? k : k.url, r),
        };
        let versionRed = 'v1';
        let skipLlamado = false;
        const ctx = {
            URL,
            Response,
            Promise,
            Map,
            self: {
                location: { origin: 'http://x' },
                addEventListener: (t, f) => (handlers[t] = f),
                skipWaiting: async () => { skipLlamado = true; },
                clients: {
                    claim: async () => {},
                    matchAll: async () => [{ postMessage: (m) => mensajes.push(m) }],
                },
            },
            caches: { open: async () => cache, keys: async () => ['chaquito-viejo'], delete: async () => true },
            fetch: async (req) => new Response('css-' + versionRed + ':' + req.url, { status: 200 }),
        };
        vm.runInNewContext(src, ctx);

        const pedir = async (u) => {
            let p = null;
            handlers.fetch({ request: { url: 'http://x' + u, method: 'GET', mode: 'cors', headers: { has: () => false } }, respondWith: (x) => (p = x) });
            return await p;
        };

        // CSS sin hash: si el servidor cambia a v2, la primera carga ya recibe v2 (nunca CSS viejo)
        assert.equal(await (await pedir('/css/screens.css')).text(), 'css-v1:http://x/css/screens.css');
        versionRed = 'v2';
        assert.equal(await (await pedir('/css/screens.css')).text(), 'css-v2:http://x/css/screens.css');

        // CSS con hash en /a/: inmutable (caché primero)
        const rHash1 = await (await pedir('/a/screens-abcdef1234.css')).text();
        versionRed = 'v3';
        const rHash2 = await (await pedir('/a/screens-abcdef1234.css')).text();
        assert.equal(rHash1, rHash2);

        // Activate borra cachés viejos y avisa a las ventanas abiertas
        let actProm = null;
        handlers.activate({ waitUntil: (p) => (actProm = p) });
        await actProm;
        assert.equal(mensajes.length, 1);
        assert.equal(mensajes[0].type, 'SW_ACTIVATED');

        handlers.message({ data: { type: 'SKIP_WAITING' } });
        assert.equal(skipLlamado, true);
    });

    test('dist/index.html enlaza CSS con hash en /a/ y Procfile/nixpacks compilan dist/', () => {
        if (existsSync(join(ROOT, 'dist/index.html'))) {
            const distHtml = leer('dist/index.html');
            assert.doesNotMatch(distHtml, /href="\/?css\//);
            assert.match(distHtml, /href="\/a\/base-[a-f0-9]{10}\.css"/);
            assert.match(distHtml, /href="\/a\/screens-[a-f0-9]{10}\.css"/);
        }
        assert.match(leer('Procfile'), /npm start/);
        assert.match(leer('nixpacks.toml'), /npm run build/);
    });
});
