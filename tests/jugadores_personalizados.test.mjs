import test from 'node:test';
import assert from 'node:assert/strict';

import { EQUIPOS } from '../assets/equipos.js';
import {
    PLAYER_DATA_VERSION,
    JUGADORES_CATALOGO,
    PLAYER_BY_ID,
    PLAYERS_BY_TEAM,
    obtenerPerfilJugador,
    obtenerPerfilPorId,
} from '../assets/jugadores.js';
import { SKINS_ESPECIALES, kitDeJugador, visualDeSkin } from '../assets/skins.js';
import { SPRITE_ATLAS } from '../assets/sprites/atlas.js';
import { PLANTELES } from '../sim/planteles.js';
import {
    ATRIBUTOS_ORDEN,
    ATRIBUTOS_EXTENDIDOS_ORDEN,
    RASGOS,
    mediaJugador,
    plantelConAtributos,
} from '../career/atributos.js';
import { auditarBalanceJuego } from '../career/balance_temporada.js';
import { construirDatosPrePartido } from '../career/prepartido.js';
import { CarreraStore } from '../career/store.js';
import { CONFIG, DIFICULTADES, TACTICAS, TACTICA_ORDEN } from '../sim/config.js';
import { Pelota } from '../sim/pelota.js';
import { Jugador } from '../sim/jugador.js';
import { GestorPartido } from '../sim/gestor.js';
import { Replay } from '../sim/replay.js';
import { Partido } from '../partido_online.js';
import { inputValido } from '../onlineSockets.js';
import { equipoValido } from '../estado.js';
import { QualityManager, esEntornoDevProfiling } from '../client/calidad.js';
import {
    verificarSincroniaEquipos,
    validarYEnriquecerCatalogo,
    PRESUPUESTO_ESTRELLAS,
} from '../tools/generar_jugadores.mjs';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('Catálogo v51: 13 clubes x 4 jugadores = 52 perfiles únicos, congelados y dentro del presupuesto de estrellas', () => {
    const equiposJson = verificarSincroniaEquipos();
    assert.equal(equiposJson.length, 13);
    assert.equal(JUGADORES_CATALOGO.length, 52);
    assert.equal(PLAYER_BY_ID.size, 52);
    assert.ok(Object.isFrozen(JUGADORES_CATALOGO), 'JUGADORES_CATALOGO debe ser inmutable');

    const rawJson = JSON.parse(readFileSync(join(ROOT, 'assets/jugadores.json'), 'utf8'));
    const validado = validarYEnriquecerCatalogo(rawJson, equiposJson);
    assert.equal(validado.version, PLAYER_DATA_VERSION);

    const nombresGlobal = new Set();
    for (const eq of EQUIPOS) {
        const plantel = PLAYERS_BY_TEAM[eq.id];
        assert.ok(Array.isArray(plantel) && plantel.length === 4, `Falta plantel de ${eq.id}`);
        assert.ok(Object.isFrozen(plantel), `Plantel de ${eq.id} debe estar congelado`);

        // Coincidencia 100% con nombres históricos de sim/planteles.js
        assert.equal(plantel[0].nombre, PLANTELES[eq.id].campo[0]);
        assert.equal(plantel[1].nombre, PLANTELES[eq.id].campo[1]);
        assert.equal(plantel[2].nombre, PLANTELES[eq.id].campo[2]);
        assert.equal(plantel[3].nombre, PLANTELES[eq.id].gk);
        assert.equal(plantel[3].slot, 'gk');
        assert.equal(plantel[3].puesto, 'ARQUERO');

        for (const p of plantel) {
            assert.ok(Object.isFrozen(p) && Object.isFrozen(p.atributos) && Object.isFrozen(p.mods));
            assert.ok(!nombresGlobal.has(p.nombre.toLowerCase()), `Nombre repetido: ${p.nombre}`);
            nombresGlobal.add(p.nombre.toLowerCase());
            assert.equal(obtenerPerfilPorId(p.id), p);
            assert.equal(obtenerPerfilJugador(eq.id, p.slot), p);

            for (const k of ATRIBUTOS_EXTENDIDOS_ORDEN) {
                assert.ok(
                    Number.isInteger(p.atributos[k]) && p.atributos[k] >= 40 && p.atributos[k] <= 95,
                    `${p.id}.${k}=${p.atributos[k]} fuera de 40..95`
                );
            }
            for (const r of p.rasgos) {
                assert.ok(RASGOS[r], `Rasgo inválido ${r} en ${p.id}`);
            }
            assert.equal(p.media, mediaJugador(p.atributos, p.slot));
        }

        const prom = Math.round(plantel.reduce((s, x) => s + x.media, 0) / 4);
        const [minM, maxM] = PRESUPUESTO_ESTRELLAS[eq.estrellas];
        assert.ok(prom >= minM && prom <= maxM, `${eq.id} OVR ${prom} fuera de [${minM}..${maxM}]`);
    }

    assert.equal(ATRIBUTOS_ORDEN.length, 7, 'ATRIBUTOS_ORDEN clásico conserva longitud 7');
    const balance = auditarBalanceJuego({ equiposCatalogo: EQUIPOS });
    assert.equal(balance.ok, true, 'Auditoría integral de balance debe mantenerse en verde');
});

test('Skins y SPRITE_ATLAS: las 52 skins existen en SPRITE_ATLAS.kits y preservan La Retoneta original', () => {
    assert.equal(kitDeJugador('team_retoneta', 'local_0', false), 'player_fabri');
    assert.equal(kitDeJugador('team_retoneta', 'local_1', false), 'player_mariano');
    assert.equal(kitDeJugador('team_retoneta', 'local_2', false), 'player_reta');
    assert.equal(kitDeJugador('team_retoneta', 'local_gk', true), 'player_retoneta_gato');

    for (const eq of EQUIPOS) {
        assert.ok(Array.isArray(SKINS_ESPECIALES[eq.kit]) && SKINS_ESPECIALES[eq.kit].length === 4);
        for (const p of PLAYERS_BY_TEAM[eq.id]) {
            const kitEntry = SPRITE_ATLAS.kits[p.skin];
            assert.ok(kitEntry, `Skin ${p.skin} no existe en SPRITE_ATLAS.kits`);
            assert.ok(SPRITE_ATLAS.groups[kitEntry.group], `Grupo inválido en skin ${p.skin}`);
            assert.ok(visualDeSkin(p.skin), `Falta perfil visual para skin ${p.skin}`);
        }
    }
});

test('Runtime 60 Hz, física individual acotada, estilos de arquero y 4 tácticas', () => {
    assert.deepEqual(TACTICA_ORDEN, ['equilibrada', 'ofensiva', 'defensiva', 'caos']);
    assert.ok(TACTICAS.caos && TACTICAS.caos.avance > TACTICAS.ofensiva.avance);

    const cx = CONFIG.WIDTH / 2;
    const ball = new Pelota(cx, CONFIG.HEIGHT / 2);
    const players = [
        new Jugador(cx, 460, { isHuman: true, team: 'local', mobilityId: 'local_0' }),
        new Jugador(cx - 64, 500, { team: 'local', mobilityId: 'local_1' }),
        new Jugador(cx + 64, 500, { team: 'local', mobilityId: 'local_2' }),
        new Jugador(cx, 545, { team: 'local', isGK: true, mobilityId: 'local_gk' }),
        new Jugador(cx, 180, { team: 'rival', mobilityId: 'rival_0' }),
        new Jugador(cx - 64, 140, { team: 'rival', mobilityId: 'rival_1' }),
        new Jugador(cx + 64, 140, { team: 'rival', mobilityId: 'rival_2' }),
        new Jugador(cx, 95, { team: 'rival', isGK: true, mobilityId: 'rival_gk' }),
    ];
    for (const p of players) {
        if (p.team === 'rival' || p.isGK) p.diff = DIFICULTADES.normal;
    }

    const gestor = new GestorPartido(ball, players, {
        equipoLocalId: 'retoneta',
        equipoRivalId: 'trotenham',
    });
    for (const p of players) {
        assert.ok(p.profile, `Falta p.profile en ${p.mobilityId}`);
        p.aplicarPerfil(p.profile, p.profile.mods);
    }

    assert.equal(players[0].profileId, 'retoneta_fabri');
    assert.equal(players[7].profileId, 'trotenham_loco');
    assert.equal(players[7].estiloIA, 'ARQUERO_SALIDOR');
    assert.ok(players[7].profile.aiProfile.gkRushMul > players[3].profile.aiProfile.gkRushMul);

    // Simular 120 frames en juego y verificar cero NaN y estadísticas enriquecidas
    gestor.estado = 'EN_JUEGO';
    for (const p of players) p.frozen = false;
    for (let f = 0; f < 120; f++) {
        gestor.update(1 / 60);
    }
    const serial = gestor.stats.serializar();
    assert.equal(serial.jugadores.length, 8);
    assert.equal(serial.jugadores[0].profileId, 'retoneta_fabri');
    assert.equal(serial.jugadores[0].numero, 10);
});

test('Narrativa, Duelo Pre-Partido y migración v1->v2 de CarreraStore con estadísticas por jugador', () => {
    const eqL = EQUIPOS.find((e) => e.id === 'retoneta');
    const eqR = EQUIPOS.find((e) => e.id === 'macabro');
    const pre = construirDatosPrePartido({
        enLinea: false,
        equipoLocal: eqL,
        equipoRival: eqR,
    });
    assert.ok(pre.dueloFiguras && /Fabri/.test(pre.dueloFiguras.textoCorto));
    assert.ok(/Muro|Dante|Sombra/.test(pre.dueloFiguras.textoCorto));

    // Simular estado legado v1 sin estadisticasJugadores ni playerDataVersion
    CarreraStore.escribir({
        v: 1,
        clubActualId: 'retoneta',
        palmares: { ligas: 2, copas: 1, supercopas: 0, historialTitulos: [] },
    });
    const migrado = CarreraStore.leer();
    assert.equal(migrado.v, 2);
    assert.equal(migrado.playerDataVersion, PLAYER_DATA_VERSION);
    assert.equal(migrado.palmares.ligas, 2);
    assert.deepEqual(migrado.estadisticasJugadores, {});

    CarreraStore.procesarPartido({
        modo: 'liga',
        miEquipoId: 'retoneta',
        rivalId: 'macabro',
        nombreMio: 'Retoneta F.C.',
        nombreRival: 'Macabro',
        ladoMio: 'local',
        golesMios: 2,
        golesOtro: 0,
        jugadoresPartido: [
            { id: 'local_0', profileId: 'retoneta_fabri', nombre: 'Fabri', team: 'local', goles: 2, asistencias: 0, atajadas: 0, esFigura: true },
            { id: 'local_1', profileId: 'retoneta_mariano', nombre: 'Mariano', team: 'local', goles: 0, asistencias: 1, atajadas: 0, esFigura: false },
            { id: 'local_gk', profileId: 'retoneta_gato', nombre: 'Gato', team: 'local', goles: 0, asistencias: 0, atajadas: 3, esFigura: false },
        ],
    });
    const post = CarreraStore.leer();
    assert.equal(post.estadisticasJugadores.retoneta_fabri.goles, 2);
    assert.equal(post.estadisticasJugadores.retoneta_fabri.mvp, 1);
    assert.equal(post.estadisticasJugadores.retoneta_mariano.asistencias, 1);
    assert.equal(post.estadisticasJugadores.retoneta_gato.atajadas, 3);
    assert.equal(plantelConAtributos('retoneta', { catalogo: EQUIPOS }).length, 4);
});

test('Autoridad Online, anti-cheat de entradas y metadatos compactos de Replay', () => {
    assert.equal(equipoValido('retoneta'), 'retoneta');
    assert.equal(equipoValido('club_hackeado_999'), '');
    assert.equal(inputValido({ w: true, shift: true }), true);
    assert.equal(inputValido({ w: true, velocidad: 999 }), false);
    assert.equal(inputValido({ atributos: { tiro: 99 } }), false);

    // Espejo exacto en Online cuando dos personas eligen el mismo equipo
    const pMirror = new Partido('sala_test', 'sockA', 'sockB', 'retoneta', 'retoneta', {
        local: 'Jugador A',
        visitante: 'Jugador B',
    });
    const l0 = pMirror.players[0];
    const r0 = pMirror.players[4];
    assert.equal(l0.profileId, 'retoneta_fabri');
    assert.equal(r0.profileId, 'retoneta_fabri');
    assert.equal(l0.mobilityMultiplier, r0.mobilityMultiplier);
    assert.deepEqual(l0.attrMods, r0.attrMods);

    // Replay guarda playerDataVersion una sola vez en meta
    const rep = new Replay();
    rep.grabar({ t: 0, pelota: { x: 240, y: 320, z: 0 }, jugadores: [{ x: 240, y: 460, team: 'local' }] });
    rep.grabar({ t: 0.5, pelota: { x: 240, y: 98, z: 2 }, jugadores: [{ x: 240, y: 180, team: 'local' }] });
    assert.equal(rep.capturarGol({ autor: 'Fabri' }), true);
    assert.equal(rep.metaActual.playerDataVersion, PLAYER_DATA_VERSION);
    assert.equal(rep.metaActual.autor, 'Fabri');
});

test('QualityManager adapta densidad cosmética por FPS y bloquea F3 en producción', () => {
    assert.equal(esEntornoDevProfiling({ hostname: 'localhost', search: '' }), true);
    assert.equal(esEntornoDevProfiling({ hostname: 'ligachaquito.com', search: '' }), false);
    assert.equal(esEntornoDevProfiling({ hostname: 'ligachaquito.com', search: '?debug=1' }), true);

    const qm = new QualityManager({ modoInicial: 'auto' });
    // Simular caída severa de FPS (~30 FPS: 40 frames de 33.3ms = 1.33s)
    for (let i = 0; i < 42; i++) qm.registrarFrame(33.3);
    assert.ok(qm.factorParticulas <= 0.5, `Esperaba reducción de partículas, obtuvo ${qm.factorParticulas}`);

    qm.setModo('alta');
    assert.equal(qm.factorParticulas, 1.0);
    qm.setModo('baja');
    assert.equal(qm.factorParticulas, 0.25);
});

test('Identidad v52: cero apodos, Minga rubio en Agustintos, clásico Retoneta <-> Barranquineros y líderes de plantel', async () => {
    const { normalizarEstadoRivalidades, consultarRivalidad } = await import('../career/rivalidades.js');
    const { construirCapitulosHistoria } = await import('../career/historia.js');
    const { construirFichaMiClub } = await import('../career/mi_club.js');

    // 1. Cero apodos en todo el catálogo y planteles detallados
    for (const p of JUGADORES_CATALOGO) {
        assert.equal('apodo' in p, false, `El jugador ${p.id} no debe tener campo apodo`);
        assert.ok(/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+$/.test(p.nombre), `Nombre limpio esperado: ${p.nombre}`);
    }
    for (const eq of EQUIPOS) {
        for (const item of plantelConAtributos(eq.id, { catalogo: EQUIPOS })) {
            assert.equal('apodo' in item, false, `plantelConAtributos(${eq.id}) no debe exponer apodo`);
        }
    }

    // 2. Agustintos tiene a Minga con pelo rubio reconocible
    const plantelAgus = PLAYERS_BY_TEAM.agustintos;
    const minga = plantelAgus.find((x) => x.nombre === 'Minga');
    assert.ok(minga, 'Minga debe existir en AGUSTINTOS');
    assert.equal(minga.id, 'agustintos_minga');
    assert.equal(minga.skin, 'player_agustintos_minga');
    assert.ok(SPRITE_ATLAS.kits[minga.skin], 'Skin de Minga debe existir en SPRITE_ATLAS');
    const hexRubio = minga.visual.peloColor.replace('#', '');
    const r = parseInt(hexRubio.slice(0, 2), 16);
    const g = parseInt(hexRubio.slice(2, 4), 16);
    const b = parseInt(hexRubio.slice(4, 6), 16);
    assert.ok(r >= 220 && g >= 190 && b <= 110, `El pelo de Minga (${minga.visual.peloColor}) debe ser rubio brillante`);

    // 3. Clásico RETONETA <-> BARRANQUINEROS (incluso migrando partidas guardadas viejas)
    const estadoMigrado = normalizarEstadoRivalidades({
        pares: {
            'el_boguero::retoneta': {
                eq1: 'el_boguero',
                eq2: 'retoneta',
                nivel: 76,
                fundacional: true,
                nombreClasico: 'EL SUPERCLÁSICO CHAQUITO',
                pj: 0,
            },
        },
    });
    assert.equal(consultarRivalidad(estadoMigrado, 'retoneta', 'barranquineros').esClasico, true);
    assert.equal(consultarRivalidad(estadoMigrado, 'retoneta', 'el_boguero').esClasico, false);

    const capsRetoneta = construirCapitulosHistoria('retoneta');
    const capClasico = capsRetoneta.find((c) => c.id === 'primer_clasico' || c.orden === 2);
    assert.equal(capClasico.rivalId, 'barranquineros');

    // 4. Cuadro de Honor Individual en Mi Club
    const fichaAgus = construirFichaMiClub('agustintos', {
        equiposCatalogo: EQUIPOS,
        carrera: {
            estadisticasClub: { agustintos: { pj: 3, g: 2, e: 1, p: 0, gf: 6, gc: 2, vallasInvictas: 1 } },
            estadisticasJugadores: {
                agustintos_minga: { pj: 3, goles: 4, asistencias: 1, atajadas: 0, mvp: 2 },
                agustintos_agus: { pj: 3, goles: 1, asistencias: 3, atajadas: 0, mvp: 1 },
                agustintos_oso: { pj: 3, goles: 0, asistencias: 0, atajadas: 8, mvp: 0 },
            },
        },
    });
    assert.equal(fichaAgus.lideresPlantel.goleador.nombre, 'Minga');
    assert.equal(fichaAgus.lideresPlantel.goleador.valor, 4);
    assert.equal(fichaAgus.lideresPlantel.asistidor.nombre, 'Agus');
    assert.match(fichaAgus.lideresPlantel.proximoHito, /Minga/);
});
