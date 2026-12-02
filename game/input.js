import { Game } from '../game.js';
import {
    normalizarCodigoTecla, escribiendoEnCampo, dialogoAbiertoVisible, elementoVisible,
    TECLAS_PARTIDO, TECLAS_MOVIMIENTO,
} from './teclado.js';
// Game — teclado, mouse y menús de pausa / fin de partido.
// Mixin de Game: se carga después de la clase base y agrega estos métodos a su prototipo.
Object.assign(Game.prototype, {

    _bindInput() {
        /** true si el foco está en un campo de texto VISIBLE (login, registro, código de sala…). */
        const escribiendoEnFormulario = (e) => escribiendoEnCampo(e && e.target);
        /** menú principal, config, ranking u otros overlays HTML abiertos Y visibles */
        const uiHTMLActiva = () => {
            if (this.menuVisible) return true;
            // Un #menu-dialog.open invisible (p. ej. abierto con #main-menu oculto) NO bloquea el partido.
            if (dialogoAbiertoVisible(document.getElementById('menu-dialog'))) return true;
            const team = document.getElementById('team-select');
            if (team && !team.hidden && elementoVisible(team)) return true;
            const modes = document.getElementById('mode-menu');
            if (modes && !modes.hidden && elementoVisible(modes)) return true;
            if (this.liga && this.liga.visible()) return true;
            if (this.copa && this.copa.visible()) return true;
            if (typeof this._noticiasVisible === 'function' && this._noticiasVisible()) return true;
            if (typeof this._miClubVisible === 'function' && this._miClubVisible()) return true;
            if (typeof this._fichaModalVisible === 'function' && this._fichaModalVisible()) return true;
            if (typeof this._modosExtraVisible === 'function' && this._modosExtraVisible()) return true;
            if (typeof this._postPartidoVisible === 'function' && this._postPartidoVisible()) return true;
            return false;
        };
        this._uiHTMLActiva = uiHTMLActiva;

        const resumeMusic = () => this._playSoundtrack();
        window.addEventListener('pointerdown', resumeMusic, { once: false });
        window.addEventListener('keydown', resumeMusic, { once: false });
        window.addEventListener('keydown', (ev) => {
            if (ev && ev.code === 'F3' && this._calidadGrafica && this._calidadGrafica.devPermitido) {
                ev.preventDefault();
                this._calidadGrafica.alternarOverlayDev();
                return;
            }
            // No interceptar teclas mientras se escribe en login / registro / inputs visibles.
            if (escribiendoEnFormulario(ev)) return;
            // Código normalizado (e.code con respaldo e.key) para todo el resto del handler.
            const e = { code: normalizarCodigoTecla(ev), repeat: ev.repeat, preventDefault: () => ev.preventDefault() };
            if (!e.code) return;

            if (e.code === 'Escape' && typeof this._fichaModalVisible === 'function' && this._fichaModalVisible()) {
                e.preventDefault();
                this._cerrarModalPlantel();
                return;
            }

            // Controles durante el reproductor de repeticiones (en vivo o post-partido)
            if (typeof this._enReplayActivo === 'function' && this._enReplayActivo()) {
                e.preventDefault();
                this._manejarTeclaReplay(e.code);
                return;
            }

            // Controles durante tanda de penales (Copa / Supercopa)
            if (typeof this._enPenalesActivo === 'function' && this._enPenalesActivo()) {
                e.preventDefault();
                this._manejarTeclaPenales(e.code);
                return;
            }

            // Pantalla post-partido (tanto offline como online)
            if (
                this.gestor &&
                this.gestor.estado === EstadoPartido.FINALIZADO &&
                document.getElementById('postmatch-screen') &&
                typeof this._manejarTeclaPostPartido === 'function'
            ) {
                if (this._manejarTeclaPostPartido(e.code)) {
                    e.preventDefault();
                    return;
                }
            }

            if (this.enLinea && e.code === 'Escape') {
                e.preventDefault();
                if (this._menuOnline && this._pauseHelpOpen) {
                    this._pauseHelpOpen = false;
                    return;
                }
                this._alternarPausa();
                return;
            }
            // Navegación del menú en línea (el partido no se pausa en el servidor).
            if (this.enLinea && this._menuOnline) {
                const g = this.gestor;
                if (this._pauseHelpOpen) {
                    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Backspace') this._pauseHelpOpen = false;
                    e.preventDefault();
                    return;
                }
                const nOpt = this._pauseOptions().length;
                if (e.code === 'ArrowUp' || e.code === 'KeyW') g.pauseMenuSelection = (g.pauseMenuSelection + nOpt - 1) % nOpt;
                else if (e.code === 'ArrowDown' || e.code === 'KeyS') g.pauseMenuSelection = (g.pauseMenuSelection + 1) % nOpt;
                else if (e.code === 'Enter' || e.code === 'Space') this._handlePauseMenuConfirm();
                e.preventDefault();
                return;
            }
            const enMenuFinal = this.enLinea && this.gestor && this.gestor.estado === EstadoPartido.FINALIZADO;
            if (this.enLinea && !enMenuFinal && this._teclaEnLinea(e.code, true)) {
                e.preventDefault();
                return;
            }
            if (!this.player || !this.gestor) return;
            // Menú / diálogos HTML: no manejar controles del partido (permite escribir en la cuenta).
            if (uiHTMLActiva()) {
                this._clearPlayerKeys();
                return;
            }
            const k = this.player.keys;
            const g = this.gestor;

            // Pausa del partido: Escape abre/cierra y el menú admite teclado.
            if (e.code === 'Escape' && g.estado !== EstadoPartido.FINALIZADO) {
                e.preventDefault();
                if (g.pausado && this._pauseHelpOpen) {
                    this._pauseHelpOpen = false;
                    return;
                }
                g.pausado = !g.pausado;
                g.pauseMenuSelection = 0;
                this._pauseHelpOpen = false;
                this._clearPlayerKeys();
                return;
            }
            if (g.pausado) {
                if (this._pauseHelpOpen) {
                    if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space' || e.code === 'Backspace') {
                        this._pauseHelpOpen = false;
                    }
                    e.preventDefault();
                    return;
                }
                const nOpt = this._pauseOptions().length;
                if (e.code === 'ArrowUp' || e.code === 'KeyW') g.pauseMenuSelection = (g.pauseMenuSelection + nOpt - 1) % nOpt;
                else if (e.code === 'ArrowDown' || e.code === 'KeyS') g.pauseMenuSelection = (g.pauseMenuSelection + 1) % nOpt;
                else if (e.code === 'Enter' || e.code === 'Space') this._handlePauseMenuConfirm();
                e.preventDefault();
                return;
            }

            // Menú de fin de partido (respaldo canvas si no hay #postmatch-screen)
            if (g.estado === EstadoPartido.FINALIZADO) {
                if (e.code === 'ArrowUp' || e.code === 'KeyW') {
                    g.endMenuSelection = 0;
                    e.preventDefault();
                    return;
                }
                if (e.code === 'ArrowDown' || e.code === 'KeyS') {
                    g.endMenuSelection = 1;
                    e.preventDefault();
                    return;
                }
                if (e.code === 'Enter' || e.code === 'Space') {
                    e.preventDefault();
                    this._handleEndMenuConfirm();
                    return;
                }
                return; // bloquea el resto de controles
            }

            // Partido activo: las teclas de juego nunca deben desplazar la página ni abrir búsquedas.
            if (TECLAS_PARTIDO.has(e.code)) e.preventDefault();
            if (!this._heldMove) this._heldMove = { up: false, down: false, left: false, right: false, shift: false };
            const held = this._heldMove;
            switch (e.code) {
                case 'KeyW': case 'ArrowUp':    held.up = true;    k.up = true; break;
                case 'KeyS': case 'ArrowDown':  held.down = true;  k.down = true; break;
                case 'KeyA': case 'ArrowLeft':  held.left = true;  k.left = true; break;
                case 'KeyD': case 'ArrowRight': held.right = true; k.right = true; break;
                case 'ShiftLeft': case 'ShiftRight': held.shift = true; k.shift = true; break;

                case 'Space':
                    e.preventDefault();
                    if (!this.enLinea && g.estado === EstadoPartido.PREPARANDO && !e.repeat) {
                        g.prematchTimer = 0;
                        break;
                    }
                    if (g.isPlaying() && !e.repeat) this.player.actionSpace(this.ball);
                    break;

                case 'KeyF':
                    // Barrida dedicada (Espacio sigue siendo tiro/barrida contextual).
                    if (g.isPlaying() && !e.repeat) this.player.actionSlide(this.ball);
                    break;

                case 'KeyQ':
                    e.preventDefault();
                    if (g.isPlaying()) this._switchPlayer();
                    break;

                case 'KeyE':
                    e.preventDefault();
                    if (g.isPlaying()) {
                        const mates = g.getLocalTeammates(this.player);
                        this.player.actionPass(this.ball, mates);
                    }
                    break;

                case 'KeyR':
                    e.preventDefault();
                    if (g.isPlaying()) {
                        this.player.actionLongPass(this.ball, g.getLocalTeammates(this.player));
                    }
                    break;
            }
        });

        window.addEventListener('keyup', (e) => {
            // Soltar SIEMPRE, aunque el keyup caiga sobre un input: si no, W/stick
            // queda en true y el jugador sigue corriendo sin poder frenar.
            const code = normalizarCodigoTecla(e);
            if (!code) return;
            const esMov = TECLAS_MOVIMIENTO.has(code);
            if (escribiendoEnFormulario(e) && !esMov) return;
            const enMenuFinal = this.enLinea && this.gestor && this.gestor.estado === EstadoPartido.FINALIZADO;
            if (this.enLinea && !enMenuFinal && this._teclaEnLinea(code, false)) {
                if (esMov) this._marcarHeldDesdeCodigo(code, false);
                e.preventDefault();
                return;
            }
            if (!this.player) {
                if (esMov) this._marcarHeldDesdeCodigo(code, false);
                return;
            }
            if (uiHTMLActiva() && !esMov) {
                this._clearPlayerKeys();
                return;
            }
            if (!this._heldMove) this._heldMove = { up: false, down: false, left: false, right: false, shift: false };
            const held = this._heldMove;
            const k = this.player.keys;
            switch (code) {
                case 'KeyW': case 'ArrowUp':    held.up = false;    k.up = false; break;
                case 'KeyS': case 'ArrowDown':  held.down = false;  k.down = false; break;
                case 'KeyA': case 'ArrowLeft':  held.left = false;  k.left = false; break;
                case 'KeyD': case 'ArrowRight': held.right = false; k.right = false; break;
                case 'ShiftLeft': case 'ShiftRight': held.shift = false; k.shift = false; break;
                case 'Space':
                    e.preventDefault();
                    if (this.player && this.ball) this.player.releaseShotCharge(this.ball);
                    break;
            }
        });

        const soltarTodo = () => this._soltarTodosLosControles();
        window.addEventListener('blur', soltarTodo);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState !== 'visible') soltarTodo();
        });

        // Clic en botones del menú final / pausa / replay
        this.canvas.addEventListener('click', (e) => {
            if (!this.gestor) return;
            const rect = this.canvas.getBoundingClientRect();
            const scaleX = CONFIG.WIDTH / rect.width;
            const scaleY = CONFIG.HEIGHT / rect.height;
            const mx = (e.clientX - rect.left) * scaleX;
            const my = (e.clientY - rect.top) * scaleY;

            if (typeof this._enReplayActivo === 'function' && this._enReplayActivo()) {
                this._manejarClickReplay(mx, my);
                return;
            }
            if (typeof this._enPenalesActivo === 'function' && this._enPenalesActivo()) {
                this._manejarClickPenales(mx, my);
                return;
            }

            if (this.enLinea && this._menuOnline) {
                const b = this.pauseButtons;
                if (this._pauseHelpOpen) {
                    if (this._hit(mx, my, b.volverAyuda)) this._pauseHelpOpen = false;
                    return;
                }
                const opts = this._pauseOptions();
                for (let i = 0; i < opts.length; i++) {
                    const btn = b[opts[i].action];
                    if (btn && this._hit(mx, my, btn)) {
                        this.gestor.pauseMenuSelection = i;
                        this._handlePauseMenuConfirm();
                        break;
                    }
                }
                return;
            }
            if (this.gestor.pausado) {
                const b = this.pauseButtons;
                if (this._pauseHelpOpen) {
                    if (this._hit(mx, my, b.volverAyuda)) this._pauseHelpOpen = false;
                    return;
                }
                const opts = this._pauseOptions();
                for (let i = 0; i < opts.length; i++) {
                    const btn = b[opts[i].action];
                    if (btn && this._hit(mx, my, btn)) {
                        this.gestor.pauseMenuSelection = i;
                        this._handlePauseMenuConfirm();
                        break;
                    }
                }
                return;
            }
            if (this.gestor.estado !== EstadoPartido.FINALIZADO) return;
            if (document.getElementById('postmatch-screen') && typeof this._adelantarCelebracionFinal === 'function') {
                this._adelantarCelebracionFinal();
                return;
            }
            const b = this.endButtons;
            if (this._hit(mx, my, b.revancha)) {
                this.gestor.endMenuSelection = 0;
                this._handleEndMenuConfirm();
            } else if (this._hit(mx, my, b.menu)) {
                this.gestor.endMenuSelection = 1;
                this._handleEndMenuConfirm();
            }
        });
    },

    /**
     * Deja el teclado listo para jugar sin "hacer clic en el canvas": cierra el diálogo
     * global y menús superpuestos, quita el foco de inputs/botones y enfoca el canvas.
     */
    _prepararFocoPartido() {
        if (typeof document === 'undefined') return;
        const dialog = document.getElementById('menu-dialog');
        if (dialog && dialog.classList.contains('open')) dialog.classList.remove('open');
        const modes = document.getElementById('mode-menu');
        if (modes) modes.hidden = true;
        const team = document.getElementById('team-select');
        if (team) team.hidden = true;
        const activo = document.activeElement;
        if (activo && activo !== document.body && activo !== this.canvas && typeof activo.blur === 'function') {
            activo.blur();
        }
        this._clearPlayerKeys();
        if (this.canvas && typeof this.canvas.focus === 'function') {
            try { this.canvas.focus({ preventScroll: true }); } catch (err) { this.canvas.focus(); }
        }
    },

    _clearPlayerKeys() {
        this._heldMove = { up: false, down: false, left: false, right: false, shift: false };
        if (this.player && this.player.keys) {
            this.player.keys = { up: false, down: false, left: false, right: false, shift: false };
            this.player.releaseShotCharge?.(this.ball);
        }
    },

    _marcarHeldDesdeCodigo(code, down) {
        if (!this._heldMove) this._heldMove = { up: false, down: false, left: false, right: false, shift: false };
        const held = this._heldMove;
        if (code === 'KeyW' || code === 'ArrowUp') held.up = down;
        else if (code === 'KeyS' || code === 'ArrowDown') held.down = down;
        else if (code === 'KeyA' || code === 'ArrowLeft') held.left = down;
        else if (code === 'KeyD' || code === 'ArrowRight') held.right = down;
        else if (code === 'ShiftLeft' || code === 'ShiftRight') held.shift = down;
    },

    /** Suelta teclado, joystick y el paquete que se manda al servidor. */
    _soltarTodosLosControles() {
        this._clearPlayerKeys();
        if (this.teclas) {
            for (const k of Object.keys(this.teclas)) this.teclas[k] = false;
            this._inputDirty = true;
            if (this.enLinea && typeof this._emitirInput === 'function') this._emitirInput();
        }
    },

    _handlePauseMenuConfirm() {
        // En línea el menú usa _menuOnline; offline usa gestor.pausado.
        if (this.enLinea) {
            if (!this._menuOnline) return;
        } else if (!this.gestor || !this.gestor.pausado) {
            return;
        }
        const opts = this._pauseOptions();
        const opt = opts[this.gestor.pauseMenuSelection];
        if (!opt) return;
        if (opt.action === 'continuar') {
            if (this.enLinea) this._menuOnline = false;
            else this.gestor.pausado = false;
            this._pauseHelpOpen = false;
            this._prepararFocoPartido();
        } else if (opt.action === 'ayuda') {
            this._pauseHelpOpen = true;
        } else if (opt.action === 'reiniciar') {
            this._pauseHelpOpen = false;
            this._initMatch();
            this._prepararFocoPartido();
        } else if (opt.action === 'salir') {
            this._pauseHelpOpen = false;
            if (this.enLinea) {
                this._menuOnline = false;
                this._salirDeLinea(false);
            } else {
                this._showMainMenu();
            }
        }
    },

    _hit(mx, my, btn) {
        return mx >= btn.x && mx <= btn.x + btn.w && my >= btn.y && my <= btn.y + btn.h;
    },

    _handleEndMenuConfirm() {
        const sel = this.gestor.endMenuSelection;
        if (this.enLinea) {
            // 0 = REVANCHA (aceptar), 1 = menú (rechazar)
            if (sel === 0) {
                if (typeof this._pedirRevancha === 'function') this._pedirRevancha(true);
            } else {
                if (typeof this._pedirRevancha === 'function') this._pedirRevancha(false);
                this._salirDeLinea(false);
            }
            return;
        }
        if (this.modoLiga || this.modoCopa || this.modoSupercopa) {
            this._showMainMenu();
            return;
        }
        if (sel === 0) {
            // REVANCHA → nuevo partido
            this._initMatch();
        } else {
            // Volver al menú principal y pausar la simulación.
            this._showMainMenu();
        }
    },
});
