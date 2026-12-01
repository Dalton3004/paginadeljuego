// Liga Chaquito F8 — utilidades puras de teclado y foco (sin dependencias del juego).
// Se usan desde game/input.js y se testean en node (tests/teclado_pc_pwa_stats.test.mjs).

/** e.key → e.code para navegadores / layouts que no informan e.code (vacío o "Unidentified"). */
const KEY_A_CODE = {
    w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD',
    e: 'KeyE', r: 'KeyR', q: 'KeyQ', f: 'KeyF',
    arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight',
    up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
    ' ': 'Space', spacebar: 'Space',
    shift: 'ShiftLeft',
    escape: 'Escape', esc: 'Escape',
    enter: 'Enter',
    backspace: 'Backspace',
};

/** Códigos que el juego entiende (cualquier otro e.code se devuelve tal cual). */
const CODIGOS_CONOCIDOS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyR', 'KeyQ', 'KeyF',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'ShiftLeft', 'ShiftRight', 'Space', 'Escape', 'Enter', 'NumpadEnter', 'Backspace',
]);

/** Teclas de partido: durante el juego se les hace preventDefault (sin scroll ni búsqueda rápida). */
export const TECLAS_PARTIDO = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyR', 'KeyQ', 'KeyF',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'ShiftLeft', 'ShiftRight', 'Space',
]);

/** Teclas de movimiento (se sueltan siempre en keyup para que nadie quede corriendo). */
export const TECLAS_MOVIMIENTO = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'ShiftLeft', 'ShiftRight',
]);

/**
 * Código de tecla normalizado: prioriza e.code y cae a e.key si falta.
 * @param {{code?: string, key?: string}} e
 * @returns {string}
 */
export function normalizarCodigoTecla(e) {
    if (!e) return '';
    const code = typeof e.code === 'string' ? e.code : '';
    if (code === 'NumpadEnter') return 'Enter';
    if (CODIGOS_CONOCIDOS.has(code)) return code;
    const key = typeof e.key === 'string' ? e.key : '';
    if (key) {
        const k = key.toLowerCase();
        if (KEY_A_CODE[k]) return KEY_A_CODE[k];
    }
    return code && code !== 'Unidentified' ? code : '';
}

/**
 * true si el elemento está realmente visible (no `hidden`, sin ancestro display:none,
 * no visibility:hidden). Sirve también para elementos position:fixed (offsetParent es null).
 */
export function elementoVisible(el) {
    if (!el || el.isConnected === false) return false;
    if (el.hidden) return false;
    if (typeof el.closest === 'function' && el.closest('[hidden]')) return false;
    if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return false;
    const win = el.ownerDocument && el.ownerDocument.defaultView;
    if (win && typeof win.getComputedStyle === 'function') {
        const cs = win.getComputedStyle(el);
        if (cs && (cs.visibility === 'hidden' || cs.display === 'none')) return false;
    }
    return true;
}

/** true si el foco está en un campo de texto VISIBLE y habilitado (login, código de sala…). */
export function escribiendoEnCampo(t) {
    if (!t || !t.tagName) return false;
    const tag = String(t.tagName).toUpperCase();
    const editable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!t.isContentEditable;
    if (!editable) return false;
    if (tag === 'INPUT') {
        const tipo = String(t.type || 'text').toLowerCase();
        // Checkboxes, radios, rangos y botones no capturan letras.
        if (['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file'].includes(tipo)) return false;
    }
    if (t.disabled || t.readOnly) return false;
    return elementoVisible(t);
}

/** true si el diálogo modal global está abierto Y visible. */
export function dialogoAbiertoVisible(dialog) {
    return !!(dialog && dialog.classList && dialog.classList.contains('open') && elementoVisible(dialog));
}
