import { Game } from '../game.js';
function drawRoundedBox(ctx, x, y, w, h, r = 8) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
}

// Game — menús de pausa y fin de partido con estética arcade de cancha.
Object.assign(Game.prototype, {
    _drawPauseMenu(ctx) {
        const W = CONFIG.WIDTH, H = CONFIG.HEIGHT;
        const g = this.gestor;
        ctx.save();
        ctx.fillStyle = 'rgba(4, 18, 10, 0.86)';
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (this._pauseHelpOpen) {
            this._drawComoJugar(ctx);
            ctx.restore();
            return;
        }

        const opts = this._pauseOptions();
        const n = opts.length;
        if (g.pauseMenuSelection < 0 || g.pauseMenuSelection >= n) g.pauseMenuSelection = 0;

        const cardW = 348;
        const cardH = 132 + n * 58;
        const cardX = (W - cardW) / 2;
        const cardY = Math.max(66, (H - cardH) / 2 - 10);

        // Sombra 3D arcade debajo del tablero
        ctx.fillStyle = 'rgba(2, 10, 5, 0.85)';
        drawRoundedBox(ctx, cardX, cardY + 5, cardW, cardH, 14);
        ctx.fill();

        const cardGrad = ctx.createLinearGradient(0, cardY, 0, cardY + cardH);
        cardGrad.addColorStop(0, 'rgba(19, 72, 39, 0.98)');
        cardGrad.addColorStop(1, 'rgba(9, 34, 18, 0.99)');
        ctx.fillStyle = cardGrad;
        ctx.strokeStyle = '#57de7e';
        ctx.lineWidth = 2.5;
        drawRoundedBox(ctx, cardX, cardY, cardW, cardH, 14);
        ctx.fill();
        ctx.stroke();

        // Línea interna de cal sutil
        ctx.strokeStyle = 'rgba(235, 255, 240, 0.16)';
        ctx.lineWidth = 1;
        drawRoundedBox(ctx, cardX + 6, cardY + 6, cardW - 12, cardH - 12, 10);
        ctx.stroke();

        ctx.font = '900 22px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillStyle = '#ffcc00';
        const online = this.enLinea;
        ctx.fillText(online ? '⚽ MENÚ EN PARTIDO' : '⚽ PARTIDO EN PAUSA', W / 2, cardY + 42, cardW - 36);

        const y0 = cardY + 84, gap = 56, btnW = 288, btnH = 44;
        opts.forEach((opt, i) => {
            const btn = { x: (W - btnW) / 2, y: y0 + i * gap, w: btnW, h: btnH };
            this.pauseButtons[opt.action] = btn;
            const selected = g.pauseMenuSelection === i;

            // Relieve inferior del botón arcade
            ctx.fillStyle = selected ? '#7c5600' : '#04140a';
            drawRoundedBox(ctx, btn.x, btn.y + 3, btn.w, btn.h, 10);
            ctx.fill();

            ctx.fillStyle = selected ? '#ffd633' : 'rgba(21, 78, 43, 0.96)';
            ctx.strokeStyle = selected ? '#fff6ad' : 'rgba(126, 242, 160, 0.6)';
            ctx.lineWidth = selected ? 2.2 : 1.5;
            drawRoundedBox(ctx, btn.x, btn.y, btn.w, btn.h, 10);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = selected ? '#081c0e' : '#f5fff7';
            ctx.font = '800 14px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(opt.label, W / 2, btn.y + btn.h / 2, btn.w - 30);
        });

        ctx.fillStyle = 'rgba(6, 24, 13, 0.96)';
        ctx.strokeStyle = 'rgba(124, 240, 158, 0.45)';
        ctx.lineWidth = 1.2;
        drawRoundedBox(ctx, 18, H - 46, W - 36, 24, 7);
        ctx.fill();
        ctx.stroke();

        ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillStyle = '#dff7e6';
        ctx.fillText(
            online
                ? 'EL PARTIDO SIGUE EN CURSO  ·  ESC PARA VOLVER'
                : '↑ ↓ PARA ELEGIR  ·  ENTER PARA CONFIRMAR  ·  ESC PARA VOLVER',
            W / 2,
            H - 34,
            W - 52
        );
        ctx.restore();
    },
    _drawComoJugar(ctx) {
        const W = CONFIG.WIDTH, H = CONFIG.HEIGHT;
        const tactil = this._esTactil();
        ctx.font = '900 24px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillStyle = '#ffcc00';
        ctx.fillText('⚽ CÓMO JUGAR', W / 2, 66, W - 40);
        ctx.font = '800 12px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillStyle = '#7ef5a6';
        ctx.fillText(tactil ? 'CONTROLES TÁCTILES EN CANCHA' : 'CONTROLES DE TECLADO EN CANCHA', W / 2, 96, W - 40);

        const lineas = tactil ? [
            ['Joystick', 'Mover al jugador en 360°'],
            ['SPRINT', 'Correr más rápido (consume energía)'],
            ['PASE', 'Pase al compañero perfilado'],
            ['CAMBIAR', 'Cambiar de jugador controlado'],
            ['TIRO', 'Con pelota: mantener para cargar potencia'],
            ['BARRER', 'Sin pelota: entrada / quite al piso'],
            ['PAUSA', 'Abrir o cerrar este menú']
        ] : [
            ['WASD / Flechas', 'Mover al jugador'],
            ['SHIFT', 'Sprint (consume energía)'],
            ['ESPACIO', 'Con pelota: cargar tiro · sin pelota: barrer'],
            ['E', 'Pase rasante al compañero'],
            ['R', 'Pase elevado (por arriba)'],
            ['Q', 'Cambiar de jugador activo'],
            ['ESC', 'Pausar o reanudar']
        ];

        const boxX = 24, boxW = W - 48;
        const keyColW = 122;
        const rowH = 35;
        const y = 124;
        lineas.forEach(([tecla, desc], i) => {
            const by = y + i * rowH;
            ctx.fillStyle = i % 2 === 0 ? 'rgba(20, 72, 39, 0.95)' : 'rgba(12, 46, 25, 0.95)';
            ctx.strokeStyle = 'rgba(124, 240, 158, 0.34)';
            ctx.lineWidth = 1;
            drawRoundedBox(ctx, boxX, by, boxW, rowH - 4, 7);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#ffcc00';
            ctx.textAlign = 'left';
            ctx.font = '800 11.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(tecla, boxX + 12, by + (rowH - 4) / 2, keyColW - 14);

            ctx.fillStyle = '#f2fff5';
            ctx.font = '600 11.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(desc, boxX + keyColW + 8, by + (rowH - 4) / 2, boxW - keyColW - 20);
        });

        const btnW = 220, btnH = 44;
        const btn = { x: (W - btnW) / 2, y: H - 82, w: btnW, h: btnH };
        this.pauseButtons.volverAyuda = btn;
        ctx.fillStyle = '#7c5600';
        drawRoundedBox(ctx, btn.x, btn.y + 3, btn.w, btn.h, 10);
        ctx.fill();

        ctx.fillStyle = '#ffd633';
        ctx.strokeStyle = '#fff3a1';
        ctx.lineWidth = 2;
        drawRoundedBox(ctx, btn.x, btn.y, btn.w, btn.h, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#081c0e';
        ctx.font = '800 15px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('VOLVER', W / 2, btn.y + btn.h / 2, btn.w - 28);

        ctx.font = '600 11px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillStyle = '#cbeed4';
        ctx.fillText('ESC O TOCÁ VOLVER PARA REGRESAR AL MENÚ', W / 2, H - 22, W - 36);
    },
    _drawEndMenu(ctx) {
        const g = this.gestor;
        const W = CONFIG.WIDTH;
        const H = CONFIG.HEIGHT;
        const alpha = Math.max(0, Math.min(1, g.cartelAlpha || 0));
        const result = g.cartel || 'FIN';
        const resultColors = {
            VICTORIA: '#4af27e',
            DERROTA: '#ff626c',
            EMPATE: '#ffd45a'
        };
        const resultColor = resultColors[result] || '#ffcc00';

        const soyVisitante = this.enLinea && this.rolEnLinea === 'Visitante';
        const golesMios = soyVisitante ? g.golesRival : g.golesLocal;
        const golesRival = soyVisitante ? g.golesLocal : g.golesRival;

        ctx.save();
        ctx.globalAlpha = alpha;

        // Fondo de césped cortado nocturno
        for (let sy = 0, band = 0; sy < H; sy += 42, band++) {
            ctx.fillStyle = band % 2 === 0 ? '#0b2d18' : '#082312';
            ctx.fillRect(0, sy, W, 42);
        }

        // Círculo central sutil de cal
        ctx.strokeStyle = 'rgba(235, 255, 240, 0.1)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, 110, 0, Math.PI * 2);
        ctx.stroke();

        const glow = ctx.createRadialGradient(W / 2, 155, 8, W / 2, 155, 250);
        glow.addColorStop(0, resultColor + '3d');
        glow.addColorStop(1, '#00000000');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);

        ctx.strokeStyle = resultColor;
        ctx.globalAlpha = alpha * 0.82;
        ctx.lineWidth = 2.5;
        drawRoundedBox(ctx, 14, 14, W - 28, H - 28, 14);
        ctx.stroke();
        ctx.globalAlpha = alpha;

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#a8e6b8';
        ctx.font = '800 12px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText('⚽ LIGA CHAQUITO F8', W / 2, 66, W - 48);

        ctx.shadowColor = resultColor;
        ctx.shadowBlur = 16;
        ctx.fillStyle = resultColor;
        ctx.font = `900 ${result === 'EMPATE' ? 36 : 40}px system-ui, -apple-system, Segoe UI, Arial, sans-serif`;
        ctx.fillText(
            result === 'VICTORIA' ? '¡VICTORIA!' :
            result === 'DERROTA' ? 'DERROTA' :
            result === 'EMPATE' ? '¡EMPATE!' : 'PARTIDO FINALIZADO',
            W / 2,
            136,
            W - 52
        );
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#e5faec';
        ctx.font = '600 13px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText(
            result === 'VICTORIA' ? '¡Gran partido! Te llevás los tres puntos.' :
            result === 'DERROTA' ? 'Fin del partido. ¡A buscar la revancha!' :
            'Un partido muy parejo.',
            W / 2,
            180,
            W - 56
        );

        const panelX = 42, panelY = 216, panelW = W - 84, panelH = 112;
        ctx.fillStyle = 'rgba(6, 25, 14, 0.88)';
        ctx.strokeStyle = 'rgba(124, 240, 158, 0.55)';
        ctx.lineWidth = 2;
        drawRoundedBox(ctx, panelX, panelY, panelW, panelH, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#b4e3c2';
        ctx.font = '800 11px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText('TU EQUIPO', W / 2 - 91, panelY + 26, 120);
        ctx.fillText('RIVAL', W / 2 + 91, panelY + 26, 120);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 42px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText(String(golesMios), W / 2 - 91, panelY + 74);
        ctx.fillText(String(golesRival), W / 2 + 91, panelY + 74);
        ctx.fillStyle = '#ffcc00';
        ctx.font = '900 28px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText(':', W / 2, panelY + 71);

        if (this.modoLiga) {
            g.endMenuSelection = 0;
            this.endButtons.revancha = { x: 85, y: 390, w: 310, h: 54 };
            this.endButtons.menu = { x: -999, y: -999, w: 0, h: 0 };
            ctx.fillStyle = '#82ffaa';
            ctx.font = '700 12px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText('RESULTADO GUARDADO EN LA LIGA', W / 2, 364, W - 56);
            this._drawEndButton(ctx, this.endButtons.revancha, 'CONTINUAR', true);
        } else {
            this.endButtons.revancha = { x: 85, y: 365, w: 310, h: 52 };
            this.endButtons.menu = { x: 85, y: 433, w: 310, h: 52 };
            this._drawEndButton(ctx, this.endButtons.revancha, 'REVANCHA', g.endMenuSelection === 0);
            this._drawEndButton(ctx, this.endButtons.menu, 'MENÚ PRINCIPAL', g.endMenuSelection === 1);
        }

        ctx.fillStyle = '#b4e3c2';
        ctx.font = '600 11px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText('↑ ↓ / W S PARA ELEGIR  ·  ENTER O CLIC PARA CONFIRMAR', W / 2, H - 44, W - 40);
        ctx.restore();
    },
    _drawEndButton(ctx, btn, label, selected) {
        ctx.fillStyle = selected ? '#7c5600' : '#04140a';
        drawRoundedBox(ctx, btn.x, btn.y + 3, btn.w, btn.h, 11);
        ctx.fill();

        ctx.fillStyle = selected ? '#ffd633' : 'rgba(20, 74, 40, 0.96)';
        ctx.strokeStyle = selected ? '#fff4ad' : 'rgba(124, 240, 158, 0.58)';
        ctx.lineWidth = selected ? 2.5 : 1.5;
        drawRoundedBox(ctx, btn.x, btn.y, btn.w, btn.h, 11);
        ctx.fill();
        ctx.stroke();

        ctx.font = '800 16px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = selected ? '#081c0e' : '#f5fff7';
        ctx.fillText(label, btn.x + btn.w / 2, btn.y + btn.h / 2, btn.w - 28);
    },
});
