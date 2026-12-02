#!/usr/bin/env node
/**
 * Herramienta oficial de catálogo de jugadores personalizados — Liga Chaquito F8.
 *
 * Modos de uso:
 *   node tools/generar_jugadores.mjs --init   # Genera assets/jugadores.json base (52 jugadores) + assets/jugadores.js
 *   node tools/generar_jugadores.mjs          # Valida assets/jugadores.json y sincroniza assets/jugadores.js
 *   node tools/generar_jugadores.mjs --check  # Verifica integridad y sincronía exacta JSON <-> JS (para build/CI)
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUTA_EQUIPOS_JSON = join(ROOT, 'assets/equipos.json');
const RUTA_EQUIPOS_JS = join(ROOT, 'assets/equipos.js');
const RUTA_JUGADORES_JSON = join(ROOT, 'assets/jugadores.json');
const RUTA_JUGADORES_JS = join(ROOT, 'assets/jugadores.js');

export const PLAYER_DATA_VERSION = 1;

export const CLAVES_ATRIBUTOS = [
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

export const RASGOS_VALIDOS = new Set([
    'CLUTCH',
    'CEREBRO',
    'CAÑÓN',
    'VELOZ',
    'MURO',
    'GAMBETA',
    'TANQUE',
    'PULMÓN',
    'PRIMER_TOQUE',
    'AMBIDIESTRO',
    'CABEZAZO',
    'INTERCEPTOR',
    'PRESIONADOR',
    'ASISTIDOR',
    'ESPECIALISTA',
    'PARADON',
    'SALIDOR',
    'REFLEJOS',
    'CAPITAN',
    'CONTRAGOLPE',
    'ULTIMO_HOMBRE',
    'MOTOR',
    'REGATE_CORTO',
    'REMATE_COLOCADO',
]);

export const ESTILOS_IA_VALIDOS = new Set([
    'FINALIZADOR',
    'VELOZ',
    'GAMBETEADOR',
    'CEREBRO',
    'BOX_TO_BOX',
    'TANQUE',
    'MARCADOR',
    'PASADOR',
    'PRESIONADOR',
    'CONTRAGOLPEADOR',
    'ARQUERO_REACTIVO',
    'ARQUERO_SALIDOR',
    'ARQUERO_BLOQUEADOR',
]);

export const CELEBRACIONES_VALIDAS = new Set([
    'normal',
    'baile',
    'hinchada',
    'grupal',
    'acrobatica',
    'especial',
]);

export const PRESUPUESTO_ESTRELLAS = {
    1: [62, 66],
    2: [67, 70],
    3: [72, 76],
    4: [77, 81],
    5: [82, 86],
};

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

function round3(v) {
    return Math.round(v * 1000) / 1000;
}

export function calcularMediaPorPuesto(atributos, slot) {
    const a = atributos;
    if (slot === 'gk') {
        const reacc = Number.isFinite(a.reaccion) ? a.reaccion : a.atajada;
        return Math.round(
            a.atajada * 0.58 + reacc * 0.17 + a.defensa * 0.10 + a.pase * 0.08 + a.fuerza * 0.07
        );
    }
    if (slot === 0) {
        return Math.round(
            a.tiro * 0.30 +
                a.velocidad * 0.25 +
                a.regate * 0.20 +
                a.pase * 0.10 +
                a.fuerza * 0.10 +
                a.defensa * 0.05
        );
    }
    if (slot === 1) {
        return Math.round(
            a.pase * 0.28 +
                a.regate * 0.22 +
                a.velocidad * 0.18 +
                a.defensa * 0.14 +
                a.tiro * 0.10 +
                a.fuerza * 0.08
        );
    }
    return Math.round(
        a.defensa * 0.34 +
            a.fuerza * 0.24 +
            a.pase * 0.16 +
            a.velocidad * 0.14 +
            a.regate * 0.07 +
            a.tiro * 0.05
    );
}

export function precomputarModsBase(atributos, rasgos = []) {
    const a = atributos || {};
    const r = new Set(rasgos || []);
    const d = (k) => ((Number(a[k]) || 70) - 70) / 100;

    const velocidad = clamp(
        1 +
            d('velocidad') * 0.10 +
            (r.has('VELOZ') ? 0.02 : 0) +
            (r.has('GAMBETA') ? 0.005 : 0) +
            (r.has('CONTRAGOLPE') ? 0.01 : 0),
        0.96,
        1.05
    );
    const aceleracion = clamp(
        1 +
            d('aceleracion') * 0.18 +
            (r.has('VELOZ') ? 0.025 : 0) +
            (r.has('CONTRAGOLPE') ? 0.03 : 0) +
            (r.has('MOTOR') ? 0.015 : 0),
        0.92,
        1.10
    );
    const tiro = clamp(
        1 +
            d('tiro') * 0.15 +
            (r.has('CAÑÓN') ? 0.04 : 0) +
            (r.has('REMATE_COLOCADO') ? 0.015 : 0),
        0.95,
        1.07
    );
    const potencia = clamp(
        1 + d('potencia') * 0.16 + (r.has('CAÑÓN') ? 0.035 : 0) + (r.has('TANQUE') ? 0.015 : 0),
        0.95,
        1.07
    );
    const precision = clamp(
        1 +
            d('precision') * 0.16 +
            (r.has('REMATE_COLOCADO') ? 0.035 : 0) +
            (r.has('ESPECIALISTA') ? 0.025 : 0) +
            (r.has('PRIMER_TOQUE') ? 0.01 : 0),
        0.94,
        1.08
    );
    const control = clamp(
        1 +
            d('control') * 0.14 +
            (r.has('GAMBETA') ? 0.02 : 0) +
            (r.has('REGATE_CORTO') ? 0.025 : 0) +
            (r.has('PRIMER_TOQUE') ? 0.02 : 0),
        0.95,
        1.06
    );
    const pase = clamp(
        1 +
            d('pase') * 0.08 +
            (r.has('CEREBRO') ? 0.025 : 0) +
            (r.has('ASISTIDOR') ? 0.02 : 0),
        0.97,
        1.04
    );
    const paseLargo = clamp(
        1 +
            d('paseLargo') * 0.14 +
            (r.has('CEREBRO') ? 0.02 : 0) +
            (r.has('ASISTIDOR') ? 0.02 : 0) +
            (r.has('ESPECIALISTA') ? 0.02 : 0),
        0.95,
        1.07
    );
    const stamina = clamp(
        1 -
            d('fuerza') * 0.12 -
            d('resistencia') * 0.12 -
            (r.has('TANQUE') ? 0.045 : 0) -
            (r.has('PULMÓN') ? 0.055 : 0) -
            (r.has('MOTOR') ? 0.045 : 0),
        0.85,
        1.15
    );
    const reaccionArquero = clamp(
        1 -
            d('atajada') * 0.22 -
            d('reaccion') * 0.10 -
            (r.has('MURO') ? 0.05 : 0) -
            (r.has('REFLEJOS') ? 0.045 : 0) -
            (r.has('PARADON') ? 0.025 : 0),
        0.85,
        1.12
    );
    const alcanceArquero = clamp(
        1 +
            d('atajada') * 0.12 +
            (r.has('PARADON') ? 0.035 : 0) +
            (r.has('MURO') ? 0.02 : 0),
        0.94,
        1.08
    );

    return {
        velocidad: round3(velocidad),
        aceleracion: round3(aceleracion),
        tiro: round3(tiro),
        potencia: round3(potencia),
        precision: round3(precision),
        control: round3(control),
        pase: round3(pase),
        paseLargo: round3(paseLargo),
        stamina: round3(stamina),
        reaccionArquero: round3(reaccionArquero),
        alcanceArquero: round3(alcanceArquero),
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

export function precomputarAiProfile(jugador) {
    const a = jugador.atributos;
    const pos = jugador.posicionamiento || { attackBias: 0, defenseBias: 0, widthBias: 0 };
    const est = jugador.estiloIA;
    const r = new Set(jugador.rasgos || []);

    let shotBias = ((a.tiro - 70) / 100) * 0.6;
    let passBias = ((a.pase - 70) / 100) * 0.6;
    let dribbleBias = ((a.regate - 70) / 100) * 0.6;
    let pressRadiusMul = 1.0;
    let slideTendency = 1.0;
    let gkRushMul = 1.0;
    let gkReachMul = 1.0;
    let gkReflexMul = 1.0;
    let gkReboundMul = 1.0;

    switch (est) {
        case 'FINALIZADOR':
            shotBias += 0.24;
            passBias -= 0.08;
            break;
        case 'VELOZ':
            dribbleBias += 0.18;
            shotBias += 0.08;
            break;
        case 'GAMBETEADOR':
            dribbleBias += 0.26;
            passBias -= 0.05;
            break;
        case 'CEREBRO':
        case 'PASADOR':
            passBias += 0.26;
            shotBias -= 0.08;
            break;
        case 'BOX_TO_BOX':
            pressRadiusMul = 1.12;
            passBias += 0.08;
            shotBias += 0.05;
            break;
        case 'TANQUE':
            pressRadiusMul = 1.08;
            slideTendency = 1.14;
            shotBias += 0.10;
            break;
        case 'MARCADOR':
            pressRadiusMul = 1.14;
            slideTendency = 1.22;
            shotBias -= 0.14;
            break;
        case 'PRESIONADOR':
            pressRadiusMul = 1.22;
            slideTendency = 1.12;
            break;
        case 'CONTRAGOLPEADOR':
            dribbleBias += 0.16;
            shotBias += 0.14;
            break;
        case 'ARQUERO_REACTIVO':
            gkReflexMul = 1.10;
            gkRushMul = 0.86;
            gkReachMul = 1.03;
            gkReboundMul = 0.96;
            break;
        case 'ARQUERO_SALIDOR':
            gkRushMul = 1.24;
            gkReflexMul = 1.02;
            gkReachMul = 1.0;
            gkReboundMul = 1.02;
            break;
        case 'ARQUERO_BLOQUEADOR':
            gkReachMul = 1.09;
            gkReboundMul = 0.82;
            gkRushMul = 0.92;
            gkReflexMul = 0.98;
            break;
    }

    if (r.has('PRESIONADOR')) pressRadiusMul = Math.min(1.28, pressRadiusMul + 0.08);
    if (r.has('INTERCEPTOR')) pressRadiusMul = Math.min(1.28, pressRadiusMul + 0.05);
    if (r.has('ASISTIDOR')) passBias += 0.10;
    if (r.has('SALIDOR')) gkRushMul = Math.min(1.32, gkRushMul + 0.10);
    if (r.has('PARADON')) gkReachMul = Math.min(1.14, gkReachMul + 0.04);
    if (r.has('REFLEJOS')) gkReflexMul = Math.min(1.15, gkReflexMul + 0.04);

    return {
        attackBias: round3(clamp(Number(pos.attackBias) || 0, -1, 1)),
        defenseBias: round3(clamp(Number(pos.defenseBias) || 0, -1, 1)),
        widthBias: round3(clamp(Number(pos.widthBias) || 0, -1, 1)),
        shotBias: round3(clamp(shotBias, -0.35, 0.45)),
        passBias: round3(clamp(passBias, -0.30, 0.45)),
        dribbleBias: round3(clamp(dribbleBias, -0.30, 0.45)),
        pressRadiusMul: round3(clamp(pressRadiusMul, 0.85, 1.28)),
        slideTendency: round3(clamp(slideTendency, 0.80, 1.28)),
        gkRushMul: round3(clamp(gkRushMul, 0.80, 1.32)),
        gkReachMul: round3(clamp(gkReachMul, 0.92, 1.14)),
        gkReflexMul: round3(clamp(gkReflexMul, 0.92, 1.15)),
        gkReboundMul: round3(clamp(gkReboundMul, 0.78, 1.08)),
    };
}

function construirCatalogoSemilla() {
    // 13 equipos x 4 jugadores = 52 perfiles curados a medida con identidades de potrero argentino.
    const definiciones = [
        // =====================================================================
        // 1. EL BOGUERO (5★ -> OVR objetivo 82-86) — Potencia, garra y bombazo
        // =====================================================================
        {
            id: 'el_boguero_boguero',
            equipoId: 'el_boguero',
            slot: 0,
            nombre: 'Boguero',
            apodo: 'El Martillo',
            numero: 9,
            puesto: 'PUNTA',
            pierna: 'DERECHA',
            atributos: { velocidad: 83, aceleracion: 82, tiro: 90, potencia: 92, precision: 85, regate: 81, control: 82, pase: 78, paseLargo: 76, fuerza: 89, defensa: 68, resistencia: 86, reaccion: 84, atajada: 44 },
            rasgos: ['CLUTCH', 'CAÑÓN'],
            estiloIA: 'TANQUE',
            posicionamiento: { attackBias: 0.65, defenseBias: -0.20, widthBias: 0.05 },
            skin: 'player_el_boguero_boguero',
            visual: { peloEstilo: 'rapado', peloColor: '#1a1412', accesorio: 'cinta', accesorioColor: '#f5c542', botinesColor: '#ff3b30', guantesColor: null, cintaCapitan: true, escala: 1.03 },
            celebracion: 'hinchada',
            frase: 'Nueve de choque pesado: si gira en la puerta del área, rompe el arco.',
        },
        {
            id: 'el_boguero_tano',
            equipoId: 'el_boguero',
            slot: 1,
            nombre: 'Tano',
            apodo: 'El Tractor',
            numero: 8,
            puesto: 'VOLANTE',
            pierna: 'DERECHA',
            atributos: { velocidad: 82, aceleracion: 81, tiro: 83, potencia: 85, precision: 80, regate: 82, control: 83, pase: 86, paseLargo: 85, fuerza: 86, defensa: 82, resistencia: 90, reaccion: 82, atajada: 43 },
            rasgos: ['MOTOR', 'INTERCEPTOR'],
            estiloIA: 'BOX_TO_BOX',
            posicionamiento: { attackBias: 0.18, defenseBias: 0.25, widthBias: 0.22 },
            skin: 'player_el_boguero_tano',
            visual: { peloEstilo: 'corto', peloColor: '#2d1e18', accesorio: 'munequera', accesorioColor: '#ffffff', botinesColor: '#111111', guantesColor: null, cintaCapitan: false, escala: 1.01 },
            celebracion: 'normal',
            frase: 'Ida y vuelta sin pedir aire: raspa abajo y llega pisando el área.',
        },
        {
            id: 'el_boguero_lucho',
            equipoId: 'el_boguero',
            slot: 2,
            nombre: 'Lucho',
            apodo: 'El Candado',
            numero: 2,
            puesto: 'CIERRE',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 79, aceleracion: 78, tiro: 72, potencia: 84, precision: 71, regate: 74, control: 77, pase: 80, paseLargo: 83, fuerza: 91, defensa: 89, resistencia: 88, reaccion: 84, atajada: 46 },
            rasgos: ['TANQUE', 'ULTIMO_HOMBRE'],
            estiloIA: 'MARCADOR',
            posicionamiento: { attackBias: -0.45, defenseBias: 0.72, widthBias: -0.15 },
            skin: 'player_el_boguero_lucho',
            visual: { peloEstilo: 'barba', peloColor: '#241914', accesorio: 'ninguno', accesorioColor: null, botinesColor: '#d3202a', guantesColor: null, cintaCapitan: false, escala: 1.04 },
            celebracion: 'grupal',
            frase: 'Cierre zurdo de potrero bravo: cuerpo ancho y despeje sin vueltas.',
        },
        {
            id: 'el_boguero_ruso',
            equipoId: 'el_boguero',
            slot: 'gk',
            nombre: 'Ruso',
            apodo: 'La Grúa',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'DERECHA',
            atributos: { velocidad: 66, aceleracion: 68, tiro: 56, potencia: 82, precision: 64, regate: 52, control: 64, pase: 76, paseLargo: 84, fuerza: 88, defensa: 83, resistencia: 82, reaccion: 85, atajada: 87 },
            rasgos: ['PARADON', 'MURO'],
            estiloIA: 'ARQUERO_BLOQUEADOR',
            posicionamiento: { attackBias: -0.9, defenseBias: 0.95, widthBias: 0 },
            skin: 'player_el_boguero_ruso',
            visual: { peloEstilo: 'rubio_corto', peloColor: '#d8b25c', accesorio: 'guantes', accesorioColor: '#d3202a', botinesColor: '#111111', guantesColor: '#f2f2f2', cintaCapitan: false, escala: 1.04 },
            celebracion: 'normal',
            frase: 'Tapa todo el primer palo con envergadura y descuelga centros con una mano.',
        },

        // =====================================================================
        // 2. MACABRO (5★ -> OVR objetivo 82-86) — Muralla oscura y contra letal
        // =====================================================================
        {
            id: 'macabro_sombra',
            equipoId: 'macabro',
            slot: 0,
            nombre: 'Sombra',
            apodo: 'El Espectro',
            numero: 11,
            puesto: 'PUNTA',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 89, aceleracion: 90, tiro: 87, potencia: 84, precision: 88, regate: 86, control: 85, pase: 79, paseLargo: 75, fuerza: 79, defensa: 72, resistencia: 85, reaccion: 87, atajada: 42 },
            rasgos: ['CONTRAGOLPE', 'REMATE_COLOCADO'],
            estiloIA: 'CONTRAGOLPEADOR',
            posicionamiento: { attackBias: 0.72, defenseBias: -0.15, widthBias: -0.25 },
            skin: 'player_macabro_sombra',
            visual: { peloEstilo: 'largo', peloColor: '#0e0e12', accesorio: 'vincha', accesorioColor: '#e2b422', botinesColor: '#e2b422', guantesColor: null, cintaCapitan: false, escala: 1.00 },
            celebracion: 'especial',
            frase: 'Aparece por atrás del cierre sin hacer ruido y la clava contra el caño.',
        },
        {
            id: 'macabro_cuervo',
            equipoId: 'macabro',
            slot: 1,
            nombre: 'Cuervo',
            apodo: 'El Vigía',
            numero: 5,
            puesto: 'VOLANTE',
            pierna: 'DERECHA',
            atributos: { velocidad: 81, aceleracion: 80, tiro: 79, potencia: 82, precision: 81, regate: 80, control: 82, pase: 85, paseLargo: 87, fuerza: 85, defensa: 87, resistencia: 88, reaccion: 85, atajada: 44 },
            rasgos: ['INTERCEPTOR', 'PRESIONADOR'],
            estiloIA: 'PRESIONADOR',
            posicionamiento: { attackBias: 0.05, defenseBias: 0.42, widthBias: 0.15 },
            skin: 'player_macabro_cuervo',
            visual: { peloEstilo: 'cresta', peloColor: '#16161a', accesorio: 'munequera', accesorioColor: '#e2b422', botinesColor: '#222222', guantesColor: null, cintaCapitan: false, escala: 1.01 },
            celebracion: 'normal',
            frase: 'Huele el pase rival antes de que salga y lanza la contra en un toque.',
        },
        {
            id: 'macabro_dante',
            equipoId: 'macabro',
            slot: 2,
            nombre: 'Dante',
            apodo: 'El Juez',
            numero: 4,
            puesto: 'CIERRE',
            pierna: 'DERECHA',
            atributos: { velocidad: 80, aceleracion: 78, tiro: 71, potencia: 85, precision: 72, regate: 73, control: 76, pase: 81, paseLargo: 84, fuerza: 91, defensa: 92, resistencia: 87, reaccion: 86, atajada: 45 },
            rasgos: ['MURO', 'CAPITAN'],
            estiloIA: 'MARCADOR',
            posicionamiento: { attackBias: -0.52, defenseBias: 0.80, widthBias: 0.0 },
            skin: 'player_macabro_dante',
            visual: { peloEstilo: 'barba', peloColor: '#111111', accesorio: 'cinta', accesorioColor: '#e2b422', botinesColor: '#111111', guantesColor: null, cintaCapitan: true, escala: 1.04 },
            celebracion: 'hinchada',
            frase: 'Capitán impasable: por su sector no pasa ni la pelota ni el delantero.',
        },
        {
            id: 'macabro_muro',
            equipoId: 'macabro',
            slot: 'gk',
            nombre: 'Muro',
            apodo: 'El Cerrojo',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'AMBAS',
            atributos: { velocidad: 68, aceleracion: 70, tiro: 54, potencia: 80, precision: 66, regate: 50, control: 65, pase: 77, paseLargo: 82, fuerza: 89, defensa: 86, resistencia: 84, reaccion: 88, atajada: 90 },
            rasgos: ['MURO', 'REFLEJOS'],
            estiloIA: 'ARQUERO_REACTIVO',
            posicionamiento: { attackBias: -0.95, defenseBias: 0.98, widthBias: 0 },
            skin: 'player_macabro_muro',
            visual: { peloEstilo: 'rapado', peloColor: '#1c1c1c', accesorio: 'guantes', accesorioColor: '#e2b422', botinesColor: '#e2b422', guantesColor: '#111111', cintaCapitan: false, escala: 1.03 },
            celebracion: 'normal',
            frase: 'Leyenda bajo los tres palos: achica el arco hasta volverlo invisible.',
        },

        // =====================================================================
        // 3. CATTARINO F.C. (3★ -> OVR objetivo 72-76) — Agilidad y toque corto
        // =====================================================================
        {
            id: 'cattarino_catta',
            equipoId: 'cattarino',
            slot: 0,
            nombre: 'Catta',
            apodo: 'La Chispa',
            numero: 10,
            puesto: 'PUNTA',
            pierna: 'DERECHA',
            atributos: { velocidad: 82, aceleracion: 84, tiro: 76, potencia: 73, precision: 78, regate: 81, control: 82, pase: 75, paseLargo: 70, fuerza: 66, defensa: 58, resistencia: 76, reaccion: 78, atajada: 41 },
            rasgos: ['REGATE_CORTO', 'CAPITAN'],
            estiloIA: 'GAMBETEADOR',
            posicionamiento: { attackBias: 0.58, defenseBias: -0.18, widthBias: 0.18 },
            skin: 'player_cattarino_catta',
            visual: { peloEstilo: 'rulos', peloColor: '#3a2618', accesorio: 'cinta', accesorioColor: '#5fd8d0', botinesColor: '#5fd8d0', guantesColor: null, cintaCapitan: true, escala: 0.98 },
            celebracion: 'baile',
            frase: 'Gambeta en una baldosa y freno seco para dejar pagando al cierre.',
        },
        {
            id: 'cattarino_nico',
            equipoId: 'cattarino',
            slot: 1,
            nombre: 'Nico',
            apodo: 'El Relojito',
            numero: 8,
            puesto: 'VOLANTE',
            pierna: 'DERECHA',
            atributos: { velocidad: 76, aceleracion: 78, tiro: 71, potencia: 70, precision: 74, regate: 77, control: 79, pase: 78, paseLargo: 75, fuerza: 68, defensa: 70, resistencia: 79, reaccion: 75, atajada: 41 },
            rasgos: ['PRIMER_TOQUE', 'MOTOR'],
            estiloIA: 'PASADOR',
            posicionamiento: { attackBias: 0.15, defenseBias: 0.15, widthBias: -0.20 },
            skin: 'player_cattarino_nico',
            visual: { peloEstilo: 'corto', peloColor: '#503420', accesorio: 'munequera', accesorioColor: '#5fd8d0', botinesColor: '#ffffff', guantesColor: null, cintaCapitan: false, escala: 0.99 },
            celebracion: 'normal',
            frase: 'Recibe perfilado siempre y limpia la jugada con un toque simple.',
        },
        {
            id: 'cattarino_pipo',
            equipoId: 'cattarino',
            slot: 2,
            nombre: 'Pipo',
            apodo: 'El Taba',
            numero: 6,
            puesto: 'CIERRE',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 74, aceleracion: 75, tiro: 64, potencia: 72, precision: 65, regate: 69, control: 71, pase: 73, paseLargo: 72, fuerza: 75, defensa: 77, resistencia: 78, reaccion: 74, atajada: 42 },
            rasgos: ['INTERCEPTOR', 'PULMÓN'],
            estiloIA: 'MARCADOR',
            posicionamiento: { attackBias: -0.38, defenseBias: 0.62, widthBias: 0.10 },
            skin: 'player_cattarino_pipo',
            visual: { peloEstilo: 'vincha_pelo', peloColor: '#221812', accesorio: 'vincha', accesorioColor: '#ffffff', botinesColor: '#111111', guantesColor: null, cintaCapitan: false, escala: 1.00 },
            celebracion: 'grupal',
            frase: 'Liviano pero tiempista: anticipa antes de que el nueve pueda girar.',
        },
        {
            id: 'cattarino_mono',
            equipoId: 'cattarino',
            slot: 'gk',
            nombre: 'Mono',
            apodo: 'El Acróbata',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'DERECHA',
            atributos: { velocidad: 69, aceleracion: 72, tiro: 52, potencia: 71, precision: 60, regate: 55, control: 62, pase: 70, paseLargo: 72, fuerza: 72, defensa: 71, resistencia: 75, reaccion: 78, atajada: 75 },
            rasgos: ['REFLEJOS', 'SALIDOR'],
            estiloIA: 'ARQUERO_SALIDOR',
            posicionamiento: { attackBias: -0.80, defenseBias: 0.88, widthBias: 0 },
            skin: 'player_cattarino_mono',
            visual: { peloEstilo: 'rulos', peloColor: '#261a12', accesorio: 'guantes', accesorioColor: '#5fd8d0', botinesColor: '#5fd8d0', guantesColor: '#5fd8d0', cintaCapitan: false, escala: 1.00 },
            celebracion: 'acrobatica',
            frase: 'Vuela de palo a palo y no duda en salir jugando con los pies.',
        },

        // =====================================================================
        // 4. BARRIO FINO (4★ -> OVR objetivo 77-81) — Lírica, pase y caño
        // =====================================================================
        {
            id: 'barrio_fino_fino',
            equipoId: 'barrio_fino',
            slot: 0,
            nombre: 'Fino',
            apodo: 'El Distinguido',
            numero: 10,
            puesto: 'PUNTA',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 81, aceleracion: 83, tiro: 82, potencia: 76, precision: 88, regate: 87, control: 89, pase: 84, paseLargo: 80, fuerza: 69, defensa: 60, resistencia: 78, reaccion: 83, atajada: 41 },
            rasgos: ['REMATE_COLOCADO', 'GAMBETA'],
            estiloIA: 'GAMBETEADOR',
            posicionamiento: { attackBias: 0.60, defenseBias: -0.22, widthBias: 0.20 },
            skin: 'player_barrio_fino_fino',
            visual: { peloEstilo: 'largo', peloColor: '#2b1d12', accesorio: 'vincha', accesorioColor: '#1f55c8', botinesColor: '#ffffff', guantesColor: null, cintaCapitan: true, escala: 0.99 },
            celebracion: 'baile',
            frase: 'Zurda de seda: jamás le pega fuerte si la puede acariciar al segundo palo.',
        },
        {
            id: 'barrio_fino_tomi',
            equipoId: 'barrio_fino',
            slot: 1,
            nombre: 'Tomi',
            apodo: 'El Arquitecto',
            numero: 8,
            puesto: 'VOLANTE',
            pierna: 'AMBAS',
            atributos: { velocidad: 78, aceleracion: 80, tiro: 75, potencia: 73, precision: 82, regate: 84, control: 86, pase: 87, paseLargo: 85, fuerza: 70, defensa: 73, resistencia: 80, reaccion: 81, atajada: 42 },
            rasgos: ['CEREBRO', 'AMBIDIESTRO'],
            estiloIA: 'CEREBRO',
            posicionamiento: { attackBias: 0.25, defenseBias: 0.15, widthBias: -0.18 },
            skin: 'player_barrio_fino_tomi',
            visual: { peloEstilo: 'rubio_corto', peloColor: '#cfa64e', accesorio: 'munequera', accesorioColor: '#1f55c8', botinesColor: '#1f55c8', guantesColor: null, cintaCapitan: false, escala: 0.99 },
            celebracion: 'normal',
            frase: 'Maneja las dos piernas igual y mete pases filtrados donde nadie ve hueco.',
        },
        {
            id: 'barrio_fino_joaco',
            equipoId: 'barrio_fino',
            slot: 2,
            nombre: 'Joaco',
            apodo: 'El Seda',
            numero: 4,
            puesto: 'CIERRE',
            pierna: 'DERECHA',
            atributos: { velocidad: 77, aceleracion: 78, tiro: 68, potencia: 74, precision: 74, regate: 76, control: 80, pase: 82, paseLargo: 83, fuerza: 76, defensa: 80, resistencia: 81, reaccion: 79, atajada: 43 },
            rasgos: ['PRIMER_TOQUE', 'INTERCEPTOR'],
            estiloIA: 'PASADOR',
            posicionamiento: { attackBias: -0.32, defenseBias: 0.58, widthBias: 0.05 },
            skin: 'player_barrio_fino_joaco',
            visual: { peloEstilo: 'corto', peloColor: '#1f1712', accesorio: 'ninguno', accesorioColor: null, botinesColor: '#f4f4f4', guantesColor: null, cintaCapitan: false, escala: 1.00 },
            celebracion: 'grupal',
            frase: 'Sale jugando limpio desde el fondo aunque lo presionen entre dos.',
        },
        {
            id: 'barrio_fino_chiqui',
            equipoId: 'barrio_fino',
            slot: 'gk',
            nombre: 'Chiqui',
            apodo: 'Guante Blanco',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'DERECHA',
            atributos: { velocidad: 67, aceleracion: 70, tiro: 55, potencia: 74, precision: 68, regate: 58, control: 70, pase: 80, paseLargo: 81, fuerza: 75, defensa: 76, resistencia: 78, reaccion: 81, atajada: 79 },
            rasgos: ['REFLEJOS', 'ASISTIDOR'],
            estiloIA: 'ARQUERO_REACTIVO',
            posicionamiento: { attackBias: -0.88, defenseBias: 0.92, widthBias: 0 },
            skin: 'player_barrio_fino_chiqui',
            visual: { peloEstilo: 'corto', peloColor: '#3b281c', accesorio: 'guantes', accesorioColor: '#ffffff', botinesColor: '#1f55c8', guantesColor: '#ffffff', cintaCapitan: false, escala: 0.98 },
            celebracion: 'normal',
            frase: 'Rápido de piernas abajo y preciso para habilitar la contra con el pie.',
        },

        // =====================================================================
        // 5. CHOBORRA (4★ -> OVR objetivo 77-81) — Oficio pesado y bombazo
        // =====================================================================
        {
            id: 'choborra_chobo',
            equipoId: 'choborra',
            slot: 0,
            nombre: 'Chobo',
            apodo: 'El Bombazo',
            numero: 9,
            puesto: 'PUNTA',
            pierna: 'DERECHA',
            atributos: { velocidad: 75, aceleracion: 74, tiro: 87, potencia: 91, precision: 80, regate: 75, control: 77, pase: 74, paseLargo: 76, fuerza: 88, defensa: 65, resistencia: 77, reaccion: 79, atajada: 42 },
            rasgos: ['CAÑÓN', 'CABEZAZO'],
            estiloIA: 'TANQUE',
            posicionamiento: { attackBias: 0.62, defenseBias: -0.25, widthBias: 0.0 },
            skin: 'player_choborra_chobo',
            visual: { peloEstilo: 'barba', peloColor: '#2c1c12', accesorio: 'cinta', accesorioColor: '#d42a2a', botinesColor: '#111111', guantesColor: null, cintaCapitan: true, escala: 1.04 },
            celebracion: 'hinchada',
            frase: 'Aguanta de espaldas a cualquiera y patea desde mitad de cancha sin aviso.',
        },
        {
            id: 'choborra_beto',
            equipoId: 'choborra',
            slot: 1,
            nombre: 'Beto',
            apodo: 'El Caudillo',
            numero: 10,
            puesto: 'VOLANTE',
            pierna: 'DERECHA',
            atributos: { velocidad: 74, aceleracion: 73, tiro: 81, potencia: 84, precision: 82, regate: 77, control: 80, pase: 82, paseLargo: 84, fuerza: 83, defensa: 77, resistencia: 78, reaccion: 78, atajada: 43 },
            rasgos: ['ESPECIALISTA', 'TANQUE'],
            estiloIA: 'PASADOR',
            posicionamiento: { attackBias: 0.15, defenseBias: 0.22, widthBias: 0.20 },
            skin: 'player_choborra_beto',
            visual: { peloEstilo: 'largo', peloColor: '#382516', accesorio: 'munequera', accesorioColor: '#d42a2a', botinesColor: '#d42a2a', guantesColor: null, cintaCapitan: false, escala: 1.01 },
            celebracion: 'grupal',
            frase: 'Diez clásico de potrero: camina la cancha y mete bochazos milimétricos.',
        },
        {
            id: 'choborra_pelado',
            equipoId: 'choborra',
            slot: 2,
            nombre: 'Pelado',
            apodo: 'La Roca',
            numero: 2,
            puesto: 'CIERRE',
            pierna: 'DERECHA',
            atributos: { velocidad: 72, aceleracion: 71, tiro: 68, potencia: 84, precision: 66, regate: 68, control: 72, pase: 75, paseLargo: 78, fuerza: 89, defensa: 85, resistencia: 82, reaccion: 78, atajada: 44 },
            rasgos: ['TANQUE', 'ULTIMO_HOMBRE'],
            estiloIA: 'MARCADOR',
            posicionamiento: { attackBias: -0.48, defenseBias: 0.74, widthBias: -0.10 },
            skin: 'player_choborra_pelado',
            visual: { peloEstilo: 'calvo', peloColor: '#e0b18a', accesorio: 'munequera', accesorioColor: '#1d4fd0', botinesColor: '#111111', guantesColor: null, cintaCapitan: false, escala: 1.03 },
            celebracion: 'normal',
            frase: 'Cero firulete en el fondo: si choca hombro con hombro, gana siempre.',
        },
        {
            id: 'choborra_flaco',
            equipoId: 'choborra',
            slot: 'gk',
            nombre: 'Flaco',
            apodo: 'El Largo',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 66, aceleracion: 68, tiro: 54, potencia: 78, precision: 62, regate: 52, control: 62, pase: 74, paseLargo: 80, fuerza: 78, defensa: 78, resistencia: 79, reaccion: 79, atajada: 81 },
            rasgos: ['PARADON', 'CABEZAZO'],
            estiloIA: 'ARQUERO_BLOQUEADOR',
            posicionamiento: { attackBias: -0.90, defenseBias: 0.94, widthBias: 0 },
            skin: 'player_choborra_flaco',
            visual: { peloEstilo: 'corto', peloColor: '#221a15', accesorio: 'guantes', accesorioColor: '#1d4fd0', botinesColor: '#f4f4f4', guantesColor: '#d42a2a', cintaCapitan: false, escala: 1.05 },
            celebracion: 'normal',
            frase: 'Brazos larguísimos para descolgar ángulos que parecían gol cantado.',
        },

        // =====================================================================
        // 6. RETONETA F.C. (5★ -> OVR objetivo 82-86) — Íconos oficiales del juego
        // =====================================================================
        {
            id: 'retoneta_fabri',
            equipoId: 'retoneta',
            slot: 0,
            nombre: 'Fabri',
            apodo: 'El Picante',
            numero: 10,
            puesto: 'PUNTA',
            pierna: 'DERECHA',
            atributos: { velocidad: 89, aceleracion: 91, tiro: 90, potencia: 88, precision: 89, regate: 88, control: 88, pase: 83, paseLargo: 80, fuerza: 79, defensa: 66, resistencia: 86, reaccion: 90, atajada: 42 },
            rasgos: ['CLUTCH', 'CAÑÓN'],
            estiloIA: 'FINALIZADOR',
            posicionamiento: { attackBias: 0.70, defenseBias: -0.15, widthBias: 0.12 },
            skin: 'player_fabri',
            visual: { peloEstilo: 'propio_atlas', peloColor: '#1a1412', accesorio: 'cinta', accesorioColor: '#ffcc00', botinesColor: '#2457c9', guantesColor: null, cintaCapitan: true, escala: 1.00 },
            celebracion: 'especial',
            frase: 'Figura estelar de La Retoneta: en los últimos segundos siempre inventa el gol.',
        },
        {
            id: 'retoneta_mariano',
            equipoId: 'retoneta',
            slot: 1,
            nombre: 'Mariano',
            apodo: 'El Maestro',
            numero: 8,
            puesto: 'VOLANTE',
            pierna: 'AMBAS',
            atributos: { velocidad: 84, aceleracion: 85, tiro: 82, potencia: 80, precision: 86, regate: 86, control: 88, pase: 89, paseLargo: 87, fuerza: 78, defensa: 79, resistencia: 87, reaccion: 86, atajada: 43 },
            rasgos: ['CEREBRO', 'ASISTIDOR'],
            estiloIA: 'CEREBRO',
            posicionamiento: { attackBias: 0.25, defenseBias: 0.20, widthBias: -0.20 },
            skin: 'player_mariano',
            visual: { peloEstilo: 'propio_atlas', peloColor: '#241a14', accesorio: 'ninguno', accesorioColor: null, botinesColor: '#ffffff', guantesColor: null, cintaCapitan: false, escala: 1.00 },
            celebracion: 'grupal',
            frase: 'Pausa, cabeza levantada y pase quirúrgico al pie del compañero.',
        },
        {
            id: 'retoneta_reta',
            equipoId: 'retoneta',
            slot: 2,
            nombre: 'Reta',
            apodo: 'El Caudillo',
            numero: 5,
            puesto: 'CIERRE',
            pierna: 'DERECHA',
            atributos: { velocidad: 82, aceleracion: 82, tiro: 76, potencia: 85, precision: 75, regate: 78, control: 80, pase: 83, paseLargo: 84, fuerza: 88, defensa: 87, resistencia: 89, reaccion: 85, atajada: 44 },
            rasgos: ['TANQUE', 'PRESIONADOR'],
            estiloIA: 'BOX_TO_BOX',
            posicionamiento: { attackBias: -0.35, defenseBias: 0.68, widthBias: 0.08 },
            skin: 'player_reta',
            visual: { peloEstilo: 'propio_atlas', peloColor: '#1b1512', accesorio: 'ninguno', accesorioColor: null, botinesColor: '#111111', guantesColor: null, cintaCapitan: false, escala: 1.02 },
            celebracion: 'hinchada',
            frase: 'Alma del fondo: recupera trabando abajo y empuja a todo el equipo adelante.',
        },
        {
            id: 'retoneta_gato',
            equipoId: 'retoneta',
            slot: 'gk',
            nombre: 'Gato',
            apodo: 'El Felino',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'DERECHA',
            atributos: { velocidad: 73, aceleracion: 76, tiro: 56, potencia: 79, precision: 68, regate: 58, control: 68, pase: 80, paseLargo: 82, fuerza: 81, defensa: 82, resistencia: 84, reaccion: 89, atajada: 86 },
            rasgos: ['MURO', 'REFLEJOS'],
            estiloIA: 'ARQUERO_REACTIVO',
            posicionamiento: { attackBias: -0.86, defenseBias: 0.92, widthBias: 0 },
            skin: 'player_retoneta_gato',
            visual: { peloEstilo: 'vincha_pelo', peloColor: '#1e1612', accesorio: 'vincha', accesorioColor: '#2457c9', botinesColor: '#2457c9', guantesColor: '#ffcc00', cintaCapitan: false, escala: 1.00 },
            celebracion: 'acrobatica',
            frase: 'Puras piernas y reflejos felinos en el mano a mano corto.',
        },

        // =====================================================================
        // 7. MONARCA F.C. (4★ -> OVR objetivo 77-81) — Jerarquía y equilibrio real
        // =====================================================================
        {
            id: 'monarca_rey',
            equipoId: 'monarca',
            slot: 0,
            nombre: 'Rey',
            apodo: 'Su Majestad',
            numero: 9,
            puesto: 'PUNTA',
            pierna: 'AMBAS',
            atributos: { velocidad: 81, aceleracion: 82, tiro: 84, potencia: 82, precision: 85, regate: 81, control: 83, pase: 80, paseLargo: 78, fuerza: 78, defensa: 66, resistencia: 80, reaccion: 83, atajada: 42 },
            rasgos: ['CLUTCH', 'AMBIDIESTRO'],
            estiloIA: 'FINALIZADOR',
            posicionamiento: { attackBias: 0.58, defenseBias: -0.12, widthBias: 0.0 },
            skin: 'player_monarca_rey',
            visual: { peloEstilo: 'rubio_corto', peloColor: '#e2be62', accesorio: 'cinta', accesorioColor: '#ffd700', botinesColor: '#ffd700', guantesColor: null, cintaCapitan: true, escala: 1.01 },
            celebracion: 'especial',
            frase: 'Define con derecha o zurda con la frialdad de una final.',
        },
        {
            id: 'monarca_conde',
            equipoId: 'monarca',
            slot: 1,
            nombre: 'Conde',
            apodo: 'El Canciller',
            numero: 10,
            puesto: 'VOLANTE',
            pierna: 'DERECHA',
            atributos: { velocidad: 78, aceleracion: 79, tiro: 77, potencia: 76, precision: 81, regate: 81, control: 84, pase: 84, paseLargo: 83, fuerza: 76, defensa: 76, resistencia: 81, reaccion: 80, atajada: 43 },
            rasgos: ['CEREBRO', 'PRIMER_TOQUE'],
            estiloIA: 'CEREBRO',
            posicionamiento: { attackBias: 0.20, defenseBias: 0.20, widthBias: 0.16 },
            skin: 'player_monarca_conde',
            visual: { peloEstilo: 'corto', peloColor: '#2d221c', accesorio: 'munequera', accesorioColor: '#f2f2f2', botinesColor: '#2e2e2e', guantesColor: null, cintaCapitan: false, escala: 1.00 },
            celebracion: 'normal',
            frase: 'Equilibrio puro en el medio: nunca regala una pelota dividida.',
        },
        {
            id: 'monarca_duque',
            equipoId: 'monarca',
            slot: 2,
            nombre: 'Duque',
            apodo: 'El Bastión',
            numero: 6,
            puesto: 'CIERRE',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 77, aceleracion: 76, tiro: 69, potencia: 78, precision: 72, regate: 74, control: 77, pase: 79, paseLargo: 81, fuerza: 81, defensa: 83, resistencia: 82, reaccion: 80, atajada: 44 },
            rasgos: ['ULTIMO_HOMBRE', 'INTERCEPTOR'],
            estiloIA: 'MARCADOR',
            posicionamiento: { attackBias: -0.42, defenseBias: 0.66, widthBias: -0.14 },
            skin: 'player_monarca_duque',
            visual: { peloEstilo: 'barba', peloColor: '#3a2b20', accesorio: 'ninguno', accesorioColor: null, botinesColor: '#f2f2f2', guantesColor: null, cintaCapitan: false, escala: 1.02 },
            celebracion: 'grupal',
            frase: 'Elegante para cortar sin falta y salir con pase al pie.',
        },
        {
            id: 'monarca_bastian',
            equipoId: 'monarca',
            slot: 'gk',
            nombre: 'Bastian',
            apodo: 'El Kaiser',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'DERECHA',
            atributos: { velocidad: 68, aceleracion: 70, tiro: 56, potencia: 78, precision: 66, regate: 54, control: 66, pase: 78, paseLargo: 80, fuerza: 80, defensa: 79, resistencia: 80, reaccion: 81, atajada: 81 },
            rasgos: ['MURO', 'CAPITAN'],
            estiloIA: 'ARQUERO_BLOQUEADOR',
            posicionamiento: { attackBias: -0.90, defenseBias: 0.94, widthBias: 0 },
            skin: 'player_monarca_bastian',
            visual: { peloEstilo: 'rubio_corto', peloColor: '#d9b86c', accesorio: 'guantes', accesorioColor: '#f2f2f2', botinesColor: '#111111', guantesColor: '#ffd700', cintaCapitan: false, escala: 1.02 },
            celebracion: 'normal',
            frase: 'Sobrio, bien parado siempre y sin dar rebotes cortos en el área.',
        },

        // =====================================================================
        // 8. NORWHISKY F.C. (3★ -> OVR objetivo 72-76) — Pulmón, garra y pegada seca
        // =====================================================================
        {
            id: 'norwhisky_whisky',
            equipoId: 'norwhisky',
            slot: 0,
            nombre: 'Whisky',
            apodo: 'Doble Medida',
            numero: 9,
            puesto: 'PUNTA',
            pierna: 'DERECHA',
            atributos: { velocidad: 77, aceleracion: 78, tiro: 79, potencia: 82, precision: 75, regate: 74, control: 75, pase: 71, paseLargo: 70, fuerza: 78, defensa: 62, resistencia: 79, reaccion: 76, atajada: 41 },
            rasgos: ['CAÑÓN', 'PRESIONADOR'],
            estiloIA: 'FINALIZADOR',
            posicionamiento: { attackBias: 0.60, defenseBias: -0.10, widthBias: 0.10 },
            skin: 'player_norwhisky_whisky',
            visual: { peloEstilo: 'barba', peloColor: '#6d3b1e', accesorio: 'cinta', accesorioColor: '#f2d21b', botinesColor: '#f2d21b', guantesColor: null, cintaCapitan: true, escala: 1.01 },
            celebracion: 'hinchada',
            frase: 'Remate seco a quemarropa y presión asfixiante sobre la salida rival.',
        },
        {
            id: 'norwhisky_colo',
            equipoId: 'norwhisky',
            slot: 1,
            nombre: 'Colo',
            apodo: 'La Llama',
            numero: 7,
            puesto: 'VOLANTE',
            pierna: 'DERECHA',
            atributos: { velocidad: 76, aceleracion: 77, tiro: 73, potencia: 75, precision: 72, regate: 74, control: 74, pase: 75, paseLargo: 74, fuerza: 76, defensa: 74, resistencia: 84, reaccion: 75, atajada: 42 },
            rasgos: ['PULMÓN', 'MOTOR'],
            estiloIA: 'BOX_TO_BOX',
            posicionamiento: { attackBias: 0.18, defenseBias: 0.26, widthBias: -0.22 },
            skin: 'player_norwhisky_colo',
            visual: { peloEstilo: 'corto', peloColor: '#b84a1e', accesorio: 'munequera', accesorioColor: '#1e9e3a', botinesColor: '#111111', guantesColor: null, cintaCapitan: false, escala: 1.00 },
            celebracion: 'normal',
            frase: 'Corre los dos tiempos al mismo ritmo: está en todas las divididas.',
        },
        {
            id: 'norwhisky_santi',
            equipoId: 'norwhisky',
            slot: 2,
            nombre: 'Santi',
            apodo: 'El Gringo',
            numero: 3,
            puesto: 'CIERRE',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 73, aceleracion: 73, tiro: 64, potencia: 76, precision: 64, regate: 67, control: 70, pase: 72, paseLargo: 74, fuerza: 79, defensa: 77, resistencia: 81, reaccion: 74, atajada: 43 },
            rasgos: ['TANQUE', 'CABEZAZO'],
            estiloIA: 'MARCADOR',
            posicionamiento: { attackBias: -0.44, defenseBias: 0.66, widthBias: 0.12 },
            skin: 'player_norwhisky_santi',
            visual: { peloEstilo: 'rubio_corto', peloColor: '#c99e48', accesorio: 'ninguno', accesorioColor: null, botinesColor: '#1e9e3a', guantesColor: null, cintaCapitan: false, escala: 1.02 },
            celebracion: 'grupal',
            frase: 'Fuerte de arriba y firme en el roce contra delanteros pesados.',
        },
        {
            id: 'norwhisky_polaco',
            equipoId: 'norwhisky',
            slot: 'gk',
            nombre: 'Polaco',
            apodo: 'El Frío',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'DERECHA',
            atributos: { velocidad: 65, aceleracion: 67, tiro: 52, potencia: 75, precision: 60, regate: 50, control: 60, pase: 70, paseLargo: 75, fuerza: 77, defensa: 73, resistencia: 76, reaccion: 75, atajada: 75 },
            rasgos: ['PARADON', 'SALIDOR'],
            estiloIA: 'ARQUERO_SALIDOR',
            posicionamiento: { attackBias: -0.84, defenseBias: 0.90, widthBias: 0 },
            skin: 'player_norwhisky_polaco',
            visual: { peloEstilo: 'rubio_corto', peloColor: '#e0c67a', accesorio: 'guantes', accesorioColor: '#1e9e3a', botinesColor: '#111111', guantesColor: '#f2d21b', cintaCapitan: false, escala: 1.02 },
            celebracion: 'normal',
            frase: 'Valiente para achicar a los pies cuando la defensa juega adelantada.',
        },

        // =====================================================================
        // 9. AGUSTINTOS (5★ -> OVR objetivo 82-86) — Bloque táctico de élite
        // =====================================================================
        {
            id: 'agustintos_agus',
            equipoId: 'agustintos',
            slot: 0,
            nombre: 'Agus',
            apodo: 'El Bodeguero',
            numero: 10,
            puesto: 'PUNTA',
            pierna: 'DERECHA',
            atributos: { velocidad: 86, aceleracion: 87, tiro: 87, potencia: 84, precision: 89, regate: 86, control: 88, pase: 84, paseLargo: 81, fuerza: 80, defensa: 70, resistencia: 86, reaccion: 87, atajada: 43 },
            rasgos: ['REMATE_COLOCADO', 'CLUTCH'],
            estiloIA: 'FINALIZADOR',
            posicionamiento: { attackBias: 0.64, defenseBias: -0.10, widthBias: -0.14 },
            skin: 'player_agustintos_agus',
            visual: { peloEstilo: 'corto', peloColor: '#231612', accesorio: 'cinta', accesorioColor: '#f5d47a', botinesColor: '#6e1426', guantesColor: null, cintaCapitan: true, escala: 1.00 },
            celebracion: 'especial',
            frase: 'Delantero total: baja a asociarse y define con categoría contra el palo.',
        },
        {
            id: 'agustintos_nacho',
            equipoId: 'agustintos',
            slot: 1,
            nombre: 'Nacho',
            apodo: 'El Metrónomo',
            numero: 8,
            puesto: 'VOLANTE',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 84, aceleracion: 85, tiro: 80, potencia: 79, precision: 84, regate: 85, control: 87, pase: 88, paseLargo: 86, fuerza: 80, defensa: 83, resistencia: 89, reaccion: 85, atajada: 44 },
            rasgos: ['CEREBRO', 'MOTOR'],
            estiloIA: 'BOX_TO_BOX',
            posicionamiento: { attackBias: 0.22, defenseBias: 0.28, widthBias: 0.20 },
            skin: 'player_agustintos_nacho',
            visual: { peloEstilo: 'vincha_pelo', peloColor: '#2e1e15', accesorio: 'vincha', accesorioColor: '#6e1426', botinesColor: '#ffffff', guantesColor: null, cintaCapitan: false, escala: 1.00 },
            celebracion: 'grupal',
            frase: 'Marca los tiempos del partido: acelera o duerme la pelota cuando quiere.',
        },
        {
            id: 'agustintos_fede',
            equipoId: 'agustintos',
            slot: 2,
            nombre: 'Fede',
            apodo: 'El Mariscal',
            numero: 2,
            puesto: 'CIERRE',
            pierna: 'DERECHA',
            atributos: { velocidad: 82, aceleracion: 81, tiro: 73, potencia: 82, precision: 76, regate: 77, control: 81, pase: 84, paseLargo: 86, fuerza: 87, defensa: 89, resistencia: 87, reaccion: 86, atajada: 45 },
            rasgos: ['INTERCEPTOR', 'ULTIMO_HOMBRE'],
            estiloIA: 'MARCADOR',
            posicionamiento: { attackBias: -0.44, defenseBias: 0.72, widthBias: -0.08 },
            skin: 'player_agustintos_fede',
            visual: { peloEstilo: 'corto', peloColor: '#181311', accesorio: 'munequera', accesorioColor: '#ffffff', botinesColor: '#111111', guantesColor: null, cintaCapitan: false, escala: 1.02 },
            celebracion: 'normal',
            frase: 'Tiempista implacable: lee la jugada dos pasos antes que el atacante.',
        },
        {
            id: 'agustintos_oso',
            equipoId: 'agustintos',
            slot: 'gk',
            nombre: 'Oso',
            apodo: 'El Gigante',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'DERECHA',
            atributos: { velocidad: 66, aceleracion: 68, tiro: 55, potencia: 84, precision: 65, regate: 52, control: 66, pase: 78, paseLargo: 83, fuerza: 91, defensa: 84, resistencia: 83, reaccion: 85, atajada: 87 },
            rasgos: ['MURO', 'PARADON'],
            estiloIA: 'ARQUERO_BLOQUEADOR',
            posicionamiento: { attackBias: -0.92, defenseBias: 0.96, widthBias: 0 },
            skin: 'player_agustintos_oso',
            visual: { peloEstilo: 'barba', peloColor: '#2a1c14', accesorio: 'guantes', accesorioColor: '#6e1426', botinesColor: '#111111', guantesColor: '#ffffff', cintaCapitan: false, escala: 1.05 },
            celebracion: 'hinchada',
            frase: 'Imponente en el área chica: llena todo el arco con el torso.',
        },

        // =====================================================================
        // 10. TROTENHAM F.C. (3★ -> OVR objetivo 72-76) — Velocidad y vértigo
        // =====================================================================
        {
            id: 'trotenham_harry',
            equipoId: 'trotenham',
            slot: 0,
            nombre: 'Harry',
            apodo: 'El Huracán',
            numero: 9,
            puesto: 'PUNTA',
            pierna: 'DERECHA',
            atributos: { velocidad: 85, aceleracion: 86, tiro: 81, potencia: 82, precision: 79, regate: 76, control: 75, pase: 72, paseLargo: 72, fuerza: 74, defensa: 56, resistencia: 77, reaccion: 78, atajada: 40 },
            rasgos: ['VELOZ', 'CAÑÓN'],
            estiloIA: 'CONTRAGOLPEADOR',
            posicionamiento: { attackBias: 0.70, defenseBias: -0.25, widthBias: 0.08 },
            skin: 'player_trotenham_harry',
            visual: { peloEstilo: 'rubio_corto', peloColor: '#d4af5a', accesorio: 'cinta', accesorioColor: '#111111', botinesColor: '#ffffff', guantesColor: null, cintaCapitan: true, escala: 1.02 },
            celebracion: 'hinchada',
            frase: 'Pica al vacío apenas recupera su arquero y fusila a la carrera.',
        },
        {
            id: 'trotenham_sonny',
            equipoId: 'trotenham',
            slot: 1,
            nombre: 'Sonny',
            apodo: 'El Relámpago',
            numero: 7,
            puesto: 'VOLANTE',
            pierna: 'AMBAS',
            atributos: { velocidad: 86, aceleracion: 88, tiro: 76, potencia: 74, precision: 77, regate: 79, control: 77, pase: 74, paseLargo: 71, fuerza: 67, defensa: 66, resistencia: 80, reaccion: 78, atajada: 40 },
            rasgos: ['VELOZ', 'AMBIDIESTRO'],
            estiloIA: 'VELOZ',
            posicionamiento: { attackBias: 0.35, defenseBias: 0.05, widthBias: -0.32 },
            skin: 'player_trotenham_sonny',
            visual: { peloEstilo: 'corto', peloColor: '#121216', accesorio: 'munequera', accesorioColor: '#f4f4f4', botinesColor: '#38ef7d', guantesColor: null, cintaCapitan: false, escala: 0.99 },
            celebracion: 'acrobatica',
            frase: 'Cambio de ritmo demoledor por la raya con cualquiera de los dos perfiles.',
        },
        {
            id: 'trotenham_mati',
            equipoId: 'trotenham',
            slot: 2,
            nombre: 'Mati',
            apodo: 'El Cuti',
            numero: 4,
            puesto: 'CIERRE',
            pierna: 'DERECHA',
            atributos: { velocidad: 76, aceleracion: 77, tiro: 62, potencia: 74, precision: 63, regate: 67, control: 69, pase: 71, paseLargo: 73, fuerza: 77, defensa: 76, resistencia: 78, reaccion: 75, atajada: 42 },
            rasgos: ['PRESIONADOR', 'ULTIMO_HOMBRE'],
            estiloIA: 'PRESIONADOR',
            posicionamiento: { attackBias: -0.30, defenseBias: 0.60, widthBias: 0.14 },
            skin: 'player_trotenham_mati',
            visual: { peloEstilo: 'corto', peloColor: '#251a14', accesorio: 'ninguno', accesorioColor: null, botinesColor: '#111111', guantesColor: null, cintaCapitan: false, escala: 1.01 },
            celebracion: 'normal',
            frase: 'Defiende adelantado y sale a cortar lejos sin temor al espacio.',
        },
        {
            id: 'trotenham_loco',
            equipoId: 'trotenham',
            slot: 'gk',
            nombre: 'Loco',
            apodo: 'Líbero',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 73, aceleracion: 75, tiro: 56, potencia: 74, precision: 64, regate: 60, control: 66, pase: 73, paseLargo: 76, fuerza: 72, defensa: 71, resistencia: 77, reaccion: 75, atajada: 72 },
            rasgos: ['SALIDOR', 'CONTRAGOLPE'],
            estiloIA: 'ARQUERO_SALIDOR',
            posicionamiento: { attackBias: -0.72, defenseBias: 0.84, widthBias: 0 },
            skin: 'player_trotenham_loco',
            visual: { peloEstilo: 'largo', peloColor: '#3a2718', accesorio: 'vincha', accesorioColor: '#f4f4f4', botinesColor: '#ff4545', guantesColor: '#111111', cintaCapitan: false, escala: 1.00 },
            celebracion: 'baile',
            frase: 'Juega casi de cierre extra y lanza pelotazos tensos al hueco.',
        },

        // =====================================================================
        // 11. BOTAJOGO (2★ -> OVR objetivo 67-70) — Jogo bonito humilde y gambeta
        // =====================================================================
        {
            id: 'botajogo_jair',
            equipoId: 'botajogo',
            slot: 0,
            nombre: 'Jair',
            apodo: 'O Malandro',
            numero: 10,
            puesto: 'PUNTA',
            pierna: 'DERECHA',
            atributos: { velocidad: 77, aceleracion: 80, tiro: 71, potencia: 67, precision: 73, regate: 82, control: 83, pase: 70, paseLargo: 66, fuerza: 60, defensa: 50, resistencia: 70, reaccion: 74, atajada: 40 },
            rasgos: ['GAMBETA', 'REGATE_CORTO'],
            estiloIA: 'GAMBETEADOR',
            posicionamiento: { attackBias: 0.64, defenseBias: -0.28, widthBias: 0.25 },
            skin: 'player_botajogo_jair',
            visual: { peloEstilo: 'rulos', peloColor: '#171312', accesorio: 'vincha', accesorioColor: '#f4f4f4', botinesColor: '#ffd43b', guantesColor: null, cintaCapitan: true, escala: 0.98 },
            celebracion: 'baile',
            frase: 'Puro potrero carioca: bicicleta, pisada y baile aunque vayan perdiendo.',
        },
        {
            id: 'botajogo_tuco',
            equipoId: 'botajogo',
            slot: 1,
            nombre: 'Tuco',
            apodo: 'Samba',
            numero: 8,
            puesto: 'VOLANTE',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 72, aceleracion: 75, tiro: 65, potencia: 64, precision: 68, regate: 75, control: 76, pase: 72, paseLargo: 68, fuerza: 61, defensa: 62, resistencia: 71, reaccion: 70, atajada: 40 },
            rasgos: ['PRIMER_TOQUE', 'ASISTIDOR'],
            estiloIA: 'PASADOR',
            posicionamiento: { attackBias: 0.22, defenseBias: 0.08, widthBias: -0.22 },
            skin: 'player_botajogo_tuco',
            visual: { peloEstilo: 'cresta', peloColor: '#1f1814', accesorio: 'munequera', accesorioColor: '#f4f4f4', botinesColor: '#ffffff', guantesColor: null, cintaCapitan: false, escala: 0.98 },
            celebracion: 'baile',
            frase: 'Busca la pared corta siempre y se anima a tirarla de taco.',
        },
        {
            id: 'botajogo_nene',
            equipoId: 'botajogo',
            slot: 2,
            nombre: 'Nene',
            apodo: 'El Pibe',
            numero: 6,
            puesto: 'CIERRE',
            pierna: 'DERECHA',
            atributos: { velocidad: 70, aceleracion: 72, tiro: 58, potencia: 66, precision: 60, regate: 66, control: 68, pase: 67, paseLargo: 66, fuerza: 67, defensa: 69, resistencia: 73, reaccion: 68, atajada: 41 },
            rasgos: ['PULMÓN', 'INTERCEPTOR'],
            estiloIA: 'PRESIONADOR',
            posicionamiento: { attackBias: -0.32, defenseBias: 0.54, widthBias: 0.05 },
            skin: 'player_botajogo_nene',
            visual: { peloEstilo: 'corto', peloColor: '#2d2018', accesorio: 'ninguno', accesorioColor: null, botinesColor: '#111111', guantesColor: null, cintaCapitan: false, escala: 0.97 },
            celebracion: 'grupal',
            frase: 'Corazón enorme para cubrir las subidas alegres de todo su equipo.',
        },
        {
            id: 'botajogo_dida',
            equipoId: 'botajogo',
            slot: 'gk',
            nombre: 'Dida',
            apodo: 'Pantera',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'DERECHA',
            atributos: { velocidad: 64, aceleracion: 67, tiro: 50, potencia: 68, precision: 58, regate: 52, control: 58, pase: 65, paseLargo: 67, fuerza: 68, defensa: 66, resistencia: 70, reaccion: 70, atajada: 68 },
            rasgos: ['REFLEJOS', 'PARADON'],
            estiloIA: 'ARQUERO_REACTIVO',
            posicionamiento: { attackBias: -0.88, defenseBias: 0.92, widthBias: 0 },
            skin: 'player_botajogo_dida',
            visual: { peloEstilo: 'rapado', peloColor: '#151210', accesorio: 'guantes', accesorioColor: '#f4f4f4', botinesColor: '#111111', guantesColor: '#f4f4f4', cintaCapitan: false, escala: 1.02 },
            celebracion: 'normal',
            frase: 'Capaz de sacar la más difícil del ángulo en noches inspiradas.',
        },

        // =====================================================================
        // 12. LA TIKINETA (4★ -> OVR objetivo 77-81) — Posesión y paredes
        // =====================================================================
        {
            id: 'la_tikineta_tiki',
            equipoId: 'la_tikineta',
            slot: 0,
            nombre: 'Tiki',
            apodo: 'Falso Nueve',
            numero: 9,
            puesto: 'PUNTA',
            pierna: 'DERECHA',
            atributos: { velocidad: 80, aceleracion: 83, tiro: 80, potencia: 74, precision: 86, regate: 86, control: 88, pase: 86, paseLargo: 82, fuerza: 68, defensa: 64, resistencia: 80, reaccion: 84, atajada: 41 },
            rasgos: ['GAMBETA', 'ASISTIDOR'],
            estiloIA: 'GAMBETEADOR',
            posicionamiento: { attackBias: 0.48, defenseBias: -0.05, widthBias: -0.15 },
            skin: 'player_la_tikineta_tiki',
            visual: { peloEstilo: 'corto', peloColor: '#211814', accesorio: 'cinta', accesorioColor: '#e2b422', botinesColor: '#e2b422', guantesColor: null, cintaCapitan: true, escala: 0.98 },
            celebracion: 'grupal',
            frase: 'Sale del área para tocar de primera y entra vacío a empujarla.',
        },
        {
            id: 'la_tikineta_mago',
            equipoId: 'la_tikineta',
            slot: 1,
            nombre: 'Mago',
            apodo: 'El Ilusionista',
            numero: 10,
            puesto: 'VOLANTE',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 77, aceleracion: 80, tiro: 76, potencia: 73, precision: 84, regate: 86, control: 90, pase: 90, paseLargo: 88, fuerza: 67, defensa: 72, resistencia: 79, reaccion: 83, atajada: 42 },
            rasgos: ['CEREBRO', 'ESPECIALISTA'],
            estiloIA: 'CEREBRO',
            posicionamiento: { attackBias: 0.24, defenseBias: 0.16, widthBias: 0.22 },
            skin: 'player_la_tikineta_mago',
            visual: { peloEstilo: 'largo', peloColor: '#1a1418', accesorio: 'vincha', accesorioColor: '#e2b422', botinesColor: '#7a2fc0', guantesColor: null, cintaCapitan: false, escala: 0.99 },
            celebracion: 'especial',
            frase: 'Esconde la pelota bajo la suela y habilita de memoria entre tres rivales.',
        },
        {
            id: 'la_tikineta_enzo',
            equipoId: 'la_tikineta',
            slot: 2,
            nombre: 'Enzo',
            apodo: 'El Compás',
            numero: 5,
            puesto: 'CIERRE',
            pierna: 'DERECHA',
            atributos: { velocidad: 76, aceleracion: 77, tiro: 71, potencia: 76, precision: 78, regate: 79, control: 84, pase: 86, paseLargo: 87, fuerza: 75, defensa: 80, resistencia: 82, reaccion: 80, atajada: 43 },
            rasgos: ['PRIMER_TOQUE', 'INTERCEPTOR'],
            estiloIA: 'PASADOR',
            posicionamiento: { attackBias: -0.30, defenseBias: 0.60, widthBias: 0.0 },
            skin: 'player_la_tikineta_enzo',
            visual: { peloEstilo: 'corto', peloColor: '#332318', accesorio: 'munequera', accesorioColor: '#e2b422', botinesColor: '#ffffff', guantesColor: null, cintaCapitan: false, escala: 1.00 },
            celebracion: 'normal',
            frase: 'Primer pase limpio desde el fondo: con él empieza el tiki-tiki.',
        },
        {
            id: 'la_tikineta_pulpo',
            equipoId: 'la_tikineta',
            slot: 'gk',
            nombre: 'Pulpo',
            apodo: 'Ocho Brazos',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'AMBAS',
            atributos: { velocidad: 68, aceleracion: 71, tiro: 56, potencia: 74, precision: 70, regate: 60, control: 72, pase: 83, paseLargo: 82, fuerza: 75, defensa: 77, resistencia: 79, reaccion: 82, atajada: 80 },
            rasgos: ['REFLEJOS', 'SALIDOR'],
            estiloIA: 'ARQUERO_SALIDOR',
            posicionamiento: { attackBias: -0.80, defenseBias: 0.90, widthBias: 0 },
            skin: 'player_la_tikineta_pulpo',
            visual: { peloEstilo: 'rulos', peloColor: '#251924', accesorio: 'guantes', accesorioColor: '#7a2fc0', botinesColor: '#e2b422', guantesColor: '#e2b422', cintaCapitan: false, escala: 1.01 },
            celebracion: 'normal',
            frase: 'Un jugador más con los pies y rapidísimo para tapar rebotes cortos.',
        },

        // =====================================================================
        // 13. BARRANQUINEROS (5★ -> OVR objetivo 82-86) — Cañoneros incansables
        // =====================================================================
        {
            id: 'barranquineros_barranca',
            equipoId: 'barranquineros',
            slot: 0,
            nombre: 'Barranca',
            apodo: 'El Artillero',
            numero: 9,
            puesto: 'PUNTA',
            pierna: 'DERECHA',
            atributos: { velocidad: 86, aceleracion: 86, tiro: 92, potencia: 93, precision: 87, regate: 83, control: 84, pase: 79, paseLargo: 80, fuerza: 85, defensa: 67, resistencia: 86, reaccion: 86, atajada: 42 },
            rasgos: ['CAÑÓN', 'ESPECIALISTA'],
            estiloIA: 'FINALIZADOR',
            posicionamiento: { attackBias: 0.68, defenseBias: -0.18, widthBias: 0.10 },
            skin: 'player_barranquineros_barranca',
            visual: { peloEstilo: 'cresta', peloColor: '#1b1614', accesorio: 'cinta', accesorioColor: '#1a4fbf', botinesColor: '#1a4fbf', guantesColor: null, cintaCapitan: true, escala: 1.02 },
            celebracion: 'hinchada',
            frase: 'El derechazo más violento del campeonato: donde ve arco, sacude.',
        },
        {
            id: 'barranquineros_chicho',
            equipoId: 'barranquineros',
            slot: 1,
            nombre: 'Chicho',
            apodo: 'La Turbina',
            numero: 8,
            puesto: 'VOLANTE',
            pierna: 'DERECHA',
            atributos: { velocidad: 85, aceleracion: 86, tiro: 84, potencia: 85, precision: 82, regate: 83, control: 84, pase: 84, paseLargo: 83, fuerza: 82, defensa: 81, resistencia: 90, reaccion: 84, atajada: 43 },
            rasgos: ['MOTOR', 'PRESIONADOR'],
            estiloIA: 'BOX_TO_BOX',
            posicionamiento: { attackBias: 0.26, defenseBias: 0.24, widthBias: -0.22 },
            skin: 'player_barranquineros_chicho',
            visual: { peloEstilo: 'vincha_pelo', peloColor: '#2c1f16', accesorio: 'vincha', accesorioColor: '#f4f7fb', botinesColor: '#111111', guantesColor: null, cintaCapitan: false, escala: 1.00 },
            celebracion: 'grupal',
            frase: 'Asfixia toda la mitad de cancha y llega con resto para probar de afuera.',
        },
        {
            id: 'barranquineros_zurdo',
            equipoId: 'barranquineros',
            slot: 2,
            nombre: 'Zurdo',
            apodo: 'El Latigazo',
            numero: 3,
            puesto: 'CIERRE',
            pierna: 'IZQUIERDA',
            atributos: { velocidad: 83, aceleracion: 82, tiro: 80, potencia: 87, precision: 79, regate: 78, control: 80, pase: 82, paseLargo: 86, fuerza: 86, defensa: 86, resistencia: 91, reaccion: 83, atajada: 44 },
            rasgos: ['PULMÓN', 'CAÑÓN'],
            estiloIA: 'BOX_TO_BOX',
            posicionamiento: { attackBias: -0.28, defenseBias: 0.64, widthBias: -0.18 },
            skin: 'player_barranquineros_zurdo',
            visual: { peloEstilo: 'corto', peloColor: '#1f1814', accesorio: 'munequera', accesorioColor: '#1a4fbf', botinesColor: '#f4f7fb', guantesColor: null, cintaCapitan: false, escala: 1.01 },
            celebracion: 'normal',
            frase: 'Cierre con pulmón infinito y un zurdazo cruzado que sorprende a cualquiera.',
        },
        {
            id: 'barranquineros_laucha',
            equipoId: 'barranquineros',
            slot: 'gk',
            nombre: 'Laucha',
            apodo: 'El Rayo Bajo Palos',
            numero: 1,
            puesto: 'ARQUERO',
            pierna: 'DERECHA',
            atributos: { velocidad: 72, aceleracion: 75, tiro: 56, potencia: 80, precision: 66, regate: 56, control: 66, pase: 78, paseLargo: 83, fuerza: 81, defensa: 82, resistencia: 84, reaccion: 87, atajada: 85 },
            rasgos: ['REFLEJOS', 'CONTRAGOLPE'],
            estiloIA: 'ARQUERO_REACTIVO',
            posicionamiento: { attackBias: -0.86, defenseBias: 0.92, widthBias: 0 },
            skin: 'player_barranquineros_laucha',
            visual: { peloEstilo: 'corto', peloColor: '#362418', accesorio: 'guantes', accesorioColor: '#1a4fbf', botinesColor: '#1a4fbf', guantesColor: '#f4f7fb', cintaCapitan: false, escala: 0.99 },
            celebracion: 'acrobatica',
            frase: 'rapidísimo abajo y letal sacando rápido de manos para el contragolpe.',
        },
    ];

    // Corregir mayúscula inicial en frase de Laucha y retornar
    for (const j of definiciones) {
        if (j.frase && j.frase[0] === j.frase[0].toLowerCase()) {
            j.frase = j.frase[0].toUpperCase() + j.frase.slice(1);
        }
    }

    return {
        version: PLAYER_DATA_VERSION,
        jugadores: definiciones,
    };
}

export function validarYEnriquecerCatalogo(rawJson, equipos) {
    const errores = [];
    if (!rawJson || typeof rawJson !== 'object') {
        throw new Error('assets/jugadores.json inválido: raíz no es objeto.');
    }
    const lista = Array.isArray(rawJson.jugadores) ? rawJson.jugadores : [];
    if (lista.length !== equipos.length * 4) {
        errores.push(`Cantidad total esperada ${equipos.length * 4}, recibida ${lista.length}`);
    }

    const idsVistos = new Set();
    const nombresVistos = new Set();
    const porEquipo = new Map();
    for (const eq of equipos) porEquipo.set(eq.id, []);

    const enriquecidos = lista.map((j, idx) => {
        const ctx = `jugador[${idx}] (${j && j.id})`;
        if (!j || !j.id) errores.push(`${ctx}: falta id`);
        if (idsVistos.has(j.id)) errores.push(`${ctx}: id duplicado ${j.id}`);
        idsVistos.add(j.id);

        if (!porEquipo.has(j.equipoId)) {
            errores.push(`${ctx}: equipoId desconocido "${j.equipoId}"`);
        } else {
            porEquipo.get(j.equipoId).push(j);
        }

        if (![0, 1, 2, 'gk'].includes(j.slot)) {
            errores.push(`${ctx}: slot inválido "${j.slot}"`);
        }
        if (!j.nombre || typeof j.nombre !== 'string') {
            errores.push(`${ctx}: nombre vacío`);
        } else {
            const kNom = j.nombre.trim().toLowerCase();
            if (nombresVistos.has(kNom)) errores.push(`${ctx}: nombre repetido "${j.nombre}"`);
            nombresVistos.add(kNom);
        }
        if (!['DERECHA', 'IZQUIERDA', 'AMBAS'].includes(j.pierna)) {
            errores.push(`${ctx}: pierna inválida "${j.pierna}"`);
        }
        if (!ESTILOS_IA_VALIDOS.has(j.estiloIA)) {
            errores.push(`${ctx}: estiloIA inválido "${j.estiloIA}"`);
        }
        if (!CELEBRACIONES_VALIDAS.has(j.celebracion)) {
            errores.push(`${ctx}: celebracion inválida "${j.celebracion}"`);
        }
        if (!j.skin || typeof j.skin !== 'string') {
            errores.push(`${ctx}: skin faltante`);
        }

        const atr = j.atributos || {};
        for (const k of CLAVES_ATRIBUTOS) {
            const v = atr[k];
            if (!Number.isInteger(v) || v < 40 || v > 95) {
                errores.push(`${ctx}: atributo ${k}=${v} fuera de rango entero 40..95`);
            }
        }

        if (!Array.isArray(j.rasgos) || j.rasgos.length < 1 || j.rasgos.length > 3) {
            errores.push(`${ctx}: debe tener entre 1 y 3 rasgos`);
        } else {
            for (const r of j.rasgos) {
                if (!RASGOS_VALIDOS.has(r)) errores.push(`${ctx}: rasgo inválido "${r}"`);
            }
        }

        const media = calcularMediaPorPuesto(atr, j.slot);
        if (media < 40 || media > 95) {
            errores.push(`${ctx}: media calculada ${media} fuera de 40..95`);
        }
        const mods = precomputarModsBase(atr, j.rasgos);
        const aiProfile = precomputarAiProfile(j);

        return {
            ...j,
            media,
            mods,
            aiProfile,
        };
    });

    // Validar reglas por equipo y presupuesto de estrellas
    for (const eq of equipos) {
        const plantel = enriquecidos.filter((x) => x.equipoId === eq.id);
        if (plantel.length !== 4) {
            errores.push(`Equipo ${eq.id}: tiene ${plantel.length} jugadores (esperado 4)`);
            continue;
        }
        const slots = new Set(plantel.map((x) => x.slot));
        for (const s of [0, 1, 2, 'gk']) {
            if (!slots.has(s)) errores.push(`Equipo ${eq.id}: falta slot ${s}`);
        }
        const gks = plantel.filter((x) => x.slot === 'gk' && x.puesto === 'ARQUERO');
        if (gks.length !== 1) errores.push(`Equipo ${eq.id}: debe tener exactamente 1 ARQUERO`);

        const nums = new Set(plantel.map((x) => x.numero));
        if (nums.size !== 4) errores.push(`Equipo ${eq.id}: dorsales repetidos`);

        const prom = Math.round(plantel.reduce((acc, x) => acc + x.media, 0) / plantel.length);
        const [minMedia, maxMedia] = PRESUPUESTO_ESTRELLAS[eq.estrellas] || [60, 90];
        if (prom < minMedia || prom > maxMedia) {
            errores.push(
                `Equipo ${eq.id} (${eq.estrellas}★): media promedio ${prom} fuera del presupuesto [${minMedia}..${maxMedia}]`
            );
        }
    }

    if (errores.length) {
        throw new Error(`Errores de validación en catálogo de jugadores:\n  - ${errores.join('\n  - ')}`);
    }

    return {
        version: Number(rawJson.version) || PLAYER_DATA_VERSION,
        jugadores: enriquecidos,
    };
}

export function generarCodigoModuloJS(catalogoEnriquecido) {
    const jsonCompacto = JSON.stringify(catalogoEnriquecido.jugadores);
    return `// GENERADO por tools/generar_jugadores.mjs — fuente de verdad: assets/jugadores.json
// No editar a mano: ejecutá \`node tools/generar_jugadores.mjs\` tras modificar assets/jugadores.json.

export const PLAYER_DATA_VERSION = ${catalogoEnriquecido.version};

function deepFreeze(obj) {
    if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
    Object.freeze(obj);
    for (const k of Object.keys(obj)) {
        deepFreeze(obj[k]);
    }
    return obj;
}

export const JUGADORES_CATALOGO = deepFreeze(${jsonCompacto});

export const PLAYER_BY_ID = new Map();
export const PLAYERS_BY_TEAM = Object.create(null);

for (const p of JUGADORES_CATALOGO) {
    PLAYER_BY_ID.set(p.id, p);
    if (!PLAYERS_BY_TEAM[p.equipoId]) {
        PLAYERS_BY_TEAM[p.equipoId] = [];
    }
    PLAYERS_BY_TEAM[p.equipoId].push(p);
}
for (const eqId of Object.keys(PLAYERS_BY_TEAM)) {
    const ordenSlot = (s) => (s === 'gk' ? 3 : Number(s));
    PLAYERS_BY_TEAM[eqId].sort((a, b) => ordenSlot(a.slot) - ordenSlot(b.slot));
    Object.freeze(PLAYERS_BY_TEAM[eqId]);
}
Object.freeze(PLAYERS_BY_TEAM);

/**
 * Busca en O(1) el PlayerProfile inmutable por equipo y slot (0 | 1 | 2 | 'gk').
 */
export function obtenerPerfilJugador(equipoId, slot = 0) {
    if (!equipoId) return null;
    const lista = PLAYERS_BY_TEAM[equipoId];
    if (!lista) return null;
    const normSlot = slot === 'gk' ? 'gk' : Number(slot);
    for (let i = 0; i < lista.length; i++) {
        if (lista[i].slot === normSlot) return lista[i];
    }
    return null;
}

/**
 * Busca en O(1) por playerId canónico (ej. 'retoneta_fabri').
 */
export function obtenerPerfilPorId(playerId) {
    return PLAYER_BY_ID.get(String(playerId || '')) || null;
}

/**
 * Devuelve la lista inmutable [slot0, slot1, slot2, gk] de un equipo, o [] si no existe.
 */
export function obtenerPlantelPerfiles(equipoId) {
    return PLAYERS_BY_TEAM[equipoId] || [];
}

if (typeof globalThis !== 'undefined') {
    globalThis.PLAYER_DATA_VERSION = PLAYER_DATA_VERSION;
    globalThis.JUGADORES_CATALOGO = JUGADORES_CATALOGO;
    globalThis.PLAYERS_BY_TEAM = PLAYERS_BY_TEAM;
    globalThis.obtenerPerfilJugador = obtenerPerfilJugador;
    globalThis.obtenerPerfilPorId = obtenerPerfilPorId;
}
`;
}

const RUTA_SKINS_JS = join(ROOT, 'assets/skins.js');
const RUTA_ATLAS_JS = join(ROOT, 'assets/sprites/atlas.js');

export function generarCodigoSkinsJS(catalogoEnriquecido, equipos) {
    const mapaClub = Object.create(null);
    for (const eq of equipos) {
        const pl = catalogoEnriquecido.jugadores
            .filter((x) => x.equipoId === eq.id)
            .sort((a, b) => (a.slot === 'gk' ? 3 : a.slot) - (b.slot === 'gk' ? 3 : b.slot));
        mapaClub[eq.kit] = pl.map((j) => ({
            slot: j.slot,
            kit: j.skin,
            nombre: j.nombre,
        }));
    }

    return `// GENERADO por tools/generar_jugadores.mjs — Skins personalizadas de los 52 jugadores (13 clubes x 4).
// Mantiene las skins nativas del atlas (player_fabri, player_mariano, player_reta) y mapea el resto
// a la fila de su club + capas pixel-art cacheadas en PLAYER_RENDER_CACHE (game/render_world.js).

import { JUGADORES_CATALOGO } from './jugadores.js';

export const SKINS_ESPECIALES = ${JSON.stringify(mapaClub, null, 4)};

export const VISUAL_POR_SKIN = Object.create(null);
for (const p of JUGADORES_CATALOGO) {
    if (p.skin && p.visual) {
        VISUAL_POR_SKIN[p.skin] = p.visual;
    }
}

export function visualDeSkin(skinKey) {
    return (skinKey && VISUAL_POR_SKIN[skinKey]) || null;
}

/**
 * Kit que debe dibujar un jugador (de campo o arquero):
 * orden estricto: skin personalizada -> kitEquipo -> fallback.
 */
export function kitDeJugador(kitEquipo, mobilityId, isGK = false) {
    const lista = SKINS_ESPECIALES[kitEquipo];
    if (!lista) return kitEquipo;
    const esArq = isGK || String(mobilityId || '').endsWith('_gk');
    if (esArq) {
        const espGk = lista.find((e) => e.slot === 'gk');
        return espGk ? espGk.kit : kitEquipo;
    }
    const m = /_(\\d)$/.exec(String(mobilityId || ''));
    if (!m) return kitEquipo;
    const esp = lista.find((e) => e.slot === Number(m[1]));
    return esp ? esp.kit : kitEquipo;
}

if (typeof globalThis !== 'undefined') {
    globalThis.SKINS_ESPECIALES = SKINS_ESPECIALES;
    globalThis.kitDeJugador = kitDeJugador;
    globalThis.visualDeSkin = visualDeSkin;
}
`;
}

export function generarCodigoAtlasJS(catalogoEnriquecido, equipos) {
    const atlasRaw = readFileSync(RUTA_ATLAS_JS, 'utf8');
    const m = /export const SPRITE_ATLAS = (\{.+\});/.exec(atlasRaw);
    if (!m) throw new Error('No se pudo parsear SPRITE_ATLAS en assets/sprites/atlas.js');
    const atlasObj = JSON.parse(m[1]);
    const kitsBase = {};
    // Preservar todas las entradas originales del atlas (local, rival, gk_local, gk_rival, team_*, player_mariano/fabri/reta)
    const clavesNativas = [
        'local',
        'rival',
        'gk_local',
        'gk_rival',
        ...equipos.map((e) => e.kit),
        'player_mariano',
        'player_fabri',
        'player_reta',
    ];
    for (const k of clavesNativas) {
        if (atlasObj.kits[k]) kitsBase[k] = atlasObj.kits[k];
    }

    const eqPorId = new Map(equipos.map((e) => [e.id, e]));
    for (const j of catalogoEnriquecido.jugadores) {
        if (kitsBase[j.skin]) continue; // ej. player_fabri, player_mariano, player_reta
        const eq = eqPorId.get(j.equipoId);
        if (j.slot === 'gk') {
            kitsBase[j.skin] = {
                group: 'gk',
                y: atlasObj.kits.gk_local.y,
                yRival: atlasObj.kits.gk_rival.y,
                baseKit: 'gk_local',
            };
        } else {
            const teamKit = eq && kitsBase[eq.kit] ? kitsBase[eq.kit] : kitsBase.local;
            kitsBase[j.skin] = {
                group: 'player',
                y: teamKit.y,
                baseKit: eq ? eq.kit : 'local',
            };
        }
    }
    atlasObj.kits = kitsBase;
    return `// GENERADO por tools/build_sprites.py + tools/generar_jugadores.mjs - no editar a mano\nexport const SPRITE_ATLAS = ${JSON.stringify(atlasObj)};\n\nif (typeof globalThis !== "undefined") globalThis.SPRITE_ATLAS = SPRITE_ATLAS;\n`;
}

export function verificarSincroniaEquipos() {
    const eqJson = JSON.parse(readFileSync(RUTA_EQUIPOS_JSON, 'utf8'));
    const eqJsRaw = readFileSync(RUTA_EQUIPOS_JS, 'utf8');
    const esperado = JSON.stringify(eqJson);
    if (!eqJsRaw.includes(esperado)) {
        throw new Error('Desincronización detectada entre assets/equipos.json y assets/equipos.js');
    }
    return eqJson;
}

const esMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (esMain) {
    const args = new Set(process.argv.slice(2));
    const equipos = verificarSincroniaEquipos();

    if (args.has('--init') || !existsSync(RUTA_JUGADORES_JSON)) {
        const semilla = construirCatalogoSemilla();
        const validado = validarYEnriquecerCatalogo(semilla, equipos);
        writeFileSync(RUTA_JUGADORES_JSON, JSON.stringify(semilla, null, 2) + '\n', 'utf8');
        writeFileSync(RUTA_JUGADORES_JS, generarCodigoModuloJS(validado), 'utf8');
        writeFileSync(RUTA_SKINS_JS, generarCodigoSkinsJS(validado, equipos), 'utf8');
        writeFileSync(RUTA_ATLAS_JS, generarCodigoAtlasJS(validado, equipos), 'utf8');
        console.log(
            `✓ [jugadores] Inicializados ${validado.jugadores.length} jugadores + skins + atlas (v${validado.version}).`
        );
    } else if (args.has('--check')) {
        const rawJson = JSON.parse(readFileSync(RUTA_JUGADORES_JSON, 'utf8'));
        const validado = validarYEnriquecerCatalogo(rawJson, equipos);
        const jsEsperado = generarCodigoModuloJS(validado);
        const jsActual = existsSync(RUTA_JUGADORES_JS) ? readFileSync(RUTA_JUGADORES_JS, 'utf8') : '';
        if (jsActual !== jsEsperado) {
            console.error('✖ [jugadores] assets/jugadores.js no está sincronizado con assets/jugadores.json.');
            process.exit(1);
        }
        const skinsEsperado = generarCodigoSkinsJS(validado, equipos);
        const skinsActual = existsSync(RUTA_SKINS_JS) ? readFileSync(RUTA_SKINS_JS, 'utf8') : '';
        if (skinsActual !== skinsEsperado) {
            console.error('✖ [jugadores] assets/skins.js no está sincronizado con assets/jugadores.json.');
            process.exit(1);
        }
        const atlasEsperado = generarCodigoAtlasJS(validado, equipos);
        const atlasActual = existsSync(RUTA_ATLAS_JS) ? readFileSync(RUTA_ATLAS_JS, 'utf8') : '';
        if (atlasActual !== atlasEsperado) {
            console.error('✖ [jugadores] assets/sprites/atlas.js no está sincronizado con las skins de jugadores.');
            process.exit(1);
        }
        console.log(
            `✓ [jugadores] Sincronía verificada: ${validado.jugadores.length} jugadores, ${equipos.length} equipos, 52 skins en SPRITE_ATLAS (v${validado.version}).`
        );
    } else {
        const rawJson = JSON.parse(readFileSync(RUTA_JUGADORES_JSON, 'utf8'));
        const validado = validarYEnriquecerCatalogo(rawJson, equipos);
        writeFileSync(RUTA_JUGADORES_JS, generarCodigoModuloJS(validado), 'utf8');
        writeFileSync(RUTA_SKINS_JS, generarCodigoSkinsJS(validado, equipos), 'utf8');
        writeFileSync(RUTA_ATLAS_JS, generarCodigoAtlasJS(validado, equipos), 'utf8');
        console.log(
            `✓ [jugadores] Validados y sincronizados ${validado.jugadores.length} jugadores + skins + atlas (v${validado.version}).`
        );
    }

    const finalJson = JSON.parse(readFileSync(RUTA_JUGADORES_JSON, 'utf8'));
    const finalCat = validarYEnriquecerCatalogo(finalJson, equipos);
    for (const eq of equipos) {
        const pl = finalCat.jugadores.filter((x) => x.equipoId === eq.id);
        const prom = Math.round(pl.reduce((s, x) => s + x.media, 0) / pl.length);
        const det = pl.map((x) => `${x.nombre}(${x.media})`).join(', ');
        console.log(`  [${eq.estrellas}★ OVR ${prom}] ${eq.id.padEnd(15)} -> ${det}`);
    }
}
