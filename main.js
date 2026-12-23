/* Boot, loop, controls, reduced motion, fallbacks and in-page verification. */
(function () {
  const W = 1080, H = 1920, DUR = 28, FADE = 0.3;
  const q = new URLSearchParams(location.search);
  const display = document.getElementById('stage'), status = document.getElementById('status');
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const say = (m) => { status.textContent = m || ''; status.style.opacity = m ? 1 : 0; };
  const api = window.__daisy = { ready: false, error: null };
  let R = null, scene = null, atlas = null, comp = null, glc = null;
  let playing = true, clock = 0, last = 0, state = 'film', exploreT = 0, hintShown = false;
  const V3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  function renderAt(t, o) {
    o = o || {};
    const ps = scene.pose(t);
    R.render(t, ps);
    comp(t, o);
  }
  api.renderAt = (t, o) => renderAt(t, o);

  /* ------------------------------------------------------------------ music
     score (28 s) plays in sync with the film; as the film ends the ambient loop fades in and carries on. */
  const mA = new Audio('audio/daisy-143.wav'), mB = new Audio('audio/daisy-143-ambient.wav');
  mA.preload = 'auto'; mB.preload = 'auto'; mB.loop = true; mB.volume = 0;
  const B_MAX = 0.6;
  let soundOn = true, unlocked = false;
  const pill = document.getElementById('sound');
  function paintPill() { pill.dataset.state = !soundOn ? 'off' : (unlocked ? 'on' : 'wait'); pill.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    pill.querySelector('span').textContent = !soundOn ? 'sound off' : (unlocked ? 'sound on' : 'tap for sound'); }
  function applyAudio() {
    const want = soundOn && playing;
    if (!want) { mA.pause(); mB.pause(); return; }
    const p = [];
    if (state === 'film' && clock < 28) {
      if (Math.abs(mA.currentTime - clock) > 0.3) { try { mA.currentTime = clock; } catch (e) {} }
      p.push(mA.play());
    } else mA.pause();
    if (state === 'explore' || clock > 26.6) p.push(mB.play());
    Promise.all(p.filter(Boolean)).then(() => { unlocked = true; paintPill(); }).catch(() => { unlocked = false; paintPill(); });
  }
  function unlockOnGesture() { if (!unlocked && soundOn) applyAudio(); }
  ['pointerdown', 'keydown', 'wheel', 'touchend'].forEach(ev => addEventListener(ev, unlockOnGesture, { passive: true }));
  pill.addEventListener('click', (e) => { e.stopPropagation(); soundOn = !soundOn; paintPill(); applyAudio(); });
  pill.addEventListener('pointerdown', (e) => e.stopPropagation());
  function musicTick(dt) {   // crossfade into the ambient loop as the film ends
    const tgt = (soundOn && playing && (state === 'explore' || clock > 26.6)) ? B_MAX : 0;
    const k = state === 'explore' || clock > 26.6 ? dt / 2.2 * B_MAX : dt / 0.6 * B_MAX;
    mB.volume = clamp(mB.volume + clamp(tgt - mB.volume, -k, k), 0, 1);
    if (tgt === 0 && mB.volume === 0 && !mB.paused && !(state === 'explore')) mB.pause();
  }
  paintPill(); applyAudio();

  /* ------------------------------------------------------------------ exploring after the bloom */
  let home = null, cur = null, tgt = null, nameOn = false;
  const copyV = (v) => ({ az: v.az, el: v.el, d: v.d, T: v.T.slice() });
  function initExplore() {
    const h = scene.home; home = { az: h.az, el: h.el, d: h.d, T: h.T.slice() };
    cur = copyV(home); tgt = copyV(home);
  }
  function camFrom(v) {
    const eye = V3.add(v.T, V3.mul([Math.cos(v.el) * Math.sin(v.az), Math.sin(v.el), Math.cos(v.el) * Math.cos(v.az)], v.d));
    return { eye, target: v.T, up: [0, 1, 0] };
  }
  function basis(v) { const c = camFrom(v), f = V3.norm(V3.sub(c.target, c.eye)), r = V3.norm(V3.cross(f, [0, 1, 0])); return { r, u: V3.cross(r, f) }; }
  function clampView(v) { v.el = clamp(v.el, -0.35, 1.5); v.d = clamp(v.d, 0.22, 14); v.T[0] = clamp(v.T[0], -3, 3); v.T[1] = clamp(v.T[1], -4.2, 1.8); v.T[2] = clamp(v.T[2], -3, 3); }
  function toName() { const n = scene.nameView; tgt.T = n.T.slice(); tgt.az = 0; tgt.el = Math.PI / 2 - n.tilt; tgt.d = n.d * 0.95; nameOn = true; }
  function toHome() { tgt = copyV(home); cur.az = cur.az % (2 * Math.PI); nameOn = false; }
  function enterExplore() {
    state = 'explore'; clock = 28; exploreT = 0; initExplore();
    document.body.classList.remove('paused'); document.body.classList.add('explore'); api.dirty = true;
    applyAudio();
    if (!hintShown) { hintShown = true; const h = document.getElementById('hint'); h.classList.add('show'); setTimeout(() => h.classList.remove('show'), 9000); }
  }
  function replay() {
    state = 'film'; clock = 0; playing = true; document.body.classList.remove('explore', 'paused');
    document.getElementById('hint').classList.remove('show');
    try { mA.currentTime = 0; } catch (e) {} applyAudio();
  }
  api.enterExplore = () => { if (!cur) enterExplore(); };
  api.view = () => ({ state, cur: cur && copyV(cur), tgt: tgt && copyV(tgt), nameOn });
  api.seek = (t) => { clock = t; playing = true; };

  function cssH() { return display.getBoundingClientRect().height || 960; }
  function userMoved() { nameOn = false; }
  function orbit(dx, dy) { tgt.az -= dx * 0.0065; tgt.el += dy * 0.0065; clampView(tgt); userMoved(); }
  function pan(dx, dy) { const b = basis(cur), unit = 2 * cur.d * Math.tan(scene.FOV / 2) / cssH();
    tgt.T = V3.add(tgt.T, V3.add(V3.mul(b.r, -dx * unit), V3.mul(b.u, dy * unit))); clampView(tgt); userMoved(); }
  function zoom(f) { tgt.d *= f; clampView(tgt); userMoved(); }

  const ptrs = new Map(); let tapInfo = null, lastTap = { t: 0, x: 0, y: 0 }, pinch = null;
  display.addEventListener('pointerdown', (e) => {
    e.preventDefault(); try { display.setPointerCapture(e.pointerId); } catch (_) {}
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, shift: e.shiftKey });
    tapInfo = ptrs.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 } : null;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; }
  });
  display.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (tapInfo) tapInfo.moved += Math.abs(dx) + Math.abs(dy);
    if (state !== 'explore' || !cur) return;
    if (ptrs.size === 1) { (p.b === 2 || p.shift) ? pan(dx, dy) : orbit(dx, dy); }
    else if (ptrs.size === 2 && pinch) {
      const [a, b] = [...ptrs.values()], nd = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (nd > 0 && pinch.d > 0) zoom(pinch.d / nd); pan(mx - pinch.mx, my - pinch.my);
      pinch = { d: nd, mx, my };
    }
  });
  function endPtr(e) {
    const had = ptrs.delete(e.pointerId); if (!had) return;
    if (ptrs.size < 2) pinch = null;
    if (tapInfo && ptrs.size === 0 && tapInfo.moved < 10 && performance.now() - tapInfo.t < 450) {
      const now = performance.now();
      if (state === 'film') toggle();
      else if (state === 'explore') {
        if (now - lastTap.t < 380 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) { nameOn ? toHome() : toName(); lastTap.t = 0; }
        else lastTap = { t: now, x: e.clientX, y: e.clientY };
      }
    }
    tapInfo = null;
  }
  display.addEventListener('pointerup', endPtr); display.addEventListener('pointercancel', endPtr);
  display.addEventListener('contextmenu', (e) => e.preventDefault());
  display.addEventListener('wheel', (e) => { if (state !== 'explore' || !cur) return; e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; zoom(Math.exp(dy * 0.0015)); }, { passive: false });

  function toggle() {
    playing = !playing; last = performance.now();
    document.body.classList.toggle('paused', !playing);
    applyAudio();
    if (!playing) api.dirty = true;
  }
  function key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); state === 'film' ? toggle() : replay(); }
    else if (e.code === 'KeyM') { soundOn = !soundOn; paintPill(); applyAudio(); }
    else if (e.code === 'KeyR') { replay(); }
    else if (state === 'explore' && cur) {
      if (e.code === 'ArrowLeft') { orbit(-30, 0); e.preventDefault(); } else if (e.code === 'ArrowRight') { orbit(30, 0); e.preventDefault(); }
      else if (e.code === 'ArrowUp') { orbit(0, 30); e.preventDefault(); } else if (e.code === 'ArrowDown') { orbit(0, -30); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') zoom(0.85); else if (e.key === '-' || e.key === '_') zoom(1.18);
      else if (e.key === '0' || e.code === 'Home') toHome(); else if (e.code === 'KeyN') nameOn ? toHome() : toName();
    }
  }
  addEventListener('keydown', key);

  function frame(now) {
    requestAnimationFrame(frame);
    if (!R) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    musicTick(dt);
    if (state === 'film') {
      if (playing) clock += dt;
      if (clock >= DUR && !api.freeze) { enterExplore(); }
      else {
        if (!playing && !api.dirty) return;
        api.dirty = false;
        const t = Math.min(clock, DUR);
        renderAt(t, { fade: clamp(1 - t / FADE, 0, 1) });
        return;
      }
    }
    if (state === 'explore') {
      const k = 1 - Math.exp(-dt * 8), moving = Math.abs(cur.az - tgt.az) + Math.abs(cur.el - tgt.el) + Math.abs(cur.d - tgt.d) > 1e-4 || cur.T.some((v, i) => Math.abs(v - tgt.T[i]) > 1e-4);
      cur.az += (tgt.az - cur.az) * k; cur.el += (tgt.el - cur.el) * k; cur.d += (tgt.d - cur.d) * k; for (let i = 0; i < 3; i++) cur.T[i] += (tgt.T[i] - cur.T[i]) * k;
      if (!reduced) exploreT += dt;
      if (!moving && reduced && !api.dirty) return;
      api.dirty = false;
      const t = 28 + exploreT;
      R.render(t, camFrom(cur)); comp(t, { fade: 0 });
    }
  }

  /* Count which phrases land on real, visible, unoccluded letter strokes of the rendered surfaces. */
  function samplePhrases(times) {
    const seen = new Uint32Array(143), per = [];
    for (const t of times) {
      const buf = R.renderIds(t, scene.pose(t)), cnt = new Uint16Array(143);
      for (let i = 0; i < buf.length; i += 4) { const id = buf[i]; if (id) cnt[id - 1]++; }
      let n = 0; for (let k = 0; k < 143; k++) if (cnt[k] >= 12) { seen[k] += cnt[k]; n++; }
      per.push({ t, phrasesSeen: n });
    }
    const missing = []; for (let k = 0; k < 143; k++) if (!seen[k]) missing.push(window.PHRASES[k][0]);
    return { perSample: per, unionCount: 143 - missing.length, missing };
  }
  api.samplePhrases = samplePhrases;
  /* What is actually on screen around the focal point: instance + phrase per pixel. */
  api.focalProbe = function (t) {
    const buf = R.renderIds(t, scene.pose(t)), cx = W / 2, cy = H / 2, rx = 420, ry = 420, tally = {};
    for (let y = cy - ry; y < cy + ry; y++) for (let x = cx - rx; x < cx + rx; x++) {
      const i = ((H - 1 - y) * W + x) * 4, id = buf[i]; if (!id) continue;
      const k = 'inst' + (buf[i + 2] - 1) + ':' + (id === 144 ? 'Pragati' : window.PHRASES[id - 1][1]); tally[k] = (tally[k] || 0) + 1; }
    return Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 8);
  };

  api.verify = function () {
    const P = window.PHRASES, rep = { inputs: {}, coverage: {}, focal: [] };
    rep.inputs = { pairs: P.length, languages: new Set(P.map(p => p[0])).size, phrases: new Set(P.map(p => p[1])).size };
    rep.inputs.ok = P.length === 143 && rep.inputs.languages === 143 && rep.inputs.phrases === 143;
    const dur = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
    rep.coverage.approach = samplePhrases(dur(10.6, 19, 9));
    rep.coverage.pullback = samplePhrases(dur(23.6, 28, 7));
    const union = new Set(); [rep.coverage.approach, rep.coverage.pullback].forEach(c => c.missing.forEach(m => union.add(m)));
    const both = samplePhrases(dur(10.6, 19, 9).concat(dur(23.6, 28, 7)));
    rep.coverage.combined = { unionCount: both.unionCount, missing: both.missing };
    [21.4, 21.6, 21.75].forEach(t => rep.focal.push({ t, rows: scene.focalReport(t, atlas.bbox) }));
    rep.focalOk = rep.focal.every(f => f.rows.every(r => !r.mirrored && r.insideFrame && r.insidePetalOutline));
    rep.name = [22.9, 23.2, 23.6].map(t => scene.nameReport(t, atlas.bbox));
    rep.nameOk = rep.name.every(n => !n.mirrored && n.insideFrame && n.widthFracOfFrame > 0.5);
    rep.namePixels = [22.9, 23.3].map(t => { const b = R.renderIds(t, scene.pose(t)); let n = 0; for (let i = 0; i < b.length; i += 4) if (b[i] === 144 && b[i + 2] === 42) n++; return { t, pixelsOnInk: n }; });
    rep.atlas = { size: atlas.AW + 'x' + atlas.AH, cols: atlas.COLS, rows: atlas.ROWS, emptyCells: atlas.bbox.slice(0, 143).map((b, i) => b.ink < 40 ? window.PHRASES[i][0] : null).filter(Boolean) };
    return rep;
  };

  async function boot() {
    try {
      say('Setting the type\u2026');
      if (!Array.isArray(window.PHRASES) || window.PHRASES.length !== 143) throw new Error('phrase list must contain exactly 143 entries');
      atlas = await window.buildAtlas();
      api.atlas = atlas;
      scene = window.Scene.create(window.PHRASES); api.scene = scene;
      glc = document.createElement('canvas'); glc.width = W; glc.height = H;
      display.width = W; display.height = H;
      try { R = new window.Renderer(glc, atlas, scene); }
      catch (err) { console.warn(err); throw Object.assign(err, { gl: true }); }
      comp = window.Overlay.makeCompositor(display, glc);
      api.R = R; api.ready = true; say('');
      const tq = q.get('t');
      if (tq !== null) { clock = parseFloat(tq) || 0; playing = false; api.freeze = true; document.body.classList.add('paused'); api.dirty = true; }
      else if (reduced || q.has('explore')) { clock = 28; enterExplore(); }
      requestAnimationFrame((n) => { last = n; frame(n); });
    } catch (err) {
      api.error = String(err && err.message || err); console.error(err);
      if (err && err.gl || /WebGL/i.test(api.error)) {
        display.width = W; display.height = H; window.Overlay.drawFallback(display.getContext('2d'));
        say(''); document.body.classList.add('still'); api.fallback = true; api.ready = true;
      } else say('Could not start: ' + api.error);
    }
  }
  boot();
})();
