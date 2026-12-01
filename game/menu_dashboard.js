// Liga Chaquito F8 — Dashboard del Menú Principal y Estados Vivos de Modos (Etapas 6, 7, 8 y 10).
// Separa el cálculo puro de datos reales (`construirModeloDashboardMenu`) del renderizado DOM.

import { Game } from '../game.js';
import { CarreraStore } from '../career/store.js';
import { nivelReputacionTexto } from '../career/reputacion.js';
import { EquipoFavoritoStore, describirEquipoFavorito } from '../career/favorito_perfil.js';
import { DesafiosStore, DESAFIOS_CATALOGO } from '../career/desafios.js';
import { HistorialLocalStore } from '../perfil.js';
import { LigaCore, LigaStore } from '../liga.js';
import { CopaCore, CopaStore } from '../copa.js';
import { AuthStore } from '../settings.js';

function escHtml(s) {
    if (typeof window !== 'undefined' && typeof window.esc === 'function') return window.esc(s);
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function buscarEquipo(catalogo, id) {
    if (!id || !Array.isArray(catalogo)) return null;
    return catalogo.find((e) => e && e.id === id) || null;
}

/**
 * Construye el modelo completo del Dashboard del menú principal y badges de modos
 * a partir del estado real persistido (sin inventar datos falsos).
 */
export function construirModeloDashboardMenu({
    catalogo = [],
    liga = null,
    copa = null,
    supercopaDisponible = false,
    carrera = null,
    perfilLocal = null,
    desafiosCompletados = 0,
    totalDesafios = 5,
    favoritoId = '',
    sesionNombre = '',
    clubSeleccionadoId = '',
    esClasicoFn = null,
} = {}) {
    const fav = describirEquipoFavorito(favoritoId, catalogo);
    const clubRefId =
        (fav.elegido && fav.id) ||
        (liga && liga.miEquipo) ||
        (copa && copa.miEquipo) ||
        (carrera && carrera.clubActualId) ||
        clubSeleccionadoId ||
        (catalogo[0] && catalogo[0].id) ||
        '';
    const clubRef = buscarEquipo(catalogo, clubRefId);

    // 1. Próximo Partido (prioriza Liga activa -> Copa activa -> Supercopa lista -> Bienvenida)
    let proximoPartido = null;
    const ligaActiva = !!(liga && typeof LigaCore.terminada === 'function' && !LigaCore.terminada(liga));
    const copaActiva = !!(copa && typeof CopaCore.terminada === 'function' && !CopaCore.terminada(copa));

    if (ligaActiva) {
        const tabla = LigaCore.tabla(liga);
        const idx = tabla.findIndex((r) => r.id === liga.miEquipo);
        const fila = idx >= 0 ? tabla[idx] : { pts: 0, pj: 0, dg: 0 };
        const pos = idx >= 0 ? idx + 1 : 1;
        const fechaNum = (Number(liga.fechaActual) || 0) + 1;
        const totalFechas = Array.isArray(liga.fixture) ? liga.fixture.length : 12;
        const cru = LigaCore.partidoUsuario(liga, liga.fechaActual);
        const miEq = buscarEquipo(catalogo, liga.miEquipo);

        if (!cru || cru.libre) {
            proximoPartido = {
                tipo: 'liga_libre',
                torneo: `LIGA CHAQUITO · FECHA ${fechaNum}/${totalFechas}`,
                estadoTag: `${pos}° PUESTO · ${fila.pts} PTS`,
                titulo: 'Fecha libre para tu plantel',
                detalle: 'Simulá la jornada para conocer los resultados de tus rivales directos.',
                local: miEq,
                visitante: null,
                esClasico: false,
                ctaTexto: 'IR A LA FECHA',
                ctaAccion: 'liga',
            };
        } else {
            const eqLocal = buscarEquipo(catalogo, cru.l);
            const eqVis = buscarEquipo(catalogo, cru.v);
            const rivalId = cru.l === liga.miEquipo ? cru.v : cru.l;
            const clasico = typeof esClasicoFn === 'function' ? !!esClasicoFn(liga.miEquipo, rivalId) : false;
            proximoPartido = {
                tipo: 'liga_partido',
                torneo: `LIGA CHAQUITO · FECHA ${fechaNum}/${totalFechas}`,
                estadoTag: `${pos}° PUESTO · ${fila.pts} PTS`,
                local: eqLocal,
                visitante: eqVis,
                soyLocal: cru.l === liga.miEquipo,
                esClasico: clasico,
                ctaTexto: '▶ IR AL PARTIDO',
                ctaAccion: 'liga',
            };
        }
    } else if (copaActiva) {
        const info = CopaCore.partidoUsuarioActual(copa);
        const rNombre = (info && info.ronda && info.ronda.nombre) || 'ELIMINATORIA';
        if (info && info.partido) {
            const eqLocal = buscarEquipo(catalogo, info.partido.l);
            const eqVis = buscarEquipo(catalogo, info.partido.v);
            const rivalId = info.partido.l === copa.miEquipo ? info.partido.v : info.partido.l;
            const clasico = typeof esClasicoFn === 'function' ? !!esClasicoFn(copa.miEquipo, rivalId) : false;
            proximoPartido = {
                tipo: 'copa_partido',
                torneo: `COPA CHAQUITO · ${rNombre.toUpperCase()}`,
                estadoTag: 'ELIMINACIÓN DIRECTA',
                local: eqLocal,
                visitante: eqVis,
                soyLocal: info.partido.l === copa.miEquipo,
                esClasico: clasico,
                ctaTexto: '▶ JUGAR CRUCE',
                ctaAccion: 'copa',
            };
        } else {
            proximoPartido = {
                tipo: 'copa_en_curso',
                torneo: `COPA CHAQUITO · ${rNombre.toUpperCase()}`,
                estadoTag: 'CUADRO EN JUEGO',
                titulo: 'Seguí el cuadro de la Copa Chaquito',
                detalle: 'Revisá las llaves y avanzá hacia la Gran Final.',
                local: buscarEquipo(catalogo, copa.miEquipo),
                visitante: null,
                esClasico: false,
                ctaTexto: 'VER CUADRO',
                ctaAccion: 'copa',
            };
        }
    } else if (supercopaDisponible) {
        proximoPartido = {
            tipo: 'supercopa',
            torneo: '⭐ SUPERCOPA CHAQUITO',
            estadoTag: 'FINAL HABILITADA',
            titulo: 'Campeón de Liga vs Campeón de Copa',
            detalle: '¡Tenés desbloqueada la definición por la estrella dorada!',
            local: clubRef,
            visitante: null,
            esClasico: false,
            ctaTexto: 'DISPUTAR FINAL',
            ctaAccion: 'supercopa',
        };
    } else {
        proximoPartido = {
            tipo: 'bienvenida',
            torneo: 'TEMPORADA CHAQUITO F8',
            estadoTag: clubRef ? `CLUB: ${clubRef.corto || clubRef.nombre}` : '13 CLUBES',
            titulo: 'Cancha lista para salir a jugar',
            detalle: 'Arrancá una Liga con tabla y objetivos, jugá un amistoso rápido o retá a un rival en línea.',
            local: clubRef,
            visitante: null,
            esClasico: false,
            ctaTexto: 'INICIAR LIGA',
            ctaAccion: 'liga',
            ctaSecTexto: 'PARTIDO RÁPIDO',
            ctaSecAccion: 'solo',
        };
    }

    // 2. Resumen de carrera y rendimiento real
    const repGen = Number(carrera && carrera.reputacion && carrera.reputacion.general) || 50;
    const pal = (carrera && carrera.palmares) || { ligas: 0, copas: 0, supercopas: 0 };
    const totalTitulos = (Number(pal.ligas) || 0) + (Number(pal.copas) || 0) + (Number(pal.supercopas) || 0);
    const pj = Number(perfilLocal && perfilLocal.partidas) || 0;
    const efect = Number(perfilLocal && perfilLocal.efectividad) || 0;
    const rachaNum = Number(perfilLocal && perfilLocal.rachaActual) || 0;
    const noticiasSinLeer = Number(carrera && carrera.noticiasSinLeer) || 0;

    let resumenTemporada = { etiqueta: 'PARTIDOS', valor: `${pj} PJ`, sub: pj ? `${efect}% victorias` : 'Sin partidos aún' };
    if (ligaActiva) {
        const tabla = LigaCore.tabla(liga);
        const idx = tabla.findIndex((r) => r.id === liga.miEquipo);
        const fila = idx >= 0 ? tabla[idx] : { pts: 0, dg: 0 };
        const dgTxt = fila.dg > 0 ? `+${fila.dg}` : String(fila.dg || 0);
        resumenTemporada = {
            etiqueta: 'LIGA ACTUAL',
            valor: `${idx >= 0 ? idx + 1 : 1}° · ${fila.pts} PTS`,
            sub: `DG ${dgTxt} · Fecha ${(liga.fechaActual || 0) + 1}`,
        };
    }

    const rachaTexto = rachaNum > 0 ? `+${rachaNum} G` : rachaNum < 0 ? `${rachaNum} P` : pj > 0 ? 'Pareja' : '—';

    // 3. Última noticia real del Diario Chaquito
    const listaNoticias = carrera && Array.isArray(carrera.noticias) ? carrera.noticias : [];
    const n0 = listaNoticias[0] || null;
    const ultimaNoticia = n0
        ? {
              categoria: String(n0.categoria || 'DIARIO').toUpperCase(),
              titular: String(n0.titular || ''),
              bajada: String(n0.bajada || ''),
              destacada: !!n0.destacada,
              real: true,
          }
        : {
              categoria: 'EDITORIAL',
              titular: 'La pelota vuelve a rodar en los barrios de Chaquito',
              bajada: 'Cada partido genera crónicas reales, reputación, clásicos picantes y conferencias de prensa.',
              destacada: false,
              real: false,
          };

    // 4. Badges vivos para tarjetas de menú y selector de modos
    const badges = {
        solo: 'IA · 3 NIVELES',
        online: '1 VS 1 EN VIVO',
        liga: ligaActiva
            ? `FECHA ${(Number(liga.fechaActual) || 0) + 1}`
            : liga && LigaCore.terminada(liga)
            ? 'TERMINADA'
            : '13 EQUIPOS',
        copa: copaActiva ? 'EN CURSO' : 'ELIMINATORIA',
        supercopa: supercopaDisponible ? '¡LISTA!' : 'CAMPEONES',
        arcade: 'REGLAS LOCAS',
        desafios: `${desafiosCompletados}/${totalDesafios}`,
        historia: 'CAMPAÑA',
        mi_club: clubRef ? clubRef.corto || clubRef.siglas : 'PLANTEL',
        palmares: totalTitulos > 0 ? `${totalTitulos} 🏆` : 'RÉCORDS',
        noticias: noticiasSinLeer > 0 ? `${noticiasSinLeer} NUEVA${noticiasSinLeer === 1 ? '' : 'S'}` : 'AL DÍA',
    };

    return {
        usuario: {
            logueado: !!sesionNombre,
            nombre: sesionNombre || 'Invitado',
            favorito: fav,
            clubRef,
        },
        proximoPartido,
        resumen: {
            temporada: resumenTemporada,
            reputacion: {
                valor: repGen,
                titulo: nivelReputacionTexto(repGen),
            },
            racha: {
                valor: rachaTexto,
                positiva: rachaNum > 0,
                negativa: rachaNum < 0,
                invicto: Number(perfilLocal && perfilLocal.partidosInvicto) || 0,
                partidas: pj,
            },
            palmares: {
                total: totalTitulos,
                ligas: Number(pal.ligas) || 0,
                copas: Number(pal.copas) || 0,
                supercopas: Number(pal.supercopas) || 0,
            },
            noticiasSinLeer,
        },
        ultimaNoticia,
        badges,
    };
}

Object.assign(Game.prototype, {
    _initMenuDashboard() {
        if (this._menuDashBound) return;
        this._menuDashBound = true;

        const menu = document.getElementById('main-menu');
        if (menu) {
            menu.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-menu-go]');
                if (!btn) return;
                const accion = btn.getAttribute('data-menu-go');
                this._ejecutarAccionMenu(accion);
            });
        }

        // Si se cierra un modal (Perfil/Ajustes/Ranking) con el menú abierto, refrescar cuenta/favorito/badges
        const dialog = document.getElementById('menu-dialog');
        if (dialog && typeof MutationObserver !== 'undefined') {
            const obs = new MutationObserver(() => {
                if (!dialog.classList.contains('open') && this.menuVisible) {
                    this._renderMenuDashboard();
                }
            });
            obs.observe(dialog, { attributes: true, attributeFilter: ['class'] });
        }
    },

    _ejecutarAccionMenu(accion) {
        switch (accion) {
            case 'jugar':
                this._abrirModoJuego();
                break;
            case 'solo':
                this._elegirModoDesdeMenu('solo');
                break;
            case 'online':
                this._elegirModoDesdeMenu('online');
                break;
            case 'liga':
                if (this.liga) this.liga.abrirMenu();
                break;
            case 'copa':
                if (this.copa) this.copa.abrirMenu();
                break;
            case 'supercopa':
                if (this.supercopa) this.supercopa.abrirMenu();
                break;
            case 'arcade':
                if (typeof this._abrirModosExtra === 'function') this._abrirModosExtra('arcade');
                break;
            case 'desafios':
                if (typeof this._abrirModosExtra === 'function') this._abrirModosExtra('desafios');
                break;
            case 'historia':
                if (typeof this._abrirModosExtra === 'function') this._abrirModosExtra('historia');
                break;
            case 'mi_club':
                if (typeof this._abrirMiClub === 'function') this._abrirMiClub('menu');
                break;
            case 'palmares':
                if (typeof this._abrirMiClub === 'function') {
                    this._miClubTab = 'palmares';
                    this._abrirMiClub('menu');
                }
                break;
            case 'noticias':
                if (typeof this._abrirPantallaNoticias === 'function') this._abrirPantallaNoticias('menu');
                break;
            case 'ranking': {
                const r = document.getElementById('rank-hit');
                if (r) r.click();
                break;
            }
            case 'social': {
                const s = document.getElementById('social-hit');
                if (s) s.click();
                break;
            }
            case 'ajustes': {
                const c = document.getElementById('settings-hit');
                if (c) c.click();
                break;
            }
            case 'central': {
                const h = document.getElementById('hub-hit');
                if (h) h.click();
                break;
            }
            default:
                break;
        }
    },

    _construirDatosDashboardActual() {
        const catalogo = typeof EQUIPOS !== 'undefined' && Array.isArray(EQUIPOS) ? EQUIPOS : [];
        const ses = AuthStore.current ? AuthStore.current() : null;
        const stCar = CarreraStore.leer();
        return construirModeloDashboardMenu({
            catalogo,
            liga: (this.liga && this.liga.liga) || LigaStore.actual(),
            copa: (this.copa && this.copa.copa) || CopaStore.actual(),
            supercopaDisponible: !!(this.supercopa && this.supercopa.disponible()),
            carrera: stCar,
            perfilLocal: HistorialLocalStore.perfil(),
            desafiosCompletados: DesafiosStore.totalCompletados(),
            totalDesafios: DESAFIOS_CATALOGO.length,
            favoritoId: EquipoFavoritoStore.obtener(),
            sesionNombre: ses ? ses.nombre : '',
            clubSeleccionadoId: (this.seleccion && this.seleccion.local) || '',
            esClasicoFn: (a, b) => CarreraStore.rivalidadEntre(a, b).esClasico,
        });
    },

    _htmlEscudoMini(team) {
        if (!team || typeof this._badgeURL !== 'function') return '';
        return `<img class="md-shield" src="${this._badgeURL(team)}" alt="${escHtml(team.nombre || '')}">`;
    },

    _renderMenuDashboard() {
        this._initMenuDashboard();
        if (typeof document === 'undefined') return;
        const modelo = this._construirDatosDashboardActual();

        // Actualizar píldora de usuario en header (#social-user-label) y contador de noticias (#news-unread-pill)
        const userLbl = document.getElementById('social-user-label');
        if (userLbl) {
            userLbl.textContent = modelo.usuario.logueado ? modelo.usuario.nombre : 'PERFIL';
        }
        const favLbl = document.getElementById('menu-club-pill');
        if (favLbl) {
            if (modelo.usuario.favorito.elegido) {
                favLbl.hidden = false;
                favLbl.textContent = `★ ${modelo.usuario.favorito.corto}`;
            } else {
                favLbl.hidden = true;
            }
        }
        const unreadEl = document.getElementById('news-unread-pill');
        if (unreadEl) {
            const n = modelo.resumen.noticiasSinLeer;
            unreadEl.hidden = n <= 0;
            unreadEl.textContent = n > 9 ? '9+' : String(n);
        }

        // Actualizar todos los [data-mode-badge="..."] en #main-menu y #mode-menu
        document.querySelectorAll('[data-mode-badge]').forEach((el) => {
            const k = el.getAttribute('data-mode-badge');
            if (k && modelo.badges[k] != null) {
                el.textContent = modelo.badges[k];
            }
        });

        // Tarjeta de Próximo Partido (se renderiza en PC dashboard y opcionalmente en móvil si hay torneo activo)
        const pp = modelo.proximoPartido;
        let htmlMatch = '';
        if (pp.local && pp.visitante) {
            htmlMatch = `
                <div class="md-match-card ${pp.esClasico ? 'is-clasico' : ''}">
                    <div class="md-match-top">
                        <span class="ui-badge gold">${escHtml(pp.torneo)}</span>
                        <span class="ui-badge ${pp.esClasico ? 'red' : 'muted'}">${pp.esClasico ? '🔥 CLÁSICO' : escHtml(pp.estadoTag)}</span>
                    </div>
                    <div class="md-versus">
                        <div class="md-team ${pp.soyLocal ? 'mine' : ''}">
                            ${this._htmlEscudoMini(pp.local)}
                            <span class="md-team-name">${escHtml(pp.local.corto || pp.local.nombre)}</span>
                            <small>${pp.soyLocal ? 'TU CLUB · LOCAL' : 'LOCAL'}</small>
                        </div>
                        <div class="md-vs-badge">VS</div>
                        <div class="md-team ${!pp.soyLocal ? 'mine' : ''}">
                            ${this._htmlEscudoMini(pp.visitante)}
                            <span class="md-team-name">${escHtml(pp.visitante.corto || pp.visitante.nombre)}</span>
                            <small>${!pp.soyLocal ? 'TU CLUB · VISITA' : 'VISITANTE'}</small>
                        </div>
                    </div>
                    <div class="md-match-actions">
                        <button type="button" class="ui-btn" data-menu-go="${escHtml(pp.ctaAccion)}">${escHtml(pp.ctaTexto)}</button>
                    </div>
                </div>
            `;
        } else {
            htmlMatch = `
                <div class="md-match-card welcome">
                    <div class="md-match-top">
                        <span class="ui-badge gold">${escHtml(pp.torneo)}</span>
                        <span class="ui-badge muted">${escHtml(pp.estadoTag)}</span>
                    </div>
                    <div class="md-welcome-body">
                        ${pp.local ? this._htmlEscudoMini(pp.local) : ''}
                        <div class="md-welcome-copy">
                            <h3>${escHtml(pp.titulo)}</h3>
                            <p>${escHtml(pp.detalle)}</p>
                        </div>
                    </div>
                    <div class="md-match-actions">
                        <button type="button" class="ui-btn" data-menu-go="${escHtml(pp.ctaAccion)}">${escHtml(pp.ctaTexto)}</button>
                        ${pp.ctaSecAccion ? `<button type="button" class="ui-btn ui-btn-secondary" data-menu-go="${escHtml(pp.ctaSecAccion)}">${escHtml(pp.ctaSecTexto)}</button>` : ''}
                    </div>
                </div>
            `;
        }

        const dashEl = document.getElementById('menu-dashboard');
        if (dashEl) {
            const r = modelo.resumen;
            const n = modelo.ultimaNoticia;
            const rachaCls = r.racha.positiva ? 'win' : r.racha.negativa ? 'loss' : '';
            dashEl.innerHTML = `
                ${htmlMatch}
                <div class="md-stats-grid">
                    <div class="ui-stat-card gold">
                        <span class="stat-label">${escHtml(r.temporada.etiqueta)}</span>
                        <b class="stat-value">${escHtml(r.temporada.valor)}</b>
                        <small class="md-stat-sub">${escHtml(r.temporada.sub)}</small>
                    </div>
                    <div class="ui-stat-card ${rachaCls}">
                        <span class="stat-label">RACHA ACTUAL</span>
                        <b class="stat-value">${escHtml(r.racha.valor)}</b>
                        <small class="md-stat-sub">${r.racha.invicto > 0 ? `${r.racha.invicto} sin perder` : `${r.racha.partidas} jugados`}</small>
                    </div>
                    <div class="ui-stat-card">
                        <span class="stat-label">REPUTACIÓN</span>
                        <b class="stat-value">${r.reputacion.valor}/100</b>
                        <small class="md-stat-sub">${escHtml(r.reputacion.titulo)}</small>
                    </div>
                </div>
                <button type="button" class="md-news-card" data-menu-go="noticias">
                    <div class="md-news-top">
                        <span class="ui-badge ${n.destacada ? 'gold' : ''}">📰 ${escHtml(n.categoria)}</span>
                        ${r.noticiasSinLeer > 0 ? `<span class="ui-badge green">${r.noticiasSinLeer} SIN LEER</span>` : '<span class="md-news-link">Leer Diario →</span>'}
                    </div>
                    <strong class="md-news-title">${escHtml(n.titular)}</strong>
                    <p class="md-news-lead">${escHtml(n.bajada)}</p>
                </button>
            `;
        }

        // En móvil, mostrar tarjeta compacta de Próximo Partido solo si hay competición activa (Liga/Copa/Supercopa)
        const mobMatchEl = document.getElementById('menu-mobile-next');
        if (mobMatchEl) {
            if (pp.tipo !== 'bienvenida') {
                mobMatchEl.hidden = false;
                mobMatchEl.innerHTML = htmlMatch;
            } else {
                mobMatchEl.hidden = true;
                mobMatchEl.innerHTML = '';
            }
        }
    },
});
