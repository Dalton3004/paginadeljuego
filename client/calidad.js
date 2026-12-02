/**
 * Quality Manager Adaptativo + Profiler F3 (exclusivo de desarrollo) — Liga Chaquito F8.
 *
 * REGLA INQUEBRANTABLE: jamás modifica física, velocidades, hitboxes ni el paso fijo de 60 Hz.
 * Únicamente escala densidad cosmética (lluvia, salpicaduras, polvo, chispas y confeti).
 */

export const CALIDADES_VALIDAS = ['auto', 'alta', 'media', 'baja'];

export function normalizarCalidadGrafica(valor) {
    const v = String(valor || 'auto').toLowerCase();
    return CALIDADES_VALIDAS.includes(v) ? v : 'auto';
}

export function esEntornoDevProfiling(loc = typeof location !== 'undefined' ? location : null) {
    if (!loc) return false;
    const host = String(loc.hostname || '').toLowerCase();
    const search = String(loc.search || '');
    if (/[?&]debug=1\b/.test(search)) return true;
    return host === 'localhost' || host === '127.0.0.1' || host === '';
}

export function factorDesdeFps(fps) {
    if (fps >= 55) return { nivel: 'ALTA', factorParticulas: 1.0, factorClima: 1.0 };
    if (fps >= 45) return { nivel: 'MEDIA+', factorParticulas: 0.75, factorClima: 0.75 };
    if (fps >= 35) return { nivel: 'MEDIA', factorParticulas: 0.50, factorClima: 0.55 };
    return { nivel: 'BAJA', factorParticulas: 0.25, factorClima: 0.30 };
}

export class QualityManager {
    constructor({ modoInicial = 'auto' } = {}) {
        this.modo = normalizarCalidadGrafica(modoInicial);
        this.fps = 60;
        this.nivelEfectivo = 'ALTA';
        this.factorParticulas = 1.0;
        this.factorClima = 1.0;

        this._frames = 0;
        this._acumSeg = 0;
        this._aplicarModoFijo();

        // Métricas de desarrollo para overlay F3
        this.devPermitido = esEntornoDevProfiling();
        this.mostrarOverlayDev = false;
        this.simMs = 0;
        this.renderMs = 0;
    }

    setModo(nuevoModo) {
        const norm = normalizarCalidadGrafica(nuevoModo);
        if (norm === this.modo) return;
        this.modo = norm;
        this._aplicarModoFijo();
    }

    _aplicarModoFijo() {
        if (this.modo === 'alta') {
            this.nivelEfectivo = 'ALTA';
            this.factorParticulas = 1.0;
            this.factorClima = 1.0;
        } else if (this.modo === 'media') {
            this.nivelEfectivo = 'MEDIA';
            this.factorParticulas = 0.60;
            this.factorClima = 0.65;
        } else if (this.modo === 'baja') {
            this.nivelEfectivo = 'BAJA';
            this.factorParticulas = 0.25;
            this.factorClima = 0.30;
        }
    }

    registrarFrame(deltaMs) {
        if (!(deltaMs > 0) || deltaMs > 500) return;
        this._frames += 1;
        this._acumSeg += deltaMs / 1000;
        if (this._acumSeg >= 1.25) {
            const medido = this._frames / this._acumSeg;
            this.fps = Math.round((this.fps * 0.35 + medido * 0.65) * 10) / 10;
            this._frames = 0;
            this._acumSeg = 0;
            if (this.modo === 'auto') {
                const f = factorDesdeFps(this.fps);
                this.nivelEfectivo = f.nivel;
                this.factorParticulas = f.factorParticulas;
                this.factorClima = f.factorClima;
            }
        }
    }

    alternarOverlayDev() {
        if (!this.devPermitido) return false;
        this.mostrarOverlayDev = !this.mostrarOverlayDev;
        return this.mostrarOverlayDev;
    }

    dibujarOverlayDev(ctx, { fxParts = 0, spriteCacheSize = 0, enLinea = false } = {}) {
        if (!this.devPermitido || !this.mostrarOverlayDev || !ctx) return;
        ctx.save();
        ctx.fillStyle = 'rgba(4, 10, 22, 0.84)';
        ctx.fillRect(8, 44, 198, 72);
        ctx.strokeStyle = '#5fd8d0';
        ctx.lineWidth = 1;
        ctx.strokeRect(8, 44, 198, 72);
        ctx.fillStyle = '#5fd8d0';
        ctx.font = 'bold 9px Courier New';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`DEV F3 · FPS: ${this.fps.toFixed(0)} (${this.modo.toUpperCase()}/${this.nivelEfectivo})`, 14, 50);
        ctx.fillStyle = '#dce8f7';
        ctx.fillText(`SIM: ${this.simMs.toFixed(2)}ms · RND: ${this.renderMs.toFixed(2)}ms`, 14, 64);
        ctx.fillText(`FX: ${fxParts} parts · CACHE: ${spriteCacheSize}`, 14, 78);
        ctx.fillText(`RED: ${enLinea ? 'ONLINE 60Hz' : 'LOCAL 60Hz'}`, 14, 92);
        ctx.restore();
    }
}
