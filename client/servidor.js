/**
 * Resolución centralizada del servidor online (Node + Socket.IO) y despertar automático
 * para hostings estáticos gratuitos (GitHub Pages -> Render Free).
 */

export const SERVIDOR_RENDER_DEFAULT = 'https://liga-chaquito-f8.onrender.com';
const STORAGE_KEY = 'chaquito_servidor_online';

let inicializado = false;
let ultimoWakeAt = 0;

function limpiarUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    try {
        const u = new URL(s);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
        return (u.origin + u.pathname).replace(/\/+$/, '');
    } catch {
        return '';
    }
}

export function esHostEstatico(loc = globalThis.location) {
    if (!loc || !loc.hostname) return false;
    const h = String(loc.hostname).toLowerCase();
    return (
        h.endsWith('.github.io') ||
        h.endsWith('.pages.dev') ||
        h.endsWith('.netlify.app') ||
        h.endsWith('.vercel.app')
    );
}

export function inicializarConfigServidor() {
    if (inicializado || typeof window === 'undefined' || !window.location) return;
    inicializado = true;

    try {
        const params = new URLSearchParams(window.location.search || '');
        const q = (params.get('servidor') || params.get('server') || '').trim();
        if (q === 'reset' || q === 'default') {
            try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
        } else if (q) {
            const limpia = limpiarUrl(q);
            if (limpia) {
                try { localStorage.setItem(STORAGE_KEY, limpia); } catch { /* ignore */ }
                window.LIGA_SERVIDOR = limpia;
                return;
            }
        }
    } catch { /* ignore */ }

    try {
        const guardado = limpiarUrl(localStorage.getItem(STORAGE_KEY));
        if (guardado) {
            window.LIGA_SERVIDOR = guardado;
            return;
        }
    } catch { /* ignore */ }

    if (window.LIGA_SERVIDOR) {
        const inyectado = limpiarUrl(window.LIGA_SERVIDOR);
        if (inyectado) {
            window.LIGA_SERVIDOR = inyectado;
            return;
        }
    }

    if (esHostEstatico(window.location)) {
        window.LIGA_SERVIDOR = SERVIDOR_RENDER_DEFAULT;
    }
}

export function fijarUrlServidorOnline(nuevaUrl) {
    if (typeof window === 'undefined') return '';
    const texto = String(nuevaUrl || '').trim();
    if (!texto || texto === 'reset' || texto === 'default') {
        try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
        window.LIGA_SERVIDOR = esHostEstatico(window.location) ? SERVIDOR_RENDER_DEFAULT : '';
    } else {
        const limpia = limpiarUrl(texto.startsWith('http') ? texto : 'https://' + texto);
        if (!limpia) return '';
        try { localStorage.setItem(STORAGE_KEY, limpia); } catch { /* ignore */ }
        window.LIGA_SERVIDOR = limpia;
    }
    despertarServidorOnline(true);
    return obtenerUrlServidor({ paraApi: false });
}

export function obtenerUrlServidor({ paraApi = false } = {}) {
    if (typeof location === 'undefined') return '';
    inicializarConfigServidor();

    if (typeof window !== 'undefined' && window.LIGA_SERVIDOR) {
        return String(window.LIGA_SERVIDOR).replace(/\/+$/, '');
    }
    if (location.protocol === 'file:') {
        return paraApi ? '' : 'http://127.0.0.1:3001';
    }
    const local = ['localhost', '127.0.0.1', ''].includes(location.hostname);
    if (!local) return location.origin;
    if (location.port === '3001') return location.origin;
    return paraApi ? '' : 'http://127.0.0.1:3001';
}

export function esServidorRemoto() {
    if (typeof location === 'undefined') return false;
    const srv = obtenerUrlServidor({ paraApi: false });
    if (!srv) return false;
    return srv !== location.origin && !srv.includes('127.0.0.1') && !srv.includes('localhost');
}

export function etiquetaServidorCorta(url = obtenerUrlServidor({ paraApi: false })) {
    if (!url) return 'local';
    return String(url).replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

/**
 * Envía un ping silencioso a /health cuando el frontend corre en GitHub Pages
 * para que Render Free vaya despertando mientras el jugador navega el menú.
 */
export function despertarServidorOnline(forzar = false) {
    if (typeof fetch !== 'function' || !esServidorRemoto()) return Promise.resolve(false);
    const ahora = Date.now();
    if (!forzar && ahora - ultimoWakeAt < 45_000) return Promise.resolve(true);
    ultimoWakeAt = ahora;
    const base = obtenerUrlServidor({ paraApi: false });
    return fetch(base + '/health', { mode: 'cors', cache: 'no-store' })
        .then((r) => Boolean(r && r.ok))
        .catch(() => false);
}

function pausaMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Espera hasta ~55s a que un servidor gratuito (Render Free) termine de despertar
 * antes de inyectar /socket.io/socket.io.js. En servidor local no agrega demora.
 */
export async function esperarServidorDespierto(base, { timeoutMs = 55_000, onProgreso = null, sigueActivo = null } = {}) {
    const limpio = String(base || '').replace(/\/+$/, '');
    if (!limpio || !esServidorRemoto() || typeof fetch !== 'function') return true;

    const t0 = Date.now();
    let intento = 0;
    while (Date.now() - t0 < timeoutMs) {
        if (typeof sigueActivo === 'function' && !sigueActivo()) return false;
        intento++;
        try {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
            const r = await fetch(limpio + '/health', {
                mode: 'cors',
                cache: 'no-store',
                signal: ctrl ? ctrl.signal : undefined,
            });
            if (timer) clearTimeout(timer);
            if (r && r.ok) return true;
        } catch {
            // Render Free sigue despertando
        }
        if (typeof sigueActivo === 'function' && !sigueActivo()) return false;
        const seg = Math.max(1, Math.round((Date.now() - t0) / 1000));
        if (typeof onProgreso === 'function' && intento >= 1) {
            onProgreso(seg);
        }
        await pausaMs(2500);
    }
    return false;
}

if (typeof window !== 'undefined') {
    window.ChaquitoServidor = {
        SERVIDOR_RENDER_DEFAULT,
        esHostEstatico,
        inicializarConfigServidor,
        fijarUrlServidorOnline,
        obtenerUrlServidor,
        esServidorRemoto,
        etiquetaServidorCorta,
        despertarServidorOnline,
        esperarServidorDespierto,
    };
}
