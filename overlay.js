/* Canvas 2D layer: title, cheap bloom, loop fade, and the still cover used when WebGL 2 is missing. */
(function () {
  const W = 1080, H = 1920;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  function star4(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.28 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }
  function spaced(ctx, text, cx, y, sp) {
    const chars = [...text], ws = chars.map(c => ctx.measureText(c).width), total = ws.reduce((a, b) => a + b, 0) + sp * (chars.length - 1);
    let x = cx - total / 2; ctx.textAlign = 'left';
    chars.forEach((c, i) => { ctx.fillText(c, x, y); x += ws[i] + sp; });
    return total;
  }

  /* Title: exact wording and order. Lifts gently and fades 3.29 -> 3.92 s. */
  function drawTitle(ctx, t) {
    const out = clamp((t - 3.29) / (3.92 - 3.29), 0, 1);
    const a = sm((t - 0.15) / 0.75) * (1 - sm(out));
    if (a < 0.003) return;
    const lift = -30 * sm(out);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(0, lift); ctx.textBaseline = 'alphabetic';
    const glow = 'rgba(155,93,229,0.631)';            // #9b5de5a1
    const draw = (fn) => { ctx.shadowColor = glow; ctx.shadowBlur = 34; fn(); ctx.shadowBlur = 12; fn(); ctx.shadowBlur = 0; fn(); };

    ctx.font = '400 30px "Instrument Serif", Georgia, serif'; ctx.fillStyle = '#c8a2ff';
    let w = 0; draw(() => { w = spaced(ctx, 'POV', W / 2, 104, 17); });
    ctx.fillStyle = '#cdb4ff'; ctx.shadowColor = glow; ctx.shadowBlur = 14;
    star4(ctx, W / 2 - w / 2 - 44, 94, 10); star4(ctx, W / 2 + w / 2 + 44, 94, 10); ctx.shadowBlur = 0;

    ctx.textAlign = 'center'; ctx.fillStyle = '#f6efff';
    ctx.font = '400 58px "Instrument Serif", Georgia, serif';
    draw(() => ctx.fillText('I coded you a daisy that says', W / 2, 196));
    ctx.fillStyle = '#d9b8ff'; ctx.font = 'italic 400 148px "Instrument Serif", Georgia, serif';
    draw(() => ctx.fillText('\u201cI love you\u201d', W / 2, 338));
    ctx.fillStyle = '#f6efff'; ctx.font = '400 58px "Instrument Serif", Georgia, serif';
    draw(() => ctx.fillText('in 143 languages.', W / 2, 424));
    ctx.restore();
  }

  function makeCompositor(display, src) {
    const dctx = display.getContext('2d'), levels = [4, 8, 16].map(f => { const c = document.createElement('canvas'); c.width = W / f; c.height = H / f; return c; });
    return function (t, o) {
      o = o || {};
      dctx.globalCompositeOperation = 'source-over'; dctx.globalAlpha = 1; dctx.drawImage(src, 0, 0);
      let prev = src;
      levels.forEach(c => { const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(prev, 0, 0, c.width, c.height); prev = c; });
      dctx.globalCompositeOperation = 'lighter'; dctx.imageSmoothingEnabled = true; dctx.imageSmoothingQuality = 'high';
      [0.20, 0.24, 0.28].forEach((al, i) => { dctx.globalAlpha = al; dctx.drawImage(levels[i], 0, 0, W, H); });
      dctx.globalCompositeOperation = 'source-over'; dctx.globalAlpha = 1;
      drawTitle(dctx, o.titleT != null ? o.titleT : t);
      if (o.fade > 0.001) { dctx.globalAlpha = o.fade; dctx.fillStyle = '#05010a'; dctx.fillRect(0, 0, W, H); dctx.globalAlpha = 1; }
    };
  }

  /* Canvas-2D-only still cover: a typographic daisy built from the same phrases. */
  function drawFallback(ctx) {
    const P = window.PHRASES || [['', 'I love you']], phr = i => P[(i * 37 + 11) % P.length][1];
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a0412'); g.addColorStop(1, '#1b0b27');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 320; i++) { ctx.fillStyle = 'rgba(225,210,255,' + (0.15 + rnd() * 0.6).toFixed(2) + ')'; const r = 0.6 + rnd() * 1.6; ctx.fillRect(rnd() * W, rnd() * H, r, r); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cx = 540, cy = 900;
    // stem: characters laid along a curve
    const msg = 'I love you  ', stemPts = []; for (let k = 0; k <= 200; k++) { const v = k / 200, y = cy + 90 + v * 840; stemPts.push([cx + 90 * Math.pow(v, 2) * (1 + 0.3 * Math.sin(3 * v)), y]); }
    ctx.font = '600 15px "Noto Sans", Arial, sans-serif'; ctx.fillStyle = '#6bf0b4';
    for (let k = 0, c = 0; k < stemPts.length - 1; k += 1) { const [x, y] = stemPts[k], [x2, y2] = stemPts[k + 1]; if (k % 2) continue; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(y2 - y, x2 - x) - Math.PI / 2); ctx.fillText(msg[c++ % msg.length], 0, 0); ctx.restore(); }
    // leaves
    [[-1, 1280, 330], [1, 1480, 280], [-1, 1640, 220]].forEach(([d, y, len], j) => {
      ctx.save(); ctx.translate(cx + 40 * Math.pow((y - cy) / 900, 2), y); ctx.rotate(d * 1.1);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.5, -70, len, 0); ctx.quadraticCurveTo(len * 0.5, 70, 0, 0); ctx.closePath(); ctx.clip();
      ctx.fillStyle = 'rgba(8,60,40,0.7)'; ctx.fillRect(0, -80, len, 160);
      ctx.fillStyle = '#7dffc4'; ctx.font = '600 14px "Noto Sans", Arial, sans-serif';
      for (let r = -70, k = 0; r < 70; r += 17, k++) ctx.fillText(phr(j * 9 + k), len * 0.5, r);
      ctx.restore();
    });
    // petals: outer (high index) first, spiral 137.5 degrees apart
    const GOLD = 137.50776 * Math.PI / 180;
    for (let i = 31; i >= 0; i--) {
      const ro = i / 31, len = 190 + 180 * ro, wd = 62 + 70 * ro;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(i * GOLD); ctx.translate(0, -14);
      ctx.beginPath(); ctx.ellipse(0, -len / 2, wd / 2, len / 2, 0, 0, 7); ctx.clip();
      ctx.fillStyle = 'rgba(' + (60 + 40 * ro | 0) + ',6,34,0.92)'; ctx.fillRect(-wd, -len - 4, wd * 2, len + 8);
      ctx.font = '600 ' + (13 + 5 * ro).toFixed(1) + 'px "Noto Sans", Arial, sans-serif';
      for (let r = 0, k = 0; r < len; r += 16 + 6 * ro, k++) { ctx.fillStyle = k % 3 ? '#ff7ab8' : '#ffe3f0'; ctx.fillText(phr(i * 5 + k), 0, -r - 8); }
      ctx.restore();
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(i * GOLD); ctx.translate(0, -14); ctx.strokeStyle = 'rgba(255,170,215,0.35)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, -len / 2, wd / 2, len / 2, 0, 0, 7); ctx.stroke(); ctx.restore();
    }
    const d = ctx.createRadialGradient(cx, cy, 0, cx, cy, 40); d.addColorStop(0, '#ffd9a3'); d.addColorStop(1, 'rgba(255,170,120,0.2)');
    ctx.fillStyle = '#2a1204'; ctx.beginPath(); ctx.arc(cx, cy, 58, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffcf5a'; ctx.shadowColor = 'rgba(255,170,40,0.8)'; ctx.shadowBlur = 14;
    ctx.font = 'italic 400 40px "Instrument Serif", Georgia, serif'; ctx.fillText('Pragati', cx, cy); ctx.shadowBlur = 0;
    drawTitle(ctx, 1.5);
  }

  window.Overlay = { drawTitle, makeCompositor, drawFallback };
})();
