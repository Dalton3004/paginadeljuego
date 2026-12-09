import { Game } from '../game.js';
import { CarreraStore } from '../career/store.js';
import { obtenerPaletaAccesible } from '../career/accesibilidad.js';
import { PLAYER_RENDER_CACHE } from './render_world.js';
// Game — HUD del partido (marcador, cartel, prematch).
Object.assign(Game.prototype, {
    render() {
        const ctx = this.ctx;
        const W = CONFIG.WIDTH;
        const H = CONFIG.HEIGHT;

        if (typeof this._enReplayActivo === 'function' && this._enReplayActivo()) {
            this._drawReplayScene(ctx);
            return;
        }
        if (typeof this._enPenalesActivo === 'function' && this._enPenalesActivo()) {
            this._drawPenalesScene(ctx);
            return;
        }

        ctx.clearRect(0, 0, W, H);
        const shaking = this.fx ? this.fx.beginShake(ctx) : false;

        const cancha = this.assets.cancha;
        if (cancha) ctx.drawImage(cancha, 0, 0, W, H);
        else {
            ctx.fillStyle = '#1a5c2a';
            ctx.fillRect(0, 0, W, H);
        }

        if (typeof this._drawClimaUnder === 'function') this._drawClimaUnder(ctx);
        if (this.hinchada) this.hinchada.draw(ctx);   // hinchada animada sobre las gradas
        if (typeof this._drawDecoracionEspecialCancha === 'function') this._drawDecoracionEspecialCancha(ctx);

        if (this.fx) this.fx.drawUnder(ctx);   // polvo, pasto, ondas

        // Jugadores (rivales primero, luego locales, humano encima — buffer reutilizado sin GC por frame)
        const mi = (this.socket && this.socket.id) || this.miId;
        const sorted = this._sortedPlayers || (this._sortedPlayers = []);
        sorted.length = this.players.length;
        for (let i = 0; i < this.players.length; i++) sorted[i] = this.players[i];
        sorted.sort((a, b) => {
            if (this.enLinea) {
                if (a.id && a.id === mi) return 1;
                if (b.id && b.id === mi) return -1;
            } else {
                if (a.isHuman) return 1;
                if (b.isHuman) return -1;
            }
            return a.pos.y - b.pos.y;
        });
        for (const p of sorted) this._drawPlayer(ctx, p);
        // La interfaz local muestra únicamente la resistencia del jugador
        // manejado por la persona; no revela las barras de compañeros ni rivales.
        for (const p of sorted) {
            if (p.isHuman && !p.isGK && (p.sprinting || p.stamina < CONFIG.STAMINA_MAX - 1)) {
                this._drawStaminaBar(ctx, p);
            }
        }
        for (const p of sorted) if (p.shotCharging) this._drawShotChargeBar(ctx, p);

        if (this.fx) this.fx.drawBallTrail(ctx);
        this._drawBall(ctx);
        this._drawShotAimArrow(ctx);
        if (this.fx) this.fx.drawOver(ctx);    // estrellas, confeti, sudor, chispas
        if (typeof this._drawClimaOver === 'function') this._drawClimaOver(ctx);
        if (shaking) this.fx.endShake(ctx);
        this._drawMatchUI(ctx);
        if (typeof this._drawBannerHinchada === 'function') this._drawBannerHinchada(ctx);
        if (typeof this._drawOverlaysFaseD === 'function') this._drawOverlaysFaseD(ctx);
        this._drawCartel(ctx);
        this._drawPrematchAndCountdown(ctx);

        if (this.gestor && this.gestor.estado === EstadoPartido.FINALIZADO) {
            if (document.getElementById('postmatch-screen') && typeof this._drawFinalCelebrationOverlay === 'function') {
                if (this._postMatchPhase === 'celebracion') this._drawFinalCelebrationOverlay(ctx);
            } else {
                this._drawEndMenu(ctx);
            }
        }
        if (this.gestor && (this.gestor.pausado ||
            (this.enLinea && this._menuOnline && this.gestor.estado !== EstadoPartido.FINALIZADO))) this._drawPauseMenu(ctx);
        if (this._calidadGrafica) {
            this._calidadGrafica.dibujarOverlayDev(ctx, {
                fxParts: this.fx && this.fx.parts ? this.fx.parts.length : 0,
                spriteCacheSize: PLAYER_RENDER_CACHE ? PLAYER_RENDER_CACHE.size : 0,
                enLinea: !!this.enLinea,
            });
        }
    },

    // Flecha de dirección de tiro mientras se carga el remate,
    _drawPrematchAndCountdown(ctx) {
        const g = this.gestor;
        if (!g) return;
        const W = CONFIG.WIDTH, H = CONFIG.HEIGHT;

        if (g.estado === EstadoPartido.PREPARANDO) {
            if (typeof this._drawFichaPrePartidoRica === 'function' && this._drawFichaPrePartidoRica(ctx)) {
                return;
            }
            const t = Math.max(0, g.prematchTimer);
            const progress = 1 - (t / CONFIG.PREMATCH_LOAD_SEC);
            const eqL = this._equipo(this.seleccion && this.seleccion.local);
            const eqR = this._equipo(this.seleccion && this.seleccion.rival);
            const evEsp = !this.enLinea && this._eventoEspecial && this._eventoEspecial.esEspecial
                ? this._eventoEspecial
                : null;
            let titulo = this.enLinea ? 'PARTIDO EN LÍNEA' : 'PREPARANDO PARTIDO';
            let subComp = '';
            if (!this.enLinea) {
                if (evEsp) {
                    titulo = evEsp.etiqueta;
                    subComp = evEsp.subtitulo || '';
                } else if (this.modoSupercopa) {
                    titulo = '⭐ SUPERCOPA CHAQUITO ⭐';
                    subComp = 'FINAL DE CAMPEONES';
                } else if (this.modoCopa) {
                    titulo = '🏆 COPA CHAQUITO';
                    subComp = this.modoCopa.rondaNombre || 'ELIMINACIÓN DIRECTA';
                } else if (this.modoLiga) {
                    titulo = 'LIGA CHAQUITO F8';
                    subComp = `FECHA ${(this.modoLiga.fecha || 0) + 1}`;
                }
            }

            ctx.save();
            // Fondo de césped cortado de estadio nocturno en lugar de azul oscuro plano
            for (let sy = 0, band = 0; sy < H; sy += 40, band++) {
                ctx.fillStyle = evEsp && evEsp.esFinal
                    ? (band % 2 === 0 ? 'rgba(18, 42, 20, 0.94)' : 'rgba(11, 29, 13, 0.95)')
                    : (band % 2 === 0 ? 'rgba(11, 44, 24, 0.93)' : 'rgba(8, 33, 18, 0.94)');
                ctx.fillRect(0, sy, W, 40);
            }

            // Líneas de cal de cancha en el fondo
            ctx.strokeStyle = 'rgba(235, 255, 240, 0.12)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(24, H * 0.37);
            ctx.lineTo(W - 24, H * 0.37);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(W / 2, H * 0.37, 68, 0, Math.PI * 2);
            ctx.stroke();

            // Haces de reflectores de estadio desde las esquinas superiores
            const beamColor = (evEsp && evEsp.color) || '#7ef5a6';
            const gL = ctx.createRadialGradient(0, 0, 10, 0, 0, 260);
            gL.addColorStop(0, '#ffcc0030');
            gL.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = gL;
            ctx.fillRect(0, 0, W, 260);
            const gR = ctx.createRadialGradient(W, 0, 10, W, 0, 260);
            gR.addColorStop(0, beamColor + '30');
            gR.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = gR;
            ctx.fillRect(0, 0, W, 260);

            ctx.strokeStyle = evEsp ? (evEsp.color || '#ffcc00') : 'rgba(124, 240, 158, 0.55)';
            ctx.lineWidth = evEsp ? 3.5 : 2;
            ctx.strokeRect(10, 10, W - 20, H - 20);
            if (evEsp) {
                ctx.lineWidth = 1;
                ctx.strokeRect(15, 15, W - 30, H - 30);
            }

            ctx.fillStyle = (evEsp && evEsp.color) || '#ffcc00';
            ctx.font = evEsp ? 'bold 19px Courier New' : 'bold 21px Courier New';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 3;
            ctx.strokeText(titulo, W / 2, H * 0.105, W - 40);
            ctx.fillText(titulo, W / 2, H * 0.105, W - 40);

            if (subComp) {
                ctx.fillStyle = '#dff7e6';
                ctx.font = 'bold 11.5px Courier New';
                ctx.fillText(subComp, W / 2, H * 0.155, W - 48);
            }

            const badgeH = 96, badgeW = 80;
            const cy = H * 0.37;
            const leftX = W * 0.28;
            const rightX = W * 0.72;

            const dibujarEquipo = (eq, cx, lado) => {
                const color = this._teamColor(eq, lado === 'L' ? '#4af27e' : '#ff6b6b');
                ctx.save();
                ctx.beginPath();
                ctx.arc(cx, cy - 8, 58, 0, Math.PI * 2);
                ctx.fillStyle = color + '26';
                ctx.fill();
                ctx.restore();

                const img = eq ? this._badgeImage(eq) : null;
                if (img && img.width) {
                    const k = Math.min(badgeW / img.width, badgeH / img.height);
                    const dw = img.width * k, dh = img.height * k;
                    ctx.drawImage(img, cx - dw / 2, cy - dh / 2 - 10, dw, dh);
                } else {
                    ctx.fillStyle = color;
                    ctx.fillRect(cx - 36, cy - 48, 72, 86);
                    ctx.strokeStyle = '#fff';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(cx - 36, cy - 48, 72, 86);
                    ctx.fillStyle = '#fff';
                    ctx.font = 'bold 22px Courier New';
                    ctx.fillText(eq && eq.siglas ? eq.siglas : '?', cx, cy - 5);
                }

                // Jugador figura personalizado junto al escudo si el catálogo está cargado
                const cap = eq && typeof globalThis.obtenerPerfilJugador === 'function'
                    ? globalThis.obtenerPerfilJugador(eq.id, 0)
                    : null;
                if (cap && typeof this._drawPlayerPortraitInCtx === 'function') {
                    const px = lado === 'L' ? cx - 54 : cx + 54;
                    this._drawPlayerPortraitInCtx(ctx, cap, eq, px, cy + 38, 68);
                }

                const nombre = eq ? (eq.corto || eq.nombre || eq.id) : (lado === 'L' ? 'LOCAL' : 'VISITANTE');
                ctx.fillStyle = '#fff';
                ctx.font = 'bold 13px Courier New';
                ctx.strokeStyle = '#000';
                ctx.lineWidth = 3;
                let label = String(nombre).toUpperCase();
                if (label.length > 12) label = label.slice(0, 11) + '…';
                label = this._nombreOnline(lado, label);
                ctx.strokeText(label, cx, cy + 58);
                ctx.fillText(label, cx, cy + 58);

                ctx.fillStyle = color;
                ctx.font = 'bold 10px Courier New';
                const usaAlt = !this.enLinea && this._kitsPartido && (lado === 'L' ? this._kitsPartido.localAlt : this._kitsPartido.rivalAlt);
                const baseTag = this.enLinea
                    ? (lado === 'L' ? 'LOCAL' : 'VISITANTE')
                    : this.modoSupercopa
                    ? (lado === 'L' ? (this.modoSupercopa.rolMio || 'TU EQUIPO') : (this.modoSupercopa.rolRival || 'RIVAL'))
                    : (lado === 'L' ? 'TU EQUIPO' : 'RIVAL');
                ctx.fillText(usaAlt ? `${baseTag} · ALT` : baseTag, cx, cy + 74);
            };

            dibujarEquipo(eqL, leftX, 'L');
            dibujarEquipo(eqR, rightX, 'R');

            // Trofeo dorado pixel-art sobre el VS en Finales / Supercopa
            if (evEsp && evEsp.mostrarTrofeo) {
                const tx = W / 2;
                const ty = cy - 44;
                ctx.fillStyle = '#ffcc00';
                ctx.fillRect(tx - 10, ty - 14, 20, 13);
                ctx.fillRect(tx - 3, ty - 1, 6, 7);
                ctx.fillRect(tx - 9, ty + 6, 18, 4);
                ctx.fillStyle = '#fff8c4';
                ctx.fillRect(tx - 6, ty - 11, 4, 8);
            }

            ctx.fillStyle = '#ffcc00';
            ctx.font = 'bold 36px Courier New';
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 4;
            ctx.strokeText('VS', W / 2, cy - 4);
            ctx.fillText('VS', W / 2, cy - 4);

            // Etapa 13: cartel de Rivalidad / Clásico en la presentación previa
            if (!this.enLinea && eqL && eqR && eqL.id !== eqR.id) {
                const riv = CarreraStore.rivalidadEntre(eqL.id, eqR.id);
                const pillY = H * 0.535;
                const txtRiv = riv.esClasico
                    ? `🔥 ${riv.etiqueta} · ${riv.textoNivel}`
                    : `${riv.etiqueta} · ${riv.textoNivel}`;
                ctx.fillStyle = riv.esClasico ? 'rgba(92, 16, 16, 0.92)' : 'rgba(11, 44, 24, 0.92)';
                ctx.fillRect(W * 0.12, pillY - 13, W * 0.76, 26);
                ctx.strokeStyle = riv.esClasico ? '#ff626c' : '#49dc72';
                ctx.lineWidth = 2;
                ctx.strokeRect(W * 0.12, pillY - 13, W * 0.76, 26);
                ctx.fillStyle = riv.esClasico ? '#ffd45a' : '#a8f7c0';
                ctx.font = 'bold 11px Courier New';
                ctx.fillText(txtRiv, W / 2, pillY, W * 0.72);
            } else {
                ctx.strokeStyle = 'rgba(255,204,0,0.4)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(W * 0.12, H * 0.58);
                ctx.lineTo(W * 0.88, H * 0.58);
                ctx.stroke();
            }

            const bw = 260, bh = 12, bx = W / 2 - bw / 2, by = H * 0.64;
            ctx.fillStyle = '#072011';
            ctx.fillRect(bx, by, bw, bh);
            ctx.strokeStyle = '#ffcc00';
            ctx.lineWidth = 2;
            ctx.strokeRect(bx, by, bw, bh);
            ctx.fillStyle = '#4af27e';
            ctx.fillRect(bx + 2, by + 2, Math.max(0, (bw - 4) * progress), bh - 4);
            ctx.fillStyle = '#cbeed4';
            ctx.font = '12px Courier New';
            ctx.fillText('Saliendo a la cancha… ' + Math.ceil(t) + 's', W / 2, by + 26);

            if (this._climaEstado && this._climaEstado.cfg) {
                const cl = this._climaEstado.cfg;
                ctx.fillStyle = '#ffe580';
                ctx.font = 'bold 10.5px Courier New';
                ctx.fillText(`${cl.icono} ESTADIO: ${cl.nombre}`, W / 2, H * 0.725);
            }

            ctx.fillStyle = '#9ff5b8';
            ctx.font = '11px Courier New';
            ctx.fillText('Joystick · SPRINT · TIRO · PASE · CAMBIAR', W / 2, H * 0.78);
            ctx.restore();
            return;
        }

        if (g.estado === EstadoPartido.CUENTA_REGRESIVA) {
            const n = g.countdownNumber > 0 ? g.countdownNumber : '¡YA!';
            ctx.save();
            ctx.fillStyle = 'rgba(4, 20, 10, 0.34)';
            ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = '#ffcc00';
            ctx.font = 'bold 96px Courier New';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 6;
            const label = String(n);
            ctx.strokeText(label, W / 2, H * 0.45);
            ctx.fillText(label, W / 2, H * 0.45);
            ctx.fillStyle = '#eaffef';
            ctx.font = 'bold 18px Courier New';
            ctx.strokeStyle = '#04140a';
            ctx.lineWidth = 3;
            ctx.strokeText('⚽ ¡A JUGAR!', W / 2, H * 0.58);
            ctx.fillText('⚽ ¡A JUGAR!', W / 2, H * 0.58);
            ctx.restore();
        }
    },

    _pauseOptions() {
        // Online: el partido no se detiene en el servidor.
        if (this.enLinea) {
            return [
                { label: 'CONTINUAR', action: 'continuar' },
                { label: 'COMO JUGAR', action: 'ayuda' },
                { label: 'SALIR DEL PARTIDO', action: 'salir' }
            ];
        }
        return [
            { label: 'CONTINUAR', action: 'continuar' },
            { label: 'COMO JUGAR', action: 'ayuda' },
            { label: 'REINICIAR', action: 'reiniciar' },
            { label: 'SALIR DEL PARTIDO', action: 'salir' }
        ];
    },

    _esTactil() {
        if (this._tactil === undefined) {
            this._tactil = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
        }
        return this._tactil;
    },
    _drawMatchUI(ctx) {
        if (!this.gestor) return;
        const W = CONFIG.WIDTH;
        const g = this.gestor;
        const enGol = g.estado === EstadoPartido.CELEBRANDO_GOL;

        // Sombra suave superior verdosa de estadio
        const gradTop = ctx.createLinearGradient(0, 0, 0, 48);
        gradTop.addColorStop(0, 'rgba(4, 20, 11, 0.88)');
        gradTop.addColorStop(1, 'rgba(4, 20, 11, 0)');
        ctx.fillStyle = gradTop;
        ctx.fillRect(0, 0, W, 48);

        const eqL = this._equipo(this.seleccion && this.seleccion.local);
        const eqR = this._equipo(this.seleccion && this.seleccion.rival);
        const pal = obtenerPaletaAccesible(this.prefs);
        const a11yOn = pal.marcadorAnilloRival;
        const soyVis = this.enLinea && this.rolEnLinea === 'Visitante';
        const prefL = a11yOn ? (soyVis ? '[RIV] ' : '[TÚ] ') : '';
        const prefR = a11yOn ? (soyVis ? '[TÚ] ' : '[RIV] ') : '';
        const colL = a11yOn ? (soyVis ? pal.rivalColor : pal.localColor) : this._teamColor(eqL, '#3ddc84');
        const colR = a11yOn
            ? (soyVis ? pal.localColor : pal.rivalColor)
            : (this._mismoEquipoOnline() ? '#7fd8a2' : this._teamColor(eqR, '#ff5555'));

        this._drawScoreBox(ctx, 10, 5, g.golesLocal, colL, prefL + this._nombreOnline('L', eqL ? eqL.corto : 'LOCAL'), eqL, enGol);

        // Reloj central estilo marcador arcade de cancha
        const timeStr = g.getTiempoFormateado();
        const ultimos30 = g.framesRestantes < 30 * CONFIG.TARGET_FPS;
        ctx.save();
        ctx.fillStyle = '#04130a';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(W / 2 - 43, 7, 86, 25, 6);
        else ctx.rect(W / 2 - 43, 7, 86, 25);
        ctx.fill();

        ctx.fillStyle = 'rgba(10, 39, 21, 0.96)';
        ctx.strokeStyle = enGol ? '#ffe047' : ultimos30 ? '#ff5c66' : 'rgba(255, 204, 0, 0.88)';
        ctx.lineWidth = enGol ? 2.2 : 1.6;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(W / 2 - 43, 5, 86, 25, 6);
        else ctx.rect(W / 2 - 43, 5, 86, 25);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ultimos30 ? '#ff7b82' : '#f5fff7';
        ctx.font = '900 15px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(timeStr, W / 2, 17.5, 76);

        let subHud = '';
        let subColor = '#cbeed4';
        if (this.enLinea) {
            subHud = 'ONLINE · ' + (this.rolEnLinea || '').toUpperCase();
            subColor = '#ffcc00';
        } else if (this.modoSupercopa) {
            subHud = 'SUPERCOPA';
            subColor = '#ffcc00';
        } else if (this.modoCopa) {
            subHud = (this.modoCopa.rondaNombre || 'COPA').toUpperCase();
            subColor = '#82ffaa';
        } else if (this.modoLiga) {
            subHud = `LIGA · F${(this.modoLiga.fecha || 0) + 1}`;
            subColor = '#ffcc00';
        } else {
            const nivel = DIFICULTADES[(this.seleccion && this.seleccion.dificultad) || 'normal'];
            if (nivel) {
                subHud = nivel.nombre;
                subColor = nivel.id === 'dificil' ? '#ff8a90' : (nivel.id === 'facil' ? '#7ef5a6' : '#dff7e6');
            }
        }
        if (subHud) {
            ctx.font = '800 8.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
            ctx.lineWidth = 2.5;
            ctx.strokeText(subHud, W / 2, 37.5, 96);
            ctx.fillStyle = subColor;
            ctx.fillText(subHud, W / 2, 37.5, 96);
        }
        ctx.restore();

        this._drawScoreBox(ctx, W - 132, 5, g.golesRival, colR, prefR + this._nombreOnline('R', eqR ? eqR.corto : 'RIVAL'), eqR, enGol);

        if (this._tactil === undefined) this._tactil = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
        // Ping en línea discreto cuando es estable; alerta clara si sube
        if (this.enLinea && this.socket && this.socket.connected) {
            const ms = Math.round(this._rttMs || 0);
            const label = ms <= 0 ? 'PING …' : (ms >= 250 ? ('PING ' + ms + ' · MALO') : (ms >= 150 ? ('PING ' + ms + ' · ALTO') : (ms + ' ms')));
            const col = ms <= 0 ? '#a8d5b6' : (ms < 90 ? '#4af27e' : (ms < 160 ? '#ffcc00' : '#ff5c66'));
            ctx.save();
            ctx.fillStyle = 'rgba(6, 24, 13, 0.78)';
            ctx.fillRect(6, CONFIG.HEIGHT - 20, 102, 15);
            ctx.fillStyle = col;
            ctx.font = '700 9.5px system-ui, Arial, sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, 10, CONFIG.HEIGHT - 12.5, 94);
            ctx.restore();
        }

        // Ayuda rápida en PC: solo aparece los primeros 5 segundos tras el saque para no tapar el arco propio
        const totalFrames = (CONFIG.MATCH_DURATION_SECONDS || 90) * (CONFIG.TARGET_FPS || 60);
        const jugadosFrames = Math.max(0, totalFrames - (g.framesRestantes || 0));
        const segJugados = jugadosFrames / (CONFIG.TARGET_FPS || 60);
        if (g.estado === EstadoPartido.EN_JUEGO && !this._tactil && (!this.prefs || this.prefs.showHints !== false) && segJugados < 5.5) {
            const alphaHint = segJugados > 4 ? Math.max(0, 1 - (segJugados - 4) / 1.5) : 1;
            ctx.save();
            ctx.globalAlpha = alphaHint;
            ctx.fillStyle = 'rgba(7, 29, 16, 0.86)';
            ctx.strokeStyle = 'rgba(124, 240, 158, 0.45)';
            ctx.lineWidth = 1;
            ctx.fillRect(16, CONFIG.HEIGHT - 24, W - 32, 19);
            ctx.strokeRect(16, CONFIG.HEIGHT - 24, W - 32, 19);
            ctx.fillStyle = '#e8fff0';
            ctx.font = '700 9.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('WASD/Flechas · Shift sprint · Espacio tiro · E pase · R alto · Q cambiar · Esc pausa', W / 2, CONFIG.HEIGHT - 14.5, W - 48);
            ctx.restore();
        }
    },
    _drawScoreBox(ctx, x, y, score, color, label, team, enGol = false) {
        const w = 122;
        const h = 29;
        ctx.save();
        // Relieve inferior arcade
        ctx.fillStyle = '#031209';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y + 2, w, h, 6);
        else ctx.rect(x, y + 2, w, h);
        ctx.fill();

        ctx.fillStyle = 'rgba(9, 36, 19, 0.95)';
        ctx.strokeStyle = enGol ? '#ffe047' : 'rgba(116, 236, 152, 0.58)';
        ctx.lineWidth = enGol ? 1.8 : 1.2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, w, h, 6);
        else ctx.rect(x, y, w, h);
        ctx.fill();
        ctx.stroke();

        // Franja lateral del color del equipo
        ctx.fillStyle = color;
        ctx.fillRect(x + 2, y + 3, 4, h - 6);

        let tx = x + 10;
        const img = team ? this._badgeImage(team) : null;
        if (img && img.width) {
            if (team.logo) {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(x + 8, y + 3.5, 22, 22);
                ctx.drawImage(img, x + 9, y + 4.5, 20, 20);
            } else {
                const bh = 22, bw = bh * (img.width / img.height || 0.83);
                ctx.drawImage(img, x + 8 + (22 - bw) / 2, y + 3.5, bw, bh);
            }
            tx = x + 34;
        }
        const textoCorto = String(label || '').length > 10 ? String(label).slice(0, 9) + '…' : String(label || '');
        const maxNameW = Math.max(28, x + w - 29 - tx);
        ctx.fillStyle = '#f2fff5';
        ctx.font = '800 9.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(textoCorto, tx, y + h / 2, maxNameW);

        // Caja del marcador numérico con contraste dorado arcade
        ctx.fillStyle = enGol ? 'rgba(255, 204, 0, 0.28)' : 'rgba(4, 18, 10, 0.72)';
        ctx.fillRect(x + w - 26, y + 3, 23, h - 6);
        ctx.fillStyle = '#ffcc00';
        ctx.font = '900 15px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(score), x + w - 14.5, y + h / 2 + 0.5, 21);
        ctx.restore();
    },
    _drawCartel(ctx) {
        const g = this.gestor;
        if (!g || !g.cartel) return;
        // En FINALIZADO el menú se dibuja aparte; el cartel de resultado va más arriba
        if (g.estado === EstadoPartido.FINALIZADO) return;

        const W = CONFIG.WIDTH;
        const H = CONFIG.HEIGHT;
        const alpha = g.cartelAlpha;
        const scale = g.cartelScale;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = `rgba(3, 16, 8, ${0.36 * alpha})`;
        ctx.fillRect(0, 0, W, H);

        const cx = W / 2;
        const cy = H / 2 - 10;

        // Halo energético de reflector cuando se celebra un gol
        if (g.estado === EstadoPartido.CELEBRANDO_GOL) {
            const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, 185);
            halo.addColorStop(0, 'rgba(255, 214, 51, 0.34)');
            halo.addColorStop(0.55, 'rgba(74, 242, 126, 0.16)');
            halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = halo;
            ctx.fillRect(0, Math.max(0, cy - 190), W, 380);
        }

        let drawn = false;

        // Cartel recortado sin fondo (assets/ui/*.png). Si el PNG no cargó (caché vieja, archivo
        // faltante, servidor distinto…) se recorta en el momento desde la hoja ui_goles, quitándole
        // el fondo: el cartel NUNCA se dibuja con el rectángulo gris de la hoja.
        let cut = this.assets['cartel_' + g.cartel];
        if (!cut || cut.__missing || cut.width <= 1) cut = this._cartelRecortado(g.cartel);
        if (cut && cut.width > 1) {
            const maxW = 360 * scale;
            const maxH = 190 * scale;
            const k = Math.min(maxW / cut.width, maxH / cut.height);
            const dw = cut.width * k, dh = cut.height * k;
            const wob = g.estado === EstadoPartido.CELEBRANDO_GOL ? Math.sin(performance.now() / 120) * 0.026 : 0;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(wob);
            ctx.drawImage(cut, -dw / 2, -dh / 2, dw, dh);
            ctx.restore();
            drawn = true;
        }

        if (!drawn) {
            const colors = { 'GOL': '#ffcc00', 'VICTORIA': '#4af27e', 'DERROTA': '#ff5c66', 'EMPATE': '#ffe066' };
            const label = g.cartel === 'GOL' ? '¡GOL!' : g.cartel;
            ctx.font = `bold ${Math.floor(48 * scale)}px Courier New`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(0,0,0,0.7)';
            ctx.fillText(label, cx + 3, cy + 3);
            ctx.fillStyle = colors[g.cartel] || '#ffcc00';
            ctx.fillText(label, cx, cy);
            ctx.strokeStyle = '#081c0e';
            ctx.lineWidth = 2;
            ctx.strokeText(label, cx, cy);
        }

        if (g.estado === EstadoPartido.CELEBRANDO_GOL) {
            const pillY = cy + 88 * scale;
            ctx.fillStyle = 'rgba(7, 30, 16, 0.92)';
            ctx.strokeStyle = '#ffcc00';
            ctx.lineWidth = 2;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(cx - 64, pillY - 16, 128, 32, 16);
            else ctx.rect(cx - 64, pillY - 16, 128, 32);
            ctx.fill();
            ctx.stroke();

            ctx.font = '900 18px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillStyle = '#ffcc00';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${g.golesLocal}  -  ${g.golesRival}`, cx, pillY, 112);
        }
        ctx.restore();
    },

    // Recorta un cartel (GOL / VICTORIA / DERROTA / EMPATE) de la hoja ui_goles y le quita el
    // fondo: se pinta transparente todo lo que, partiendo de los bordes, se parece al color de
    // fondo. Se hace una sola vez por cartel y queda en caché.
    _cartelRecortado(nombre) {
        this._cartelCache = this._cartelCache || {};
        if (this._cartelCache[nombre] !== undefined) return this._cartelCache[nombre];
        this._cartelCache[nombre] = null;
        const sheet = this.assets && this.assets.ui_goles;
        const regions = {
            'GOL':      { sx: 35,   sy: 70,  sw: 1190, sh: 445 },
            'VICTORIA': { sx: 1260, sy: 125, sw: 1100, sh: 350 },
            'DERROTA':  { sx: 95,   sy: 575, sw: 1050, sh: 330 },
            'EMPATE':   { sx: 1360, sy: 575, sw: 900,  sh: 320 }
        };
        const reg = regions[nombre];
        if (!sheet || sheet.__missing || !reg) return null;
        try {
            // Se trabaja a 1/2 de tamaño: más que suficiente para un cartel de ~360 px.
            const w = Math.round(reg.sw / 2), h = Math.round(reg.sh / 2);
            const cv = document.createElement('canvas');
            cv.width = w; cv.height = h;
            const c = cv.getContext('2d', { willReadFrequently: true });
            c.drawImage(sheet, reg.sx, reg.sy, reg.sw, reg.sh, 0, 0, w, h);
            const img = c.getImageData(0, 0, w, h);
            const d = img.data;
            // Color de fondo: promedio de las 4 esquinas
            const esq = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]];
            let br = 0, bg = 0, bb = 0;
            for (const [x, y] of esq) { const i = (y * w + x) * 4; br += d[i]; bg += d[i + 1]; bb += d[i + 2]; }
            br /= 4; bg /= 4; bb /= 4;
            const TOL = 46;
            const esFondo = i => Math.hypot(d[i] - br, d[i + 1] - bg, d[i + 2] - bb) < TOL;
            const visto = new Uint8Array(w * h);
            const pila = [];
            const empujar = (x, y) => {
                if (x < 0 || y < 0 || x >= w || y >= h) return;
                const p = y * w + x;
                if (visto[p] || !esFondo(p * 4)) return;
                visto[p] = 1; pila.push(p);
            };
            for (let x = 0; x < w; x++) { empujar(x, 0); empujar(x, h - 1); }
            for (let y = 0; y < h; y++) { empujar(0, y); empujar(w - 1, y); }
            while (pila.length) {
                const p = pila.pop();
                const x = p % w, y = (p / w) | 0;
                d[p * 4 + 3] = 0;
                empujar(x + 1, y); empujar(x - 1, y); empujar(x, y + 1); empujar(x, y - 1);
            }
            // Borde suave: los píxeles pegados al fondo quitado quedan semitransparentes
            for (let y = 1; y < h - 1; y++) {
                for (let x = 1; x < w - 1; x++) {
                    const p = y * w + x;
                    if (visto[p]) continue;
                    if (visto[p - 1] || visto[p + 1] || visto[p - w] || visto[p + w]) d[p * 4 + 3] = 200;
                }
            }
            c.putImageData(img, 0, 0);
            this._cartelCache[nombre] = cv;
            return cv;
        } catch (e) {
            console.warn('[Cartel] no se pudo recortar', nombre, e);
            return null;
        }
    },

    /**
     * Menú final grande: REVANCHA / MENÚ PRINCIPAL
     */
    _teamColor(team, fallback) {
        if (!team) return fallback;
        const lum = h => { const n = parseInt(h.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255); };
        return [...team.colores].sort((a, b) => lum(b) - lum(a))[0];
    },

    /** true si es partido online y ambos usuarios eligieron el mismo equipo. */
    _mismoEquipoOnline() {
        const s = this.seleccion;
        return !!(this.enLinea && s && s.local && s.local === s.rival);
    },

    /** En online se muestra el nombre de usuario en lugar del nombre del equipo. */
    _nombreOnline(lado, respaldo) {
        if (!this.enLinea || !this.nombresOnline) return respaldo;
        const n = lado === 'L' ? this.nombresOnline.local : this.nombresOnline.visitante;
        if (!n) return respaldo;
        const t = String(n).toUpperCase();
        return t.length > 12 ? t.slice(0, 11) + '…' : t;
    },
});
