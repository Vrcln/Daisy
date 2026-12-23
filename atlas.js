/* Texture atlas: 4096 x 2304, 8 columns x 18 rows of 512 x 128 cells, one phrase per cell.
   Also samples points from the real letter strokes of every cell. */
(function () {
  const NAME = 'Panda', COLS = 8, ROWS = 18, CW = 512, CH = 128, AW = COLS * CW, AH = ROWS * CH;
  const RTL = new Set(['Hebrew', 'Pashto', 'Arabic', 'Urdu', 'Yiddish', 'Persian']);
  const LANG = { Japanese: 'ja', Korean: 'ko', Mandarin: 'zh-Hans', Arabic: 'ar', Urdu: 'ur', Persian: 'fa',
    Hebrew: 'he', Yiddish: 'yi', Pashto: 'ps', Thai: 'th', Lao: 'lo', Khmer: 'km', Burmese: 'my' };
  const CJK_FIRST = { Japanese: '"Noto Sans JP"', Korean: '"Noto Sans KR"', Mandarin: '"Noto Sans SC"' };
  const SYSTEM = ['"PingFang SC"', '"Hiragino Sans"', '"Yu Gothic"', '"Malgun Gothic"', '"Microsoft YaHei"',
    '"Noto Sans CJK JP"', '"Segoe UI"', '"Helvetica Neue"', 'Arial', 'sans-serif'];

  function stack(name) {
    const fams = (window.FONT_FAMILIES || []).filter(f => f !== 'Instrument Serif').map(f => '"' + f + '"');
    const first = CJK_FIRST[name] ? [CJK_FIRST[name]] : [];
    const rest = fams.filter(f => f !== CJK_FIRST[name]);
    return first.concat(rest, SYSTEM).join(', ');
  }
  const fontStr = (name, size) => '400 ' + size.toFixed(1) + 'px ' + stack(name);

  async function loadFonts() {
    if (!document.fonts) return;
    const jobs = window.PHRASES.map(([n, t]) => document.fonts.load(fontStr(n, 80), t).catch(() => {}));
    jobs.push(document.fonts.load('italic 120px "Instrument Serif"', 'I love you Pragati').catch(() => {}));
    jobs.push(document.fonts.load('80px "Instrument Serif"', 'I coded you a daisy that says in 143 languages. POV').catch(() => {}));
    await Promise.all(jobs);
    await document.fonts.ready;
  }

  function mulberry(a) {
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  async function buildAtlas() {
    const P = window.PHRASES;
    if (P.length !== 143) throw new Error('expected 143 phrases, got ' + P.length);
    await loadFonts();
    const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#000'; c.fillRect(0, 0, AW, AH);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    try { c.fontKerning = 'normal'; c.textRendering = 'optimizeLegibility'; } catch (e) {}

    P.forEach(([name, text], i) => {
      const cx = (i % COLS) * CW, cy = Math.floor(i / COLS) * CH;
      c.save(); c.beginPath(); c.rect(cx, cy, CW, CH); c.clip();
      c.direction = RTL.has(name) ? 'rtl' : 'ltr';       // canvas runs the full bidi + shaping pipeline
      if ('lang' in c && LANG[name]) { try { c.lang = LANG[name]; } catch (e) {} }
      let size = 84;
      c.font = fontStr(name, size);
      let m = c.measureText(text);
      const w = m.width, h = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) || size;
      size *= Math.min(1, (CW * 0.88) / w, (CH * 0.74) / h);   // fit the line to its cell
      c.font = fontStr(name, size);
      m = c.measureText(text);
      const y = cy + CH / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      c.fillText(text, cx + CW / 2, y);
      c.restore();
    });

    { // cell 143: the name, set in Instrument Serif italic (gold is applied in the shader)
      const i = 143, cx = (i % COLS) * CW, cy = Math.floor(i / COLS) * CH, f = (s) => 'italic 400 ' + s.toFixed(1) + 'px "Instrument Serif", Georgia, serif';
      c.save(); c.beginPath(); c.rect(cx, cy, CW, CH); c.clip(); c.direction = 'ltr';
      let size = 110; c.font = f(size); let m = c.measureText(NAME);
      size *= Math.min(1, (CW * 0.92) / m.width, (CH * 0.86) / ((m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) || size));
      c.font = f(size); m = c.measureText(NAME);
      c.fillText(NAME, cx + CW / 2, cy + CH / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      c.restore();
    }
    // ---- sample glowing points from the actual stroke pixels ----
    const data = c.getImageData(0, 0, AW, AH).data;
    const strokes = [], bbox = [];
    for (let i = 0; i <= P.length; i++) {
      const ox = (i % COLS) * CW, oy = Math.floor(i / COLS) * CH, rnd = mulberry(i * 7919 + 13);
      const px = [];
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
        if (data[((oy + y) * AW + ox + x) * 4] > 140) {
          px.push(x, y);
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      const n = px.length / 2, keep = Math.min(n, 720);
      const out = new Uint16Array(keep * 2);
      const prob = keep / n;
      let k = 0;
      for (let j = 0; j < n && k < keep; j++) if (rnd() < prob * 1.08) { out[k * 2] = px[j * 2]; out[k * 2 + 1] = px[j * 2 + 1]; k++; }
      strokes.push(out.subarray(0, k * 2));
      bbox.push({ x0, y0, x1, y1, ink: n });
    }
    return { canvas: cv, strokes, bbox, COLS, ROWS, CW, CH, AW, AH };
  }
  window.buildAtlas = buildAtlas;
  window.ATLAS_CONST = { COLS, ROWS, CW, CH, AW, AH };
})();
