import { Game } from '../game.js';
import { obtenerPaletaAccesible } from '../career/accesibilidad.js';
import { visualDeSkin } from '../assets/skins.js';

/**
 * Caché global de cuadros compuestos por jugador:
 *   clave = `${skinKey}|${gkSide}|${frameName}|${tintColor || ''}`
 * Cada entrada es un pequeño <canvas> offscreen ya pintado con el sprite base,
 * tintado opcional y los detalles pixel-art propios del jugador (pelo, vincha,
 * cinta de capitán, muñequeras, guantes y botines), para que en 60 FPS cada
 * jugador haga un único `ctx.drawImage(...)` sin recomponer píxeles por frame.
 */
export const PLAYER_RENDER_CACHE = new Map();
const MAX_PLAYER_RENDER_CACHE = 1600;

export function limpiarPlayerRenderCache() {
    PLAYER_RENDER_CACHE.clear();
}

function hexARgb(hex) {
    if (typeof hex !== 'string') return null;
    const s = hex.trim().replace(/^#/, '');
    if (s.length === 3) {
        return [
            parseInt(s[0] + s[0], 16) || 0,
            parseInt(s[1] + s[1], 16) || 0,
            parseInt(s[2] + s[2], 16) || 0,
        ];
    }
    if (s.length >= 6) {
        return [
            parseInt(s.slice(0, 2), 16) || 0,
            parseInt(s.slice(2, 4), 16) || 0,
            parseInt(s.slice(4, 6), 16) || 0,
        ];
    }
    return null;
}

function esPixelPiel(r, g, b) {
    return (
        r >= 205 &&
        g >= 100 &&
        g <= 195 &&
        b >= 65 &&
        b <= 160 &&
        r - b >= 68 &&
        r - g >= 45
    );
}

function clampByte(v) {
    return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function pintarCapasPixelJugador(tctx, frameName, f, vis, isGK) {
    if (!vis || f.w < 16 || f.h < 16) return;
    const fn = String(frameName || '');
    const esEspalda = fn.startsWith('U_');
    const esBarrida = fn.startsWith('SL_');
    const esVueloGK = isGK && fn !== 'GK_stand' && fn !== 'GK_ready';

    let usoPixelExacto = false;
    if (typeof tctx.getImageData === 'function' && typeof tctx.putImageData === 'function' && !esVueloGK) {
        try {
            const imgData = tctx.getImageData(0, 0, f.w, f.h);
            const d = imgData.data;
            const w = f.w;
            const h = f.h;

            // 1) Pelo pixel-art en 3 tonos reales (respeta intactos a Fabri, Mariano y Reta con dibujo propio en atlas)
            if (vis.peloEstilo && vis.peloEstilo !== 'propio_atlas' && vis.peloColor) {
                const rgbBase =
                    vis.peloEstilo === 'calvo'
                        ? [244, 152, 114]
                        : hexARgb(vis.peloColor);
                if (rgbBase) {
                    const crownTop = 6;
                    const crownBot = Math.min(h - 1, isGK ? 22 : 27);
                    const xMinC = esBarrida ? 6 : 10;
                    const xMaxC = esBarrida ? Math.min(w - 4, 80) : w - 10;
                    const muestra = [];
                    let minLum = 255;
                    let maxLum = 0;

                    for (let y = crownTop; y <= crownBot; y++) {
                        for (let x = xMinC; x < xMaxC; x++) {
                            const i = (y * w + x) * 4;
                            if (d[i + 3] <= 128) continue;
                            const r = d[i], g = d[i + 1], b = d[i + 2];
                            const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
                            if (mx <= 10 || esPixelPiel(r, g, b)) continue;
                            const lum = r * 0.299 + g * 0.587 + b * 0.114;
                            if (lum < minLum) minLum = lum;
                            if (lum > maxLum) maxLum = lum;
                            let visto = false;
                            for (let k = 0; k < muestra.length; k++) {
                                const c = muestra[k];
                                if (Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(b - c[2]) <= 12) {
                                    visto = true;
                                    break;
                                }
                            }
                            if (!visto && muestra.length < 20) muestra.push([r, g, b]);
                        }
                    }

                    if (muestra.length > 0) {
                        const [br, bg, bb] = rgbBase;
                        const sombra = [clampByte(br * 0.74), clampByte(bg * 0.71), clampByte(bb * 0.66)];
                        const medio = [br, bg, bb];
                        const luz = [
                            clampByte(br * 1.15 + 28),
                            clampByte(bg * 1.14 + 24),
                            clampByte(bb * 1.08 + 16),
                        ];
                        const crestaLuz = [
                            clampByte(br * 1.22 + 40),
                            clampByte(bg * 1.20 + 34),
                            clampByte(bb * 1.12 + 22),
                        ];
                        const spanLum = Math.max(10, maxLum - minLum);
                        const maxHeadY = esEspalda
                            ? Math.min(h - 1, 64)
                            : isGK
                            ? Math.min(h - 1, 31)
                            : esBarrida
                            ? Math.min(h - 1, 56)
                            : Math.min(h - 1, 54);
                        const maxHeadX = esBarrida ? Math.min(w, 82) : w;
                        const cxHead = esBarrida ? 38 : f.px || Math.round(w / 2);

                        const vinchaRgb =
                            vis.accesorio === 'vincha' && vis.accesorioColor && !esBarrida
                                ? hexARgb(vis.accesorioColor)
                                : null;

                        for (let y = 5; y <= maxHeadY; y++) {
                            for (let x = 0; x < maxHeadX; x++) {
                                const i = (y * w + x) * 4;
                                if (d[i + 3] <= 128) continue;
                                const r = d[i], g = d[i + 1], b = d[i + 2];
                                const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
                                if (mx <= 10 || esPixelPiel(r, g, b)) continue;

                                let esPelo = false;
                                for (let k = 0; k < muestra.length; k++) {
                                    const c = muestra[k];
                                    if (Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(b - c[2]) <= 68) {
                                        esPelo = true;
                                        break;
                                    }
                                }
                                if (!esPelo) continue;

                                // Vincha pixel-art integrada sobre la frente/cabello
                                if (vinchaRgb && y >= 25 && y <= 28) {
                                    const esSombraVincha = y === 28;
                                    d[i] = esSombraVincha ? clampByte(vinchaRgb[0] * 0.8) : vinchaRgb[0];
                                    d[i + 1] = esSombraVincha ? clampByte(vinchaRgb[1] * 0.8) : vinchaRgb[1];
                                    d[i + 2] = esSombraVincha ? clampByte(vinchaRgb[2] * 0.8) : vinchaRgb[2];
                                    continue;
                                }

                                const lum = r * 0.299 + g * 0.587 + b * 0.114;
                                const t = (lum - minLum) / spanLum;
                                let tono = t < 0.34 ? sombra : t > 0.70 ? luz : medio;

                                if (vis.peloEstilo === 'cresta' && Math.abs(x - cxHead) <= 4 && y <= 26) {
                                    tono = crestaLuz;
                                } else if (vis.peloEstilo === 'rapado' && y >= 26) {
                                    // Degradado rapado: mezcla sutil con piel en los laterales bajos
                                    tono = [
                                        clampByte(tono[0] * 0.58 + 242 * 0.42),
                                        clampByte(tono[1] * 0.58 + 148 * 0.42),
                                        clampByte(tono[2] * 0.58 + 110 * 0.42),
                                    ];
                                }

                                d[i] = tono[0];
                                d[i + 1] = tono[1];
                                d[i + 2] = tono[2];
                            }
                        }

                        // Barba pixel-art sutil en mentón para jugadores con estilo 'barba' (solo vista frontal/lateral)
                        if (vis.peloEstilo === 'barba' && !esEspalda && !esBarrida && !isGK) {
                            const yB0 = Math.min(h - 1, 41);
                            const yB1 = Math.min(h - 1, 46);
                            for (let y = yB0; y <= yB1; y++) {
                                for (let x = Math.max(4, cxHead - 9); x <= Math.min(w - 5, cxHead + 9); x++) {
                                    const i = (y * w + x) * 4;
                                    if (d[i + 3] <= 128) continue;
                                    const r = d[i], g = d[i + 1], b = d[i + 2];
                                    if (!esPixelPiel(r, g, b)) continue;
                                    const esBordeMenton = y >= yB1 - 1 || Math.abs(x - cxHead) >= 7;
                                    if (!esBordeMenton && y < yB1 - 1) continue;
                                    d[i] = clampByte(sombra[0] * 0.62 + r * 0.38);
                                    d[i + 1] = clampByte(sombra[1] * 0.62 + g * 0.38);
                                    d[i + 2] = clampByte(sombra[2] * 0.62 + b * 0.38);
                                }
                            }
                        }
                    }
                }
            } else if (vis.accesorio === 'vincha' && vis.accesorioColor && !esBarrida) {
                const vinchaRgb = hexARgb(vis.accesorioColor);
                if (vinchaRgb) {
                    for (let y = 25; y <= 28 && y < h; y++) {
                        for (let x = 14; x < w - 14; x++) {
                            const i = (y * w + x) * 4;
                            if (d[i + 3] <= 128) continue;
                            const r = d[i], g = d[i + 1], b = d[i + 2];
                            const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
                            if (mx <= 10 || esPixelPiel(r, g, b)) continue;
                            d[i] = vinchaRgb[0];
                            d[i + 1] = vinchaRgb[1];
                            d[i + 2] = vinchaRgb[2];
                        }
                    }
                }
            }

            // 2) Botines pixel-art en los pies (sin pintar contorno negro ni piel)
            if (vis.botinesColor && !esBarrida) {
                const bootRgb = hexARgb(vis.botinesColor);
                if (bootRgb) {
                    const yStart = Math.max(0, h - 8);
                    for (let y = yStart; y < h; y++) {
                        for (let x = 0; x < w; x++) {
                            const i = (y * w + x) * 4;
                            if (d[i + 3] <= 128) continue;
                            const r = d[i], g = d[i + 1], b = d[i + 2];
                            const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
                            if (mx <= 12 || esPixelPiel(r, g, b)) continue;
                            const k = y >= h - 3 ? 0.78 : 1.0;
                            d[i] = clampByte(bootRgb[0] * k);
                            d[i + 1] = clampByte(bootRgb[1] * k);
                            d[i + 2] = clampByte(bootRgb[2] * k);
                        }
                    }
                }
            }

            tctx.putImageData(imgData, 0, 0);
            usoPixelExacto = true;
        } catch (_e) {
            usoPixelExacto = false;
        }
    }

    tctx.save();
    tctx.globalCompositeOperation = 'source-atop';
    const esTumbado = f.h < 92;

    if (!usoPixelExacto && !esTumbado) {
        if (vis.peloEstilo && vis.peloEstilo !== 'propio_atlas' && vis.peloColor) {
            tctx.fillStyle = vis.peloColor;
            tctx.globalAlpha = 0.72;
            tctx.fillRect(0, 6, f.w, Math.round(f.h * 0.28));
        }
        if (vis.botinesColor) {
            tctx.globalAlpha = 0.72;
            tctx.fillStyle = vis.botinesColor;
            tctx.fillRect(0, Math.max(0, f.h - 7), f.w, 7);
        }
    }

    // 3) Cinta de capitán en la manga
    if (vis.cintaCapitan && !isGK && !esTumbado) {
        tctx.globalAlpha = 0.90;
        tctx.fillStyle = vis.accesorioColor || '#ffd700';
        const armY = Math.round(f.h * 0.52);
        tctx.fillRect(Math.max(0, Math.round(f.px - 22)), armY, 9, 4);
    }

    // 4) Muñequeras o guantes personalizados de arquero
    if (isGK && vis.guantesColor) {
        tctx.globalAlpha = 0.45;
        tctx.fillStyle = vis.guantesColor;
        const gy = Math.round(f.h * 0.42);
        tctx.fillRect(0, gy, Math.round(f.w * 0.26), Math.round(f.h * 0.22));
        tctx.fillRect(Math.round(f.w * 0.74), gy, Math.round(f.w * 0.26), Math.round(f.h * 0.22));
    } else if (vis.accesorio === 'munequera' && vis.accesorioColor && !esTumbado) {
        tctx.globalAlpha = 0.85;
        tctx.fillStyle = vis.accesorioColor;
        const wy = Math.round(f.h * 0.58);
        tctx.fillRect(Math.max(0, Math.round(f.px - 24)), wy, 7, 3);
        tctx.fillRect(Math.min(f.w - 7, Math.round(f.px + 17)), wy, 7, 3);
    }

    tctx.restore();
}

// Game — dibujo de mundo (jugadores, pelota, barras) optimizado con PLAYER_RENDER_CACHE.
Object.assign(Game.prototype, {
    _resolverKitJugador(p, A, atlas) {
        const fallbackTeam = p.isGK
            ? (p.team === 'local' ? 'gk_local' : 'gk_rival')
            : (p.team === 'rival' ? 'rival' : 'local');
        const candidatos = [
            p.skin,
            p.kitName,
            !p.isGK ? p.kitEquipo : null,
            fallbackTeam,
        ];
        let elegidoKey = fallbackTeam;
        for (let i = 0; i < candidatos.length; i++) {
            const k = candidatos[i];
            if (k && A.kits[k]) {
                elegidoKey = k;
                break;
            }
        }
        let kit = A.kits[elegidoKey] || A.kits[fallbackTeam];
        let rowY = kit.y;
        if (p.isGK && p.team === 'rival' && Number.isFinite(kit.yRival)) {
            rowY = kit.yRival;
        }
        const g = A.groups[kit.group];
        if (g._alto === undefined) {
            let maxH = 0;
            const vals = Object.values(g.frames);
            for (let i = 0; i < vals.length; i++) {
                const yh = vals[i].y + vals[i].h;
                if (yh > maxH) maxH = yh;
            }
            g._alto = maxH;
        }
        if (rowY + g._alto > atlas.height) {
            const safeKey = !p.isGK && p.kitEquipo && A.kits[p.kitEquipo] ? p.kitEquipo : fallbackTeam;
            elegidoKey = safeKey;
            kit = A.kits[safeKey];
            rowY = kit.y;
        }
        return { kitKey: elegidoKey, kit, rowY };
    },

    _obtenerSpriteJugadorCacheado(atlas, kitKey, rowY, frameName, f, tintColor, vis, isGK, team) {
        if (typeof document === 'undefined') return null;
        const gkTag = isGK ? (team === 'rival' ? 'R' : 'L') : 'P';
        const cacheKey = `${kitKey}|${gkTag}|${frameName}|${tintColor || ''}`;
        const hit = PLAYER_RENDER_CACHE.get(cacheKey);
        if (hit) return hit;

        if (!vis && !tintColor) return null; // camino directo desde atlas sin necesidad de canvas extra

        if (PLAYER_RENDER_CACHE.size >= MAX_PLAYER_RENDER_CACHE) {
            PLAYER_RENDER_CACHE.clear();
        }
        const c = document.createElement('canvas');
        c.width = f.w;
        c.height = f.h;
        const cctx = c.getContext('2d');
        cctx.imageSmoothingEnabled = false;
        cctx.drawImage(atlas, f.x, f.y + rowY, f.w, f.h, 0, 0, f.w, f.h);

        if (tintColor) {
            cctx.globalCompositeOperation = 'source-atop';
            cctx.fillStyle = tintColor;
            cctx.fillRect(0, 0, f.w, f.h);
            cctx.globalCompositeOperation = 'source-over';
        }
        if (vis) {
            pintarCapasPixelJugador(cctx, frameName, f, vis, isGK);
        }
        PLAYER_RENDER_CACHE.set(cacheKey, c);
        return c;
    },

    /**
     * Dibuja la previsualización nítida de un jugador personalizado sobre un <canvas> de UI
     * (Selector de Plantel, Ficha de Jugador, Mi Club o Duelo Pre-Partido).
     */
    _drawPlayerSpritePreview(canvas, perfilOJugador, equipo = null) {
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        this._drawPlayerPortraitInCtx(ctx, perfilOJugador, equipo, canvas.width / 2, canvas.height - 2, canvas.height - 8);
    },

    /**
     * Dibuja un retrato cuerpo entero cacheado directamente sobre un contexto 2D (ej. Pre-Partido en cancha)
     * con fallback automático si el atlas aún no cargó.
     */
    _drawPlayerPortraitInCtx(ctx, perfilOJugador, equipo, cx, bottomY, targetH = 84) {
        if (!ctx || !perfilOJugador) return false;
        const A = typeof SPRITE_ATLAS !== 'undefined' ? SPRITE_ATLAS : null;
        const atlas = this.assets && this.assets.atlas;
        if (!A || !atlas || !atlas.width) return false;

        const isGK = perfilOJugador.slot === 'gk' || perfilOJugador.puesto === 'ARQUERO' || !!perfilOJugador.isGK;
        const fakeP = {
            isGK,
            team: 'local',
            skin: perfilOJugador.skin || null,
            kitName: perfilOJugador.skin || (equipo ? equipo.kit : 'local'),
            kitEquipo: equipo ? equipo.kit : 'local',
        };
        const { kitKey, kit, rowY } = this._resolverKitJugador(fakeP, A, atlas);
        const frames = A.groups[kit.group].frames;
        const frameName = isGK ? 'GK_stand' : 'P_idle';
        const f = frames[frameName];
        if (!f) return false;

        const vis = perfilOJugador.visual || visualDeSkin(kitKey);
        const cached = this._obtenerSpriteJugadorCacheado(atlas, kitKey, rowY, frameName, f, null, vis, isGK, 'local');
        const esc = (vis && vis.escala) || 1;
        const k = (targetH / f.h) * Math.min(1.04, esc);
        const dw = Math.round(f.w * k);
        const dh = Math.round(f.h * k);
        const dx = Math.round(cx - dw / 2);
        const dy = Math.round(bottomY - dh);

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (cached) {
            ctx.drawImage(cached, 0, 0, f.w, f.h, dx, dy, dw, dh);
        } else {
            ctx.drawImage(atlas, f.x, f.y + rowY, f.w, f.h, dx, dy, dw, dh);
        }
        ctx.restore();
        return true;
    },

    _drawShotAimArrow(ctx) {
        const p = this.player;
        const ball = this.ball;
        if (!p || !ball || !p.shotCharging || !p.hasBall || ball.owner !== p) return;
        if (!this.gestor || this.gestor.estado !== EstadoPartido.EN_JUEGO) return;

        // Misma lógica escalar sin allocaciones que Jugador.patear()
        const goalX = CONFIG.WIDTH / 2;
        const goalY = p.team === 'local'
            ? CONFIG.GOAL_NORTH.y + CONFIG.GOAL_NORTH.h / 2
            : CONFIG.GOAL_SOUTH.y + CONFIG.GOAL_SOUTH.h / 2;
        let gdx = goalX - p.pos.x;
        let gdy = goalY - p.pos.y;
        const glen = Math.hypot(gdx, gdy) || 1;
        gdx /= glen;
        gdy /= glen;

        let ax = p.facing.x;
        let ay = p.facing.y;
        const alen = Math.hypot(ax, ay);
        if (alen < 0.1) { ax = gdx; ay = gdy; }
        else { ax /= alen; ay /= alen; }

        let dirX = ax * 0.32 + gdx * 0.68;
        let dirY = ay * 0.32 + gdy * 0.68;
        const dlen = Math.hypot(dirX, dirY) || 1;
        dirX /= dlen;
        dirY /= dlen;

        const charge = Math.max(0, Math.min(1, p.shotCharge / p.shotChargeMax));
        const len = 28 + charge * 42;
        const bx = ball.pos.x, by = ball.pos.y;
        const ex = bx + dirX * len, ey = by + dirY * len;

        ctx.save();
        ctx.globalAlpha = 0.55 + charge * 0.4;
        ctx.strokeStyle = charge > 0.95 ? '#ff4545' : '#ffcc00';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx + dirX * (ball.radius + 4), by + dirY * (ball.radius + 4));
        ctx.lineTo(ex, ey);
        ctx.stroke();

        const ang = Math.atan2(dirY, dirX);
        const ah = 9 + charge * 4;
        ctx.fillStyle = charge > 0.95 ? '#ff4545' : '#ffcc00';
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - Math.cos(ang - 0.45) * ah, ey - Math.sin(ang - 0.45) * ah);
        ctx.lineTo(ex - Math.cos(ang + 0.45) * ah, ey - Math.sin(ang + 0.45) * ah);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = charge > 0.95 ? '#ff4545' : '#ffe36b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, ball.radius + 5 + charge * 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
        ctx.stroke();
        ctx.restore();
    },

    _drawBall(ctx, ballOverride) {
        const b = ballOverride || this.ball;
        if (!b) return;
        const z = Math.max(0, b.z || 0);
        const alto = Math.min(1, z / 60);
        ctx.fillStyle = 'rgba(0,0,0,' + (0.35 - alto * 0.17).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(b.pos.x, b.pos.y + 4, b.radius * (0.9 - alto * 0.3), b.radius * (0.4 - alto * 0.12), 0, 0, Math.PI * 2);
        ctx.fill();
        const bx = b.pos.x, by = b.pos.y - z;
        const bs = this.fx ? this.fx.ballStretch() : null;
        if (bs) {
            ctx.save();
            ctx.translate(bx, by);
            ctx.rotate(bs.angle);
            ctx.scale(bs.sx, bs.sy);
            ctx.rotate(-bs.angle);
            ctx.translate(-bx, -by);
        }
        ctx.beginPath();
        ctx.arc(bx, by, b.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#f5f5f5';
        ctx.fill();
        ctx.strokeStyle = '#222';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.save();
        ctx.beginPath();
        ctx.arc(bx, by, b.radius - 0.8, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(bx, by);
        ctx.rotate(Math.atan2(b.vel.y, b.vel.x) + (this.fx ? this.fx.ballSpin : 0));
        ctx.fillStyle = '#252b32';
        ctx.beginPath();
        ctx.moveTo(-2, -8); ctx.lineTo(3, -5); ctx.lineTo(2, -1);
        ctx.lineTo(-3, 1); ctx.lineTo(-6, -3); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(5, 1); ctx.lineTo(8, 4); ctx.lineTo(4, 8);
        ctx.lineTo(0, 5); ctx.lineTo(1, 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#38a9e8';
        ctx.beginPath(); ctx.arc(-5, 5, 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(3, -7); ctx.lineTo(7, -5); ctx.lineTo(5, -2); ctx.closePath(); ctx.fill();
        ctx.restore();
        if (bs) ctx.restore();
    },

    _drawPlayer(ctx, p) {
        if (!p) return;
        const A = (typeof SPRITE_ATLAS !== 'undefined') ? SPRITE_ATLAS : null;
        const atlas = this.assets.atlas;
        if (!A || !atlas || !atlas.width) return this._drawPlayerLegacy(ctx, p);

        const { kitKey, kit, rowY } = this._resolverKitJugador(p, A, atlas);
        const frames = A.groups[kit.group].frames;
        const anims = A.anims[kit.group];
        const X = this.fx ? this.fx.playerPose(p) : null;
        const viewDir = (X && X.view) ? X.view.dir : p.animDir;
        const isSide = viewDir === 'side';

        let frameName;
        if (X && X.frameName && frames[X.frameName]) {
            frameName = X.frameName;
        } else if (X && X.slide && anims.slide) {
            frameName = anims.slide[Math.min(anims.slide.length - 1, Math.floor(X.slide.prog * anims.slide.length))];
        } else if (p.isGK && anims[p.gkAction]) {
            const actionFrames = anims[p.gkAction];
            const progress = p.gkActionTimer > 0 ? 1 - p.gkActionTimer / (p.gkAction === 'catch' ? 0.34 : 0.48) : 0;
            frameName = actionFrames[Math.min(actionFrames.length - 1, Math.floor(progress * actionFrames.length))];
        } else if (p.isSliding && anims.slide) {
            const prog = 1 - Math.max(0, p.slideTimer) / CONFIG.SLIDE_DURATION;
            frameName = anims.slide[Math.min(anims.slide.length - 1, Math.floor(prog * anims.slide.length))];
        } else if (p.kickTimer > 0 && isSide && anims.kick_side) {
            frameName = anims.kick_side[0];
        } else {
            const list = anims[`${viewDir}_${p.moving ? 'run' : 'idle'}`] || anims.down_idle;
            frameName = list[p.moving ? p.animFrame % list.length : 0];
        }
        const f = frames[frameName] || frames[anims.down_idle[0]];

        const vis = (p.profile && p.profile.visual) || visualDeSkin(kitKey);
        const escPerfil = (vis && vis.escala) || 1;
        const S = (A.scale || CONFIG.SPRITE_SCALE) * escPerfil;
        const t = p.animClock;
        const footY = p.pos.y + 4;

        let bob = p.moving
            ? -Math.abs(Math.sin(t * (p.sprinting ? 22 : 15))) * 2.4
            : Math.sin(t * 2.2) * 0.6;
        const dirSign = p.facing.x >= 0 ? 1 : -1;
        let angle = p.moving ? (p.sprinting ? 0.09 : 0.03) * dirSign * (isSide ? 1 : 0.6) : 0;
        let flip = isSide && ((X && X.view) ? X.view.flip : p.flipX);
        if (p.isGK && p.gkAction.startsWith('dive')) flip = p.gkDiveDir < 0;
        let sx = 1, sy = 1, dy = 0;

        if (p.kickTimer > 0 && !isSide) {
            const k = p.kickTimer / CONFIG.KICK_ANIM_SEC;
            sx = 1 + 0.12 * k;
            sy = 1 - 0.08 * k;
        }
        if (p.isSliding && anims.slide) {
            flip = p.facing.x < 0;
            angle = Math.atan2(p.facing.y, Math.abs(p.facing.x));
            bob = 0;
        }

        let px = p.pos.x, shadowK = 1;
        if (X) {
            bob *= X.bobMul; angle += X.angle; sx *= X.sx; sy *= X.sy; dy += X.dy; px += X.dx; shadowK = X.shadow;
            if (X.flipToggle && isSide) flip = !flip;
            if (X.slide) { flip = X.slide.dir < 0; angle = X.angle; bob = 0; }
        }

        if (p.headTimer > 0) {
            const salto = Math.sin((1 - p.headTimer / 0.30) * Math.PI);
            dy -= salto * 9;
            shadowK = Math.min(shadowK, 1 - 0.3 * salto);
        }

        const poseCeleb =
            typeof this._obtenerPoseCelebracionJugador === 'function'
                ? this._obtenerPoseCelebracionJugador(p)
                : null;
        if (poseCeleb) {
            px += poseCeleb.offsetX || 0;
            dy += poseCeleb.offsetY || 0;
            angle += poseCeleb.rotacion || 0;
            sx *= poseCeleb.escala || 1;
            sy *= poseCeleb.escala || 1;
            if (poseCeleb.auraDorada) {
                ctx.save();
                ctx.fillStyle = 'rgba(255, 204, 0, 0.28)';
                ctx.beginPath();
                ctx.arc(px, p.pos.y - 12 + dy, 20, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        const paletaA11y = obtenerPaletaAccesible(this.prefs);
        if (paletaA11y.marcadorAnilloRival && !(typeof this._enReplayActivo === 'function' && this._enReplayActivo())) {
            const soyVis = this.enLinea && this.rolEnLinea === 'Visitante';
            const esAliado = soyVis ? p.team === 'rival' : p.team === 'local';
            ctx.save();
            ctx.strokeStyle = esAliado ? paletaA11y.localColor : paletaA11y.rivalColor;
            ctx.lineWidth = 2;
            if (!esAliado) ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.ellipse(px, p.pos.y + 4, 15, 6, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        if (!(typeof this._enReplayActivo === 'function' && this._enReplayActivo()) && this._esMiJugador(p)) {
            this._drawPlayerIndicator(ctx, p, paletaA11y);
        }

        if (p.hitSquash > 0) {
            const k = Math.min(1, p.hitSquash / 0.14);
            sx *= 1 + 0.10 * k;
            sy *= 1 - 0.08 * k;
            bob += 0.6 * k;
        }

        ctx.fillStyle = `rgba(0,0,0,${(0.28 * shadowK).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(px, p.pos.y + 4, Math.max(1, ((p.isSliding || (X && X.slide)) ? 17 : 12) + bob * 0.5) * (0.75 + 0.25 * shadowK), 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        const densidadCalidad = (this._calidadGrafica && this._calidadGrafica.factorParticulas) != null
            ? this._calidadGrafica.factorParticulas
            : 1;
        if (p.moving && p.sprinting && densidadCalidad >= 0.45) {
            const len = Math.hypot(p.vel.x, p.vel.y) || 1;
            const bx = -p.vel.x / len, by = -p.vel.y / len;
            ctx.fillStyle = 'rgba(230,230,210,0.22)';
            ctx.beginPath(); ctx.arc(p.pos.x + bx * 9, p.pos.y + 3 + by * 6, 3.2, 0, Math.PI * 2); ctx.fill();
            if (densidadCalidad >= 0.75) {
                ctx.fillStyle = 'rgba(230,230,210,0.12)';
                ctx.beginPath(); ctx.arc(p.pos.x + bx * 17, p.pos.y + 3 + by * 11, 2.2, 0, Math.PI * 2); ctx.fill();
            }
        }

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(Math.round(px), Math.round(footY + bob + dy));
        ctx.rotate(angle);
        ctx.scale(flip ? -sx : sx, sy);
        if (p.hitFlash > 0) ctx.globalAlpha = 0.82 + 0.18 * Math.sin(performance.now() / 40);

        const tintColor =
            !p.isGK && this._mismoEquipoOnline() && p.team === 'rival'
                ? 'rgba(8,10,40,0.45)'
                : !p.isGK && p.altKitTint
                ? p.altKitTint
                : null;

        const cachedSprite = this._obtenerSpriteJugadorCacheado(
            atlas,
            kitKey,
            rowY,
            frameName,
            f,
            tintColor,
            vis,
            p.isGK,
            p.team
        );

        if (cachedSprite) {
            ctx.drawImage(cachedSprite, 0, 0, f.w, f.h, -f.px * S, -f.py * S, f.w * S, f.h * S);
        } else {
            ctx.drawImage(atlas, f.x, f.y + rowY, f.w, f.h, -f.px * S, -f.py * S, f.w * S, f.h * S);
        }

        if (p.hitFlash > 0) {
            ctx.globalCompositeOperation = 'source-atop';
            ctx.fillStyle = 'rgba(255,230,120,0.12)';
            ctx.fillRect(-f.px * S, -f.py * S, f.w * S, f.h * S);
            ctx.globalCompositeOperation = 'source-over';
        }
        ctx.restore();

        if (p.isGK) {
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.fillRect(p.pos.x - 10, p.pos.y + 8, 20, 10);
            ctx.fillStyle = '#ffcc00';
            ctx.font = 'bold 8px Courier New';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('GK', p.pos.x, p.pos.y + 13);
        }
    },

    _drawPlayerLegacy(ctx, p) {
        let img = null;
        if (p.team === 'local') {
            if (p.isGK) {
                img = this.assets.blue_gk || this.assets.blue_front;
            } else {
                const ax = Math.abs(p.facing.x), ay = Math.abs(p.facing.y);
                if (ay >= ax) {
                    img = (p.facing.y < 0) ? (this.assets.blue_back || this.assets.blue_front)
                                           : (this.assets.blue_front || this.assets.blue_front2);
                } else {
                    img = this.assets.blue_front2 || this.assets.blue_front;
                }
            }
        } else {
            if (p.isGK) {
                img = this.assets.red_front2 || this.assets.red_front;
            } else {
                img = this.assets.red_front || this.assets.red_front2 || this.assets.red_side;
            }
        }

        const drawH = p.isGK ? 66 : 62;
        const drawW = img ? (img.width / img.height) * drawH : 40;
        const drawX = p.pos.x - drawW / 2;
        const drawY = p.pos.y - drawH + 6;

        if (this._esMiJugador(p)) this._drawPlayerIndicator(ctx, p);

        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(p.pos.x, p.pos.y + 3, drawW * 0.28, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        if (img && img.width) {
            ctx.drawImage(img, drawX, drawY, drawW, drawH);
        } else {
            ctx.beginPath();
            ctx.arc(p.pos.x, p.pos.y - 14, 13, 0, Math.PI * 2);
            ctx.fillStyle = p.team === 'local' ? '#1a6aff' : '#e63939';
            ctx.fill();
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        if (p.isGK) {
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.fillRect(p.pos.x - 10, p.pos.y + 6, 20, 10);
            ctx.fillStyle = '#ffcc00';
            ctx.font = 'bold 8px Courier New';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('GK', p.pos.x, p.pos.y + 11);
        }

        if (p.isSliding) {
            ctx.strokeStyle = 'rgba(255, 220, 80, 0.4)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(p.pos.x - p.facing.x * 14, p.pos.y - p.facing.y * 14);
            ctx.lineTo(p.pos.x, p.pos.y);
            ctx.stroke();
        }
    },

    _drawPlayerIndicator(ctx, p) {
        const x = p.pos.x;
        const y = p.pos.y + 10;
        const yb = y + (this.fx ? this.fx.indicatorBounce(p) : 0);
        if (this.fx) this.fx.drawIndicatorExtras(ctx, p);
        ctx.fillStyle = p.hasBall ? 'rgba(50, 220, 80, 0.55)' : 'rgba(255, 210, 40, 0.55)';
        ctx.beginPath();
        ctx.ellipse(x, y + 2, 13, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.hasBall ? '#2ecc40' : '#ffcc00';
        ctx.beginPath();
        ctx.moveTo(x, yb - 5);
        ctx.lineTo(x - 6, yb + 4);
        ctx.lineTo(x + 6, yb + 4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    },

    _drawStaminaBar(ctx, p) {
        const progress = Math.max(0, Math.min(1, p.stamina / CONFIG.STAMINA_MAX));
        const w = 34, h = 5, x = p.pos.x - w / 2, y = Math.min(p.pos.y + 20, CONFIG.HEIGHT - h - 4);
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
        ctx.fillStyle = progress > 0.55 ? '#42d66b' : (progress > 0.25 ? '#ffd43b' : '#ff4545');
        ctx.fillRect(x, y, w * progress, h);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 0.7;
        ctx.strokeRect(x, y, w, h);
        ctx.restore();
    },

    _drawShotChargeBar(ctx, p) {
        const progress = Math.max(0, Math.min(1, p.shotCharge / p.shotChargeMax));
        const w = 46, h = 7, x = p.pos.x - w / 2, y = Math.min(p.pos.y + 46, CONFIG.HEIGHT - 12);
        const full = progress >= 0.98;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.82)';
        ctx.fillRect(x - 2, y - 11, w + 4, h + 15);
        ctx.font = 'bold 8px Courier New';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = full ? (Math.floor(performance.now() / 90) % 2 ? '#ff4545' : '#ffd43b') : '#fff';
        ctx.fillText(full ? '¡MAX!' : 'POTENCIA', p.pos.x, y - 6);
        ctx.fillStyle = '#333';
        ctx.fillRect(x, y, w, h);
        const gradient = ctx.createLinearGradient(x, y, x + w, y);
        gradient.addColorStop(0, '#42d66b');
        gradient.addColorStop(0.7, '#ffd43b');
        gradient.addColorStop(1, '#ff4545');
        ctx.fillStyle = gradient;
        ctx.fillRect(x, y, w * progress, h);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, h);
        ctx.restore();
    },
});
