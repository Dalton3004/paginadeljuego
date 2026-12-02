import { CONFIG } from './config.js';
import { Vector2D } from './vector.js';
import { MOVILIDAD_JUGADORES } from './movilidad.js';
import { esTiroAlArcoProyectado } from './estadisticas.js';

// ============================================================
// JUGADOR
// ============================================================
export class Jugador {
    constructor(x, y, opts = {}) {
        this.pos = new Vector2D(x, y);
        this.homePos = new Vector2D(x, y);
        this.aiTarget = new Vector2D(x, y);
        this.tacticalState = 'balanced';
        this.tacticalBlend = 0;
        // Impulso táctico: sprint coordinado al cambiar entre ataque y defensa.
        this.tacticalBurstTimer = 0;
        this.tacticalBurstDuration = 1.45;
        this.vel = new Vector2D(0, 0);
        this.facing = new Vector2D(0, opts.team === 'rival' ? 1 : -1);
        this.radius = CONFIG.PLAYER_RADIUS;
        this.isHuman = !!opts.isHuman;
        this.team = opts.team || 'local'; // 'local' | 'rival'
        this.hasBall = false;
        this.isSliding = false;
        this.slideTimer = 0;
        this.slideCooldown = 0;
        this._slideWonBall = false;
        this.hitStun = 0;       // no puede moverse
        this.hitSlow = 0;
        this.collisionCooldown = 0; // inmunidad breve tras recibir una colisión
        this.hitFlash = 0;      // feedback visual del choque
        this.hitSquash = 0;     // animación de aplastamiento
        this.animFrame = 0;
        this.animTimer = 0;
        this.keys = { up: false, down: false, left: false, right: false, shift: false };
        this.frozen = false;
        this.tint = opts.tint || null;
        this.isGK = !!opts.isGK;
        // Estado propio del arquero: lectura del tiro, estirada y recuperación.
        this.gkAction = 'stand';
        this.gkActionTimer = 0;
        this.gkDiveCooldown = 0;
        this.gkDiveDir = 0;
        this.gkTargetX = x;
        this.gkSalida = false;   // true mientras el arquero sale del arco a buscar la pelota (y vuelve): ensancha su límite en X
        this.aiSafeDepth = CONFIG.DEFENSOR_PROF_NORMAL;   // hasta dónde puede bajar la IA de campo
        this.diff = null;
        this.aiActTimer = 0;
        this.aiTackleTimer = 0;
        this.aiBarridaEspera = 0;   // pausa entre barridas automáticas de compañeros de IA
        this.mobilityId = opts.mobilityId || (this.isGK ? (this.team + '_gk') : this.team);
        this.playerId = opts.playerId || this.mobilityId;
        this.profileId = opts.profileId || '';
        this.profile = opts.profile || null; // referencia inmutable a PlayerProfile (sin copias por frame)
        this.slot = opts.slot != null ? opts.slot : (this.isGK ? 'gk' : 0);
        this.nombre = opts.nombre || '';
        this.apodo = opts.apodo || '';
        this.numero = opts.numero || 0;
        this.puesto = opts.puesto || (this.isGK ? 'ARQUERO' : 'CAMPO');
        this.pierna = opts.pierna || 'DERECHA';
        this.estiloIA = opts.estiloIA || '';
        this.skin = opts.skin || null;
        this.equipoId = opts.equipoId || '';
        this.atributos = null;
        this.rasgos = null;
        this.attrMods = null;
        this._stats = null;
        const mobility = MOVILIDAD_JUGADORES[this.mobilityId] || {};
        this.mobilityMultiplier = Number(mobility.velocidad) || (this.isGK ? 0.78 : (this.team === 'rival' ? 1.0 : 1.08));
        this._baseMobilityMultiplier = this.mobilityMultiplier;
        this.sprintMultiplier = Number(mobility.sprint) || 1.0;

        // Animación
        this.moving = false;
        this.sprinting = false;
        this.stamina = CONFIG.STAMINA_MAX;
        // IA: alterna sprint y recuperación con histéresis para evitar spam.
        this.aiSprintResting = false;
        this.animClock = Math.random() * 10;   // desfasa el "respirar" entre jugadores
        this.animDir = this.team === 'rival' ? 'down' : 'up';  // 'up' | 'down' | 'side'
        this.flipX = false;                    // mirar a la izquierda en vista lateral
        this.kickTimer = 0;
        this.tacticaAvance = 1;   // >1 sube más al atacar, <1 se replega más (ver TACTICAS)
        this.tacticaCfg = null;
        this.headTimer = 0;       // > 0 mientras salta a cabecear (animación)
        this.headCooldown = 0;    // evita cabecear dos veces seguidas
        // Carga del disparo: se acumula mientras se mantiene ESPACIO.
        this.shotCharging = false;
        this.shotCharge = 0;
        this.shotChargeMax = 1.25;

        // Ritmo, fase y deriva propios para evitar movimientos sincronizados.
        const seedText = String(this.mobilityId);
        let seed = 0;
        for (let i = 0; i < seedText.length; i++) seed = (seed * 31 + seedText.charCodeAt(i)) >>> 0;
        this.aiSeed = seed;
        this.aiPhase = (seed % 997) / 997 * Math.PI * 2;
        this.aiThinkTimer = (seed % 7) * 0.075;
        this.aiDriftX = Math.sin(this.aiPhase) * 5;
        this.aiDriftY = Math.cos(this.aiPhase * 1.37) * 4;
        this.aiSpeedFactor = 0.72 + ((seed >>> 4) % 29) / 100;
        this.gkReaction = 0.12 + (seed % 9) * 0.012;
        this._baseGkReaction = this.gkReaction;

        // Vectores reutilizables para evitar allocaciones en hot paths 60 Hz
        this._tmpDir = new Vector2D(0, 0);
    }

    /**
     * Enlaza en O(1) un PlayerProfile inmutable y aplica sus modificadores acotados de forma idempotente.
     */
    aplicarPerfil(perfil, modsOverride = null) {
        if (!perfil) return this;
        this.profile = perfil;
        this.profileId = perfil.id || this.profileId;
        this.nombre = perfil.nombre || this.nombre;
        this.apodo = perfil.apodo || '';
        this.numero = perfil.numero || this.numero;
        this.puesto = perfil.puesto || this.puesto;
        this.pierna = perfil.pierna || 'DERECHA';
        this.estiloIA = perfil.estiloIA || this.estiloIA;
        if (perfil.skin) this.skin = perfil.skin;
        this.atributos = perfil.atributos;
        this.rasgos = perfil.rasgos;
        const mods = modsOverride || perfil.mods || null;
        this.attrMods = mods;
        if (mods) {
            if (!this.isGK) {
                const kStarExtra = !this.isHuman && this.kEstrellas ? this.kEstrellas : 1;
                this.mobilityMultiplier = this._baseMobilityMultiplier * kStarExtra * (mods.velocidad || 1);
            } else {
                this.gkReaction = this._baseGkReaction * (mods.reaccionArquero || 1);
            }
        }
        return this;
    }

    update(dt, ball, allPlayers) {
        if (this.frozen) { this.moving = false; this.sprinting = false; this.animFrame = 0; return; }

        if (this.slideCooldown > 0) this.slideCooldown -= dt;
        if (this.aiBarridaEspera > 0) this.aiBarridaEspera -= dt;
        if (this.headTimer > 0) this.headTimer = Math.max(0, this.headTimer - dt);
        if (this.headCooldown > 0) this.headCooldown = Math.max(0, this.headCooldown - dt);
        if (this.hitStun > 0) this.hitStun = Math.max(0, this.hitStun - dt);
        if (this.hitSlow > 0) this.hitSlow = Math.max(0, this.hitSlow - dt);
        if (this.collisionCooldown > 0) {
            this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
        }
        if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
        if (this.hitSquash > 0) this.hitSquash = Math.max(0, this.hitSquash - dt);
        if (this.shotCharging && this.hasBall) {
            this.shotCharge = Math.min(this.shotChargeMax, this.shotCharge + dt);
        } else if (this.shotCharging && !this.hasBall) {
            this.shotCharging = false;
            this.shotCharge = 0;
        }
        if (this.gkDiveCooldown > 0) this.gkDiveCooldown = Math.max(0, this.gkDiveCooldown - dt);
        if (this.gkActionTimer > 0) {
            this.gkActionTimer = Math.max(0, this.gkActionTimer - dt);
            if (this.gkActionTimer === 0 && this.isGK) this.gkAction = 'ready';
        }

        // Aturdido por choque o recuperación de barrida: no controla
        if (this.hitStun > 0) {
            this.vel.x *= 0.82;
            this.vel.y *= 0.82;
            this.pos.x += this.vel.x;
            this.pos.y += this.vel.y;
            this.moving = false;
            this.sprinting = false;
        } else if (this.isHuman) {
            if (this.isSliding) this._updateSlide(dt, ball);
            else this._updateMovement(dt);
        } else {
            if (this.isSliding) this._updateSlide(dt, ball);
            else this._updateSimpleAI(dt, ball, allPlayers);
        }

        this._updateStamina(dt);
        this._clampToField();

        this._updateAnimation(dt);

        this._handlePossession(ball);
    }

    // Decide qué animación mostrar: dirección visual (con histéresis para que no
    // parpadee en diagonales), si corre y a qué ritmo mueve las piernas.
    _updateAnimation(dt) {
        const speed = Math.hypot(this.vel.x, this.vel.y);
        const wasMoving = !!this.moving;
        const startMoveSpeed = 0.30;
        const keepMoveSpeed = 0.12;
        this.moving = !this.isSliding && (wasMoving ? speed > keepMoveSpeed : speed > startMoveSpeed);
        this.animClock += dt;
        if (this.kickTimer > 0) this.kickTimer = Math.max(0, this.kickTimer - dt);

        const ax = Math.abs(this.facing.x), ay = Math.abs(this.facing.y);
        if (this.animDir === 'side') {
            if (ay > ax * 1.35) this.animDir = this.facing.y < 0 ? 'up' : 'down';
        } else if (ax > ay * 1.35) {
            this.animDir = 'side';
        } else if (ay > 0.01) {
            this.animDir = this.facing.y < 0 ? 'up' : 'down';
        }
        if (this.animDir === 'side' && ax > 0.05) this.flipX = this.facing.x < 0;

        if (this.moving) {
            const period = 0.30 / Math.max(speed, 0.8);
            this.animTimer += dt;
            while (this.animTimer >= period) {
                this.animTimer -= period;
                this.animFrame = (this.animFrame + 1) % 4;
            }
        } else {
            this.animFrame = 0;
            this.animTimer = 0;
        }
    }

    _updateStamina(dt) {
        if (this.isGK) return; // el arquero no participa del sprint de campo
        if (this._arcadeFuria) {
            this.stamina = CONFIG.STAMINA_MAX;
            this.aiSprintResting = false;
            return;
        }
        const mods = this.attrMods;
        const stamDrainMod = (mods && mods.stamina) || 1;
        const recovBonus = mods && stamDrainMod < 1 ? 1 + (1 - stamDrainMod) * 0.35 : 1;
        if (this.sprinting) {
            this.stamina = Math.max(0, this.stamina - CONFIG.STAMINA_SPRINT_DRAIN * dt * (this.diff ? this.diff.staminaDrain : 1) * stamDrainMod);
        } else if (!this.isHuman) {
            this.stamina = Math.min(CONFIG.STAMINA_MAX, this.stamina + CONFIG.STAMINA_RECOVERY * dt * (this.diff ? this.diff.staminaRecover : 1) * recovBonus);
            if (this.stamina >= (this.diff ? Math.min(75, this.diff.restBelow + 25) : 75)) this.aiSprintResting = false;
        } else {
            const speedSq = this.vel.x * this.vel.x + this.vel.y * this.vel.y;
            const walkThreshSq = (CONFIG.PLAYER_SPEED * 0.8) * (CONFIG.PLAYER_SPEED * 0.8);
            if (!this.moving || speedSq < walkThreshSq) {
                this.stamina = Math.min(CONFIG.STAMINA_MAX, this.stamina + CONFIG.STAMINA_RECOVERY * dt * recovBonus);
            } else {
                this.stamina = Math.min(CONFIG.STAMINA_MAX, this.stamina + CONFIG.STAMINA_RECOVERY * 0.12 * dt * recovBonus);
            }
        }
    }

    _updateMovement(dt) {
        let dx = 0, dy = 0;
        if (this.keys.up)    dy -= 1;
        if (this.keys.down)  dy += 1;
        if (this.keys.left)  dx -= 1;
        if (this.keys.right) dx += 1;

        if (dx !== 0 || dy !== 0) {
            if (dx !== 0 && dy !== 0) {
                dx *= 0.70710678;
                dy *= 0.70710678;
            }
            const mods = this.attrMods;
            const controlMod = (mods && mods.control) || 1;
            const accelMod = (mods && mods.aceleracion) || 1;
            const canSprint = this.keys.shift && this.stamina > 1;
            const fatigue = 0.70 + 0.30 * (this.stamina / CONFIG.STAMINA_MAX);
            const possessionSlowdown = this.hasBall ? Math.max(0.74, Math.min(0.83, 0.78 * controlMod)) : 1.0;
            const sprintScale = Math.min(1.0, this.sprintMultiplier) * 0.96;
            let speed = (canSprint ? CONFIG.PLAYER_SPRINT * sprintScale : CONFIG.PLAYER_SPEED) * this.mobilityMultiplier * fatigue * possessionSlowdown;
            if (this.hitSlow > 0) speed *= 0.48;
            this.sprinting = canSprint && this.hitSlow <= 0;
            const desiredX = dx * speed;
            const desiredY = dy * speed;
            const reversing = this.vel.x * desiredX + this.vel.y * desiredY < 0;
            const baseResp = canSprint ? 0.34 : 0.28;
            const response = reversing ? 0.62 : Math.max(0.22, Math.min(0.46, baseResp * accelMod));
            this.vel.x += (desiredX - this.vel.x) * response;
            this.vel.y += (desiredY - this.vel.y) * response;
            this.facing.set(dx, dy);
        } else {
            this.vel.x *= 0.55;
            this.vel.y *= 0.55;
            if (Math.abs(this.vel.x) < 0.12) this.vel.x = 0;
            if (Math.abs(this.vel.y) < 0.12) this.vel.y = 0;
            this.sprinting = false;
        }
        this.pos.x += this.vel.x;
        this.pos.y += this.vel.y;
    }

    _updateSlide(dt, ball) {
        this.slideTimer -= dt;
        this.pos.x += this.facing.x * CONFIG.SLIDE_SPEED;
        this.pos.y += this.facing.y * CONFIG.SLIDE_SPEED;
        this._clampToField();

        if (ball && !this.hasBall && ball.kickCooldown <= 0 && (ball.z || 0) <= CONFIG.CONTROL_Z) {
            const sdx = ball.pos.x - this.pos.x;
            const sdy = ball.pos.y - this.pos.y;
            const hitRange = CONFIG.SLIDE_HIT_RANGE * ((this.attrMods && this.attrMods.ultimoHombre) ? 1.04 : 1);
            if (sdx * sdx + sdy * sdy <= hitRange * hitRange) {
                const dueno = ball.owner;
                if (!dueno || (dueno !== this && dueno.team !== this.team && !dueno.isGK)) {
                    if (dueno) {
                        dueno.hasBall = false;
                        const adx = this.pos.x - dueno.pos.x;
                        const ady = this.pos.y - dueno.pos.y;
                        const alen = Math.hypot(adx, ady) || 1;
                        dueno.vel.x -= (adx / alen) * 1.8;
                        dueno.vel.y -= (ady / alen) * 1.8;
                        dueno.hitSlow = Math.max(dueno.hitSlow, 0.28);
                    }
                    ball.owner = this;
                    this.hasBall = true;
                    ball.vel.set(0, 0);
                    ball.passDrag = null;
                    ball.passTeam = null;
                    const st = this._stats || ball._stats;
                    if (st) {
                        if (!this._slideWonBall) {
                            this._slideWonBall = true;
                            st.registrarBarridaExitosa({ jugador: this });
                        }
                        st.registrarControl({ jugador: this, motivo: 'barrida' });
                    }
                }
            }
        }

        if (this.slideTimer <= 0) {
            this.isSliding = false;
            this.slideCooldown = CONFIG.SLIDE_COOLDOWN;
            this.vel.set(0, 0);
            this.hitStun = Math.max(this.hitStun, CONFIG.SLIDE_RECOVERY);
        }
    }

    _clampToField() {
        const f = CONFIG.FIELD;
        const r = this.radius;
        const gn = CONFIG.GOAL_NORTH;
        const gs = CONFIG.GOAL_SOUTH;
        const ox = this.pos.x, oy = this.pos.y;

        this.pos.x = Math.max(f.LEFT + r, Math.min(f.RIGHT - r, this.pos.x));

        if (this.isGK) {
            const northLimit = gn.lineY - 36;
            const southLimit = gs.lineY + 36;
            this.pos.y = Math.max(northLimit, Math.min(southLimit, this.pos.y));
            const goal = this.team === 'local' ? gs : gn;
            const margin = 10;
            let minX = goal.x - margin, maxX = goal.x + goal.w + margin;
            if (this.gkSalida) {
                const cx = goal.x + goal.w / 2;
                minX = Math.min(minX, cx - CONFIG.AREA_MITAD_ANCHO);
                maxX = Math.max(maxX, cx + CONFIG.AREA_MITAD_ANCHO);
            }
            this.pos.x = Math.max(minX, Math.min(maxX, this.pos.x));
            this._frenarSiChocoBorde(ox, oy);
            return;
        }

        const mouthPad = 10;
        const inNorthMouth = this.pos.x > gn.x + mouthPad && this.pos.x < gn.x + gn.w - mouthPad;
        const inSouthMouth = this.pos.x > gs.x + mouthPad && this.pos.x < gs.x + gs.w - mouthPad;

        const overshoot = 18;
        let minY = f.TOP + r;
        let maxY = f.BOTTOM - r;
        if (inNorthMouth) minY = f.TOP - overshoot;
        if (inSouthMouth) maxY = f.BOTTOM + overshoot;

        this.pos.y = Math.max(minY, Math.min(maxY, this.pos.y));

        if (!this.isHuman) {
            const prof = this.aiSafeDepth;
            const safeY = this.team === 'local' ? f.BOTTOM - prof : f.TOP + prof;
            this.pos.y = this.team === 'local' ? Math.min(this.pos.y, safeY) : Math.max(this.pos.y, safeY);
        }
        this._frenarSiChocoBorde(ox, oy);
    }

    _frenarSiChocoBorde(ox, oy) {
        if (this.pos.x < ox - 0.01 && this.vel.x > 0) this.vel.x = 0;
        else if (this.pos.x > ox + 0.01 && this.vel.x < 0) this.vel.x = 0;
        if (this.pos.y < oy - 0.01 && this.vel.y > 0) this.vel.y = 0;
        else if (this.pos.y > oy + 0.01 && this.vel.y < 0) this.vel.y = 0;
    }

    _handlePossession(ball) {
        if (ball.owner === this) {
            this.hasBall = true;
            return;
        }
        this.hasBall = false;

        if (this.isGK) {
            const diving = this.gkAction.startsWith('dive');
            const reachDiff = this.diff ? this.diff.gk.reach : 1;
            const reachAttr = (this.attrMods && this.attrMods.alcanceArquero) || 1;
            const reach = reachDiff * reachAttr;
            const rx = (diving ? 21 : 16) * reach;
            const ry = (diving ? 16 : 13) * reach;
            const nx = (ball.pos.x - this.pos.x) / rx;
            const ny = ((ball.pos.y - (ball.z || 0)) - (this.pos.y - 27)) / ry;
            if (nx * nx + ny * ny <= 1.0) {
                const speed = Math.hypot(ball.vel.x, ball.vel.y);
                if (speed > 0.8 && (speed > CONFIG.GK_ATAJA_VEL || ball.kickCooldown > 0)) {
                    const toward = this.team === 'local' ? ball.vel.y > 0 : ball.vel.y < 0;
                    if (toward || diving) {
                        const veniaDeRival = !ball.lastTeam || ball.lastTeam !== this.team;
                        const rawX = Math.sign(ball.pos.x - this.pos.x) * 0.34 + (this.gkDiveDir || 0) * 0.22;
                        const rawY = this.team === 'local' ? -1 : 1;
                        const slen = Math.hypot(rawX, rawY) || 1;
                        ball.owner = null;
                        const rebMul = (this.profile && this.profile.aiProfile && this.profile.aiProfile.gkReboundMul) || 1;
                        const rebote = speed * CONFIG.GK_REBOTE_FACTOR * rebMul;
                        ball.vel.set((rawX / slen) * rebote, (rawY / slen) * rebote);
                        ball.kickCooldown = 10;
                        this.gkAction = 'catch';
                        this.gkActionTimer = 0.34;
                        this.gkDiveCooldown = Math.max(this.gkDiveCooldown, 0.38);
                        if (veniaDeRival) {
                            (this._stats || ball._stats)?.registrarAtajada({ arquero: this, tipo: 'desvio' });
                        }
                        return;
                    }
                }
                if (ball.kickCooldown <= 0 && speed <= CONFIG.GK_ATAJA_VEL && (ball.z || 0) <= CONFIG.CONTROL_Z + 6) {
                    const towardGK = this.team === 'local' ? ball.vel.y > 0.35 : ball.vel.y < -0.35;
                    const atajadaAtrapada = ball.lastTeam && ball.lastTeam !== this.team && (towardGK || speed > 1.1);
                    ball.owner = this;
                    this.hasBall = true;
                    this.gkAction = 'catch';
                    this.gkActionTimer = 0.34;
                    const st = this._stats || ball._stats;
                    if (st) {
                        if (atajadaAtrapada) st.registrarAtajada({ arquero: this, tipo: 'atrapada' });
                        st.registrarControl({ jugador: this, motivo: 'arquero' });
                    }
                    return;
                }
            }
        }

        if (!this.isGK && this.hitStun <= 0 && ball.kickCooldown <= 14 && (ball.z || 0) <= CONFIG.CONTROL_Z && ball.esPaseRival(this.team)) {
            const interceptBonus = (this.attrMods && this.attrMods.interceptor) ? 1.07 : 1;
            const baseInter = CONFIG.INTERCEPT_RANGE * interceptBonus;
            const alcance = this.isSliding ? Math.max(baseInter, CONFIG.SLIDE_HIT_RANGE) : baseInter;
            if (ball.distanciaATramo(this.pos) <= alcance) {
                ball.owner = this;
                this.hasBall = true;
                ball.vel.set(0, 0);
                ball.passDrag = null;
                ball.passTeam = null;
                const st = this._stats || ball._stats;
                if (st) {
                    if (this.isSliding && !this._slideWonBall) {
                        this._slideWonBall = true;
                        st.registrarBarridaExitosa({ jugador: this });
                    }
                    st.registrarControl({ jugador: this, motivo: 'intercepcion' });
                }
                return;
            }
        }

        if (ball.kickCooldown > 0) return;
        if (this.isSliding) return;

        if (!this.isGK && this._cabecear(ball)) return;

        const bdx = ball.pos.x - this.pos.x;
        const bdy = ball.pos.y - this.pos.y;
        const distSq = bdx * bdx + bdy * bdy;
        if (distSq >= CONFIG.POSSESSION_RANGE * CONFIG.POSSESSION_RANGE) return;

        const dist = Math.sqrt(distSq);
        const ballSpeed = Math.hypot(ball.vel.x, ball.vel.y);
        const z = ball.z || 0;
        const controlMod = (this.attrMods && this.attrMods.control) || 1;
        const bajando = z > 0 && ball.vz <= 0 && ballSpeed < 7.5 * controlMod;
        if (z <= CONFIG.CONTROL_Z && (ballSpeed < 4.0 * controlMod || bajando)) {
            if (ball.owner) {
                const ownerDist = ball.owner.pos.distanceTo(ball.pos);
                if (dist >= ownerDist - 2) return;
                ball.owner.hasBall = false;
            }
            ball.owner = this;
            this.hasBall = true;
            (this._stats || ball._stats)?.registrarControl({ jugador: this, motivo: 'control' });
        }
    }

    _cabecear(ball) {
        const z = ball.z || 0;
        if (z < CONFIG.HEAD_Z_MIN || z > CONFIG.HEAD_Z_MAX) return false;
        if (this.headCooldown > 0 || this.hitStun > 0 || this.frozen) return false;
        if (ball.owner) return false;
        if (ball.lastTeam === this.team) return false;
        const tieneCab = !!(this.attrMods && this.attrMods.cabezazo);
        const headRange = CONFIG.HEAD_RANGE * (tieneCab ? 1.08 : 1);
        const hdx = ball.pos.x - this.pos.x;
        const hdy = ball.pos.y - this.pos.y;
        if (hdx * hdx + hdy * hdy > headRange * headRange) return false;

        const attackDir = this.team === 'local' ? -1 : 1;
        const dx = this.isHuman ? this.facing.x * 0.55 : (Math.random() - 0.5) * 0.9;
        const dir = this._tmpDir.set(dx, attackDir).normalize();
        const headPower = CONFIG.HEAD_POWER * (0.9 + Math.random() * 0.2) * (tieneCab ? 1.05 : 1);
        ball.kick(dir, headPower, CONFIG.HEAD_VZ, this.team);
        ball.kickCooldown = 8;
        this.facing.copy(dir);
        this.headTimer = 0.30;
        this.headCooldown = CONFIG.HEAD_COOLDOWN;
        const st = this._stats || ball._stats;
        if (st) {
            st.registrarTiro({
                jugador: this,
                alArco: esTiroAlArcoProyectado(ball.pos, dir, headPower, CONFIG.HEAD_VZ, this.team),
                tipo: 'cabeza',
            });
        }
        return true;
    }

    actionSpace(ball) {
        if (this.frozen || !this.isHuman) return;
        if (this.hasBall && ball.owner === this) {
            if (!this.shotCharging) { this.shotCharging = true; this.shotCharge = 0; }
        } else if (this.puedeBarrer()) {
            this.barrida();
        }
    }

    actionShoot(ball) {
        if (this.frozen || !this.isHuman) return;
        if (this.hasBall && ball.owner === this && !this.shotCharging) {
            this.shotCharging = true;
            this.shotCharge = 0;
        }
    }

    actionSlide(ball) {
        if (this.frozen || !this.isHuman) return;
        if (this.puedeBarrer()) this.barrida();
    }

    releaseShotCharge(ball) {
        if (!this.shotCharging) return;
        const charge = Math.max(0, Math.min(1, this.shotCharge / this.shotChargeMax));
        this.shotCharging = false;
        this.shotCharge = 0;
        if (!this.frozen && this.hasBall && ball.owner === this) {
            this.patear(ball, 0.65 + charge * 0.70, charge);
        }
    }

    actionPass(ball, teammates) {
        if (this.frozen || !this.isHuman) return;
        if (!this.hasBall || ball.owner !== this) return;

        const target = this._findNearestPassTarget(teammates);
        if (!target) return;

        const tvx = target.vel ? target.vel.x : 0;
        const tvy = target.vel ? target.vel.y : 0;
        const px = target.pos.x + tvx * 4;
        const py = target.pos.y + tvy * 4;
        const dx = px - ball.pos.x;
        const dy = py - ball.pos.y;
        const distance = Math.hypot(dx, dy) || 1;
        const dir = this._tmpDir.set(dx / distance, dy / distance);
        const needed = Math.max(1.8, Math.min(10.0, distance * (1 - CONFIG.BALL_FRICTION) * 1.12));
        const paseMod = (this.attrMods && this.attrMods.pase) || 1;
        const power = Math.min(CONFIG.PASS_POWER_MAX, needed * CONFIG.PASS_POWER_BOOST * paseMod);
        ball.kick(dir, power, 0, this.team);
        ball.setPassDrag(power, distance * 1.12, this);
        this.hasBall = false;
        this.kickTimer = CONFIG.KICK_ANIM_SEC;
        this.facing.copy(dir);
        (this._stats || ball._stats)?.registrarPase({ jugador: this, elevado: false });
    }

    actionLongPass(ball, teammates) {
        if (this.frozen || !this.isHuman) return;
        if (!this.hasBall || ball.owner !== this) return;

        let dirX = this.facing.x;
        let dirY = this.facing.y;
        const flen = Math.hypot(dirX, dirY);
        if (flen < 0.1) {
            dirX = 0;
            dirY = this.team === 'local' ? -1 : 1;
        } else {
            dirX /= flen;
            dirY /= flen;
        }
        const paseLargoMod = (this.attrMods && this.attrMods.paseLargo) || 1;
        const alcanceMax = 430 * paseLargoMod;
        let distancia = 260 * paseLargoMod;
        let objetivo = null, mejorDot = 0.82;
        for (let i = 0; teammates && i < teammates.length; i++) {
            const m = teammates[i];
            if (!m || m === this || m.isGK || m.team !== this.team) continue;
            const mdx = m.pos.x - this.pos.x;
            const mdy = m.pos.y - this.pos.y;
            const d = Math.hypot(mdx, mdy);
            if (d < 80 || d > alcanceMax) continue;
            const dot = (dirX * mdx + dirY * mdy) / d;
            if (dot > mejorDot) { mejorDot = dot; objetivo = m; }
        }
        if (objetivo) {
            const ovx = objetivo.vel ? objetivo.vel.x : 0;
            const ovy = objetivo.vel ? objetivo.vel.y : 0;
            const lx = objetivo.pos.x + ovx * 10 - ball.pos.x;
            const ly = objetivo.pos.y + ovy * 10 - ball.pos.y;
            distancia = Math.hypot(lx, ly) || 1;
            dirX = lx / distancia;
            dirY = ly / distancia;
        }
        const dir = this._tmpDir.set(dirX, dirY);
        const vz = Math.min(6.2, CONFIG.LOB_VZ + distancia / 260);
        ball.lanzarElevado(dir, distancia, this.team, vz);
        this.hasBall = false;
        this.kickTimer = CONFIG.KICK_ANIM_SEC;
        this.facing.copy(dir);
        (this._stats || ball._stats)?.registrarPase({ jugador: this, elevado: true });
    }

    _findNearestPassTarget(teammates) {
        if (!teammates || teammates.length === 0) return null;
        let fx = this.facing ? this.facing.x : 0;
        let fy = this.facing ? this.facing.y : 0;
        const flen = Math.hypot(fx, fy);
        const mirando = flen >= 0.1;
        if (mirando) { fx /= flen; fy /= flen; }
        let best = null;
        let bestDot = -Infinity;
        let bestDist = Infinity;
        for (let i = 0; i < teammates.length; i++) {
            const teammate = teammates[i];
            if (!teammate || teammate === this || teammate.isGK || teammate.team !== this.team) continue;
            const tdx = teammate.pos.x - this.pos.x;
            const tdy = teammate.pos.y - this.pos.y;
            const distance = Math.hypot(tdx, tdy);
            if (distance < 1) continue;
            if (!mirando) {
                if (distance < bestDist) { bestDist = distance; best = teammate; }
                continue;
            }
            const dot = (fx * tdx + fy * tdy) / distance;
            if (dot > bestDot + 0.02 || (Math.abs(dot - bestDot) <= 0.02 && distance < bestDist)) {
                bestDot = dot;
                bestDist = distance;
                best = teammate;
            }
        }
        return best;
    }

    patear(ball, powerMultiplier = 1, charge = 0) {
        if (!this.hasBall || ball.owner !== this) return;
        const goalX = CONFIG.WIDTH / 2;
        const goalY = this.team === 'local'
            ? CONFIG.GOAL_NORTH.y + CONFIG.GOAL_NORTH.h / 2
            : CONFIG.GOAL_SOUTH.y + CONFIG.GOAL_SOUTH.h / 2;
        let gdx = goalX - this.pos.x;
        let gdy = goalY - this.pos.y;
        const glen = Math.hypot(gdx, gdy) || 1;
        gdx /= glen;
        gdy /= glen;

        let ax = this.facing.x;
        let ay = this.facing.y;
        const alen = Math.hypot(ax, ay);
        if (alen < 0.1) { ax = gdx; ay = gdy; }
        else { ax /= alen; ay /= alen; }

        const mods = this.attrMods;
        const precisionMod = (mods && mods.precision) || 1;
        // Mayor precisión = leve mejor ajuste hacia los tres palos sin quitar dirección elegida
        let goalWeight = Math.max(0.64, Math.min(0.73, 0.68 + (precisionMod - 1) * 0.45));
        let footPowerFactor = 1.0;

        // Pierna dominante sutil (solo cuando hay perfil personalizado y no es ambidiestro)
        if (this.profile && this.pierna !== 'AMBAS' && !(mods && mods.ambidiestro)) {
            const crossX = this.team === 'local' ? ax : -ax;
            const esPerfilNatural =
                (this.pierna === 'DERECHA' && crossX >= -0.25) ||
                (this.pierna === 'IZQUIERDA' && crossX <= 0.25);
            if (esPerfilNatural) {
                goalWeight = Math.min(0.74, goalWeight + 0.012);
            } else {
                footPowerFactor = 0.98;
            }
        }

        const aimWeight = 1 - goalWeight;
        let sx = ax * aimWeight + gdx * goalWeight;
        let sy = ay * aimWeight + gdy * goalWeight;
        const slen = Math.hypot(sx, sy) || 1;
        const assistedDir = this._tmpDir.set(sx / slen, sy / slen);

        const vz = CONFIG.SHOT_VZ_MIN + (CONFIG.SHOT_VZ_MAX - CONFIG.SHOT_VZ_MIN) * charge;
        const baseTiroMod = mods ? (mods.potencia ? (mods.tiro + mods.potencia) * 0.5 : (mods.tiro || 1)) : 1;
        const tiroMod = baseTiroMod * footPowerFactor * (this._clutchActivo ? 1.05 : 1);
        const shotPower = CONFIG.KICK_POWER * powerMultiplier * tiroMod;
        ball.lastShotFromY = this.pos.y;
        ball.kick(assistedDir, shotPower, vz, this.team);
        this.hasBall = false;
        this.kickTimer = CONFIG.KICK_ANIM_SEC;
        const st = this._stats || ball._stats;
        if (st) {
            st.registrarTiro({
                jugador: this,
                alArco: esTiroAlArcoProyectado(ball.pos, assistedDir, shotPower, vz, this.team),
                tipo: 'pie',
            });
        }
    }

    costoBarrida() {
        if (this._arcadeFuria) return 0;
        return CONFIG.SLIDE_STAMINA_COST * (this.diff ? this.diff.staminaDrain : 1);
    }

    rumboBarridaSegura(owner, ball, dt) {
        const frames = Math.min(
            Math.max(1, Math.round(CONFIG.SLIDE_DURATION / Math.max(dt, 1e-3))),
            CONFIG.ALIADO_BARRIDA_MAX_FRAMES);
        const golpe = CONFIG.SLIDE_HIT_RANGE * CONFIG.ALIADO_BARRIDA_MARGEN;
        const golpeSq = golpe * golpe;
        const ov = owner.vel || { x: 0, y: 0 };
        let mejor = null, mejorF = Infinity;
        const leads = [0, 6, 12];
        for (let li = 0; li < 3; li++) {
            const lead = leads[li];
            const ax = ball.pos.x + ov.x * lead - this.pos.x;
            const ay = ball.pos.y + ov.y * lead - this.pos.y;
            const m = Math.hypot(ax, ay) || 1;
            const dx = ax / m, dy = ay / m;
            let px = this.pos.x, py = this.pos.y;
            for (let f = 1; f <= frames && f < mejorF; f++) {
                px += dx * CONFIG.SLIDE_SPEED; py += dy * CONFIG.SLIDE_SPEED;
                const ddx = px - (ball.pos.x + ov.x * f);
                const ddy = py - (ball.pos.y + ov.y * f);
                if (ddx * ddx + ddy * ddy <= golpeSq) { mejorF = f; mejor = { x: dx, y: dy }; break; }
            }
        }
        return mejor;
    }

    puedeBarrer() {
        return !this.hasBall && !this.isSliding && this.slideCooldown <= 0 &&
            this.stamina >= this.costoBarrida();
    }

    barrida() {
        if (!this.puedeBarrer()) return;
        this.stamina = Math.max(0, this.stamina - this.costoBarrida());
        this.isSliding = true;
        this._slideWonBall = false;
        this.slideTimer = CONFIG.SLIDE_DURATION;
        this.vel.set(0, 0);
        this._stats?.registrarBarrida({ jugador: this });
    }

    resetToHome() {
        this.pos.copy(this.homePos);
        this.vel.set(0, 0);
        this.hasBall = false;
        this.isSliding = false;
        this.slideTimer = 0;
        this.gkAction = 'stand';
        this.gkActionTimer = 0;
        this.gkDiveCooldown = 0;
        this.gkDiveDir = 0;
        this.gkTargetX = this.homePos.x;
        this.facing.set(0, this.team === 'rival' ? 1 : -1);
        this.animDir = this.team === 'rival' ? 'down' : 'up';
        this.kickTimer = 0;
        this.moving = false;
    }
}

if (typeof globalThis !== 'undefined') globalThis.Jugador = Jugador;
