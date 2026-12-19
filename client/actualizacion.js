/**
 * Actualizaciones del juego (Etapa 4): registro del service worker y aviso "Hay una versión nueva".
 *
 * - Registra /sw.js con updateViaCache: 'none' (el navegador nunca usa una copia HTTP vieja del SW).
 * - Si una versión nueva toma el control de una pestaña que ya tenía SW, muestra #aviso-version.
 * - Nunca interrumpe un partido en juego: el aviso espera a que termine o se pause.
 * - RECARGAR recarga la página; DESPUÉS oculta el aviso (se vuelve a ofrecer en la próxima versión).
 */

let pendiente = null;      // texto del aviso esperando a que termine el partido
let timerEspera = null;
let versionMostrada = '';

function juego() {
    return typeof window !== 'undefined' ? window.__game : null;
}

/** true si hay un partido corriendo (offline u online) y el aviso molestaría. */
function partidoEnJuego() {
    const g = juego();
    if (!g || !g.gestor || g.menuVisible) return false;
    if (g.gestor.pausado || g._menuOnline) return false;
    return typeof g.gestor.isPlaying === 'function' ? !!g.gestor.isPlaying() : false;
}

function mostrarAhora(texto) {
    const box = document.getElementById('aviso-version');
    if (!box) return;
    const txt = document.getElementById('aviso-version-txt');
    if (txt && texto) txt.textContent = texto;
    box.hidden = false;
}

/**
 * Pide mostrar el aviso de versión nueva. Si hay partido en juego, se pospone.
 * @param {string} texto
 * @param {string} [version] evita repetir el mismo aviso si el usuario eligió DESPUÉS
 */
export function pedirAvisoVersion(texto, version = '') {
    if (version && version === versionMostrada) return;
    if (version) versionMostrada = version;
    if (!partidoEnJuego()) {
        mostrarAhora(texto);
        return;
    }
    pendiente = texto;
    if (timerEspera) return;
    timerEspera = setInterval(() => {
        if (partidoEnJuego()) return;
        clearInterval(timerEspera);
        timerEspera = null;
        const t = pendiente;
        pendiente = null;
        mostrarAhora(t);
    }, 2000);
}

function engancharBotones() {
    const box = document.getElementById('aviso-version');
    const recargar = document.getElementById('aviso-version-reload');
    const despues = document.getElementById('aviso-version-later');
    if (recargar) recargar.addEventListener('click', () => window.location.reload());
    if (despues) despues.addEventListener('click', () => { if (box) box.hidden = true; });
}

/** Registra el SW y escucha cambios de versión. Falla en silencio si el navegador no lo soporta. */
export function instalarActualizaciones() {
    if (typeof document === 'undefined') return;
    engancharBotones();
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const sw = navigator.serviceWorker;
    // Si al cargar ya había un SW controlando, un cambio posterior es una actualización real.
    const teniaControlador = !!sw.controller;
    const avisar = (ver) => {
        if (!teniaControlador) return;
        pedirAvisoVersion('Hay una versión nueva del juego' + (ver ? ' (' + ver.replace('chaquito-', '') + ')' : '') + '. Recargá para actualizar.', ver || 'sw');
    };
    sw.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'SW_ACTIVATED') avisar(e.data.version);
    });
    sw.addEventListener('controllerchange', () => avisar(''));
    const registrar = () => {
        sw.register('./sw.js', { updateViaCache: 'none' })
            .then((reg) => {
                // Revisar si hay SW nuevo al volver a la pestaña (móviles que quedan abiertos días).
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'visible') reg.update().catch(() => {});
                });
            })
            .catch(() => {});
    };
    if (document.readyState === 'complete') registrar();
    else window.addEventListener('load', registrar);
}
