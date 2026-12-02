import { Game } from '../game.js';
import { plantelConAtributos, RASGOS, ATRIBUTOS_ETIQUETA } from '../career/atributos.js';
import { CarreraStore } from '../career/store.js';

function escHtml(s) {
    if (typeof window !== 'undefined' && typeof window.esc === 'function') return window.esc(s);
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    }[c]));
}

const ESTILO_IA_LABEL = {
    FINALIZADOR: '🎯 FINALIZADOR DE ÁREA',
    VELOZ: '⚡ EXTREMO VELOZ',
    GAMBETEADOR: '🌀 GAMBETEADOR DE POTRERO',
    CEREBRO: '🧠 CEREBRO / ARMADOR',
    BOX_TO_BOX: '⚙️ IDA Y VUELTA',
    TANQUE: '🛡 TANQUE DE CHOQUE',
    MARCADOR: '🧱 CIERRE MARCADOR',
    PASADOR: '🎁 SALIDA LIMPIA',
    PRESIONADOR: '🔥 PRESIÓN ALTA',
    CONTRAGOLPEADOR: '🚀 CONTRAGOLPEADOR',
    ARQUERO_REACTIVO: '⚡ ARQUERO REACTIVO',
    ARQUERO_SALIDOR: '🏃 ARQUERO LÍBERO / SALIDOR',
    ARQUERO_BLOQUEADOR: '🧤 ARQUERO BLOQUEADOR',
};

const CLAVES_FICHA_CAMPO = [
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
];

const CLAVES_FICHA_GK = [
    'atajada',
    'reaccion',
    'defensa',
    'fuerza',
    'pase',
    'paseLargo',
    'velocidad',
    'aceleracion',
    'control',
    'resistencia',
];

Object.assign(Game.prototype, {
    _fichaModalVisible() {
        const el = typeof document !== 'undefined' && document.getElementById('player-card-modal');
        return !!(el && !el.hidden);
    },

    _cerrarModalPlantel() {
        const el = typeof document !== 'undefined' && document.getElementById('player-card-modal');
        if (!el) return;
        el.hidden = true;
        el.innerHTML = '';
    },

    _abrirModalPlantel(equipoId, playerIdInicial = null) {
        const root = typeof document !== 'undefined' && document.getElementById('player-card-modal');
        if (!root) return;
        const catalogo = typeof EQUIPOS !== 'undefined' && Array.isArray(EQUIPOS) ? EQUIPOS : [];
        if (!catalogo.length) return;

        const eqInicial =
            catalogo.find((e) => e.id === equipoId) ||
            catalogo.find((e) => e.id === (this.seleccion && this.seleccion.local)) ||
            catalogo[0];

        this._fichaClubId = eqInicial.id;
        const plantel = plantelConAtributos(this._fichaClubId, { catalogo });
        const jugInicial =
            (playerIdInicial && plantel.find((j) => j.id === playerIdInicial || j.playerId === playerIdInicial)) ||
            plantel[0];
        this._fichaPlayerId = jugInicial ? jugInicial.id : '';

        const render = () => {
            const eq = catalogo.find((e) => e.id === this._fichaClubId) || catalogo[0];
            const lista = plantelConAtributos(eq.id, { catalogo });
            const jug = lista.find((j) => j.id === this._fichaPlayerId) || lista[0];
            if (!jug) return;
            this._fichaPlayerId = jug.id;
            const mediaClub = Math.round(lista.reduce((acc, x) => acc + x.media, 0) / Math.max(1, lista.length));

            const stCarrera = CarreraStore.leer();
            const histJug =
                (stCarrera.estadisticasJugadores && stCarrera.estadisticasJugadores[jug.id]) || {
                    pj: 0,
                    goles: 0,
                    asistencias: 0,
                    atajadas: 0,
                    mvp: 0,
                };

            const optsClub = catalogo
                .map(
                    (c) =>
                        `<option value="${escHtml(c.id)}"${c.id === eq.id ? ' selected' : ''}>${escHtml(c.nombre)} (${'★'.repeat(c.estrellas || 3)})</option>`
                )
                .join('');

            const tabsHtml = lista
                .map(
                    (x) => `
                    <button type="button" class="pc-roster-tab${x.id === jug.id ? ' active' : ''}" data-pc-player="${escHtml(x.id)}">
                        <canvas width="52" height="74" data-pc-mini="${escHtml(x.id)}"></canvas>
                        <span class="pc-roster-meta">
                            <strong>#${x.numero} ${escHtml(x.nombre)}</strong>
                            <small>${escHtml(x.puesto)} · OVR ${x.media}</small>
                        </span>
                    </button>
                `
                )
                .join('');

            const clavesAttr = jug.slot === 'gk' ? CLAVES_FICHA_GK : CLAVES_FICHA_CAMPO;
            const barrasHtml = clavesAttr
                .map((k) => {
                    const val = Number(jug.atributos[k]) || 50;
                    const pct = Math.max(12, Math.min(100, val));
                    const lbl = ATRIBUTOS_ETIQUETA[k] || k.slice(0, 3).toUpperCase();
                    return `
                        <div class="pc-attr-row">
                            <span>${escHtml(lbl)}</span>
                            <span class="pc-attr-bar"><i class="${val >= 85 ? 'elite' : ''}" style="width:${pct}%"></i></span>
                            <b>${val}</b>
                        </div>
                    `;
                })
                .join('');

            const rasgosHtml = (jug.rasgos || [])
                .map((rId) => {
                    const r = RASGOS[rId];
                    if (!r) return '';
                    return `<div class="pc-trait-item"><b>${r.icono} ${escHtml(r.nombre)}:</b> ${escHtml(r.desc)}</div>`;
                })
                .join('');

            const estiloTxt = ESTILO_IA_LABEL[jug.estiloIA] || jug.estiloIA || 'EQUILIBRADO';

            root.innerHTML = `
                <div class="pc-modal-dialog">
                    <div class="pc-modal-head">
                        <div class="pc-club-head">
                            <img src="${escHtml(this._badgeURL(eq))}" alt="">
                            <div>
                                <select id="pc-club-select" class="pc-club-select" aria-label="Elegir plantel de club">${optsClub}</select>
                                <div class="lg-mini" style="margin-top:3px">Media del plantel: <b>${mediaClub}</b> · ${'★'.repeat(eq.estrellas || 3)}</div>
                            </div>
                        </div>
                        <button type="button" class="action-btn secondary" data-pc-close="1">✕ CERRAR</button>
                    </div>

                    <div class="pc-roster-tabs">${tabsHtml}</div>

                    <div class="pc-card-grid">
                        <div class="pc-hero-box">
                            <div class="pc-hero-top">
                                <span>#${jug.numero}</span>
                                <span class="ui-rating-badge ${jug.media >= 83 ? 'elite' : 'good'}">OVR ${jug.media}</span>
                            </div>
                            <canvas id="pc-big-sprite" class="pc-sprite-big" width="128" height="178"></canvas>
                            <h3 class="pc-player-name">${escHtml(jug.nombre)}</h3>
                            ${jug.apodo ? `<div class="pc-player-nick">"${escHtml(jug.apodo)}"</div>` : ''}
                            <div class="pc-tags-row">
                                <span class="ui-badge gold">${escHtml(jug.puesto)}</span>
                                <span class="ui-badge">PIE: ${escHtml(jug.pierna)}</span>
                                <span class="ui-badge muted">${escHtml(estiloTxt)}</span>
                            </div>
                        </div>

                        <div class="pc-details-box">
                            ${jug.frase ? `<blockquote class="pc-bio-quote">${escHtml(jug.frase)}</blockquote>` : ''}
                            <div class="pm-sec-title" style="margin-bottom:6px">ATRIBUTOS OFICIALES</div>
                            <div class="pc-attrs-grid">${barrasHtml}</div>

                            ${rasgosHtml ? `<div class="pm-sec-title" style="margin-bottom:6px">RASGOS ESPECIALES</div><div class="pc-traits-box">${rasgosHtml}</div>` : ''}

                            <div class="pm-sec-title" style="margin-bottom:6px">HISTORIAL EN TU CARRERA</div>
                            <div class="pc-career-kpis">
                                <div class="sc-stat"><b>${histJug.pj || 0}</b><span>PARTIDOS</span></div>
                                <div class="sc-stat gold"><b>${histJug.goles || 0}</b><span>GOLES</span></div>
                                <div class="sc-stat"><b>${histJug.asistencias || 0}</b><span>ASIST.</span></div>
                                <div class="sc-stat"><b>${histJug.atajadas || 0}</b><span>ATAJADAS</span></div>
                                <div class="sc-stat win"><b>${histJug.mvp || 0}</b><span>FIGURA</span></div>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            const drawAllPreviews = () => {
                if (!this._fichaModalVisible()) return;
                const bigC = root.querySelector('#pc-big-sprite');
                if (bigC && typeof this._drawPlayerSpritePreview === 'function') {
                    this._drawPlayerSpritePreview(bigC, jug, eq);
                }
                for (const item of lista) {
                    const mini = root.querySelector(`canvas[data-pc-mini="${item.id}"]`);
                    if (mini && typeof this._drawPlayerSpritePreview === 'function') {
                        this._drawPlayerSpritePreview(mini, item, eq);
                    }
                }
            };

            if (this.assets && this.assets.atlas && this.assets.atlas.width) {
                drawAllPreviews();
            } else if (typeof this._ensureMatchAssets === 'function') {
                this._ensureMatchAssets(drawAllPreviews);
            }
        };

        if (!this._fichaModalBound) {
            this._fichaModalBound = true;
            root.addEventListener('click', (ev) => {
                if (ev.target === root || ev.target.closest('[data-pc-close]')) {
                    this._cerrarModalPlantel();
                    return;
                }
                const tab = ev.target.closest('[data-pc-player]');
                if (tab) {
                    this._fichaPlayerId = tab.getAttribute('data-pc-player') || '';
                    if (typeof this._fichaModalRerender === 'function') this._fichaModalRerender();
                }
            });
            root.addEventListener('change', (ev) => {
                if (ev.target && ev.target.id === 'pc-club-select') {
                    this._fichaClubId = ev.target.value;
                    const pl = plantelConAtributos(this._fichaClubId, { catalogo });
                    this._fichaPlayerId = pl[0] ? pl[0].id : '';
                    if (typeof this._fichaModalRerender === 'function') this._fichaModalRerender();
                }
            });
        }

        this._fichaModalRerender = render;
        root.hidden = false;
        render();
    },
});
