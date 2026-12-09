import { Game } from '../game.js';
import { slotDeMobilityId } from '../sim/planteles.js';
import {
    atributosJugador,
    rasgosJugador,
    modificadoresDesdeAtributos,
    combinarModsConForma,
} from '../career/atributos.js';
import {
    actualizarDesafioEnVivo,
    evaluarResultadoDesafio,
    DesafiosStore,
} from '../career/desafios.js';
import { ControladorArcade, ArcadeStore } from '../career/arcade.js';
import {
    evaluarCelebracionesDesbloqueadas,
    resolverCelebracionActiva,
    calcularPoseCelebracion,
} from '../career/celebraciones.js';
import { evaluarCapituloHistoria, HistoriaStore } from '../career/historia.js';
import { ControladorComentarios } from '../career/comentarios.js';
import { construirDatosPrePartido } from '../career/prepartido.js';
import { CarreraStore } from '../career/store.js';
import { LigaCore } from '../liga.js';
import { HistorialLocalStore } from '../perfil.js';

/**
 * Integración en tiempo real de FASE D con el motor de partido y canvas:
 *   - Etapa 19: Reglas y evaluación de Modo Desafíos
 *   - Etapa 20: Multiplicadores, eventos temporales y goles especiales de Chaquito Arcade
 *   - Etapa 21: Celebraciones cosméticas durante CELEBRANDO_GOL
 *   - Etapa 22 y 23: Aplicación sutil de Atributos/Rasgos y Forma/Cansancio
 *   - Etapa 24: Cierre y consecuencias reales de capítulos del Modo Historia
 *   - Etapa 25: Radio / Comentarios contextuales en vivo
 *   - Etapa 26: Presentación Pre-Partido rica (breve vs completa)
 */

Object.assign(Game.prototype, {
    _initSistemasFaseDPartido() {
        const g = this.gestor;
        if (!g) return;

        this._celebracionGolActiva = null;
        this._ctrlArcade = null;
        this._ctrlComentarios = null;
        this._datosPrePartido = null;
        this._clasicoAnunciadoEnPartido = false;

        // 1) En línea el servidor es autoritativo: solo inicializamos comentarios y pre-partido limpio
        const eqLocal = this._equipo(this.seleccion && this.seleccion.local);
        const eqRival = this._equipo(this.seleccion && this.seleccion.rival);

        if (!this.enLinea) {
            // Etapas 22 y 23 + V51: perfiles individuales precomputados y estado físico dinámico
            const usarForma = !this.modoDesafio && !this.modoArcade;
            const formaLocal = usarForma && eqLocal ? CarreraStore.formaDeClub(eqLocal.id) : null;
            for (const p of this.players) {
                const eqId = p.team === 'local' ? (eqLocal && eqLocal.id) : (eqRival && eqRival.id);
                const slot = slotDeMobilityId(p.mobilityId, p.isGK);
                const formaP = p.team === 'local' ? formaLocal : null;
                if (p.profile) {
                    const mods = combinarModsConForma(p.profile.mods, formaP);
                    p.aplicarPerfil(p.profile, mods);
                } else {
                    const at = atributosJugador(eqId || 'retoneta', slot);
                    const rsg = rasgosJugador(eqId || 'retoneta', slot, at);
                    const mods = modificadoresDesdeAtributos(at, rsg, formaP);
                    p.atributos = at;
                    p.rasgos = rsg;
                    p.attrMods = mods;
                    if (!p.isGK) {
                        p.mobilityMultiplier = p._baseMobilityMultiplier * (!p.isHuman && p.kEstrellas ? p.kEstrellas : 1) * mods.velocidad;
                    } else {
                        p.gkReaction = p._baseGkReaction * mods.reaccionArquero;
                    }
                }
            }

            // Etapa 19: configuración inicial de Modo Desafíos
            if (this.modoDesafio && this.modoDesafio.def) {
                const def = this.modoDesafio.def;
                if (def.tipoMotor === 'partido') {
                    g.framesRestantes = Math.max(5, def.tiempo) * CONFIG.TARGET_FPS;
                    g.golesLocal = def.golesLocalInicial || 0;
                    g.golesRival = def.golesRivalInicial || 0;
                    if (def.tacticaRivalForzada && TACTICAS[def.tacticaRivalForzada]) {
                        for (const p of this.players) {
                            if (p.team === 'rival' && !p.isGK) {
                                p.tacticaAvance = TACTICAS[def.tacticaRivalForzada].avance;
                                p.tacticaCfg = TACTICAS[def.tacticaRivalForzada];
                            }
                        }
                    }
                }
            }

            // Etapa 20: configuración inicial de Modo Chaquito Arcade
            if (this.modoArcade && this.modoArcade.reglas) {
                this._ctrlArcade = new ControladorArcade(this.modoArcade.reglas);
                g.framesRestantes = this._ctrlArcade.reglas.duracionSeg * CONFIG.TARGET_FPS;
                this._sincronizarMultiplicadoresArcade();
            }

            // Etapa 24: configuración inicial de capítulo de Modo Historia
            if (this.modoHistoria) {
                g.framesRestantes = (this.modoHistoria.tiempoSeg || 70) * CONFIG.TARGET_FPS;
                g.golesLocal = this.modoHistoria.golesLocalInicial || 0;
                g.golesRival = this.modoHistoria.golesRivalInicial || 0;
            }
        }

        // Etapa 25: Radio / Comentarios contextuales
        const nomLoc = this.enLinea
            ? this._nombreOnline('L', eqLocal ? eqLocal.corto : 'LOCAL')
            : (eqLocal ? (eqLocal.nombre || eqLocal.corto) : 'LOCAL');
        const nomRiv = this.enLinea
            ? this._nombreOnline('R', eqRival ? eqRival.corto : 'RIVAL')
            : (eqRival ? (eqRival.nombre || eqRival.corto) : 'RIVAL');
        this._ctrlComentarios = new ControladorComentarios({
            nombreLocal: nomLoc,
            nombreRival: nomRiv,
            onAudioHook: (clip) => {
                this._ultimoAudioKeyComentario = clip.audioKey;
            },
        });

        // Etapa 26: Presentación Pre-Partido rica (breve o completa según importancia)
        const stCarrera = CarreraStore.leer();
        const tablaAct =
            !this.enLinea && this.modoLiga && this.liga && this.liga.liga
                ? LigaCore.tabla(this.liga.liga)
                : null;
        const rivInfo =
            !this.enLinea && eqLocal && eqRival
                ? CarreraStore.rivalidadEntre(eqLocal.id, eqRival.id)
                : null;
        this._datosPrePartido = construirDatosPrePartido({
            enLinea: this.enLinea,
            equipoLocal: eqLocal,
            equipoRival: eqRival,
            modoLiga: this.modoLiga,
            tablaLiga: tablaAct,
            modoCopa: this.modoCopa,
            modoSupercopa: this.modoSupercopa,
            modoDesafio: this.modoDesafio && this.modoDesafio.def,
            modoArcade: this.modoArcade,
            modoHistoria: this.modoHistoria,
            eventoEspecial: this._eventoEspecial,
            rivalidadInfo: rivInfo,
            rachasUsuario: stCarrera.rachas,
            formaLocal: !this.enLinea && eqLocal ? CarreraStore.formaDeClub(eqLocal.id) : null,
            climaCfg: this._climaEstado && this._climaEstado.cfg,
            historialPartidos: HistorialLocalStore.lista(),
        });
        if (!this.enLinea && this._datosPrePartido) {
            g.prematchTimer = this._datosPrePartido.duracionRecomendada;
            this._prematchDurationTotal = this._datosPrePartido.duracionRecomendada;
        } else {
            this._prematchDurationTotal = CONFIG.PREMATCH_LOAD_SEC;
        }
    },

    _sincronizarMultiplicadoresArcade() {
        if (!this._ctrlArcade || !this.ball) return;
        const m = this._ctrlArcade.multiplicadoresActivos();
        this.ball.arcadePowerMult = m.pelotaPotencia;
        for (const p of this.players) {
            p._arcadeFuria = m.furiaActiva;
        }
    },

    _obtenerDtPartidoEfectivo(dt) {
        if (!this.enLinea && this._ctrlArcade && this.gestor && this.gestor.estado === EstadoPartido.EN_JUEGO) {
            return dt * this._ctrlArcade.multiplicadoresActivos().dtFactor;
        }
        return dt;
    },

    _onGolFaseD(golInfo) {
        const g = this.gestor;
        if (!g) return;

        // Etapa 21: Activar celebración cosmética desbloqueada
        const stCarrera = CarreraStore.leer();
        const listaCeleb = evaluarCelebracionesDesbloqueadas({
            carrera: stCarrera,
            desafiosCompletados: DesafiosStore.totalCompletados(),
            historiaCompletada: !!HistoriaStore.leer().campanaCompletada,
        });
        const idsDisp = listaCeleb.filter((c) => c.desbloqueada).map((c) => c.id);
        const segRest = g.framesRestantes / CONFIG.TARGET_FPS;
        const celeb = resolverCelebracionActiva({
            preferida: stCarrera.celebracionEquipada || 'normal',
            desbloqueadasIds: golInfo && golInfo.team === 'rival' ? ['normal', 'grupal'] : idsDisp,
            esGolTardio: segRest <= 15,
            esFinal: !!(this._eventoEspecial && this._eventoEspecial.esFinal),
        });
        this._celebracionGolActiva = {
            ...celeb,
            team: (golInfo && golInfo.team) || 'local',
            autorId: (golInfo && golInfo.jugadorId) || '',
            elapsed: 0,
        };
        if (celeb.id === 'especial' && this.fx && !(this.prefs && this.prefs.reduceMotion)) {
            this.fx.confetti(CONFIG.WIDTH / 2, CONFIG.HEIGHT * 0.35, 18);
        }

        // Etapa 20: Reglas de valor de gol en Modo Chaquito Arcade
        if (!this.enLinea && this._ctrlArcade && golInfo) {
            const evGol = this._ctrlArcade.evaluarGol({
                equipoAnotador: golInfo.team,
                posPateadorY: this.ball ? this.ball.lastShotFromY : null,
                mitadCanchaY: CONFIG.HEIGHT / 2,
            });
            if (evGol.golesExtra > 0) {
                if (golInfo.team === 'local') g.golesLocal += evGol.golesExtra;
                else g.golesRival += evGol.golesExtra;
            }
            if (evGol.finalizarInmediato) {
                this._arcadeFinalizarTrasFestejo = true;
            }
        }
    },

    _updateFaseDEnPartido(dt, woodworkSnapshot = null) {
        const g = this.gestor;
        if (!g || g.pausado) return;

        const segRest = g.framesRestantes / CONFIG.TARGET_FPS;

        // Rasgo CLUTCH (Etapa 22): activo en los últimos 20s del partido
        if (!this.enLinea) {
            for (const p of this.players) {
                p._clutchActivo = !!(p.attrMods && p.attrMods.clutch && segRest <= 20);
            }
        }

        // Animación cosmética de celebración de gol (Etapa 21)
        if (g.estado === EstadoPartido.CELEBRANDO_GOL && this._celebracionGolActiva) {
            this._celebracionGolActiva.elapsed += dt;
        } else if (g.estado !== EstadoPartido.CELEBRANDO_GOL) {
            this._celebracionGolActiva = null;
            if (this._arcadeFinalizarTrasFestejo && g.estado === EstadoPartido.EN_JUEGO) {
                this._arcadeFinalizarTrasFestejo = false;
                g._finalizarPartido();
                return;
            }
        }

        // Etapa 20: Eventos temporales de Chaquito Arcade
        if (!this.enLinea && this._ctrlArcade) {
            const outArc = this._ctrlArcade.actualizar(dt, {
                enJuego: g.estado === EstadoPartido.EN_JUEGO,
            });
            this._sincronizarMultiplicadoresArcade();
            if (outArc.nuevoEvento && this._ctrlComentarios) {
                this._ctrlComentarios.disparar('arcade_evento', {
                    vars: { detalle: outArc.nuevoEvento.etiqueta },
                    prioridad: 2,
                    duracion: 2.8,
                    forzar: true,
                });
            }
        }

        // Etapa 19: Condiciones en vivo de Modo Desafíos (p. ej. Muro o Supervivencia)
        if (!this.enLinea && this.modoDesafio && g.estado === EstadoPartido.EN_JUEGO) {
            const tickDes = actualizarDesafioEnVivo(this.modoDesafio, {
                golesLocal: g.golesLocal,
                golesRival: g.golesRival,
            });
            if (tickDes.segundosExtra > 0) {
                g.framesRestantes += tickDes.segundosExtra * CONFIG.TARGET_FPS;
            }
            if (tickDes.terminarAhora) {
                g._finalizarPartido();
                g.cartel = 'DERROTA';
            }
        }

        // Etapa 25: Radio / Comentarios contextuales (respeta preferencia showComments !== false)
        if (this._ctrlComentarios && (!this.prefs || this.prefs.showComments !== false)) {
            this._ctrlComentarios.actualizar(dt, {
                enJuego: g.estado === EstadoPartido.EN_JUEGO,
                segundosRestantes: segRest,
                golesLocal: g.golesLocal,
                golesRival: g.golesRival,
                woodwork: woodworkSnapshot,
                ball: this.ball,
                statsEventos: (g.stats && g.stats.eventos) || [],
            });
        }
    },

    _cerrarDesafioAlFinalizar() {
        const d = this.modoDesafio;
        const g = this.gestor;
        if (!d || d.registrado || !g) return null;
        d.registrado = true;
        const stEq = g.stats && g.stats.equipos ? g.stats.equipos.local : {};
        const evalRes = evaluarResultadoDesafio(d.id, {
            golesLocal: g.golesLocal,
            golesRival: g.golesRival,
            segundosSobrantes: g.framesRestantes / CONFIG.TARGET_FPS,
            atajadas: stEq.atajadas || 0,
            tirosAlArco: stEq.tirosAlArco || 0,
            penales: this._resultadoPenales,
            abortadoPorDerrota: d.abortadoPorDerrota,
        });
        d.evaluacion = evalRes;
        g.cartel = evalRes.exito ? 'VICTORIA' : 'DERROTA';
        DesafiosStore.registrarIntento(evalRes);
        if (evalRes.exito) {
            CarreraStore.desbloquearCelebracion('acrobatica');
        }
        return evalRes;
    },

    _cerrarArcadeAlFinalizar() {
        const a = this.modoArcade;
        const g = this.gestor;
        if (!a || a.registrado || !g) return null;
        a.registrado = true;
        ArcadeStore.registrarPartidoArcade({
            gano: g.golesLocal > g.golesRival,
            golesMios: g.golesLocal,
        });
        return a;
    },

    _cerrarHistoriaAlFinalizar() {
        const h = this.modoHistoria;
        const g = this.gestor;
        if (!h || h.registrado || !g) return null;
        h.registrado = true;
        const evalCap = evaluarCapituloHistoria(h, {
            golesLocal: g.golesLocal,
            golesRival: g.golesRival,
            penales: this._resultadoPenales,
        });
        h.evaluacion = evalCap;
        const marc = this._resultadoPenales
            ? `${g.golesLocal}-${g.golesRival} (${this._resultadoPenales.golesMios}-${this._resultadoPenales.golesOtro}p)`
            : `${g.golesLocal}-${g.golesRival}`;
        HistoriaStore.registrarResultadoCapitulo(h, evalCap, { marcador: marc });
        if (evalCap.superado) {
            CarreraStore.aplicarCapituloHistoria({
                clubId: h.clubId,
                rivalId: h.rivalId,
                recompensa: h.recompensa,
                deltaRivalidad: h.deltaRivalidad || 0,
            });
        }
        return evalCap;
    },

    _obtenerPoseCelebracionJugador(p) {
        const cel = this._celebracionGolActiva;
        if (!cel || !this.gestor || this.gestor.estado !== EstadoPartido.CELEBRANDO_GOL) return null;
        if (!p || p.team !== cel.team || p.isGK) return null;
        const esAutor = Boolean(
            (cel.autorId && (p.playerId === cel.autorId || p.mobilityId === cel.autorId)) ||
                (!cel.autorId && p.isHuman)
        );
        const idx = p.mobilityId === `${p.team}_1` ? 1 : p.mobilityId === `${p.team}_2` ? 2 : 0;
        return calcularPoseCelebracion({
            tipo: cel.id,
            elapsed: cel.elapsed,
            esAutor,
            indiceCompanero: idx,
            reduceMotion: !!(this.prefs && this.prefs.reduceMotion),
        });
    },

    _drawOverlaysFaseD(ctx) {
        const g = this.gestor;
        if (!g) return;
        const W = CONFIG.WIDTH;

        // 1) Banner de evento/bonus de Chaquito Arcade (Etapa 20)
        if (!this.enLinea && this._ctrlArcade && g.estado === EstadoPartido.EN_JUEGO) {
            const ev = this._ctrlArcade.eventoActivo;
            const bonus = this._ctrlArcade.ultimoBonusTexto;
            const txt = bonus || (ev ? `${ev.etiqueta} (${Math.ceil(ev.restante)}s)` : '');
            if (txt) {
                const col = bonus ? '#ffcc00' : (ev && ev.color) || '#ffcc00';
                ctx.save();
                ctx.fillStyle = 'rgba(7, 30, 16, 0.93)';
                ctx.fillRect(W / 2 - 156, 45, 312, 22);
                ctx.strokeStyle = col;
                ctx.lineWidth = 1.6;
                ctx.strokeRect(W / 2 - 156, 45, 312, 22);
                ctx.fillStyle = col;
                ctx.font = '800 10px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(txt, W / 2, 56, 294);
                ctx.restore();
            }
        }

        // 2) Objetivo compacto en vivo para Modo Desafíos o Modo Historia (Etapas 19 y 24)
        if (!this.enLinea && (this.modoDesafio || this.modoHistoria) && g.estado === EstadoPartido.EN_JUEGO && !this._ctrlArcade) {
            const objTxt = this.modoDesafio
                ? `🎯 ${this.modoDesafio.def.nombre}`
                : `📖 CAP. ${this.modoHistoria.orden}: ${this.modoHistoria.objetivo}`;
            ctx.save();
            ctx.fillStyle = 'rgba(7, 30, 16, 0.88)';
            ctx.fillRect(W / 2 - 172, 44, 344, 19);
            ctx.strokeStyle = 'rgba(124, 240, 158, 0.48)';
            ctx.lineWidth = 1;
            ctx.strokeRect(W / 2 - 172, 44, 344, 19);
            ctx.fillStyle = '#ffe580';
            ctx.font = '700 9.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const recorte = objTxt.length > 56 ? objTxt.slice(0, 55) + '…' : objTxt;
            ctx.fillText(recorte, W / 2, 53.5, 326);
            ctx.restore();
        }

        // Saludo especial de Radio al iniciar un Clásico
        if (
            !this.enLinea &&
            g.estado === EstadoPartido.EN_JUEGO &&
            this._datosPrePartido &&
            this._datosPrePartido.rivalidad &&
            this._datosPrePartido.rivalidad.esClasico &&
            !this._clasicoAnunciadoEnPartido &&
            this._ctrlComentarios
        ) {
            this._clasicoAnunciadoEnPartido = true;
            this._ctrlComentarios.disparar('clasico_inicio', {
                vars: {
                    equipo: this._datosPrePartido.local.nombre,
                    detalle: this._datosPrePartido.rival.nombre,
                },
                prioridad: 2,
                duracion: 3.0,
                forzar: true,
            });
        }

        // 3) Subtítulo cosmético de Celebración de Gol (Etapa 21)
        if (g.estado === EstadoPartido.CELEBRANDO_GOL && this._celebracionGolActiva) {
            const cel = this._celebracionGolActiva;
            ctx.save();
            ctx.fillStyle = 'rgba(8, 34, 18, 0.94)';
            ctx.fillRect(W / 2 - 154, CONFIG.HEIGHT * 0.68, 308, 25);
            ctx.strokeStyle = cel.id === 'especial' ? '#ffcc00' : '#49dc72';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(W / 2 - 154, CONFIG.HEIGHT * 0.68, 308, 25);
            ctx.fillStyle = '#ffe580';
            ctx.font = '800 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${cel.icono} ${cel.nombre} · ${cel.grito}`, W / 2, CONFIG.HEIGHT * 0.68 + 12.5, 290);
            ctx.restore();
        }

        // 4) Radio / Comentarios contextuales (Etapa 25)
        if (
            this._ctrlComentarios &&
            this._ctrlComentarios.actual &&
            (!this.prefs || this.prefs.showComments !== false) &&
            g.estado !== EstadoPartido.PREPARANDO &&
            g.estado !== EstadoPartido.FINALIZADO
        ) {
            const com = this._ctrlComentarios.actual;
            const alpha = Math.min(1, com.timer * 2.5);
            const yBar = CONFIG.HEIGHT - 45;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = 'rgba(7, 30, 16, 0.93)';
            ctx.fillRect(20, yBar, W - 40, 22);
            ctx.strokeStyle = com.prioridad >= 3 ? '#ffcc00' : '#49dc72';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(20, yBar, W - 40, 22);
            ctx.fillStyle = com.prioridad >= 3 ? '#ffe580' : '#f2fff5';
            ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const linea = `📻 ${com.texto}`;
            ctx.fillText(linea.length > 58 ? linea.slice(0, 57) + '…' : linea, W / 2, yBar + 11, W - 56);
            ctx.restore();
        }
    },

    /**
     * Etapa 26 + v53: Dibuja la placa enriquecida de Presentación Pre-Partido sobre césped de cancha
     * con líneas de cal, reflectores y jugadores figura personalizados frente a frente.
     */
    _drawFichaPrePartidoRica(ctx) {
        const d = this._datosPrePartido;
        const g = this.gestor;
        if (!d || !g) return false;
        const W = CONFIG.WIDTH;
        const H = CONFIG.HEIGHT;
        const totalDur = this._prematchDurationTotal || d.duracionRecomendada || CONFIG.PREMATCH_LOAD_SEC;
        const t = Math.max(0, g.prematchTimer);
        const progress = Math.max(0, Math.min(1, 1 - t / Math.max(0.5, totalDur)));

        const eqL = this._equipo(this.seleccion && this.seleccion.local);
        const eqR = this._equipo(this.seleccion && this.seleccion.rival);
        const evEsp = !this.enLinea && this._eventoEspecial && this._eventoEspecial.esEspecial ? this._eventoEspecial : null;
        const colorAcento = (evEsp && evEsp.color) || (d.esFinal ? '#ffcc00' : d.rivalidad.esClasico ? '#ff626c' : '#ffcc00');

        ctx.save();
        // Franjas de césped cortado de estadio
        for (let sy = 0, band = 0; sy < H; sy += 38, band++) {
            ctx.fillStyle = d.esFinal
                ? (band % 2 === 0 ? 'rgba(18, 46, 22, 0.95)' : 'rgba(11, 31, 14, 0.96)')
                : (band % 2 === 0 ? 'rgba(12, 48, 26, 0.94)' : 'rgba(8, 34, 18, 0.95)');
            ctx.fillRect(0, sy, W, 38);
        }

        const cy = d.esCompleta ? 178 : 212;

        // Líneas de cal de cancha detrás del duelo VS
        ctx.strokeStyle = 'rgba(235, 255, 240, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(20, cy - 4);
        ctx.lineTo(W - 20, cy - 4);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(W / 2, cy - 4, 62, 0, Math.PI * 2);
        ctx.stroke();

        // Reflectores superiores de estadio
        const gL = ctx.createRadialGradient(0, 0, 10, 0, 0, 250);
        gL.addColorStop(0, colorAcento + '33');
        gL.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gL;
        ctx.fillRect(0, 0, W, 250);
        const gR = ctx.createRadialGradient(W, 0, 10, W, 0, 250);
        gR.addColorStop(0, '#4af27e2e');
        gR.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gR;
        ctx.fillRect(0, 0, W, 250);

        ctx.strokeStyle = d.esCompleta ? colorAcento : 'rgba(124, 240, 158, 0.52)';
        ctx.lineWidth = d.esCompleta ? 2.5 : 2;
        ctx.strokeRect(10, 10, W - 20, H - 20);

        // Encabezado de competición e importancia
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = colorAcento;
        ctx.font = '800 18px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 3;
        ctx.strokeText(d.competicion, W / 2, 46, W - 44);
        ctx.fillText(d.competicion, W / 2, 46, W - 44);

        const lineaSub = d.subtitulo ? `${d.subtitulo} · ${d.importancia}` : d.importancia;
        ctx.fillStyle = '#dff7e6';
        ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText(lineaSub, W / 2, 68, W - 48);

        // Escudos, jugadores personalizados y nombres
        const leftX = W * 0.27;
        const rightX = W * 0.73;
        const badgeW = 72;
        const badgeH = 86;

        const pintarClub = (eq, cx, lado, meta) => {
            const col = this._teamColor(eq, lado === 'L' ? '#4af27e' : '#ff6b6b');
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy - 8, 50, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(235, 255, 242, 0.14)';
            ctx.fill();
            ctx.strokeStyle = col;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();

            const img = eq ? this._badgeImage(eq) : null;
            if (img && img.width) {
                const k = Math.min(badgeW / img.width, badgeH / img.height);
                const dw = img.width * k;
                const dh = img.height * k;
                ctx.save();
                ctx.shadowColor = 'rgba(255, 255, 255, 0.35)';
                ctx.shadowBlur = 8;
                ctx.drawImage(img, cx - dw / 2, cy - dh / 2 - 8, dw, dh);
                ctx.restore();
            } else {
                ctx.fillStyle = col;
                ctx.fillRect(cx - 32, cy - 44, 64, 76);
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 2;
                ctx.strokeRect(cx - 32, cy - 44, 64, 76);
            }

            // Retrato pixel-art del jugador figura de cada club (ej. Minga rubio en Agustintos)
            const cap = eq && typeof globalThis.obtenerPerfilJugador === 'function'
                ? globalThis.obtenerPerfilJugador(eq.id, 0)
                : null;
            if (cap && typeof this._drawPlayerPortraitInCtx === 'function') {
                const px = lado === 'L' ? cx - 52 : cx + 52;
                this._drawPlayerPortraitInCtx(ctx, cap, eq, px, cy + 34, 66);
            }

            let label = String(meta.nombre || '').toUpperCase();
            if (label.length > 14) label = label.slice(0, 13) + '…';
            label = this._nombreOnline(lado, label);

            ctx.fillStyle = '#fff';
            ctx.font = '800 13px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 3;
            ctx.strokeText(label, cx, cy + 50, 160);
            ctx.fillText(label, cx, cy + 50, 160);

            if (meta.posicionTabla) {
                ctx.fillStyle = '#ffe580';
                ctx.font = '700 10px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
                ctx.fillText(`#${meta.posicionTabla}° EN TABLA (${meta.puntosTabla} PTS)`, cx, cy + 66, 160);
            } else {
                const roleTxt = this.enLinea ? (lado === 'L' ? 'LOCAL' : 'VISITANTE') : (lado === 'L' ? 'TU EQUIPO' : 'RIVAL');
                ctx.fillStyle = lado === 'L' ? '#ffcc00' : '#9be7ff';
                ctx.font = '800 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
                ctx.strokeStyle = '#000';
                ctx.lineWidth = 2.5;
                ctx.strokeText(roleTxt, cx, cy + 66, 160);
                ctx.fillText(roleTxt, cx, cy + 66, 160);
            }
        };

        pintarClub(eqL, leftX, 'L', d.local);
        pintarClub(eqR, rightX, 'R', d.rival);

        if (d.esFinal || (evEsp && evEsp.mostrarTrofeo)) {
            const tx = W / 2;
            const ty = cy - 42;
            ctx.fillStyle = '#ffcc00';
            ctx.fillRect(tx - 10, ty - 14, 20, 13);
            ctx.fillRect(tx - 3, ty - 1, 6, 7);
            ctx.fillRect(tx - 9, ty + 6, 18, 4);
        }

        ctx.fillStyle = '#ffcc00';
        ctx.font = '900 30px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 4;
        ctx.strokeText('VS', W / 2, cy - 4);
        ctx.fillText('VS', W / 2, cy - 4);

        if (d.esCompleta && !this.enLinea) {
            // Placa televisiva de estadio: rivalidad, historial cara a cara, racha/forma y duelo de figuras
            const boxX = 24;
            const boxY = 274;
            const boxW = W - 48;
            const boxH = 158;
            ctx.fillStyle = 'rgba(7, 29, 16, 0.93)';
            ctx.fillRect(boxX, boxY, boxW, boxH);
            ctx.strokeStyle = d.rivalidad.esClasico ? '#ff626c' : '#49dc72';
            ctx.lineWidth = 2;
            ctx.strokeRect(boxX, boxY, boxW, boxH);

            const maxInnerW = boxW - 24;
            ctx.fillStyle = d.rivalidad.esClasico ? '#ffd45a' : '#82ffaa';
            ctx.font = '800 11.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(
                `${d.rivalidad.esClasico ? '🔥 ' : ''}${d.rivalidad.etiqueta} · ${d.rivalidad.textoNivel}`,
                W / 2,
                boxY + 24,
                maxInnerW
            );

            ctx.fillStyle = '#e5faec';
            ctx.font = '600 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(d.historialCaraACara, W / 2, boxY + 52, maxInnerW);

            ctx.fillStyle = '#4af27e';
            ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(`TU MOMENTO: ${d.local.rachaTexto}`, W / 2, boxY + 80, maxInnerW);

            if (d.local.forma) {
                ctx.fillStyle = d.local.forma.color || '#a8f7c0';
                ctx.font = '600 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
                ctx.fillText(`ESTADO PLANTEL: ${d.local.forma.textoCorto}`, W / 2, boxY + 106, maxInnerW);
            }

            ctx.fillStyle = '#ffe580';
            ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(
                d.dueloFiguras ? d.dueloFiguras.textoCorto : `ESTADIO: ${d.climaTexto}`,
                W / 2,
                boxY + 133,
                maxInnerW
            );
        } else {
            // Presentación breve para partidos comunes
            if (!this.enLinea && eqL && eqR && eqL.id !== eqR.id) {
                const pillX = 36;
                const pillW = W - 72;
                const pillY = 318;
                ctx.fillStyle = 'rgba(9, 38, 20, 0.93)';
                ctx.fillRect(pillX, pillY - 14, pillW, 28);
                ctx.strokeStyle = '#49dc72';
                ctx.lineWidth = 1.6;
                ctx.strokeRect(pillX, pillY - 14, pillW, 28);
                ctx.fillStyle = '#a8f7c0';
                ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
                ctx.fillText(
                    d.dueloFiguras ? d.dueloFiguras.textoCorto : `${d.rivalidad.etiqueta} · ${d.local.rachaTexto}`,
                    W / 2,
                    pillY,
                    pillW - 20
                );
            }
            ctx.fillStyle = '#ffe580';
            ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(`ESTADIO: ${d.climaTexto}`, W / 2, 358, W - 48);
        }

        // Barra de progreso inferior verde cancha + dorado
        const bw = 270;
        const bh = 12;
        const bx = W / 2 - bw / 2;
        const by = d.esCompleta ? 462 : 405;
        ctx.fillStyle = '#072011';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#ffcc00';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#4af27e';
        ctx.fillRect(bx + 2, by + 2, Math.max(0, (bw - 4) * progress), bh - 4);

        ctx.fillStyle = '#cbeed4';
        ctx.font = '700 11px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText(
            !this.enLinea ? `Saliendo a la cancha… ${Math.ceil(t)}s (ESPACIO para saltar)` : `Sincronizando partido… ${Math.ceil(t)}s`,
            W / 2,
            by + 26,
            W - 36
        );

        ctx.fillStyle = '#9ff5b8';
        ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText('WASD / Joystick · SPRINT · ESPACIO tiro · E pase · R elevado · Q cambiar', W / 2, H - 36, W - 36);
        ctx.restore();
        return true;
    },
});
