/**
 * ETAPA 22 + V51 — CARACTERÍSTICAS Y PERFILES DE JUGADORES PERSONALIZADOS.
 *
 * Lee los 52 perfiles canónicos de `assets/jugadores.js` (generados desde `assets/jugadores.json`)
 * y mantiene generación determinista como respaldo para clubes ficticios o personalizados.
 *
 * REGLA DE BALANCE: los atributos COMPLEMENTAN el gameplay arcade existente.
 * Cada modificador queda acotado a pocos puntos porcentuales (ver LIMITES_MODIFICADORES).
 * Módulo puro: sin DOM ni fs, testeable en Node y navegador.
 */

import { PLANTELES } from '../sim/planteles.js';
import {
    obtenerPerfilJugador,
    obtenerPlantelPerfiles,
    PLAYER_DATA_VERSION,
} from '../assets/jugadores.js';

export { PLAYER_DATA_VERSION };

export const ATRIBUTOS_ORDEN = ['velocidad', 'tiro', 'regate', 'pase', 'fuerza', 'defensa', 'atajada'];

export const ATRIBUTOS_EXTENDIDOS_ORDEN = [
    'velocidad',
    'aceleracion',
    'tiro',
    'potencia',
    'precision',
    'regate',
    'control',
    'pase',
    'paseLargo',
    'fuerza',
    'defensa',
    'resistencia',
    'reaccion',
    'atajada',
];

export const ATRIBUTOS_ETIQUETA = {
    velocidad: 'VEL',
    aceleracion: 'ACE',
    tiro: 'TIR',
    potencia: 'POT',
    precision: 'PRE',
    regate: 'REG',
    control: 'CTL',
    pase: 'PAS',
    paseLargo: 'PLG',
    fuerza: 'FUE',
    defensa: 'DEF',
    resistencia: 'RES',
    reaccion: 'REA',
    atajada: 'ATA',
};

export const RASGOS = {
    CLUTCH: { id: 'CLUTCH', icono: '⏱', nombre: 'CLUTCH', desc: 'Remate un poco más fuerte en los últimos 20 segundos.' },
    CEREBRO: { id: 'CEREBRO', icono: '🧠', nombre: 'CEREBRO', desc: 'Pases un poco más tensos y precisos.' },
    'CAÑÓN': { id: 'CAÑÓN', icono: '💥', nombre: 'CAÑÓN', desc: 'Remate potente desde lejos.' },
    VELOZ: { id: 'VELOZ', icono: '⚡', nombre: 'VELOZ', desc: 'Un punto extra de velocidad punta.' },
    MURO: { id: 'MURO', icono: '🧱', nombre: 'MURO', desc: 'Arquero de reflejos rápidos / defensor que no se cansa de cerrar.' },
    GAMBETA: { id: 'GAMBETA', icono: '🌀', nombre: 'GAMBETA', desc: 'Conduce la pelota casi sin frenar.' },
    TANQUE: { id: 'TANQUE', icono: '🛡', nombre: 'TANQUE', desc: 'Gasta menos resistencia en el ida y vuelta.' },
    'PULMÓN': { id: 'PULMÓN', icono: '🫁', nombre: 'PULMÓN', desc: 'Recupera el aire más rápido.' },
    PRIMER_TOQUE: { id: 'PRIMER_TOQUE', icono: '🎯', nombre: 'PRIMER TOQUE', desc: 'Control más limpio al recibir pases fuertes.' },
    AMBIDIESTRO: { id: 'AMBIDIESTRO', icono: '🦶', nombre: 'AMBIDIESTRO', desc: 'Sin penalización al definir con perfil cambiado.' },
    CABEZAZO: { id: 'CABEZAZO', icono: '🦅', nombre: 'CABEZAZO', desc: 'Mejor alcance e impacto en pelotas aéreas.' },
    INTERCEPTOR: { id: 'INTERCEPTOR', icono: '🧲', nombre: 'INTERCEPTOR', desc: 'Corta líneas de pase con mayor lectura.' },
    PRESIONADOR: { id: 'PRESIONADOR', icono: '🔥', nombre: 'PRESIONADOR', desc: 'Achica rápido tras pérdida en campo rival.' },
    ASISTIDOR: { id: 'ASISTIDOR', icono: '🎁', nombre: 'ASISTIDOR', desc: 'Pases filtrados más cómodos para el compañero.' },
    ESPECIALISTA: { id: 'ESPECIALISTA', icono: '🎯', nombre: 'ESPECIALISTA', desc: 'Mayor precisión en pelota parada y media distancia.' },
    PARADON: { id: 'PARADON', icono: '🧤', nombre: 'PARADÓN', desc: 'Alcance extra en tiros esquinados.' },
    SALIDOR: { id: 'SALIDOR', icono: '🏃', nombre: 'SALIDOR', desc: 'Achica rápido fuera del área chica.' },
    REFLEJOS: { id: 'REFLEJOS', icono: '⚡', nombre: 'REFLEJOS', desc: 'Reacción felina ante remates cercanos.' },
    CAPITAN: { id: 'CAPITAN', icono: '©️', nombre: 'CAPITÁN', desc: 'Sostiene el temple y ordena al equipo bajo presión.' },
    CONTRAGOLPE: { id: 'CONTRAGOLPE', icono: '🚀', nombre: 'CONTRAGOLPE', desc: 'Aceleración explosiva apenas recupera su equipo.' },
    ULTIMO_HOMBRE: { id: 'ULTIMO_HOMBRE', icono: '🛡️', nombre: 'ÚLTIMO HOMBRE', desc: 'Cierres más firmes siendo el último defensor.' },
    MOTOR: { id: 'MOTOR', icono: '⚙️', nombre: 'MOTOR', desc: 'Ritmo constante todo el partido sin caer en baches.' },
    REGATE_CORTO: { id: 'REGATE_CORTO', icono: '🪄', nombre: 'REGATE CORTO', desc: 'Giros más cerrados con pelota dominada.' },
    REMATE_COLOCADO: { id: 'REMATE_COLOCADO', icono: '🏹', nombre: 'COLOCADO', desc: 'Busca los palos con mayor puntería.' },
};

const PERFIL_CLUB_FALLBACK = {
    retoneta: { velocidad: 4, tiro: 5, regate: 4, pase: 3, fuerza: 0, defensa: -2, atajada: 0 },
    el_boguero: { velocidad: 0, tiro: 3, regate: 0, pase: 1, fuerza: 6, defensa: 4, atajada: 2 },
    macabro: { velocidad: -1, tiro: 0, regate: -2, pase: 0, fuerza: 5, defensa: 7, atajada: 4 },
};

const PERFIL_SLOT_FALLBACK = {
    0: { velocidad: 4, aceleracion: 5, tiro: 7, potencia: 5, precision: 6, regate: 4, control: 4, pase: -1, paseLargo: -2, fuerza: -1, defensa: -8, resistencia: 1, reaccion: 3, atajada: -40 },
    1: { velocidad: 1, aceleracion: 2, tiro: 0, potencia: 0, precision: 2, regate: 3, control: 5, pase: 7, paseLargo: 6, fuerza: 0, defensa: 0, resistencia: 4, reaccion: 2, atajada: -40 },
    2: { velocidad: -1, aceleracion: -1, tiro: -4, potencia: 3, precision: -3, regate: -3, control: 0, pase: 1, paseLargo: 3, fuerza: 5, defensa: 8, resistencia: 3, reaccion: 1, atajada: -40 },
    gk: { velocidad: -12, aceleracion: -10, tiro: -18, potencia: 2, precision: -8, regate: -20, control: -8, pase: -4, paseLargo: 3, fuerza: 2, defensa: 4, resistencia: 0, reaccion: 6, atajada: 8 },
};

export const LIMITES_MODIFICADORES = {
    velocidad: [0.96, 1.05],
    aceleracion: [0.92, 1.10],
    tiro: [0.95, 1.07],
    potencia: [0.95, 1.07],
    precision: [0.94, 1.08],
    control: [0.95, 1.06],
    pase: [0.97, 1.04],
    paseLargo: [0.95, 1.07],
    stamina: [0.85, 1.15],
    reaccionArquero: [0.85, 1.12],
    alcanceArquero: [0.94, 1.08],
};

function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
}

function round3(v) {
    return Math.round(v * 1000) / 1000;
}

function hashTexto(s) {
    let h = 2166136261;
    const t = String(s || '');
    for (let i = 0; i < t.length; i++) {
        h ^= t.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
}

function estrellasDe(equipoId, catalogo) {
    const lista = Array.isArray(catalogo)
        ? catalogo
        : typeof globalThis !== 'undefined' && Array.isArray(globalThis.EQUIPOS)
        ? globalThis.EQUIPOS
        : [];
    const eq = lista.find((e) => e && e.id === equipoId);
    const n = eq && Number(eq.estrellas);
    return Number.isFinite(n) ? clamp(Math.round(n), 1, 5) : 3;
}

/**
 * Atributos de un jugador: usa primero su PlayerProfile oficial y cae a fórmula determinista si es club custom.
 */
export function atributosJugador(equipoId, slot = 0, { catalogo = null } = {}) {
    const perfil = obtenerPerfilJugador(equipoId, slot);
    if (perfil && perfil.atributos) {
        return { ...perfil.atributos };
    }
    const est = estrellasDe(equipoId, catalogo);
    const base = 52 + est * 6;
    const pc = PERFIL_CLUB_FALLBACK[equipoId] || {};
    const ps = PERFIL_SLOT_FALLBACK[slot] || PERFIL_SLOT_FALLBACK[0];
    const semilla = hashTexto(`${equipoId}:${slot}`);
    const out = {};
    ATRIBUTOS_EXTENDIDOS_ORDEN.forEach((k, i) => {
        const ruido = ((semilla >>> ((i * 3) % 24)) % 7) - 3;
        out[k] = clamp(Math.round(base + (pc[k] || 0) + (ps[k] || 0) + ruido), 40, 95);
    });
    return out;
}

/** Rasgos del jugador: prioriza el perfil canónico y deriva automáticamente en equipos custom. */
export function rasgosJugador(equipoId, slot = 0, atributos = null) {
    const perfil = obtenerPerfilJugador(equipoId, slot);
    if (perfil && Array.isArray(perfil.rasgos) && perfil.rasgos.length > 0) {
        return perfil.rasgos.slice();
    }
    const a = atributos || atributosJugador(equipoId, slot);
    const derivados = [];
    if (slot === 'gk') {
        if (a.atajada >= 84) derivados.push('MURO');
        if ((a.reaccion || a.atajada) >= 84) derivados.push('REFLEJOS');
    } else {
        if (a.tiro >= 86) derivados.push('CAÑÓN');
        if (a.velocidad >= 85) derivados.push('VELOZ');
        if (a.pase >= 85) derivados.push('CEREBRO');
        if (a.regate >= 86) derivados.push('GAMBETA');
        if (a.defensa >= 86) derivados.push('MURO');
        if (a.fuerza >= 86) derivados.push('TANQUE');
    }
    const lista = [];
    for (const r of derivados) {
        if (RASGOS[r] && !lista.includes(r)) lista.push(r);
        if (lista.length >= 2) break;
    }
    return lista;
}

/**
 * Media general ponderada por puesto específico (PUNTA, VOLANTE, CIERRE, ARQUERO).
 */
export function mediaJugador(atributos, slot = 0) {
    if (!atributos) return 0;
    const v = (k, def = 70) => (Number.isFinite(atributos[k]) ? atributos[k] : def);
    if (slot === 'gk' || slot === 'ARQUERO') {
        const ata = v('atajada');
        const rea = v('reaccion', ata);
        return Math.round(
            ata * 0.58 + rea * 0.17 + v('defensa') * 0.10 + v('pase') * 0.08 + v('fuerza') * 0.07
        );
    }
    if (slot === 0 || slot === 'PUNTA') {
        return Math.round(
            v('tiro') * 0.30 +
                v('velocidad') * 0.25 +
                v('regate') * 0.20 +
                v('pase') * 0.10 +
                v('fuerza') * 0.10 +
                v('defensa') * 0.05
        );
    }
    if (slot === 1 || slot === 'VOLANTE') {
        return Math.round(
            v('pase') * 0.28 +
                v('regate') * 0.22 +
                v('velocidad') * 0.18 +
                v('defensa') * 0.14 +
                v('tiro') * 0.10 +
                v('fuerza') * 0.08
        );
    }
    if (slot === 2 || slot === 'CIERRE') {
        return Math.round(
            v('defensa') * 0.34 +
                v('fuerza') * 0.24 +
                v('pase') * 0.16 +
                v('velocidad') * 0.14 +
                v('regate') * 0.07 +
                v('tiro') * 0.05
        );
    }
    const claves = ['velocidad', 'tiro', 'regate', 'pase', 'fuerza', 'defensa'];
    return Math.round(claves.reduce((s, k) => s + v(k), 0) / claves.length);
}

/** Plantel completo con atributos, rasgos, media y metadatos visuales/identitarios. */
export function plantelConAtributos(equipoId, { catalogo = null } = {}) {
    const perfiles = obtenerPlantelPerfiles(equipoId);
    if (perfiles.length === 4) {
        return perfiles.map((p) => ({
            id: p.id,
            playerId: p.id,
            equipoId: p.equipoId,
            nombre: p.nombre,
            apodo: p.apodo,
            numero: p.numero,
            slot: p.slot,
            puesto: p.puesto,
            pierna: p.pierna,
            estiloIA: p.estiloIA,
            skin: p.skin,
            visual: p.visual,
            celebracion: p.celebracion,
            frase: p.frase,
            atributos: { ...p.atributos },
            rasgos: p.rasgos.slice(),
            media: p.media,
            profile: p,
        }));
    }

    const pl = PLANTELES[equipoId] || { campo: ['Capitán', 'Volante', 'Punta'], gk: 'Arquero' };
    const puestos = ['PUNTA', 'VOLANTE', 'CIERRE'];
    const dorsales = [9, 8, 4];
    const out = pl.campo.map((nombre, i) => {
        const at = atributosJugador(equipoId, i, { catalogo });
        return {
            id: `${equipoId || 'club'}_${i}`,
            playerId: `${equipoId || 'club'}_${i}`,
            equipoId: equipoId || '',
            nombre,
            apodo: '',
            numero: dorsales[i] || i + 2,
            slot: i,
            puesto: puestos[i] || 'CAMPO',
            pierna: 'DERECHA',
            estiloIA: 'BOX_TO_BOX',
            skin: null,
            visual: null,
            celebracion: 'normal',
            frase: '',
            atributos: at,
            rasgos: rasgosJugador(equipoId, i, at),
            media: mediaJugador(at, i),
            profile: null,
        };
    });
    const atGk = atributosJugador(equipoId, 'gk', { catalogo });
    out.push({
        id: `${equipoId || 'club'}_gk`,
        playerId: `${equipoId || 'club'}_gk`,
        equipoId: equipoId || '',
        nombre: pl.gk,
        apodo: '',
        numero: 1,
        slot: 'gk',
        puesto: 'ARQUERO',
        pierna: 'DERECHA',
        estiloIA: 'ARQUERO_REACTIVO',
        skin: null,
        visual: null,
        celebracion: 'normal',
        frase: '',
        atributos: atGk,
        rasgos: rasgosJugador(equipoId, 'gk', atGk),
        media: mediaJugador(atGk, 'gk'),
        profile: null,
    });
    return out;
}

/**
 * Combina modificadores precomputados de `PlayerProfile.mods` con el estado de forma dinámico.
 */
export function combinarModsConForma(modsBase, forma = null) {
    if (!modsBase) return modificadoresDesdeAtributos({}, [], forma);
    const et = forma && forma.etiqueta;
    if (!et || et === 'normal') return modsBase;
    const L = LIMITES_MODIFICADORES;
    let velocidad = modsBase.velocidad;
    let stamina = modsBase.stamina;
    let aceleracion = modsBase.aceleracion || 1;
    if (et === 'excelente') {
        stamina -= 0.06;
        velocidad += 0.01;
        aceleracion += 0.015;
    } else if (et === 'cansado') {
        stamina += 0.10;
        velocidad -= 0.015;
        aceleracion -= 0.02;
    }
    return {
        ...modsBase,
        velocidad: round3(clamp(velocidad, L.velocidad[0], L.velocidad[1])),
        aceleracion: round3(clamp(aceleracion, L.aceleracion[0], L.aceleracion[1])),
        stamina: round3(clamp(stamina, L.stamina[0], L.stamina[1])),
    };
}

/**
 * Convierte atributos + rasgos + estado de forma en multiplicadores suaves y acotados para el motor.
 */
export function modificadoresDesdeAtributos(atributos, rasgos = [], forma = null) {
    const a = atributos || {};
    const r = new Set(rasgos || []);
    const d = (k, fallbackKey = null) => {
        const raw = Number.isFinite(Number(a[k]))
            ? Number(a[k])
            : fallbackKey && Number.isFinite(Number(a[fallbackKey]))
            ? Number(a[fallbackKey])
            : 70;
        return (raw - 70) / 100;
    };
    const L = LIMITES_MODIFICADORES;

    let velocidad =
        1 +
        d('velocidad') * 0.10 +
        (r.has('VELOZ') ? 0.02 : 0) +
        (r.has('GAMBETA') ? 0.005 : 0) +
        (r.has('CONTRAGOLPE') ? 0.01 : 0);
    let aceleracion =
        1 +
        d('aceleracion', 'velocidad') * 0.18 +
        (r.has('VELOZ') ? 0.025 : 0) +
        (r.has('CONTRAGOLPE') ? 0.03 : 0) +
        (r.has('MOTOR') ? 0.015 : 0);
    let tiro =
        1 +
        d('tiro') * 0.15 +
        (r.has('CAÑÓN') ? 0.04 : 0) +
        (r.has('REMATE_COLOCADO') ? 0.015 : 0);
    let potencia =
        1 +
        d('potencia', 'tiro') * 0.16 +
        (r.has('CAÑÓN') ? 0.035 : 0) +
        (r.has('TANQUE') ? 0.015 : 0);
    let precision =
        1 +
        d('precision', 'tiro') * 0.16 +
        (r.has('REMATE_COLOCADO') ? 0.035 : 0) +
        (r.has('ESPECIALISTA') ? 0.025 : 0) +
        (r.has('PRIMER_TOQUE') ? 0.01 : 0);
    let control =
        1 +
        d('control', 'regate') * 0.14 +
        (r.has('GAMBETA') ? 0.02 : 0) +
        (r.has('REGATE_CORTO') ? 0.025 : 0) +
        (r.has('PRIMER_TOQUE') ? 0.02 : 0);
    let pase =
        1 +
        d('pase') * 0.08 +
        (r.has('CEREBRO') ? 0.025 : 0) +
        (r.has('ASISTIDOR') ? 0.02 : 0);
    let paseLargo =
        1 +
        d('paseLargo', 'pase') * 0.14 +
        (r.has('CEREBRO') ? 0.02 : 0) +
        (r.has('ASISTIDOR') ? 0.02 : 0) +
        (r.has('ESPECIALISTA') ? 0.02 : 0);
    let stamina =
        1 -
        d('fuerza') * 0.12 -
        d('resistencia', 'fuerza') * 0.12 -
        (r.has('TANQUE') ? 0.045 : 0) -
        (r.has('PULMÓN') ? 0.055 : 0) -
        (r.has('MOTOR') ? 0.045 : 0);
    let reaccionArquero =
        1 -
        d('atajada') * 0.22 -
        d('reaccion', 'atajada') * 0.10 -
        (r.has('MURO') ? 0.05 : 0) -
        (r.has('REFLEJOS') ? 0.045 : 0) -
        (r.has('PARADON') ? 0.025 : 0);
    let alcanceArquero =
        1 +
        d('atajada') * 0.12 +
        (r.has('PARADON') ? 0.035 : 0) +
        (r.has('MURO') ? 0.02 : 0);

    const et = forma && forma.etiqueta;
    if (et === 'excelente') {
        stamina -= 0.06;
        velocidad += 0.01;
        aceleracion += 0.015;
    } else if (et === 'cansado') {
        stamina += 0.10;
        velocidad -= 0.015;
        aceleracion -= 0.02;
    }

    return {
        velocidad: round3(clamp(velocidad, L.velocidad[0], L.velocidad[1])),
        aceleracion: round3(clamp(aceleracion, L.aceleracion[0], L.aceleracion[1])),
        tiro: round3(clamp(tiro, L.tiro[0], L.tiro[1])),
        potencia: round3(clamp(potencia, L.potencia[0], L.potencia[1])),
        precision: round3(clamp(precision, L.precision[0], L.precision[1])),
        control: round3(clamp(control, L.control[0], L.control[1])),
        pase: round3(clamp(pase, L.pase[0], L.pase[1])),
        paseLargo: round3(clamp(paseLargo, L.paseLargo[0], L.paseLargo[1])),
        stamina: round3(clamp(stamina, L.stamina[0], L.stamina[1])),
        reaccionArquero: round3(clamp(reaccionArquero, L.reaccionArquero[0], L.reaccionArquero[1])),
        alcanceArquero: round3(clamp(alcanceArquero, L.alcanceArquero[0], L.alcanceArquero[1])),
        clutch: r.has('CLUTCH'),
        ambidiestro: r.has('AMBIDIESTRO'),
        cabezazo: r.has('CABEZAZO'),
        interceptor: r.has('INTERCEPTOR'),
        presionador: r.has('PRESIONADOR'),
        ultimoHombre: r.has('ULTIMO_HOMBRE'),
        salidor: r.has('SALIDOR'),
        capitan: r.has('CAPITAN'),
    };
}

/** Multiplicador extra de remate para rasgo CLUTCH en los últimos segundos. */
export function factorClutch(tieneClutch, segundosRestantes) {
    return tieneClutch && Number(segundosRestantes) <= 20 ? 1.05 : 1;
}

if (typeof globalThis !== 'undefined') {
    globalThis.AtributosChaquito = {
        atributosJugador,
        rasgosJugador,
        mediaJugador,
        plantelConAtributos,
        modificadoresDesdeAtributos,
        combinarModsConForma,
    };
}
