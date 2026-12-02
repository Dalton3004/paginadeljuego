/**
 * Liga Chaquito F8 — Partido EN LÍNEA (autoridad del servidor).
 *
 * Es el MISMO partido del modo offline (ver sim_offline.js): 3 jugadores de
 * campo + arquero por equipo, resistencia, barridas, colisiones, IA de los
 * compañeros y de los arqueros, preparación + cuenta regresiva, festejo de gol
 * y fin de partido. La única diferencia es que el equipo rival lo maneja una
 * segunda persona en lugar de la IA.
 *
 * Controles (idénticos al offline): WASD/flechas mover · SHIFT correr ·
 * ESPACIO cargar tiro / barrida · E pase · R pase largo · Q cambiar jugador.
 * Además, igual que offline, el control pasa solo al compañero que recibe la
 * pelota.
 */

import { cargarSimulacion } from "./sim_offline.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SIM = cargarSimulacion();
const { CONFIG, DIFICULTADES, Jugador, Pelota, GestorPartido, factorEstrellas, perfilConEstrellas } = SIM;

function estrellasDeEquipo(id) {
    if (!estrellasDeEquipo.tabla) {
        // Fuente compartida con el cliente: assets/equipos.json (sin regex sobre .js).
        const lista = JSON.parse(
            readFileSync(join(dirname(fileURLToPath(import.meta.url)), "assets/equipos.json"), "utf8")
        );
        estrellasDeEquipo.tabla = new Map(
            (Array.isArray(lista) ? lista : []).map((e) => [e.id, e.estrellas])
        );
    }
    const n = estrellasDeEquipo.tabla.get(id);
    return n == null ? 3 : n;
}

export const TICK_HZ = CONFIG.TARGET_FPS;
const DT = 1 / TICK_HZ;

const TECLAS_VACIAS = () => ({ up: false, down: false, left: false, right: false, shift: false });
const redondear = (n) => Math.round((Number(n) || 0) * 100) / 100;
const redondear1 = (n) => Math.round((Number(n) || 0) * 10) / 10;   // posiciones: 0,1 px alcanza (snapshots más chicos)

/** Estado de teclas de una persona + órdenes puntuales pendientes de procesar. */
class Entrada {
    constructor() {
        this.keys = TECLAS_VACIAS();
        this.espacio = false;
        this.e = false;
        this.r = false;
        this.q = false;
        // Botones táctiles separados: TIRO solo tira, BARRER solo barre (ESPACIO del teclado hace ambas cosas).
        this.tiro = false;
        this.barrer = false;
        // Órdenes de un solo disparo (se consumen en el siguiente tick).
        this.espacioDown = false;
        this.espacioUp = false;
        this.tiroDown = false;
        this.tiroUp = false;
        this.barrerDown = false;
        this.pase = false;
        this.pases = 0;
        this.largo = false;
        this.cambio = false;
        this.ultimaMs = Date.now();
    }

    aplicar(data) {
        const espacio = !!(data.espacio || data.space);
        const e = !!(data.e || data.pase);
        const r = !!(data.r || data.largo);
        const q = !!(data.q || data.cambio);
        const tiro = !!data.tiro;
        const barrer = !!data.barrer;
        if (tiro && !this.tiro) this.tiroDown = true;
        if (!tiro && this.tiro) this.tiroUp = true;
        if (barrer && !this.barrer) this.barrerDown = true;
        this.tiro = tiro;
        this.barrer = barrer;
        if (espacio && !this.espacio) this.espacioDown = true;
        if (!espacio && this.espacio) this.espacioUp = true;
        if (e && !this.e) this.pase = true;
        if (r && !this.r) this.largo = true;
        if (q && !this.q) this.cambio = true;
        this.espacio = espacio;
        this.e = e;
        this.r = r;
        this.q = q;
        this.keys = {
            up: !!(data.w || data.arriba),
            down: !!(data.s || data.abajo),
            left: !!(data.a || data.izquierda),
            right: !!(data.d || data.derecha),
            shift: !!(data.shift || data.sprint),
        };
        this.ultimaMs = Date.now();
    }

    consumir() {
        const o = {
            espacioDown: this.espacioDown,
            espacioUp: this.espacioUp,
            tiroDown: this.tiroDown,
            tiroUp: this.tiroUp,
            barrerDown: this.barrerDown,
            pase: this.pase,
            largo: this.largo,
            cambio: this.cambio,
        };
        this.espacioDown = this.espacioUp = this.tiroDown = this.tiroUp = this.barrerDown = false;
        this.pase = this.largo = this.cambio = false;
        return o;
    }
}

export class Partido {
    constructor(salaId, localId, visitanteId, equipoLocal, equipoVisitante, nombres) {
        const cx = CONFIG.WIDTH / 2;
        const cy = CONFIG.HEIGHT / 2;
        this.salaId = salaId;
        this.equipoLocalId = equipoLocal || "";
        this.equipoVisitanteId = equipoVisitante || "";
        this.nombres = {
            local: String((nombres && nombres.local) || "").slice(0, 24),
            visitante: String((nombres && nombres.visitante) || "").slice(0, 24),
        };
        this.tick = 0;
        this.rankingGuardado = false;

        // Misma formación que el offline (_initMatch). AZUL = local (abajo), ROJO = visitante (arriba).
        const local = [
            new Jugador(cx, 460, { team: "local", mobilityId: "local_0" }),
            new Jugador(cx - 64, 500, { team: "local", mobilityId: "local_1" }),
            new Jugador(cx + 64, 500, { team: "local", mobilityId: "local_2" }),
            new Jugador(cx, 545, { team: "local", isGK: true, mobilityId: "local_gk" }),
        ];
        const visitante = [
            new Jugador(cx, 180, { team: "rival", mobilityId: "rival_0" }),
            new Jugador(cx - 64, 140, { team: "rival", mobilityId: "rival_1" }),
            new Jugador(cx + 64, 140, { team: "rival", mobilityId: "rival_2" }),
            new Jugador(cx, 95, { team: "rival", isGK: true, mobilityId: "rival_gk" }),
        ];

        // Entre dos personas no puede haber un lado más rápido por ser local o visitante:
        // ambos parten de la misma base física antes de aplicar el perfil oficial del club elegido.
        visitante.forEach((p, i) => {
            p.mobilityMultiplier = local[i].mobilityMultiplier;
            p._baseMobilityMultiplier = local[i]._baseMobilityMultiplier;
            p.sprintMultiplier = local[i].sprintMultiplier;
        });
        const estL = estrellasDeEquipo(this.equipoLocalId);
        const estV = estrellasDeEquipo(this.equipoVisitanteId);
        const kL = factorEstrellas(estL);
        const kV = factorEstrellas(estV);
        local[3].diff = perfilConEstrellas(DIFICULTADES.normal, estL);
        visitante[3].diff = perfilConEstrellas(DIFICULTADES.normal, estV);
        for (const p of [local[1], local[2]]) {
            p.mobilityMultiplier *= kL;
            p.kEstrellas = kL;
        }
        for (const p of [visitante[1], visitante[2]]) {
            p.mobilityMultiplier *= kV;
            p.kEstrellas = kV;
        }
        local[3].kEstrellas = kL;
        visitante[3].kEstrellas = kV;

        this.players = [...local, ...visitante];
        this.ball = new Pelota(cx, cy);
        this.gestor = new GestorPartido(this.ball, this.players, {
            equipoLocalId: this.equipoLocalId,
            equipoRivalId: this.equipoVisitanteId,
        });

        // ONLINE_PLAYER_DATA: el servidor aplica los PlayerProfile inmutables desde su propio catálogo
        // (jamás recibe stats del cliente ni mezcla progresión offline de Carrera).
        for (const p of this.players) {
            if (p.profile) {
                p.aplicarPerfil(p.profile, p.profile.mods);
            }
        }

        this.lados = {
            local: { socketId: localId, humano: null, entrada: new Entrada() },
            rival: { socketId: visitanteId, humano: null, entrada: new Entrada() },
        };
        this.porSocket = new Map([
            [localId, "local"],
            [visitanteId, "rival"],
        ]);
        this._asignarHumano("local", local[0]);
        this._asignarHumano("rival", visitante[0]);
    }

    // --- Compatibilidad con el resto del servidor -------------------------

    get estado() {
        return this.gestor.estado;
    }

    get golesLocal() {
        return this.gestor.golesLocal;
    }

    get golesVisitante() {
        return this.gestor.golesRival;
    }

    resumenFinal() {
        return this.gestor && this.gestor.stats ? this.gestor.stats.serializar() : null;
    }

    resumenPersistencia(lado = "local") {
        return this.gestor && this.gestor.stats ? this.gestor.stats.resumenParaPersistencia(lado) : null;
    }

    // --- Control de la persona --------------------------------------------

    aplicarInput(socketId, data) {
        const lado = this.porSocket.get(socketId);
        if (!lado || !data || typeof data !== "object") return;
        this.lados[lado].entrada.aplicar(data);
    }

    /**
     * Cambia el socketId de un lado (reconexión). Limpia entradas viejas.
     * @param {"local"|"rival"} lado
     * @param {string} nuevoSocketId
     */
    rebindearSocket(lado, nuevoSocketId) {
        if (lado !== "local" && lado !== "rival") return false;
        const L = this.lados[lado];
        if (!L) return false;
        const viejo = L.socketId;
        if (viejo) this.porSocket.delete(viejo);
        L.socketId = nuevoSocketId;
        L.entrada = new Entrada();
        this.porSocket.set(nuevoSocketId, lado);
        return true;
    }

    /**
     * Victoria por abandono: 3-0 a favor de ladoGanador ("local" | "rival").
     */
    forzarVictoriaAbandono(ladoGanador) {
        const g = this.gestor;
        if (g.estado === "FINALIZADO") return;
        if (ladoGanador === "local") {
            g.golesLocal = 3;
            g.golesRival = 0;
        } else {
            g.golesLocal = 0;
            g.golesRival = 3;
        }
        g._finalizarPartido();
    }

    _campo(lado) {
        return this.players.filter((p) => p.team === lado && !p.isGK);
    }

    _asignarHumano(lado, jugador) {
        const L = this.lados[lado];
        const anterior = L.humano;
        if (anterior && anterior !== jugador) {
            anterior.isHuman = false;
            anterior.keys = TECLAS_VACIAS();
            anterior.shotCharging = false;
            anterior.shotCharge = 0;
        }
        jugador.isHuman = true;
        jugador.keys = TECLAS_VACIAS();
        L.humano = jugador;
    }

    /** Q: sin posesión pasa al más cercano a la pelota; con posesión, al siguiente (igual que Game._switchPlayer). */
    _cambiarJugador(lado) {
        if (this._campo(lado).length < 2) return;
        const actual = this.lados[lado].humano;
        const nuevo = this.gestor.siguienteJugadorControlado(lado, actual);
        if (nuevo && nuevo !== actual) this._asignarHumano(lado, nuevo);
    }

    /** El control pasa solo a quien recibe la pelota (igual que Game._syncActivePlayerToBall). */
    _seguirPelota(lado) {
        const dueno = this.ball.owner;
        if (!dueno || dueno.team !== lado || dueno.isGK || dueno === this.lados[lado].humano) return;
        this._asignarHumano(lado, dueno);
    }

    _aplicarEntradas() {
        const g = this.gestor;
        for (const lado of ["local", "rival"]) {
            const L = this.lados[lado];
            const h = L.humano;
            const o = L.entrada.consumir();
            // Si el cliente dejó de mandar input (keyup perdido o red cortada),
            // no dejar la última dirección apretada para siempre.
            const fresco = Date.now() - (L.entrada.ultimaMs || 0) < 1500;
            h.keys = fresco ? { ...L.entrada.keys } : TECLAS_VACIAS();
            if (g.isPlaying()) {
                if (o.espacioDown) h.actionSpace(this.ball);
                if (o.tiroDown) h.actionShoot(this.ball);
                if (o.barrerDown) h.actionSlide(this.ball);
                if (o.cambio) this._cambiarJugador(lado);
                const activo = L.humano;
                if (o.pase) activo.actionPass(this.ball, this.players);
                if (o.largo) activo.actionLongPass(this.ball, this.players);
            }
            if (o.espacioUp || o.tiroUp) L.humano.releaseShotCharge(this.ball);
        }
    }

    // --- Bucle -------------------------------------------------------------

    avanzar() {
        this.tick++;
        this._aplicarEntradas();
        this.gestor.update(DT);
        this._seguirPelota("local");
        this._seguirPelota("rival");
    }

    // --- Estado hacia los clientes ----------------------------------------

    snapshot() {
        const g = this.gestor;
        const ids = { local: this.lados.local.humano, rival: this.lados.rival.humano };
        return {
            salaId: this.salaId,
            tick: this.tick,
            estado: g.estado,
            segundos: Math.ceil(g.framesRestantes / TICK_HZ),
            prematch: redondear(g.prematchTimer),
            cuenta: g.countdownNumber,
            festejo: redondear(g.timerFestejo),
            pelota: {
                x: redondear1(this.ball.pos.x),
                y: redondear1(this.ball.pos.y),
                z: redondear1(this.ball.z || 0),
                vx: redondear(this.ball.vel.x),
                vy: redondear(this.ball.vel.y),
            },
            jugadores: this.players.map((p) => {
                const lado = p.team;
                const j = {
                    rol: lado === "local" ? "Local" : "Visitante",
                    id: ids[lado] === p ? this.lados[lado].socketId : "",
                    x: redondear1(p.pos.x),
                    y: redondear1(p.pos.y),
                    vx: redondear(p.vel.x),
                    vy: redondear(p.vel.y),
                    dirX: redondear(p.facing.x),
                    dirY: redondear(p.facing.y),
                };
                if (p.isGK) j.gk = 1;
                if (p.hasBall) j.tienePelota = true;
                if (p.isSliding) j.deslizando = true;
                if (p.sprinting) j.sprint = true;
                if (p.slideTimer > 0) j.sl = redondear(p.slideTimer);
                if (p.kickTimer > 0) j.kt = redondear(p.kickTimer);
                if (p.headTimer > 0) j.ht = redondear(p.headTimer);
                if (p.hitStun > 0) j.hs = redondear(p.hitStun);
                if (p.hitSlow > 0) j.hw = redondear(p.hitSlow);
                if (p.hitFlash > 0) j.hf = redondear(p.hitFlash);
                if (p.hitSquash > 0) j.hq = redondear(p.hitSquash);
                if (p.shotCharging) {
                    j.cg = 1;
                    j.cc = redondear(p.shotCharge);
                }
                if (!p.isGK) j.st = Math.round(p.stamina);
                if (p.isGK) {
                    j.ga = p.gkAction;
                    j.gt = redondear(p.gkActionTimer);
                    j.gd = p.gkDiveDir || 0;
                }
                return j;
            }),
            marcador: {
                local: g.golesLocal,
                visitante: g.golesRival,
            },
            equipos: {
                local: this.equipoLocalId,
                visitante: this.equipoVisitanteId,
            },
            nombres: this.nombres,
        };
    }
}
