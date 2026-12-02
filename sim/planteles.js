/**
 * Planteles e identidad de jugadores por equipo (4 vs 4: 3 de campo + 1 arquero).
 * Conectado al catálogo canónico inmutable `assets/jugadores.js` (52 PlayerProfile únicos)
 * manteniendo compatibilidad 100% con mobilityId (`local_0`, `rival_gk`) en estadísticas y red.
 */
import { obtenerPerfilJugador } from '../assets/jugadores.js';

export const PLANTELES = {
    retoneta: {
        campo: ['Fabri', 'Mariano', 'Reta'],
        gk: 'Gato',
    },
    el_boguero: {
        campo: ['Boguero', 'Tano', 'Lucho'],
        gk: 'Ruso',
    },
    macabro: {
        campo: ['Sombra', 'Cuervo', 'Dante'],
        gk: 'Muro',
    },
    cattarino: {
        campo: ['Catta', 'Nico', 'Pipo'],
        gk: 'Mono',
    },
    barrio_fino: {
        campo: ['Fino', 'Tomi', 'Joaco'],
        gk: 'Chiqui',
    },
    choborra: {
        campo: ['Chobo', 'Beto', 'Pelado'],
        gk: 'Flaco',
    },
    monarca: {
        campo: ['Rey', 'Conde', 'Duque'],
        gk: 'Bastian',
    },
    norwhisky: {
        campo: ['Whisky', 'Colo', 'Santi'],
        gk: 'Polaco',
    },
    agustintos: {
        campo: ['Agus', 'Nacho', 'Fede'],
        gk: 'Oso',
    },
    trotenham: {
        campo: ['Harry', 'Sonny', 'Mati'],
        gk: 'Loco',
    },
    botajogo: {
        campo: ['Jair', 'Tuco', 'Nene'],
        gk: 'Dida',
    },
    la_tikineta: {
        campo: ['Tiki', 'Mago', 'Enzo'],
        gk: 'Pulpo',
    },
    barranquineros: {
        campo: ['Barranca', 'Chicho', 'Zurdo'],
        gk: 'Laucha',
    },
};

const PLANTEL_GENERICO = {
    local: { campo: ['Capitán', 'Volante', 'Punta'], gk: 'Arquero' },
    rival: { campo: ['Delantero', 'Medio', 'Cierre'], gk: 'Arquero' },
};

export function plantelDeEquipo(equipoId, lado = 'local') {
    const id = String(equipoId || '').trim();
    if (id && PLANTELES[id]) return PLANTELES[id];
    return lado === 'rival' ? PLANTEL_GENERICO.rival : PLANTEL_GENERICO.local;
}

export function slotDeMobilityId(mobilityId, isGK = false) {
    if (isGK) return 'gk';
    const m = /_(\d+)$/.exec(String(mobilityId || ''));
    if (!m) return 0;
    const idx = Number(m[1]);
    return Number.isFinite(idx) ? Math.max(0, Math.min(2, idx)) : 0;
}

export function nombreJugador(equipoId, mobilityId, { isGK = false, team = 'local' } = {}) {
    const slot = slotDeMobilityId(mobilityId, isGK || String(mobilityId || '').endsWith('_gk'));
    const perfil = obtenerPerfilJugador(equipoId, slot);
    if (perfil && perfil.nombre) return perfil.nombre;
    const plantel = plantelDeEquipo(equipoId, team);
    if (slot === 'gk') return plantel.gk;
    return plantel.campo[slot] || plantel.campo[0];
}

/**
 * Asigna identidad estable (`playerId`, `profileId`, `slot`, `nombre`, `equipoId`, `profile`)
 * a una lista de instancias `Jugador` (en O(1) sin clonar perfiles).
 */
export function asignarNombresPlantel(players, { localId = '', rivalId = '', aplicarStatsPerfil = false } = {}) {
    if (!Array.isArray(players)) return players;
    let idxLocal = 0;
    let idxRival = 0;
    const puestosDefault = ['PUNTA', 'VOLANTE', 'CIERRE'];

    for (const p of players) {
        if (!p) continue;
        const team = p.team === 'rival' ? 'rival' : 'local';
        const eqId = team === 'rival' ? rivalId : localId;
        let mov = p.mobilityId;
        if (!mov || mov === 'local' || mov === 'rival') {
            if (p.isGK) mov = team + '_gk';
            else {
                const n = team === 'rival' ? idxRival++ : idxLocal++;
                mov = `${team}_${n}`;
            }
        } else if (!p.isGK) {
            if (team === 'rival') idxRival++;
            else idxLocal++;
        }

        const slot = slotDeMobilityId(mov, !!p.isGK);
        const perfil = obtenerPerfilJugador(eqId, slot);

        p.playerId = mov;
        p.slot = slot;
        p.equipoId = eqId || p.equipoId || '';
        p.profile = perfil || null;
        p.profileId = perfil ? perfil.id : `${p.equipoId || team}_${slot}`;
        p.apodo = perfil ? perfil.apodo : '';
        p.numero = perfil ? perfil.numero : slot === 'gk' ? 1 : slot + 2;
        p.puesto = perfil ? perfil.puesto : slot === 'gk' ? 'ARQUERO' : puestosDefault[slot] || 'CAMPO';
        p.pierna = perfil ? perfil.pierna : 'DERECHA';
        p.estiloIA = perfil ? perfil.estiloIA : slot === 'gk' ? 'ARQUERO_REACTIVO' : 'BOX_TO_BOX';
        if (perfil && perfil.skin && !p.skin) {
            p.skin = perfil.skin;
        }

        if (!p.nombre || p._nombreAuto) {
            p.nombre = perfil ? perfil.nombre : nombreJugador(eqId, mov, { isGK: !!p.isGK, team });
            p._nombreAuto = true;
        }

        if (aplicarStatsPerfil && perfil && typeof p.aplicarPerfil === 'function') {
            p.aplicarPerfil(perfil);
        }
    }
    return players;
}

if (typeof globalThis !== 'undefined') {
    globalThis.PLANTELES = PLANTELES;
    globalThis.plantelDeEquipo = plantelDeEquipo;
    globalThis.nombreJugador = nombreJugador;
    globalThis.asignarNombresPlantel = asignarNombresPlantel;
}
