/**
 * Entry del cliente (esbuild ESM).
 * Un solo módulo reemplaza la cadena de <script> y los ?v= manuales.
 */
import {
    inicializarConfigServidor,
    esHostEstatico,
    obtenerUrlServidor,
    despertarServidorOnline,
} from './servidor.js';

inicializarConfigServidor();

import '../utils_ui.js';
import { startGame } from '../game.js';

// Mixins de Game (side-effect: Object.assign sobre Game.prototype)
import '../game/menu.js';
import '../game/online.js';
import '../game/equipos.js';
import '../game/tactil.js';
import '../game/audio.js';
import '../game/clima.js';
import '../game/eventos_especiales.js';
import '../game/hinchada_dinamica.js';
import '../game/replay.js';
import '../game/penales.js';
import '../game/noticias_ui.js';
import '../game/mi_club_ui.js';
import '../game/ficha_jugador_ui.js';
import '../game/modos_extra_ui.js';
import '../game/navegacion_ui.js';
import '../game/menu_dashboard.js';
import '../game/fase_d_partido.js';
import '../game/postpartido.js';
import '../game/input.js';
import '../game/render.js';

// UI / social (enganchan botones del DOM)
import '../social.js';
import { SettingsUI } from '../settings.js';

// Telemetría: errores del cliente + latencia hacia el servidor
import { crearTelemetria } from '../net/telemetria.js';
import { instalarActualizaciones } from './actualizacion.js';

// Arranque
function boot() {
    const estatico = esHostEstatico();
    if (!estatico) {
        const telemetria = crearTelemetria({ baseUrl: obtenerUrlServidor({ paraApi: true }) });
        telemetria.instalarHandlersGlobales();
        // Latencia cada 15 s, solo con la pestaña visible (no gasta datos en segundo plano)
        setInterval(() => {
            if (document.visibilityState === 'visible') telemetria.medirLatencia();
        }, 15000);
    } else {
        // En GitHub Pages pre-despierta una vez el servidor gratuito de Render al abrir el menú
        setTimeout(() => {
            despertarServidorOnline(false);
        }, 750);
    }

    startGame('gameCanvas');
    // Settings panel si existe el hit
    try {
        if (typeof SettingsUI !== 'undefined' && SettingsUI.enganchar) SettingsUI.enganchar();
    } catch (e) { /* optional */ }
}

// PWA: service worker (carga rápida y Solo/Liga sin conexión) + aviso de versión nueva.
instalarActualizaciones();

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
} else {
    boot();
}
