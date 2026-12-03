import { Game } from '../game.js';
function drawRoundedBox(ctx, x, y, w, h, r = 8) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
}

// Game — menús de pausa y fin de partido.
Object.assign(Game.prototype, {
    _drawPauseMenu(ctx) {
        const W = CONFIG.WIDTH, H = CONFIG.HEIGHT;
        const g = this.gestor;
        ctx.save();
        ctx.fillStyle = 'rgba(4, 11, 24, 0.86)';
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

        const cardW = 344;
        const cardH = 128 + n * 58;
        const cardX = (W - cardW) / 2;
        const cardY = Math.max(68, (H - cardH) / 2 - 10);

        ctx.fillStyle = 'rgba(10, 23, 46, 0.96)';
        ctx.strokeStyle = 'rgba(88, 180, 255, 0.45)';
        ctx.lineWidth = 2;
        drawRoundedBox(ctx, cardX, cardY, cardW, cardH, 14);
        ctx.fill();
        ctx.stroke();

        ctx.font = 'bold 24px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillStyle = '#ffcc00';
        const online = this.enLinea;
        ctx.fillText(online ? 'MENÚ EN PARTIDO' : 'PARTIDO EN PAUSA', W / 2, cardY + 42, cardW - 32);

        const y0 = cardY + 82, gap = 56, btnW = 286, btnH = 44;
        opts.forEach((opt, i) => {
            const btn = { x: (W - btnW) / 2, y: y0 + i * gap, w: btnW, h: btnH };
            this.pauseButtons[opt.action] = btn;
            const selected = g.pauseMenuSelection === i;
            ctx.fillStyle = selected ? '#ffd633' : 'rgba(16, 36, 68, 0.96)';
            ctx.strokeStyle = selected ? '#fff3a1' : 'rgba(88, 180, 255, 0.48)';
            ctx.lineWidth = selected ? 2 : 1.5;
            drawRoundedBox(ctx, btn.x, btn.y, btn.w, btn.h, 10);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = selected ? '#081224' : '#f4f8ff';
            ctx.font = '800 14px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(opt.label, W / 2, btn.y + btn.h / 2, btn.w - 28);
        });

        ctx.font = '700 11px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillStyle = '#bdd0ea';
        ctx.fillText(
            online
                ? 'EL PARTIDO SIGUE EN CURSO  ·  ESC PARA VOLVER'
                : '↑ ↓ PARA ELEGIR  ·  ENTER PARA CONFIRMAR  ·  ESC PARA VOLVER',
            W / 2,
            H - 34,
            W - 36
        );
        ctx.restore();
    },
    _drawComoJugar(ctx) {
        const W = CONFIG.WIDTH, H = CONFIG.HEIGHT;
        const tactil = this._esTactil();
        ctx.font = '800 24px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillStyle = '#ffcc00';
        ctx.fillText('CÓMO JUGAR', W / 2, 66, W - 40);
        ctx.font = '700 12px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillStyle = '#8ecbff';
        ctx.fillText(tactil ? 'CONTROLES TÁCTILES' : 'CONTROLES DE TECLADO', W / 2, 96, W - 40);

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
            ctx.fillStyle = i % 2 === 0 ? 'rgba(14, 31, 58, 0.94)' : 'rgba(9, 21, 42, 0.94)';
            ctx.strokeStyle = 'rgba(88, 180, 255, 0.22)';
            ctx.lineWidth = 1;
            drawRoundedBox(ctx, boxX, by, boxW, rowH - 4, 7);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#ffcc00';
            ctx.textAlign = 'left';
            ctx.font = '800 11.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(tecla, boxX + 12, by + (rowH - 4) / 2, keyColW - 14);

            ctx.fillStyle = '#e8eef8';
            ctx.font = '600 11.5px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText(desc, boxX + keyColW + 8, by + (rowH - 4) / 2, boxW - keyColW - 20);
        });

        const btnW = 220, btnH = 44;
        const btn = { x: (W - btnW) / 2, y: H - 82, w: btnW, h: btnH };
        this.pauseButtons.volverAyuda = btn;
        ctx.fillStyle = '#ffd633';
        ctx.strokeStyle = '#fff3a1';
        ctx.lineWidth = 2;
        drawRoundedBox(ctx, btn.x, btn.y, btn.w, btn.h, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#081224';
        ctx.font = '800 15px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('VOLVER', W / 2, btn.y + btn.h / 2, btn.w - 28);

        ctx.font = '600 11px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillStyle = '#bdd0ea';
        ctx.fillText('ESC O TOCÁ VOLVER PARA REGRESAR AL MENÚ', W / 2, H - 22, W - 36);
    },
    _drawEndMenu(ctx) {
        const g = this.gestor;
        const W = CONFIG.WIDTH;
        const H = CONFIG.HEIGHT;
        const alpha = Math.max(0, Math.min(1, g.cartelAlpha || 0));
        const result = g.cartel || 'FIN';
        const resultColors = {
            VICTORIA: '#48e078',
            DERROTA: '#ff626c',
            EMPATE: '#ffd45a'
        };
        const resultColor = resultColors[result] || '#ffcc00';

        const soyVisitante = this.enLinea && this.rolEnLinea === 'Visitante';
        const golesMios = soyVisitante ? g.golesRival : g.golesLocal;
        const golesRival = soyVisitante ? g.golesLocal : g.golesRival;

        ctx.save();
        ctx.globalAlpha = alpha;

        const bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#071326');
        bg.addColorStop(0.55, '#102b4d');
        bg.addColorStop(1, '#050b16');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        const glow = ctx.createRadialGradient(W / 2, 155, 8, W / 2, 155, 250);
        glow.addColorStop(0, resultColor + '38');
        glow.addColorStop(1, '#00000000');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);

        ctx.strokeStyle = resultColor;
        ctx.globalAlpha = alpha * 0.75;
        ctx.lineWidth = 2.5;
        drawRoundedBox(ctx, 14, 14, W - 28, H - 28, 14);
        ctx.stroke();
        ctx.globalAlpha = alpha;

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#a9c2df';
        ctx.font = '800 12px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText('LIGA CHAQUITO F8', W / 2, 66, W - 48);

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

        ctx.fillStyle = '#dce8f7';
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
        ctx.fillStyle = 'rgba(4, 11, 24, 0.78)';
        ctx.strokeStyle = 'rgba(88, 180, 255, 0.42)';
        ctx.lineWidth = 1.5;
        drawRoundedBox(ctx, panelX, panelY, panelW, panelH, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#9fb4ce';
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
            ctx.fillStyle = '#9fe39f';
            ctx.font = '700 12px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
            ctx.fillText('RESULTADO GUARDADO EN LA LIGA', W / 2, 364, W - 56);
            this._drawEndButton(ctx, this.endButtons.revancha, 'CONTINUAR', true);
        } else {
            this.endButtons.revancha = { x: 85, y: 365, w: 310, h: 52 };
            this.endButtons.menu = { x: 85, y: 433, w: 310, h: 52 };
            this._drawEndButton(ctx, this.endButtons.revancha, 'REVANCHA', g.endMenuSelection === 0);
            this._drawEndButton(ctx, this.endButtons.menu, 'MENÚ PRINCIPAL', g.endMenuSelection === 1);
        }

        ctx.fillStyle = '#95abc7';
        ctx.font = '600 11px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.fillText('↑ ↓ / W S PARA ELEGIR  ·  ENTER O CLIC PARA CONFIRMAR', W / 2, H - 44, W - 40);
        ctx.restore();
    },
    _drawEndButton(ctx, btn, label, selected) {
        ctx.fillStyle = selected ? '#ffd633' : 'rgba(15, 34, 65, 0.95)';
        ctx.strokeStyle = selected ? '#fff4ad' : 'rgba(88, 180, 255, 0.48)';
        ctx.lineWidth = selected ? 2.5 : 1.5;
        drawRoundedBox(ctx, btn.x, btn.y, btn.w, btn.h, 11);
        ctx.fill();
        ctx.stroke();

        ctx.font = '800 16px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = selected ? '#081224' : '#f4f8ff';
        ctx.fillText(label, btn.x + btn.w / 2, btn.y + btn.h / 2, btn.w - 28);
    },
});
