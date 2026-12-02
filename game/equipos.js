import { Game } from '../game.js';
import { CarreraStore } from '../career/store.js';
import { EquipoFavoritoStore } from '../career/favorito_perfil.js';
import { CLIMAS_ORDEN, CLIMAS_CATALOGO } from './clima.js';
import { obtenerKitAlternativo } from '../assets/kits_alternativos.js';
import { obtenerPerfilJugador } from '../assets/jugadores.js';
const DIFICULTAD_ORDEN = ['facil', 'normal', 'dificil'];
// Game — selección de equipo, rival y dificultad.
// Mixin de Game: se carga después de la clase base y agrega estos métodos a su prototipo.
Object.assign(Game.prototype, {

    // --------------------------------------------------------
    // SELECCIÓN DE EQUIPO (tocar JUGAR -> elegir equipo -> elegir rival)
    // --------------------------------------------------------
    _teamsAvailable() {
        return typeof EQUIPOS !== 'undefined' && Array.isArray(EQUIPOS) && EQUIPOS.length >= 2
            && !!document.getElementById('team-select');
    },

    _equipo(id) {
        if (typeof EQUIPOS === 'undefined') return null;
        return EQUIPOS.find(e => e.id === id) || null;
    },

    _startMatchFromMenu() {
        const go = () => {
            const menu = document.getElementById('main-menu');
            this.menuVisible = false;
            if (menu) menu.style.display = 'none';
            const sel = document.getElementById('team-select');
            if (sel) sel.hidden = true;
            this._playSoundtrack();
            this._initMatch();
            if (typeof this._prepararFocoPartido === 'function') this._prepararFocoPartido();
        };
        if (typeof this._ensureMatchAssets === 'function') this._ensureMatchAssets(go);
        else go();
    },

    // Dos equipos "se parecen" si sus dos colores principales son casi iguales (en cualquier orden).
    _equiposParecidos(a, b) {
        const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
        const d = (x, y) => Math.hypot(...rgb(x).map((v, i) => v - rgb(y)[i]));
        const [a0, a1] = [a.colores[0], a.colores[1] || a.colores[0]];
        const [b0, b1] = [b.colores[0], b.colores[1] || b.colores[0]];
        return Math.min(d(a0, b0) + d(a1, b1), d(a0, b1) + d(a1, b0)) < 90;
    },

    // Escudo de un equipo como SVG (La Retoneta usa su logo propio).
    _badgeSVG(team) {
        const c = team.colores;
        const n = Math.min(3, c.length);
        const w = 100 / n;
        const stripes = c.slice(0, n).map((col, i) => `<rect x="${i * w}" y="0" width="${w + 0.5}" height="120" fill="${col}"/>`).join('');
        const ini = team.siglas.replace(/&/g, '&amp;');
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120">`
            + `<defs><clipPath id="s"><path d="M6 6h88v54c0 30-26 46-44 54C32 106 6 90 6 60z"/></clipPath></defs>`
            + `<g clip-path="url(#s)">${stripes}</g>`
            + `<path d="M6 6h88v54c0 30-26 46-44 54C32 106 6 90 6 60z" fill="none" stroke="#fff" stroke-width="5"/>`
            + `<path d="M6 6h88v54c0 30-26 46-44 54C32 106 6 90 6 60z" fill="none" stroke="#111" stroke-width="1.5"/>`
            + `<text x="50" y="68" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="38" `
            + `fill="#fff" stroke="#111" stroke-width="6" paint-order="stroke" stroke-linejoin="round">${ini}</text></svg>`;
    },

    _badgeURL(team) {
        return team.logo ? ('assets/' + team.logo) : ('data:image/svg+xml;utf8,' + encodeURIComponent(this._badgeSVG(team)));
    },

    // Imagen del escudo para dibujar en el lienzo (marcador). Se crea una sola vez por equipo.
    _badgeImage(team) {
        if (!team) return null;
                if (!this.badgeImgs[team.id]) {
            const img = new Image();
            img.src = this._badgeURL(team);
            this.badgeImgs[team.id] = img;
        }
        return this.badgeImgs[team.id];
    },

    _teamSprite(team, canvas) {
        const capitan = typeof obtenerPerfilJugador === 'function' ? obtenerPerfilJugador(team.id, 0) : null;
        if (capitan && typeof this._drawPlayerSpritePreview === 'function' && this.assets && this.assets.atlas && this.assets.atlas.width) {
            this._drawPlayerSpritePreview(canvas, capitan, team);
            return;
        }
        const A = (typeof SPRITE_ATLAS !== 'undefined') ? SPRITE_ATLAS : null;
        const atlas = this.assets && this.assets.atlas;
        if (!A || !atlas || !atlas.width || !A.kits[team.kit]) return;
        const kit = A.kits[team.kit];
        const f = A.groups[kit.group].frames.P_idle;
        const ctx = canvas.getContext('2d');
        const k = Math.min(canvas.width / f.w, canvas.height / f.h);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(atlas, f.x, f.y + kit.y, f.w, f.h,
            (canvas.width - f.w * k) / 2, canvas.height - f.h * k, f.w * k, f.h * k);
    },

    _openTeamSelect(modo) {
        this.modoSeleccion = modo === 'online' ? 'online' : (modo === 'liga' ? 'liga' : (modo === 'copa' ? 'copa' : 'solo'));
        this._teamStep = 1;
        this._renderTeamSelect();
        document.getElementById('team-select').hidden = false;
        const first = document.querySelector('#ts-grid .ts-tile');
        if (first) first.focus({ preventScroll: true });
    },

    _closeTeamSelect() {
        document.getElementById('team-select').hidden = true;
    },

    _actualizarControlesAmbienteSeleccion() {
        const wBtn = document.getElementById('ts-weather');
        const kBtn = document.getElementById('ts-kit');
        const esOnline = this.modoSeleccion === 'online';
        if (wBtn) {
            wBtn.hidden = esOnline;
            const cId = (this.seleccion && this.seleccion.clima) || 'auto';
            if (cId === 'auto' || !CLIMAS_CATALOGO[cId]) {
                wBtn.textContent = '☀ CLIMA: AUTO';
            } else {
                const info = CLIMAS_CATALOGO[cId];
                wBtn.textContent = `${info.icono} CLIMA: ${info.corto}`;
            }
        }
        if (kBtn) {
            kBtn.hidden = esOnline;
            const usaAlt = !!(this.seleccion && this.seleccion.kitAlternativo);
            if (!usaAlt) {
                kBtn.textContent = '👕 CAMISETA: TITULAR';
            } else {
                const alt = obtenerKitAlternativo((this.seleccion && this.seleccion.local) || 'retoneta');
                kBtn.textContent = `👕 SUPLENTE: ${alt.nombre.toUpperCase()}`;
            }
        }
    },

    _renderStepperSeleccion(step, esTorneo, esOnline) {
        const stepper = document.getElementById('ts-stepper');
        if (!stepper) return;
        const pasos = esOnline
            ? [{ n: 1, key: 1, txt: 'Tu Club' }, { n: 2, key: 99, txt: 'Sala Online' }]
            : esTorneo
            ? [{ n: 1, key: 1, txt: 'Tu Club' }, { n: 2, key: 3, txt: 'Dificultad' }, { n: 3, key: 4, txt: 'Táctica' }]
            : [{ n: 1, key: 1, txt: 'Tu Club' }, { n: 2, key: 2, txt: 'Rival' }, { n: 3, key: 3, txt: 'Dificultad' }, { n: 4, key: 4, txt: 'Táctica' }];
        stepper.innerHTML = pasos
            .map((p) => {
                const cls = step === p.key ? 'active' : step > p.key ? 'done' : '';
                const marca = step > p.key ? '✓' : String(p.n);
                return `<span class="ts-step-pill ${cls}"><span class="step-num">${marca}</span><span>${p.txt}</span></span>`;
            })
            .join('');
    },

    _renderMatchupPreview(step, mine, rival, esTorneo) {
        const box = document.getElementById('ts-matchup');
        if (!box) return;
        if (step <= 1 || !mine) {
            box.hidden = true;
            box.innerHTML = '';
            return;
        }
        const escFn = (s) => (typeof window !== 'undefined' && window.esc ? window.esc(s) : String(s || '').replace(/</g, '&lt;'));
        const chipMio = `<span class="ts-matchup-chip"><img src="${this._badgeURL(mine)}" alt=""><span>${escFn(mine.nombre)}</span></span>`;
        let chipOtro = '';
        if (esTorneo) {
            const eti = this.modoSeleccion === 'liga' ? '🏆 Temporada Liga Chaquito' : '🥇 Cuadro Copa Chaquito';
            chipOtro = `<span class="ui-badge gold">${eti}</span>`;
        } else if (step >= 3 && rival) {
            chipOtro = `<span class="ts-matchup-vs">VS</span><span class="ts-matchup-chip"><img src="${this._badgeURL(rival)}" alt=""><span>${escFn(rival.nombre)}</span></span>`;
        } else {
            chipOtro = `<span class="ts-matchup-vs">VS</span><span class="ui-badge muted">Elegí al rival abajo</span>`;
        }
        const diffTag = step >= 4 && this.seleccion.dificultad && DIFICULTADES[this.seleccion.dificultad]
            ? `<span class="ui-badge">${escFn(DIFICULTADES[this.seleccion.dificultad].nombre)}</span>`
            : '';
        box.hidden = false;
        box.innerHTML = `<div class="ts-matchup-teams">${chipMio}${chipOtro}</div>${diffTag}`;
    },

    _renderTeamSelect() {
        const esOnline = this.modoSeleccion === 'online';
        const step = esOnline ? 1 : (this._teamStep || 1);
        const esTorneo = this.modoSeleccion === 'liga' || this.modoSeleccion === 'copa';
        const grid = document.getElementById('ts-grid');
        const title = document.getElementById('ts-title');
        const sub = document.getElementById('ts-sub');
        const mine = this._equipo(this.seleccion.local);
        const rival = this._equipo(this.seleccion.rival);
        const favId = EquipoFavoritoStore.obtener();
        this._actualizarControlesAmbienteSeleccion();
        this._renderStepperSeleccion(step, esTorneo, esOnline);
        this._renderMatchupPreview(step, mine, rival, esTorneo);
        grid.innerHTML = '';
        grid.classList.toggle('diff-grid', step >= 3);
        const rndBtn = document.getElementById('ts-random');
        if (rndBtn) rndBtn.hidden = step >= 3;
        if (step === 4) {
            title.textContent = 'ELEGÍ TU TÁCTICA';
            sub.textContent = (mine ? mine.nombre : '') + ' · Definí el parado inicial en cancha.';
            document.getElementById('ts-back').textContent = '← CAMBIAR DIFICULTAD';
            TACTICA_ORDEN.forEach((id, i) => {
                const t = TACTICAS[id];
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'ts-diff ts-diff-' + (['normal', 'dificil', 'facil', 'dificil'][i] || 'normal') + ' ts-tac' + (this.seleccion.tactica === id || (!this.seleccion.tactica && i === 0) ? ' current' : '');
                b.dataset.tac = id;
                b.setAttribute('aria-label', t.nombre + ': ' + t.lema);
                b.innerHTML = '<span class="ts-diff-name">' + ((typeof window !== 'undefined' && window.esc) ? window.esc(t.nombre) : String(t.nombre).replace(/</g,'&lt;')) + '</span>'
                    + '<span class="ts-diff-lema">' + t.lema + '</span>'
                    + '<span class="ts-diff-det">' + t.detalle + '</span>';
                grid.appendChild(b);
            });
            return;
        }
        if (step === 3) {
            title.textContent = 'ELEGÍ LA DIFICULTAD';
            sub.textContent = this.modoSeleccion === 'liga'
                ? (mine ? mine.nombre : '') + ' · Nivel de exigencia de los rivales en toda la temporada.'
                : this.modoSeleccion === 'copa'
                ? (mine ? mine.nombre : '') + ' · Nivel de exigencia en las llaves de la Copa Chaquito.'
                : (mine ? mine.nombre : '') + ' vs ' + (rival ? rival.nombre : '') + ' · Nivel de la IA rival.';
            document.getElementById('ts-back').textContent = esTorneo ? '← CAMBIAR MI EQUIPO' : '← CAMBIAR RIVAL';
            DIFICULTAD_ORDEN.forEach((id, i) => {
                const d = DIFICULTADES[id];
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'ts-diff ts-diff-' + id + (this.seleccion.dificultad === id ? ' current' : '');
                b.dataset.diff = id;
                b.setAttribute('aria-label', d.nombre + ': ' + d.lema);
                const pips = [0, 1, 2].map(n => '<i class="' + (n <= i ? 'on' : '') + '"></i>').join('');
                b.innerHTML = '<span class="ts-diff-pips">' + pips + '</span>'
                    + '<span class="ts-diff-name">' + d.nombre + '</span>'
                    + '<span class="ts-diff-lema">' + d.lema + '</span>'
                    + '<span class="ts-diff-det">' + d.detalle + '</span>';
                grid.appendChild(b);
            });
            return;
        }
        if (step === 1) {
            title.textContent = 'ELEGÍ TU EQUIPO';
            sub.textContent = esOnline
                ? 'Partido 1 vs 1 en línea · Elegí tu club para entrar a la sala.'
                : this.modoSeleccion === 'liga'
                    ? 'Liga Chaquito · Jugás tus fechas y el resto del campeonato se simula.'
                    : this.modoSeleccion === 'copa'
                        ? 'Copa Chaquito · Eliminación directa y penales rumbo a la Gran Final.'
                        : 'Paso 1 · Elegí tu club y después seleccioná al rival.';
        } else {
            title.textContent = 'ELEGÍ TU RIVAL';
            sub.textContent = 'Jugás con ' + (mine ? mine.nombre : '') + ' · Elegí contra quién enfrentar.';
        }
        document.getElementById('ts-random').textContent = step === 1 ? '🎲 EQUIPO AL AZAR' : '🎲 RIVAL AL AZAR';
        document.getElementById('ts-back').textContent = step === 1 ? '← VOLVER AL MENÚ' : '← CAMBIAR MI EQUIPO';
        for (const team of EQUIPOS) {
            if (step === 2 && mine && team.id === mine.id) continue;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ts-tile';
            b.dataset.id = team.id;
            b.style.setProperty('--c1', team.colores[0]);
            b.style.setProperty('--c2', team.colores[1] || team.colores[0]);
            b.style.setProperty('--c3', team.colores[2] || team.colores[1] || team.colores[0]);
            b.setAttribute('aria-label', team.nombre);
            const similar = step === 2 && mine && this._equiposParecidos(mine, team);
            const esClasicoRival = step === 2 && mine && CarreraStore.rivalidadEntre(mine.id, team.id).esClasico;
            const esFav = step === 1 && favId && team.id === favId;
            const nEst = Math.max(1, Math.min(5, Math.round(team.estrellas || 3)));
            const estrellasTxt = '★'.repeat(nEst) + '☆'.repeat(5 - nEst);
            if (step === 1 && team.id === this.seleccion.local) b.classList.add('current');
            b.innerHTML = '<span class="ts-bar"></span>'
                + '<span class="ts-art"><canvas width="96" height="150" class="ts-sprite"></canvas>'
                + '<img class="ts-badge" alt="" src="' + this._badgeURL(team) + '"></span>'
                + '<span class="ts-name">' + team.nombre + '</span>'
                + '<span class="ts-meta-row"><span class="ts-siglas">' + (team.siglas || '') + '</span><span class="ts-stars" aria-label="' + nEst + ' estrellas">' + estrellasTxt + '</span></span>'
                + '<span class="ts-squad-mini" role="button" tabindex="0" data-squad-id="' + team.id + '">👥 PLANTEL</span>'
                + (esFav ? '<span class="ts-fav-pill">★ TU CLUB</span>' : '')
                + (esClasicoRival ? '<span class="ts-clasico-pill">🔥 CLÁSICO</span>' : '')
                + (similar ? '<span class="ts-warn">COLORES PARECIDOS</span>' : '');
            this._teamSprite(team, b.querySelector('canvas'));
            grid.appendChild(b);
        }
    },

    _pickTeam(id) {
        if (this.modoSeleccion === 'online') {
            this.seleccion.local = id;
            this._mostrarLobbyOnline();
            return;
        }
        const esTorneo = this.modoSeleccion === 'liga' || this.modoSeleccion === 'copa';
        if (this._teamStep === 1) {
            this.seleccion.local = id;
            CarreraStore.fijarClubActual(id);
            if (this.seleccion.rival === id) this.seleccion.rival = null;
            this._teamStep = esTorneo ? 3 : 2;   // liga y copa no eligen rival manual: van a dificultad
            this._renderTeamSelect();
            document.getElementById('team-select').scrollTop = 0;
            const first = document.querySelector('#ts-grid .ts-tile');
            if (first) first.focus({ preventScroll: true });
        } else {
            this.seleccion.rival = id;
            this._teamStep = 3;                       // paso 3: elegir la dificultad
            this._renderTeamSelect();
            document.getElementById('team-select').scrollTop = 0;
            const first = document.querySelector('#ts-grid .ts-diff.current') || document.querySelector('#ts-grid .ts-diff');
            if (first) first.focus({ preventScroll: true });
        }
    },

    _pickDificultad(id) {
        if (!DIFICULTADES[id]) return;
        this.seleccion.dificultad = id;
        this._teamStep = 4;                           // paso 4: elegir la táctica
        this._renderTeamSelect();
        document.getElementById('team-select').scrollTop = 0;
        const first = document.querySelector('#ts-grid .ts-tac.current') || document.querySelector('#ts-grid .ts-tac');
        if (first) first.focus({ preventScroll: true });
    },

    _pickTactica(id) {
        if (!TACTICAS[id]) return;
        this.seleccion.tactica = id;
        const id2 = this.seleccion.dificultad;
        if (this.modoSeleccion === 'liga' && this.liga) {
            this._closeTeamSelect();
            this.liga.crearNueva(this.seleccion.local, id2);
            return;
        }
        if (this.modoSeleccion === 'copa' && this.copa) {
            this._closeTeamSelect();
            this.copa.crearNueva(this.seleccion.local, id2);
            return;
        }
        this._startMatchFromMenu();
    },

    // Vuelve un paso atrás en la selección (3 -> 2 -> 1 -> menú).
    _teamBack() {
        if (typeof this._fichaModalVisible === 'function' && this._fichaModalVisible()) {
            this._cerrarModalPlantel();
            return;
        }
        // Online: el lobby deja oculto el menú principal, así que al volver hay que mostrarlo de nuevo
        // (antes solo se cerraba la selección y quedaba la pantalla en blanco).
        if (this.modoSeleccion === 'online') { this._closeTeamSelect(); this._showMainMenu(); return; }
        if (this._teamStep === 4) { this._teamStep = 3; this._renderTeamSelect(); return; }
        if ((this.modoSeleccion === 'liga' || this.modoSeleccion === 'copa') && this._teamStep >= 3) {
            this._teamStep = 1;
            this._renderTeamSelect();
            return;
        }
        if (this._teamStep >= 2) { this._teamStep--; this._renderTeamSelect(); }
        else this._closeTeamSelect();
    },

    _randomRival() {
        const mine = this._equipo(this.seleccion.local);
        let pool = EQUIPOS.filter(t => !mine || t.id !== mine.id);
        const distintos = pool.filter(t => !mine || !this._equiposParecidos(mine, t));
        if (distintos.length) pool = distintos;       // se evitan camisetas casi iguales
        return pool[Math.floor(Math.random() * pool.length)].id;
    },

    _bindTeamSelect() {
        const root = document.getElementById('team-select');
        if (!root) return;
        root.addEventListener('click', e => {
            const sqMini = e.target.closest('[data-squad-id]');
            if (sqMini) {
                e.stopPropagation();
                if (typeof this._abrirModalPlantel === 'function') {
                    this._abrirModalPlantel(sqMini.getAttribute('data-squad-id'));
                }
                return;
            }
            const tacBtn = e.target.closest('.ts-tac');
            if (tacBtn) { this._pickTactica(tacBtn.dataset.tac); return; }
            const diffBtn = e.target.closest('.ts-diff');
            if (diffBtn) { this._pickDificultad(diffBtn.dataset.diff); return; }
            const tile = e.target.closest('.ts-tile');
            if (tile) { this._pickTeam(tile.dataset.id); return; }
            if (e.target.closest('#ts-squad')) {
                const targetClub =
                    (this._teamStep >= 2 && this.seleccion && this.seleccion.rival) ||
                    (this.seleccion && this.seleccion.local) ||
                    (EQUIPOS[0] && EQUIPOS[0].id);
                if (typeof this._abrirModalPlantel === 'function') {
                    this._abrirModalPlantel(targetClub);
                }
            } else if (e.target.closest('#ts-weather')) {
                const cur = (this.seleccion && this.seleccion.clima) || 'auto';
                const idx = (CLIMAS_ORDEN.indexOf(cur) + 1) % CLIMAS_ORDEN.length;
                this.seleccion.clima = CLIMAS_ORDEN[idx];
                this._actualizarControlesAmbienteSeleccion();
            } else if (e.target.closest('#ts-kit')) {
                this.seleccion.kitAlternativo = !this.seleccion.kitAlternativo;
                this._actualizarControlesAmbienteSeleccion();
            } else if (e.target.closest('#ts-random')) {
                if (this._teamStep === 1) this._pickTeam(EQUIPOS[Math.floor(Math.random() * EQUIPOS.length)].id);
                else this._pickTeam(this._randomRival());
            } else if (e.target.closest('#ts-back')) {
                this._teamBack();
            }
        });
        root.addEventListener('keydown', e => {
            if (e.code === 'Escape') {
                this._teamBack();
                e.stopPropagation();
            }
        });
    },

    _showMainMenu() {
        if (typeof this._enReplayActivo === 'function' && this._enReplayActivo()) {
            this._cerrarReplayActivo();
        }
        if (typeof this._cancelarPenales === 'function') {
            this._cancelarPenales();
        }
        if (typeof this._resetPostPartido === 'function') {
            this._resetPostPartido();
        }
        // Si se estaba jugando un partido de la liga, se vuelve a la pantalla de la liga.
        if (this.modoLiga && this.liga && this.liga.liga) {
            this.modoLiga = null;
            this.liga.mostrar();
            this._updateMatchMusic();
            return;
        }
        // Si se estaba jugando un partido de la Copa Chaquito, se vuelve al cuadro de Copa.
        if (this.modoCopa && this.copa && this.copa.copa) {
            this.modoCopa = null;
            this.copa.mostrar();
            this._updateMatchMusic();
            return;
        }
        this.modoLiga = null;
        this.modoCopa = null;
        this.modoSupercopa = null;
        this.modoDesafio = null;
        this.modoArcade = null;
        this.modoHistoria = null;
        this._modoOnlineLobby = false;
        const modeMenu = document.getElementById('mode-menu');
        if (modeMenu) modeMenu.hidden = true;
        if (this.liga) this.liga.ocultar();
        if (this.copa) this.copa.ocultar();
        const news = document.getElementById('news-screen');
        if (news) news.hidden = true;
        const club = document.getElementById('club-screen');
        if (club) club.hidden = true;
        const extra = document.getElementById('extra-modes-screen');
        if (extra) extra.hidden = true;
        this.menuVisible = true;
        const menu = document.getElementById('main-menu');
        if (menu) menu.style.display = 'flex';
        const sel = document.getElementById('team-select');
        if (sel) sel.hidden = true;
        this._ocultarEspera();
        const dialog = document.getElementById('menu-dialog');
        if (dialog) dialog.classList.remove('open');
        if (typeof this._actualizarIndicadorNoticias === 'function') this._actualizarIndicadorNoticias();
        if (typeof this._renderMenuDashboard === 'function') this._renderMenuDashboard();
        this._updateMatchMusic();
    },
});
