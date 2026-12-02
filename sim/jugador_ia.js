import { CONFIG } from './config.js';
import { Vector2D } from './vector.js';
import { Jugador } from './jugador.js';
import { esTiroAlArcoProyectado } from './estadisticas.js';

function distSq2D(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
}

// Jugador — inteligencia artificial de compañeros, rivales y arqueros.
// Mixin de Jugador: soporta arquetipos individuales (`profile.aiProfile`), estilos de arquero
// (`ARQUERO_REACTIVO`, `ARQUERO_SALIDOR`, `ARQUERO_BLOQUEADOR`) y tácticas ampliadas sin allocaciones por frame.
Object.assign(Jugador.prototype, {

    _nearestFieldMateToBall(ball, allPlayers) {
        let best = null;
        let bestD2 = Infinity;
        for (let i = 0; i < allPlayers.length; i++) {
            const p = allPlayers[i];
            if (!p || p.team !== this.team || p.isGK) continue;
            const d2 = distSq2D(p.pos.x, p.pos.y, ball.pos.x, ball.pos.y);
            if (d2 < bestD2) {
                bestD2 = d2;
                best = p;
            }
        }
        return best;
    },

    _computeTeamLane(allPlayers) {
        // Devuelve -1 (izquierda), 0 (centro), +1 (derecha) según homePos.x sin crear arrays ni sort
        let menor = 0;
        let igualAntes = 0;
        for (let i = 0; i < allPlayers.length; i++) {
            const p = allPlayers[i];
            if (!p || p === this || p.team !== this.team || p.isGK) continue;
            if (p.homePos.x < this.homePos.x) menor++;
            else if (p.homePos.x === this.homePos.x && p.aiSeed < this.aiSeed) igualAntes++;
        }
        return Math.max(-1, Math.min(1, menor + igualAntes - 1));
    },

    _updateSimpleAI(dt, ball, allPlayers) {
        const owner = ball ? ball.owner : null;
        const attackDir = this.team === 'local' ? -1 : 1;
        const goalY = this.team === 'local' ? CONFIG.FIELD.BOTTOM - 24 : CONFIG.FIELD.TOP + 24;

        if (this.isGK) {
            this._updateGoalkeeperAI(dt, ball, goalY, attackDir, allPlayers);
            return;
        }
        this._actualizarProfundidadDefensiva(ball, owner, allPlayers);

        const aiProf = (this.profile && this.profile.aiProfile) || null;
        const tac = this.tacticaCfg || null;
        const pressMul = (aiProf ? aiProf.pressRadiusMul : 1) * (tac ? tac.presion || 1 : 1);

        let tx = this.pos.x;
        let ty = this.pos.y;
        const nearest = this._nearestFieldMateToBall(ball, allPlayers);

        if (!owner) {
            if (nearest === this) {
                if (this.diff && this.diff.predict > 0) {
                    const dBall = Math.hypot(ball.pos.x - this.pos.x, ball.pos.y - this.pos.y);
                    const lead = Math.min(18, dBall / 3.0) * this.diff.predict;
                    tx = ball.pos.x + ball.vel.x * lead;
                    ty = ball.pos.y + ball.vel.y * lead + attackDir * 6;
                } else {
                    tx = ball.pos.x + this.aiDriftX * 0.55;
                    ty = ball.pos.y + attackDir * 8 + this.aiDriftY * 0.45;
                }
            } else {
                tx = this.homePos.x + this.aiDriftX + Math.sin(this.aiPhase + this.animClock * 0.55) * 2.5;
                ty = this.homePos.y + this.aiDriftY + Math.cos(this.aiPhase + this.animClock * 0.43) * 2;
            }
        } else if (owner.team === this.team) {
            if (owner === this) {
                if (this.diff) {
                    const carry = this._aiCarry(dt, ball, allPlayers, attackDir);
                    if (carry === 'kicked') return;
                    tx = carry.x;
                    ty = carry.y;
                } else {
                    tx = this.pos.x + this.aiDriftX * 0.18;
                    ty = this.pos.y + attackDir * 28;
                }
            } else {
                tx = this.homePos.x + (owner.pos.x - this.homePos.x) * 0.12 + this.aiDriftX;
                ty = this.homePos.y + (owner.pos.y - this.homePos.y) * 0.10 + this.aiDriftY;
            }
        } else if (
            this.diff &&
            this.diff.doublePress &&
            this._isSecondNearest(ball, allPlayers) &&
            distSq2D(owner.pos.x, owner.pos.y, this.pos.x, this.pos.y) < (150 * pressMul) * (150 * pressMul)
        ) {
            const side = owner.pos.x >= this.pos.x ? -1 : 1;
            tx = owner.pos.x + side * 24;
            ty = owner.pos.y - attackDir * 20;
        } else if (nearest === this) {
            tx = owner.pos.x + this.aiDriftX * 0.18;
            ty = owner.pos.y - attackDir * 13 + this.aiDriftY * 0.12;
        } else {
            let markedPlayer = null;
            let bestMarkScore = Infinity;
            for (let i = 0; i < allPlayers.length; i++) {
                const p = allPlayers[i];
                if (!p || p.team === this.team || p.isGK) continue;
                const score = Math.abs(p.pos.x - this.homePos.x) + Math.abs(p.pos.y - owner.pos.y) * 0.22;
                if (score < bestMarkScore) {
                    bestMarkScore = score;
                    markedPlayer = p;
                }
            }
            const markX = markedPlayer ? markedPlayer.pos.x : owner.pos.x;
            const markY = markedPlayer ? markedPlayer.pos.y : owner.pos.y;
            tx = this.homePos.x + (markX - this.homePos.x) * 0.38 + this.aiDriftX * 0.25;
            ty = markY - attackDir * 54 + this.aiDriftY * 0.2;
        }

        // Estado táctico con histéresis
        const possessionState = owner && owner.team === this.team ? 'attack' :
            (owner && owner.team !== this.team ? 'defend' : null);
        const looseAttacking = !owner && (ball.pos.y - CONFIG.HEIGHT / 2) * attackDir < -18;
        const looseDefending = !owner && (ball.pos.y - CONFIG.HEIGHT / 2) * attackDir > 18;
        const desiredState = possessionState || (looseAttacking ? 'attack' : (looseDefending ? 'defend' : this.tacticalState));
        if (desiredState !== this.tacticalState) {
            const previousState = this.tacticalState;
            this.tacticalState = desiredState;
            this.tacticalBlend = 0;
            if (previousState !== 'balanced' && desiredState !== 'balanced') {
                this.tacticalBurstTimer = this.tacticalBurstDuration;
            } else if (desiredState === 'attack' || desiredState === 'defend') {
                this.tacticalBurstTimer = this.tacticalBurstDuration;
            }
        }
        const transMul = tac ? (tac.transicion || 1) : 1;
        this.tacticalBlend = Math.min(1, this.tacticalBlend + dt * 3.2 * transMul);
        this.tacticalBurstTimer = Math.max(0, this.tacticalBurstTimer - dt);

        if (!this.isGK) {
            this._enDesmarque = false;
            const chasing = (!owner && nearest === this) || (owner && owner.team !== this.team && nearest === this);
            const carrying = owner === this;
            if (!chasing && !carrying) {
                const lane = this._computeTeamLane(allPlayers);
                const hasPossession = !!owner && owner.team === this.team;
                const opponentPossession = !!owner && owner.team !== this.team;
                const ballInAttackingHalf = (ball.pos.y - CONFIG.HEIGHT / 2) * attackDir < 0;
                const attacking = hasPossession || (!owner && ballInAttackingHalf);
                const anchoTac = tac ? (tac.ancho || 1) : 1;
                const atkBias = aiProf ? aiProf.attackBias : 0;
                const defBias = aiProf ? aiProf.defenseBias : 0;
                const widBias = aiProf ? aiProf.widthBias : 0;

                if (attacking) {
                    const av = this.tacticaAvance || 1;
                    const advance = (hasPossession ? CONFIG.ATTACK_ADVANCE * 1.72 : CONFIG.ATTACK_ADVANCE * 1.28) * av + atkBias * 18;
                    const laneSpread = lane * 39 * anchoTac + widBias * 12;
                    tx += laneSpread + (ball.pos.x - CONFIG.WIDTH / 2) * 0.06;
                    ty += attackDir * advance;
                    if (hasPossession) {
                        ty += attackDir * (lane === 0 ? 30 : 14);
                        const tmpSpot = { x: tx, y: ty };
                        this._desmarcar(tmpSpot, owner, allPlayers);
                        tx = tmpSpot.x;
                        ty = tmpSpot.y;
                    }
                } else if (opponentPossession) {
                    tx += (ball.pos.x - this.homePos.x) * 0.16 + lane * 13 * anchoTac;
                    ty -= attackDir * (58 * (2 - (this.tacticaAvance || 1)) + defBias * 14);
                    const ownGoalLine = this.team === 'local' ? CONFIG.FIELD.BOTTOM - 72 : CONFIG.FIELD.TOP + 72;
                    ty = this.team === 'local'
                        ? Math.min(ty, ownGoalLine)
                        : Math.max(ty, ownGoalLine);
                } else {
                    tx += (ball.pos.x - this.homePos.x) * 0.08 + lane * 7 * anchoTac;
                    const avT = this.tacticaAvance || 1;
                    ty += attackDir * (ballInAttackingHalf ? 58 * avT + atkBias * 10 : -(52 * (2 - avT) + defBias * 10));
                }
                tx = Math.max(CONFIG.FIELD.LEFT + 20, Math.min(CONFIG.FIELD.RIGHT - 20, tx));
                ty = Math.max(CONFIG.FIELD.TOP + 12, Math.min(CONFIG.FIELD.BOTTOM - 12, ty));
            }
        }

        // Barrida inteligente de recuperación
        if (owner && owner.team !== this.team && !owner.isGK && nearest === this && this.puedeBarrer()) {
            const odx = owner.pos.x - this.pos.x;
            const ody = owner.pos.y - this.pos.y;
            const tackleDistance = Math.hypot(odx, ody);
            const invT = tackleDistance > 0.001 ? 1 / tackleDistance : 0;
            const ballInFront = (odx * invT * this.facing.x + ody * invT * this.facing.y) > -0.15;
            const slideMul = aiProf ? aiProf.slideTendency : 1;
            const dTackle = this.diff;
            if (dTackle) {
                this.aiTackleTimer -= dt;
                let tackleOk = false;
                if (this.aiTackleTimer <= 0) {
                    this.aiTackleTimer = 0.2;
                    tackleOk = Math.random() < Math.min(0.85, dTackle.tackleProb * slideMul);
                }
                if (tackleOk && tackleDistance >= dTackle.tackleMin && tackleDistance <= dTackle.tackleMax && ballInFront) {
                    this.facing.set(odx * invT, ody * invT);
                    this.barrida();
                    return;
                }
            } else if (
                this.aiBarridaEspera <= 0 &&
                ball.kickCooldown <= 0 &&
                (ball.z || 0) <= CONFIG.CONTROL_Z &&
                this.stamina >= this.costoBarrida() + CONFIG.ALIADO_BARRIDA_STAMINA_EXTRA &&
                tackleDistance >= 18 &&
                tackleDistance <= 52 &&
                ballInFront
            ) {
                this.aiTackleTimer -= dt;
                if (this.aiTackleTimer <= 0) {
                    this.aiTackleTimer = 0.2;
                    const prob = Math.min(0.72, CONFIG.ALIADO_BARRIDA_PROB * slideMul);
                    const rumbo = Math.random() < prob ? this.rumboBarridaSegura(owner, ball, dt) : null;
                    if (rumbo) {
                        this.facing.set(rumbo.x, rumbo.y);
                        this.aiBarridaEspera = CONFIG.ALIADO_BARRIDA_ESPERA;
                        this.barrida();
                        return;
                    }
                }
            }
        }

        // Suavizado exponencial de destino
        const kStar = this.kEstrellas || 1;
        const targetAlpha = 1 - Math.exp(-CONFIG.AI_TARGET_SMOOTHING * 60 * dt * kStar);
        this.aiTarget.x += (tx - this.aiTarget.x) * targetAlpha;
        this.aiTarget.y += (ty - this.aiTarget.y) * targetAlpha;

        this.aiThinkTimer -= dt;
        if (this.aiThinkTimer <= 0) {
            this.aiThinkTimer = (0.12 + ((this.aiSeed >>> 7) % 11) * 0.025) / kStar;
            this.aiPhase += 0.13 + ((this.aiSeed >>> 12) % 9) * 0.017;
        }
        const tdx = this.aiTarget.x - this.pos.x;
        const tdy = this.aiTarget.y - this.pos.y;
        const dist = Math.hypot(tdx, tdy);
        const dirX = dist > 0.0001 ? tdx / dist : 0;
        const dirY = dist > 0.0001 ? tdy / dist : 0;
        const controlMod = (this.attrMods && this.attrMods.control) || 1;
        const fatigue = 0.58 + 0.42 * (this.stamina / CONFIG.STAMINA_MAX);
        const possessionSlowdown = this.hasBall ? Math.min(0.82, 0.76 * controlMod) : 1.0;

        const dp = this.diff;
        const restBelow = dp ? dp.restBelow : 50;
        if (this.stamina <= restBelow) this.aiSprintResting = true;
        if (this.stamina >= (dp ? Math.min(75, restBelow + 25) : 75)) this.aiSprintResting = false;
        const sprintReady = !this.aiSprintResting && this.stamina > restBelow;
        const tacticalSprint = sprintReady && this.tacticalBurstTimer > 0 && dist > 12;
        const chaseSprint = sprintReady && nearest === this && dist > (dp ? dp.sprintDist : 48);
        const carrySprint = !!dp && sprintReady && owner === this && dist > 10;
        const supportSprint = sprintReady && this._enDesmarque && dist > 30;
        this.sprinting = !!(tacticalSprint || chaseSprint || carrySprint || supportSprint);
        const sprintBoost = this.sprinting ? 1.62 : 1.0;
        let speed = CONFIG.PLAYER_SPEED * 0.58 * this.mobilityMultiplier * (dp ? 1 : this.aiSpeedFactor) * fatigue * possessionSlowdown * sprintBoost;
        let maxStep = this.isGK ? 0.75 : (this.sprinting ? 1.32 : ((!owner && nearest === this && dist > 35) ? 0.92 : 0.52));
        if (dp && !this.isGK) {
            const velMod = (this.attrMods && this.attrMods.velocidad) || 1;
            const pursuing = nearest === this && (!owner || owner.team !== this.team) && dist > 30;
            let cap = (this.sprinting ? dp.sprintStep : (pursuing ? dp.chaseStep : dp.walkStep)) * velMod;
            cap *= (0.9 + 0.1 * (this.stamina / CONFIG.STAMINA_MAX)) * (this.hasBall ? Math.min(0.96, dp.carryFactor * controlMod) : 1);
            maxStep = cap;
            speed = cap * 1.2 * Math.min(1, dist / 18);
        }
        if (dist > 2.5) {
            const accelMod = (this.attrMods && this.attrMods.aceleracion) || 1;
            const factor = (!dp && this.aiThinkTimer < 0.08) ? 0.82 : 1;
            const baseSteer = dp && dp.sprintStep > 2 ? (this.sprinting ? 0.34 : 0.24)
                           : (this.sprinting ? Math.min(0.30, CONFIG.AI_STEERING * 1.65) : CONFIG.AI_STEERING);
            const steering = Math.min(0.42, baseSteer * accelMod);
            this.vel.x += (dirX * speed * factor - this.vel.x) * steering;
            this.vel.y += (dirY * speed * factor - this.vel.y) * steering;
            const v = Math.hypot(this.vel.x, this.vel.y);
            if (v > maxStep) {
                const sc = maxStep / v;
                this.vel.x *= sc;
                this.vel.y *= sc;
            }
            const vNow = Math.hypot(this.vel.x, this.vel.y);
            if (vNow > 0.08) {
                this.facing.set(this.vel.x / vNow, this.vel.y / vNow);
            }
            this.pos.x += this.vel.x;
            this.pos.y += this.vel.y;
            if (!this.isGK) {
                const ownGoalSafeY = this.team === 'local' ? CONFIG.FIELD.BOTTOM - this.aiSafeDepth : CONFIG.FIELD.TOP + this.aiSafeDepth;
                this.pos.y = this.team === 'local'
                    ? Math.min(this.pos.y, ownGoalSafeY)
                    : Math.max(this.pos.y, ownGoalSafeY);
            }
        } else {
            this.vel.scale(0.55);
            if (this.vel.x * this.vel.x + this.vel.y * this.vel.y < 0.0016) this.vel.set(0, 0);
        }
    },

    _desmarcar(target, owner, allPlayers) {
        const attackDir = this.team === 'local' ? -1 : 1;
        const f = CONFIG.FIELD;
        const clampX = (x) => Math.max(f.LEFT + 20, Math.min(f.RIGHT - 20, x));
        const clampY = (y) => Math.max(f.TOP + 12, Math.min(f.BOTTOM - 12, y));
        const ox = owner.pos.x, oy = owner.pos.y;
        const bx = target.x, by = target.y;
        const lado = Math.sign(bx - ox) || ((this.aiSeed & 1) ? 1 : -1);
        const apoyo = owner.isHuman ? 1 : 0;
        const spots = [
            { x: bx, y: by, peso: 1.25 },
            { x: bx + lado * 34, y: by + attackDir * 22, peso: 1.0 },
            { x: bx - lado * 46, y: by + attackDir * 8, peso: 0.96 },
            { x: ox + lado * 78, y: oy + attackDir * 92, peso: 0.92 },
            { x: ox + lado * 36, y: oy - attackDir * 34, peso: 0.70 + apoyo * 0.40 }
        ];
        const libre = (sx, sy) => {
            const dx = sx - ox, dy = sy - oy;
            const len2 = dx * dx + dy * dy;
            if (len2 < 400) return false;
            for (let i = 0; i < allPlayers.length; i++) {
                const e = allPlayers[i];
                if (!e || e.isGK || e.team === this.team) continue;
                const t = ((e.pos.x - ox) * dx + (e.pos.y - oy) * dy) / len2;
                if (t < 0.12 || t > 0.92) continue;
                const px = ox + dx * t, py = oy + dy * t;
                const ex = e.pos.x - px, ey = e.pos.y - py;
                if (ex * ex + ey * ey < 22 * 22) return false;
            }
            return true;
        };
        let best = null, bestScore = -Infinity, keep = -Infinity;
        const prevX = this.aiRunX, prevY = this.aiRunY;
        for (let i = 0; i < spots.length; i++) {
            const sx = clampX(spots[i].x), sy = clampY(spots[i].y);
            let space = 999;
            for (let k = 0; k < allPlayers.length; k++) {
                const e = allPlayers[k];
                if (!e || e.isGK || e.team === this.team) continue;
                space = Math.min(space, Math.hypot(e.pos.x - sx, e.pos.y - sy));
            }
            let score = spots[i].peso * 16 + Math.min(space, 120) * 0.55;
            score += Math.max(-20, Math.min(70, (sy - oy) * attackDir)) * 0.22;
            const dist = Math.hypot(sx - ox, sy - oy);
            if (dist < 48) score -= 40;
            else if (dist > 240) score -= (dist - 240) * 0.4;
            if (libre(sx, sy)) score += 22 + apoyo * 14;
            else score -= 26 + apoyo * 12;
            for (let m = 0; m < allPlayers.length; m++) {
                const mate = allPlayers[m];
                if (!mate || mate.isGK || mate.team !== this.team || mate === this || mate === owner) continue;
                if (distSq2D(mate.pos.x, mate.pos.y, sx, sy) < 36 * 36) score -= 30;
            }
            score -= Math.hypot(sx - bx, sy - by) * 0.08;
            if (prevX != null && distSq2D(sx, sy, prevX, prevY) < 20 * 20) keep = score;
            if (score > bestScore) { bestScore = score; best = { x: sx, y: sy }; }
        }
        if (!best) return;
        if (prevX != null && keep > bestScore - 10) best = { x: prevX, y: prevY };
        this.aiRunX = best.x;
        this.aiRunY = best.y;
        target.x = best.x;
        target.y = best.y;
        this._enDesmarque = distSq2D(best.x, best.y, bx, by) > 16 * 16;
    },

    _actualizarProfundidadDefensiva(ball, owner, allPlayers) {
        let prof = CONFIG.DEFENSOR_PROF_NORMAL;
        const lineY = this.team === 'local' ? CONFIG.FIELD.BOTTOM : CONFIG.FIELD.TOP;
        if (ball && Math.abs(ball.pos.y - lineY) < CONFIG.AREA_PROFUNDIDAD && (!owner || owner.team !== this.team)) {
            let nearest = null, nd2 = Infinity;
            for (let i = 0; i < allPlayers.length; i++) {
                const p = allPlayers[i];
                if (!p || p.team !== this.team || p.isGK) continue;
                const d2 = distSq2D(p.pos.x, p.pos.y, ball.pos.x, ball.pos.y);
                if (d2 < nd2) { nd2 = d2; nearest = p; }
            }
            if (nearest === this) prof = CONFIG.DEFENSOR_PROF_MIN;
        }
        this.aiSafeDepth = prof;
    },

    _salidaArquero(ball, allPlayers, danger) {
        if (danger || !allPlayers || ball.owner === this) return null;
        const owner = ball.owner;
        const lineY = this.team === 'local' ? CONFIG.FIELD.BOTTOM : CONFIG.FIELD.TOP;
        const goal = this.team === 'local' ? CONFIG.GOAL_SOUTH : CONFIG.GOAL_NORTH;
        const cx = goal.x + goal.w / 2;
        const aiProf = (this.profile && this.profile.aiProfile) || null;
        const rushMul = aiProf ? aiProf.gkRushMul : 1;

        if (Math.abs(ball.pos.y - lineY) > CONFIG.AREA_PROFUNDIDAD * Math.min(1.12, rushMul)) return null;
        if (Math.abs(ball.pos.x - cx) > CONFIG.AREA_MITAD_ANCHO) return null;
        if ((ball.z || 0) > CONFIG.CONTROL_Z + 6) return null;
        const dGK = this.pos.distanceTo(ball.pos);
        if (owner) {
            if (owner.team === this.team) return null;
            if (dGK > 70 * rushMul) return null;
        } else {
            if (Math.hypot(ball.vel.x, ball.vel.y) > 3.0) return null;
            for (let i = 0; i < allPlayers.length; i++) {
                const p = allPlayers[i];
                if (!p || p === this || p.isGK) continue;
                const d = p.pos.distanceTo(ball.pos);
                if (p.team === this.team ? d + 6 < dGK : d + 2 < dGK) return null;
            }
        }
        const gkp = this.diff ? this.diff.gk : null;
        const speedMul = Math.max(0.92, Math.min(1.15, rushMul));
        if (owner) {
            const depth = Math.abs(ball.pos.y - lineY);
            const profMax = rushMul > 1.05 ? 58 : 52;
            const profObj = Math.max(24, Math.min(profMax, depth * 0.6 * speedMul));
            const ty = this.team === 'local' ? lineY - profObj : lineY + profObj;
            const tx = Math.max(goal.x - 10, Math.min(goal.x + goal.w + 10, cx + (ball.pos.x - cx) * 0.7));
            return { tx, ty, sp: (gkp ? gkp.speed : 0.92) * 1.2 * speedMul, parcial: true };
        }
        const lead = 6;
        let tx = ball.pos.x + ball.vel.x * lead;
        let ty = ball.pos.y + ball.vel.y * lead + 27;
        const f = CONFIG.FIELD;
        tx = Math.max(f.LEFT + 14, Math.min(f.RIGHT - 14, tx));
        if (this.team === 'local') ty = Math.min(ty, f.BOTTOM + 14);
        return { tx, ty, sp: (gkp ? gkp.speed : 0.92) * 1.5 * speedMul };
    },

    _isSecondNearest(ball, allPlayers) {
        let best = null, bestD2 = Infinity;
        let second = null, secondD2 = Infinity;
        for (let i = 0; i < allPlayers.length; i++) {
            const p = allPlayers[i];
            if (!p || p.team !== this.team || p.isGK) continue;
            const d2 = distSq2D(p.pos.x, p.pos.y, ball.pos.x, ball.pos.y);
            if (d2 < bestD2) {
                secondD2 = bestD2;
                second = best;
                bestD2 = d2;
                best = p;
            } else if (d2 < secondD2) {
                secondD2 = d2;
                second = p;
            }
        }
        return second === this;
    },

    _aiCarry(dt, ball, players, attackDir) {
        const d = this.diff;
        const aiProf = (this.profile && this.profile.aiProfile) || null;
        const mods = this.attrMods;
        const goal = this.team === 'local' ? CONFIG.GOAL_NORTH : CONFIG.GOAL_SOUTH;
        const goalCx = goal.x + goal.w / 2;
        const lineY = goal.lineY;
        let enemyGK = null;
        let nearOpp = null, nearOppDist = Infinity;
        for (let i = 0; i < players.length; i++) {
            const p = players[i];
            if (!p || p.team === this.team) continue;
            if (p.isGK) {
                enemyGK = p;
            } else {
                const dd = p.pos.distanceTo(this.pos);
                if (dd < nearOppDist) { nearOppDist = dd; nearOpp = p; }
            }
        }
        const dGoal = Math.hypot(goalCx - this.pos.x, lineY - this.pos.y);

        this.aiActTimer -= dt;
        if (this.aiActTimer <= 0) {
            this.aiActTimer = d.react * (0.8 + Math.random() * 0.4);
            const pressured = nearOpp && nearOppDist < d.pressureDist;
            const shotBias = aiProf ? aiProf.shotBias : 0;
            const passBias = aiProf ? aiProf.passBias : 0;
            const shootDistEff = d.shootDist * (1 + Math.max(-0.08, Math.min(0.10, shotBias * 0.25)));
            const shootProbEff = Math.max(0.12, Math.min(0.85, d.shootProb + shotBias * 0.22));
            const passProbEff = d.passProb > 0 ? Math.max(0.05, Math.min(0.92, d.passProb + passBias * 0.25)) : 0;

            // 1) REMATE
            const ahead = (lineY - this.pos.y) * attackDir > 0;
            if (ahead && dGoal < shootDistEff) {
                const forced = dGoal < 120 || (pressured && dGoal < shootDistEff * 0.8);
                if (forced || Math.random() < shootProbEff) {
                    const postL = goal.x + 17, postR = goal.x + goal.w - 17;
                    let aimX;
                    if (enemyGK) aimX = enemyGK.pos.x > goalCx ? postL : postR;
                    else aimX = Math.random() < 0.5 ? postL : postR;
                    if (Math.abs(this.pos.x - goalCx) > 75) aimX = this.pos.x < goalCx ? postR : postL;
                    const adx = aimX - this.pos.x;
                    const ady = (lineY + attackDir * 18) - this.pos.y;
                    const alen = Math.hypot(adx, ady) || 1;
                    const dirX = adx / alen, dirY = ady / alen;
                    const precMod = (mods && mods.precision) || 1;
                    const aimErrEff = d.aimErr / precMod;
                    const ang = (Math.random() - 0.5) * 2 * aimErrEff;
                    const c = Math.cos(ang), s = Math.sin(ang);
                    const shot = this._tmpDir.set(dirX * c - dirY * s, dirX * s + dirY * c);
                    const vzTiro = CONFIG.SHOT_VZ_MIN + Math.min(1, dGoal / 260) * 1.1 + Math.random() * 0.5;
                    const tiroMod = ((mods && mods.tiro) || 1) * (this._clutchActivo ? 1.05 : 1);
                    const shotPow = CONFIG.KICK_POWER * d.shotPower * tiroMod * (0.92 + Math.random() * 0.16);
                    this._aiKick(ball, shot, shotPow, vzTiro);
                    (this._stats || ball._stats)?.registrarTiro({
                        jugador: this,
                        alArco: esTiroAlArcoProyectado(ball.pos, shot, shotPow, vzTiro, this.team),
                        tipo: 'pie',
                    });
                    return 'kicked';
                }
            }

            // 2) PASE
            if (pressured && Math.random() < passProbEff) {
                let best = null, bestScore = -Infinity;
                for (let i = 0; i < players.length; i++) {
                    const m = players[i];
                    if (!m || m === this || m.isGK || m.team !== this.team) continue;
                    let free = Infinity;
                    for (let k = 0; k < players.length; k++) {
                        const e = players[k];
                        if (!e || e.isGK || e.team === this.team) continue;
                        free = Math.min(free, e.pos.distanceTo(m.pos));
                    }
                    const progress = (m.pos.y - this.pos.y) * attackDir;
                    const dist = m.pos.distanceTo(this.pos);
                    if (free < 42 || dist < 40 || dist > 260) continue;
                    const score = progress * 0.9 + free * 0.6 - dist * 0.15;
                    if (score > bestScore) { bestScore = score; best = m; }
                }
                if (best && bestScore > -30) {
                    const bvx = best.vel ? best.vel.x : 0;
                    const bvy = best.vel ? best.vel.y : 0;
                    const px = best.pos.x + bvx * 4;
                    const py = best.pos.y + bvy * 4;
                    const pdx = px - ball.pos.x;
                    const pdy = py - ball.pos.y;
                    const distance = Math.hypot(pdx, pdy) || 1;
                    const dir = this._tmpDir.set(pdx / distance, pdy / distance);
                    let cerrado = false;
                    for (let k = 0; k < players.length; k++) {
                        const e = players[k];
                        if (!e || e.isGK || e.team === this.team) continue;
                        const t = Math.max(0, Math.min(1, ((e.pos.x - ball.pos.x) * dir.x + (e.pos.y - ball.pos.y) * dir.y) / Math.max(1, distance)));
                        const cxp = ball.pos.x + dir.x * distance * t, cyp = ball.pos.y + dir.y * distance * t;
                        if (distSq2D(e.pos.x, e.pos.y, cxp, cyp) < 20 * 20) { cerrado = true; break; }
                    }
                    if (cerrado && distance > 70) {
                        this.facing.copy(dir);
                        ball.lanzarElevado(dir, distance, this.team, Math.min(6.0, CONFIG.LOB_VZ + distance / 300));
                        this.hasBall = false;
                        this.kickTimer = CONFIG.KICK_ANIM_SEC;
                        (this._stats || ball._stats)?.registrarPase({ jugador: this, elevado: true });
                        return 'kicked';
                    }
                    const paseMod = (mods && mods.pase) || 1;
                    const needed = Math.max(1.8, Math.min(10.0, distance * (1 - CONFIG.BALL_FRICTION) * 1.12));
                    const power = Math.min(CONFIG.PASS_POWER_MAX, needed * CONFIG.PASS_POWER_BOOST * paseMod);
                    this._aiKick(ball, dir, power);
                    ball.setPassDrag(power, distance * 1.12, this);
                    (this._stats || ball._stats)?.registrarPase({ jugador: this, elevado: false });
                    return 'kicked';
                }
            }
        }

        // 3) CONDUCCIÓN
        const dribBias = aiProf ? aiProf.dribbleBias : 0;
        let tx = this.pos.x + (goalCx - this.pos.x) * (dGoal < d.shootDist ? 0.35 : 0.06);
        let ty = this.pos.y + attackDir * 60;
        if (nearOpp && nearOppDist < 90 && (nearOpp.pos.y - this.pos.y) * attackDir > -14) {
            const side = this.pos.x >= nearOpp.pos.x ? 1 : -1;
            const dodgeAmp = (d.react < 0.12 ? 62 : 44) * (1 + Math.max(0, dribBias) * 0.25);
            tx += side * dodgeAmp;
        }
        tx = Math.max(CONFIG.FIELD.LEFT + 24, Math.min(CONFIG.FIELD.RIGHT - 24, tx));
        ty = Math.max(CONFIG.FIELD.TOP + 12, Math.min(CONFIG.FIELD.BOTTOM - 14, ty));
        return { x: tx, y: ty };
    },

    _aiKick(ball, dir, power, vz = 0) {
        this.facing.copy(dir);
        ball.kick(dir, power, vz, this.team);
        this.hasBall = false;
        this.kickTimer = CONFIG.KICK_ANIM_SEC;
    },

    _gkSacarPelota(ball, allPlayers, attackDir) {
        let pressured = false;
        if (allPlayers) {
            for (let i = 0; i < allPlayers.length; i++) {
                const e = allPlayers[i];
                if (!e || e.isGK || e.team === this.team) continue;
                if (distSq2D(e.pos.x, e.pos.y, this.pos.x, this.pos.y) < 90 * 90) { pressured = true; break; }
            }
        }
        let best = null, bestScore = -Infinity;
        if (allPlayers) {
            for (let i = 0; i < allPlayers.length; i++) {
                const m = allPlayers[i];
                if (!m || m.isGK || m.team !== this.team) continue;
                const dist = m.pos.distanceTo(this.pos);
                if (dist < 70 || dist > 230) continue;
                const progress = (m.pos.y - this.pos.y) * attackDir;
                if (progress < 20) continue;
                let free = Infinity;
                for (let k = 0; k < allPlayers.length; k++) {
                    const e = allPlayers[k];
                    if (!e || e.isGK || e.team === this.team) continue;
                    free = Math.min(free, e.pos.distanceTo(m.pos));
                }
                if (free < 36) continue;
                const lateral = Math.abs(m.pos.x - CONFIG.WIDTH / 2);
                const score = progress * 1.1 + free * 0.7 - dist * 0.12 - Math.max(0, lateral - 90) * 0.08;
                if (score > bestScore) { bestScore = score; best = m; }
            }
        }
        if (best && bestScore > -20 && (!pressured || Math.random() < 0.72)) {
            const bvx = best.vel ? best.vel.x : 0;
            const bvy = best.vel ? best.vel.y : 0;
            const pdx = best.pos.x + bvx * 3 - ball.pos.x;
            const pdy = best.pos.y + bvy * 3 - ball.pos.y;
            const rawDist = Math.hypot(pdx, pdy) || 1;
            const dir = this._tmpDir.set(pdx / rawDist, pdy / rawDist);
            const distance = Math.max(60, Math.min(220, rawDist));
            let cerrado = false;
            for (let k = 0; allPlayers && k < allPlayers.length; k++) {
                const e = allPlayers[k];
                if (!e || e.isGK || e.team === this.team) continue;
                const t = Math.max(0, Math.min(1,
                    ((e.pos.x - ball.pos.x) * dir.x + (e.pos.y - ball.pos.y) * dir.y) / Math.max(1, distance)));
                const px = ball.pos.x + dir.x * distance * t;
                const py = ball.pos.y + dir.y * distance * t;
                if (distSq2D(e.pos.x, e.pos.y, px, py) < 22 * 22) { cerrado = true; break; }
            }
            this.facing.copy(dir);
            const esElevado = cerrado || distance > 140 || pressured;
            if (esElevado) {
                ball.lanzarElevado(dir, distance, this.team, Math.min(5.4, CONFIG.LOB_VZ + distance / 280));
            } else {
                const paseMod = (this.attrMods && this.attrMods.pase) || 1;
                const needed = Math.max(1.8, Math.min(9.5, distance * (1 - CONFIG.BALL_FRICTION) * 1.15));
                const power = Math.min(CONFIG.PASS_POWER_MAX, needed * CONFIG.PASS_POWER_BOOST * paseMod);
                ball.kick(dir, power, 0, this.team);
                ball.setPassDrag(power, distance * 1.1, this);
            }
            this.hasBall = false;
            this.kickTimer = CONFIG.KICK_ANIM_SEC;
            this.gkAction = 'ready';
            this.gkDiveCooldown = 0.55;
            (this._stats || ball._stats)?.registrarPase({ jugador: this, elevado: esElevado });
            return;
        }
        const sideBias = (Math.random() < 0.5 ? -1 : 1) * (0.42 + Math.random() * 0.38);
        const towardCenter = Math.max(-0.18, Math.min(0.18, (CONFIG.WIDTH / 2 - this.pos.x) / 220));
        const clearance = this._tmpDir.set(sideBias + towardCenter, attackDir).normalize();
        this.facing.copy(clearance);
        ball.lanzarElevado(clearance, 150 + Math.random() * 70, this.team, 4.4 + Math.random() * 0.9);
        this.hasBall = false;
        this.kickTimer = CONFIG.KICK_ANIM_SEC;
        this.gkAction = 'ready';
        this.gkDiveCooldown = 0.55;
        (this._stats || ball._stats)?.registrarDespeje({ jugador: this });
    },

    _updateGoalkeeperAI(dt, ball, goalY, attackDir, allPlayers) {
        if (!ball) return;
        if (ball.owner === this) {
            this.hasBall = true;
            if (this.gkActionTimer <= 0) this._gkSacarPelota(ball, allPlayers, attackDir);
            return;
        }
        const goal = this.team === 'local' ? CONFIG.GOAL_SOUTH : CONFIG.GOAL_NORTH;
        const goalCenter = goal.x + goal.w / 2;
        const ownGoalDir = this.team === 'local' ? 1 : -1;
        const incoming = ball.vel.y * ownGoalDir > 0.65;
        const towardGoal = (ball.pos.y - goalY) * ownGoalDir < 0;
        const aiProf = (this.profile && this.profile.aiProfile) || null;
        const reflexMul = aiProf ? aiProf.gkReflexMul : 1;

        let predictedX = ball.pos.x;
        let eta = 99;
        if (incoming) {
            eta = (goalY - ball.pos.y) / (ball.vel.y || 0.001);
            const gk = this.diff ? this.diff.gk : null;
            if (eta >= 0 && eta < (gk ? gk.look : 1.15)) {
                predictedX = ball.pos.x + ball.vel.x * Math.min(eta, gk ? gk.cap : 0.85);
            }
        }
        const gkp = this.diff ? this.diff.gk : null;

        const insideGoalMouth = predictedX > goal.x + 5 && predictedX < goal.x + goal.w - 5;
        const etaLim = (gkp ? gkp.eta : 0.30) * Math.min(1.08, reflexMul);
        const danger = incoming && towardGoal && eta >= 0 && eta < etaLim && insideGoalMouth;
        const lateral = predictedX - this.pos.x;

        if (danger && this.gkDiveCooldown <= 0 && this.gkAction !== 'dive' && this.gkAction !== 'catch') {
            this.gkDiveDir = Math.abs(lateral) > 7 ? Math.sign(lateral) : (ball.vel.x >= 0 ? 1 : -1);
            const height = Math.abs(ball.pos.y - goalY);
            this.gkAction = height < 30 ? 'dive_low' : (height < 68 ? 'dive_mid' : 'dive_up');
            this.gkActionTimer = 0.30;
            this.gkDiveCooldown = (gkp ? gkp.cooldown : 2.05) / Math.min(1.08, reflexMul);
            this.gkTargetX = Math.max(goal.x - 5, Math.min(goal.x + goal.w + 5, predictedX));
        }

        const salida = (this.gkAction.startsWith('dive') || this.gkAction === 'catch') ? null : this._salidaArquero(ball, allPlayers, danger);
        if (salida) {
            this.gkSalida = !salida.parcial;
            const ddx = salida.tx - this.pos.x, ddy = salida.ty - this.pos.y;
            const dd = Math.hypot(ddx, ddy) || 1;
            const k = Math.min(1, dd / 14);
            this.vel.x = ddx / dd * salida.sp * k;
            this.vel.y = ddy / dd * salida.sp * k;
            this.pos.x += this.vel.x;
            this.pos.y += this.vel.y;
            this.facing.set(Math.sign(ball.pos.x - this.pos.x) * 0.3, -ownGoalDir);
            if (this.gkActionTimer <= 0 && !danger) this.gkAction = 'ready';
            return;
        }
        const volviendo = this.gkSalida;

        const readX = ball.pos.x + (incoming ? ball.vel.x * (gkp ? gkp.readLead : 0.18) : 0);
        const homeX = goalCenter + Math.max(-48, Math.min(48, (readX - goalCenter) * (gkp ? gkp.follow : 0.58)));
        let targetX = homeX;
        if (this.gkAction.startsWith('dive')) targetX = this.gkTargetX;
        const maxX = goalCenter + goal.w * 0.5 + 12;
        targetX = Math.max(goalCenter - goal.w * 0.5 - 12, Math.min(maxX, targetX));
        const diving = this.gkAction.startsWith('dive');
        const diveSpeedMul = diving ? Math.min(1.08, reflexMul) : 1;
        const maxSpeed = (diving ? (gkp ? gkp.diveSpeed : 1.85) * diveSpeedMul : (gkp ? gkp.speed : 0.92)) * (volviendo ? 1.6 : 1);
        const dx = targetX - this.pos.x;
        this.vel.x = Math.max(-maxSpeed, Math.min(maxSpeed, dx * (diving ? (gkp ? gkp.diveResp : 0.13) * diveSpeedMul : (gkp ? 0.060 * gkp.speed / 0.92 : 0.060))));
        const targetY = goalY + (this.gkAction.startsWith('dive') ? -ownGoalDir * 4 : 0);
        const maxVY = volviendo ? 1.6 : 0.9;
        this.vel.y = Math.max(-maxVY, Math.min(maxVY, (targetY - this.pos.y) * 0.08));
        this.pos.x += this.vel.x;
        this.pos.y += this.vel.y;
        if (volviendo) {
            const gx0 = goal.x - 10, gx1 = goal.x + goal.w + 10;
            if (this.pos.x >= gx0 && this.pos.x <= gx1 && Math.abs(this.pos.y - goalY) <= 8) this.gkSalida = false;
        }
        if (Math.abs(this.vel.x) + Math.abs(this.vel.y) > 0.08) this.facing.set(Math.sign(this.vel.x) || 0, -ownGoalDir * 0.12);
        else this.facing.set((ball.pos.x >= this.pos.x ? 1 : -1) * 0.15, -ownGoalDir);

        if (this.gkActionTimer <= 0 && !danger) this.gkAction = 'ready';
    },
});

export { Jugador };
