/* Flower description, animation, camera path and CPU mirror of the GPU surface function.
   Instances: 0-31 petals, 32-34 leaves, 35-39 sepals, 40 stem, 41 disc (points only). */
(function () {
  const NINST = 43, MESH_N = 43, MAXROWS = 80, STRIDE = 20, DURATION = 28;
  const GOLD = 137.50776405003785 * Math.PI / 180;
  const FOV = 30 * Math.PI / 180, FW = 1080, FH = 1920, ASPECT = FW / FH;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const fract = (x) => x - Math.floor(x);
  const openEase = (s) => { s = clamp(s, 0, 1); const a = s * s * (3 - 2 * s); return 1 - Math.pow(1 - a, 1.7); };

  // ---- tiny vec/mat helpers ----
  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
  };
  const M = {
    perspective(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
      o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
    lookAt(e, c, up) { const z = V.norm(V.sub(e, c)), x = V.norm(V.cross(up, z)), y = V.cross(z, x), o = new Float32Array(16);
      o[0] = x[0]; o[1] = y[0]; o[2] = z[0]; o[4] = x[1]; o[5] = y[1]; o[6] = z[1]; o[8] = x[2]; o[9] = y[2]; o[10] = z[2];
      o[12] = -V.dot(x, e); o[13] = -V.dot(y, e); o[14] = -V.dot(z, e); o[15] = 1; return o; },
    mul(a, b) { const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  };

  // ---- surface functions (must match the GLSL in gl.js) ----
  function stemC(v) { const w = 1 - v; return [0.6 * w * w * (1 + 0.3 * Math.sin(3 * v)), lerp(-3.9, 0.09, v), 0.22 * Math.sin(2.4 * v) * w]; }
  function scalV(u, v, P) { const sk = 0.5 + 0.5 * Math.cos(u * (5 + Math.floor(P.seed * 3)) * 2.2 + P.seed * 6.2831853);
    return v * (1 - P.sc * sk * sm((v - 0.55) / 0.45)); }
  function profG(kind, vl, P) {
    if (kind === 5) return 1;
    const sh = kind === 0 ? [0.85, 0.40] : kind === 1 ? [0.62, 1.1] : [0.45, 0.9];
    let p = Math.pow(Math.max(Math.sin(Math.PI * Math.pow(Math.max(vl, 1e-4), sh[0])), 0), sh[1]);
    p *= 1 + 0.025 * Math.sin(vl * 13 + P.seed * 20) + 0.015 * Math.sin(vl * 29 + P.seed * 7);
    p *= 1 - P.ser * fract(vl * 18 + P.seed);
    return p;
  }
  function surfPos(P, u, v) {
    if (P.kind === 3) { const a = u * Math.PI, rad = P.W / (2 * Math.PI) * lerp(1.12, 0.82, v), c = stemC(v);
      return [c[0] + rad * Math.sin(a), c[1], c[2] + rad * Math.cos(a)]; }
    if (P.kind === 6) { const rr = P.L * (1 - 1.0 * v), rn = rr / P.L, an = u * Math.PI; return [rr * Math.cos(an) + P.off[0], P.h0 + P.W * (1 - rn * rn) + P.off[1], -rr * Math.sin(an) + P.off[2]]; }
    if (P.kind === 5) return [u * 0.5 * P.W + P.off[0], P.h0 + P.off[1], (0.5 - v) * P.L + P.off[2]];
    if (P.kind === 4) { const rr = Math.min(u * u + v * v, 1); return [u * P.L + P.off[0], P.h0 + P.W * (1 - rr) + P.off[1], v * P.L + P.off[2]]; }
    const L = P.L, W = P.W, vl = scalV(u, v, P), prof = profG(P.kind, vl, P), NS = 14, dv = vl / NS;
    let ax = 0, ay = 0;
    for (let i = 0; i < NS; i++) { const s = (i + 0.5) * dv;
      const ph = P.phi0 + (P.A - P.phi0) * Math.pow(s, P.pw) + P.roll * Math.pow(sm((s - 0.65) / 0.35), 2);
      ax += Math.sin(ph) * dv * L; ay += Math.cos(ph) * dv * L; }
    const pT = P.phi0 + (P.A - P.phi0) * Math.pow(vl, P.pw) + P.roll * Math.pow(sm((vl - 0.65) / 0.35), 2);
    const ntx = -Math.cos(pT), nty = Math.sin(pT), lat = u * 0.5 * W * prof;
    const off = P.kind === 1 ? P.cup * Math.abs(lat) * (1 - 0.4 * vl) : P.cup * lat * lat / W * (1.2 - 0.7 * vl);
    const lx = P.r0 + ax + ntx * off, ly = P.h0 + ay + nty * off, lz = lat, cs = Math.cos(P.theta), sn = Math.sin(P.theta);
    return [lx * cs + lz * sn + P.off[0], ly + P.off[1], -lx * sn + lz * cs + P.off[2]];
  }

  // ---- static description ----
  function buildInstances() {
    const I = [];
    for (let i = 0; i < 32; i++) {            // petal 0 = innermost ... 31 = outermost
      const ro = i / 31, L = 0.60 + 0.38 * Math.pow(ro, 0.7) + 0.04 * Math.sin(i * 2.3), rows = Math.round(4 * L / (0.17 + 0.2 * ro));
      I.push({ kind: 0, theta: i * GOLD, r0: 0.20 + 0.10 * ro, h0: 0.11 - 0.10 * ro, L, W: 4 * L / rows, rows,
        Aopen: lerp(0.85, 1.55, Math.pow(ro, 0.8)) + 0.10 * Math.sin(i * 3.7), phi0open: lerp(0.10, 0.50, ro),
        cup: lerp(0.95, 0.55, ro), roll: lerp(0.50, 0.45, ro) + 0.08 * Math.sin(i * 1.9),
        sc: 0.06 + 0.025 * Math.sin(i * 4.1), seed: fract(i * 0.6180339887), pw: 1.35, ser: 0, off: [0, 0, 0],
        delay: 2.3 + 4.0 * Math.pow(1 - ro, 0.85), dur: 5.7 + 1.5 * ro });
    }
    const lv = [0.447, 0.263, 0.118], LL = [1.25, 1.05, 0.85], th = [0.70, 3.05, 4.98];
    for (let j = 0; j < 3; j++) { const rows = Math.round(4 * LL[j] / 0.30);
      I.push({ kind: 1, theta: th[j], r0: 0.03, h0: 0, L: LL[j], W: 4 * LL[j] / rows, rows, Aopen: 2.0 + 0.1 * j, phi0open: 0.85,
        cup: 0.22, roll: 0, sc: 0, seed: 0.3 + 0.2 * j, pw: 1.3, ser: 0.14, off: stemC(lv[j]), delay: 3.0 + 0.8 * j, dur: 5.5 }); }
    for (let k = 0; k < 5; k++) { const rows = Math.round(4 * 0.5 / 0.17);
      I.push({ kind: 2, theta: k * 2 * Math.PI / 5 + 0.31, r0: 0.11, h0: -0.04, L: 0.5, W: 4 * 0.5 / rows, rows, Aopen: 2.0, phi0open: 0.9,
        cup: 0.5, roll: 0, sc: 0, seed: 0.1 + 0.17 * k, pw: 1.2, ser: 0, off: [0, 0, 0], delay: 2.0, dur: 5.0 }); }
    I.push({ kind: 3, theta: 0, r0: 0, h0: 0, L: 4.0, W: 0.2136, rows: 75, Aopen: 0, phi0open: 0, cup: 0, roll: 0, sc: 0, seed: 0, pw: 1, ser: 0, off: [0, 0, 0], delay: 0, dur: 1 });
    I.push({ kind: 5, theta: 0, r0: 0, h0: 0.205, L: 0.10, W: 0.40, rows: 1, Aopen: 0, phi0open: 0, cup: 0, roll: 0, sc: 0, seed: 0, pw: 1, ser: 0, off: [0, 0, 0], delay: 0, dur: 1 });   // 41: the name plate
    I.push({ kind: 6, theta: 0, r0: 0, h0: 0.10, L: 0.21, W: 0.06, rows: 5, Aopen: 0, phi0open: 0, cup: 0, roll: 0, sc: 0, seed: 0, pw: 1, ser: 0, off: [0, 0, 0], delay: 0, dur: 1 });
    return I;
  }

  function create(phrases) {
    const I = buildInstances();
    const idx = (n) => phrases.findIndex(p => p[0] === n);
    const ID = { english: idx('English'), french: idx('French'), bengali: idx('Bengali') };

    // phrase -> row layout. Outer petals first so their first 143 rows show every phrase exactly once.
    const layout = new Uint8Array(NINST * MAXROWS);
    const order = []; for (let i = 31; i >= 0; i--) order.push(i); for (let i = 32; i <= 40; i++) order.push(i);
    let c = 0;
    order.forEach(i => { for (let k = 0; k < I[i].rows; k++) layout[i * MAXROWS + k] = (c++ * 37 + 11) % 143; });
    const FOCAL = 21, fr = I[FOCAL].rows, k0 = Math.round(0.68 * fr - 0.5), vF = (k0 + 0.5) / fr;
    layout[FOCAL * MAXROWS + k0 - 1] = ID.bengali;   // below
    layout[FOCAL * MAXROWS + k0] = ID.english;       // centre
    layout[FOCAL * MAXROWS + k0 + 1] = ID.french;    // above
    for (let k = 0; k < 5; k++) layout[42 * MAXROWS + k] = (k * 29 + 7) % 143;   // the golden receptacle is rings of the same phrases
    layout[41 * MAXROWS] = 143;                      // the name plate uses atlas cell 143 ("Pragati")

    function eff(i, t) {
      const s = I[i], P = { kind: s.kind, theta: s.theta, r0: s.r0, h0: s.h0, L: s.L, W: s.W, rows: s.rows, seed: s.seed, sc: s.sc,
        pw: s.pw, ser: s.ser, off: s.off, cup: s.cup, roll: s.roll, A: 0, phi0: 0, e: 1 };
      if (s.kind === 0) { const e = openEase((t - s.delay) / s.dur); P.e = e;
        P.A = lerp(-0.30, s.Aopen, e) + 0.03 * e * Math.sin(t * 0.9 + i * 0.7); P.phi0 = lerp(0, s.phi0open, e);
        P.r0 = s.r0 * (0.35 + 0.65 * e); P.cup = s.cup * (0.45 + 0.55 * e); P.roll = s.roll * e * e * (1 + 0.15 * Math.sin(t * 1.1 + i)); }
      else if (s.kind === 1) { const e = openEase((t - s.delay) / s.dur); P.e = e; P.A = lerp(0.35, s.Aopen, e); P.phi0 = lerp(0.05, s.phi0open, e); }
      else if (s.kind === 5 || s.kind === 6) { const f = 0.25 + 0.75 * openEase((t - 3.0) / 5.5); P.L = s.L * f; P.W = s.W * f; P.e = f; }   // the centre grows with the bloom, hidden inside the bud
      else if (s.kind === 2) { const e = openEase((t - s.delay) / s.dur); P.e = e; P.A = lerp(0.55, s.Aopen, e); P.phi0 = lerp(0.15, s.phi0open, e); }
      return P;
    }
    function pack(t, out) {
      for (let i = 0; i < NINST; i++) { const P = eff(i, t), b = i * STRIDE;
        out.set([P.theta, P.r0, P.h0, P.L, P.W, P.A, P.cup, P.roll, P.e, P.seed, P.sc, P.phi0, P.pw, P.kind, P.rows, P.ser,
          P.off[0], P.off[1], P.off[2], 0], b); }
      return out;
    }

    // ---- camera ----
    const WUP = [0, 1, 0], dFinal = I[FOCAL].W * 1.04 / (2 * Math.tan(FOV / 2) * ASPECT);
    const TF = [0, -1.35, 0], AZF = -1.3, ELF = 0.42, DF = 8.8;
    const EF = V.add(TF, V.mul([Math.cos(ELF) * Math.sin(AZF), Math.sin(ELF), Math.cos(ELF) * Math.cos(AZF)], DF));
    function orbit(t) {
      const az = lerp(0.20, -1.55, sm(t / 12)) - 0.02 * Math.max(0, t - 12);
      const el = lerp(0.05, 0.80, sm((t - 1.5) / 10.5)), dist = lerp(6.0, 6.4, sm((t - 2) / 10));
      const tg = [0, lerp(0.35, 0.18, sm((t - 2) / 8)), 0];
      const e = V.add(tg, V.mul([Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], dist));
      return { eye: e, target: tg, up: WUP };
    }
    function frameAt(t) {
      const P = eff(FOCAL, t), g = sm((t - 19) / 2.4), u = lerp(-0.10, 0, g), v = lerp(0.15, vF, g);
      const p = surfPos(P, u, v), tu = V.sub(surfPos(P, u + 0.02, v), surfPos(P, u - 0.02, v)), tv = V.sub(surfPos(P, u, v + 0.008), surfPos(P, u, v - 0.008));
      const n = V.norm(V.cross(tu, tv)), up = V.norm(tv), right = V.norm(V.cross(up, n));
      return { p, n, up, right };
    }
    const BE = +(window.__BE || 0.9), AE = +(window.__AE !== undefined ? window.__AE : -0.3);
    function aligned(t, s) {
      const F = frameAt(t);
      const al = t < 19 ? 0.5 * sm(s) : 0.5 * (1 - sm((t - 19) / 2.2)) + AE * sm((t - 19) / 2.2);
      const be = t < 19 ? BE * sm(s) : lerp(BE, BE * 0.92, sm((t - 19) / 4));
      const dA = t < 19 ? dFinal * (1 + 5.5 * Math.pow(1 - s, 2)) : dFinal * (1 - 0.04 * sm((t - 19) / 4.6));
      const dir = V.norm(V.add(V.add(F.n, V.mul(F.right, Math.tan(al))), V.mul(F.up, Math.tan(be))));
      return { F, eye: V.add(F.p, V.mul(dir, dA)) };
    }
    // The close-up lands on the gold name at the heart of the bloom: text runs along +X, its top toward -Z.
    const NAME_P = [0, 0.205, 0], NAME_UP = [0, 0, -1], NAME_TILT = 0.30;
    const dName = 0.62 * I[41].W / (0.80 * 2 * Math.tan(FOV / 2) * ASPECT);
    function namePose(t) {
      const d = dName * (1 - 0.07 * sm((t - 22.4) / 2.2));
      return { eye: V.add(NAME_P, [0, d * Math.cos(NAME_TILT), d * Math.sin(NAME_TILT)]), target: NAME_P, up: NAME_UP };
    }
    function pose(t) {
      t = clamp(t, 0, DURATION);
      const O = orbit(t);
      if (t < 10.6) return O;
      if (t < 23.6) {
        const s = clamp((t - 10.6) / 8.4, 0, 1), A = aligned(t, s), b = 1 - Math.pow(1 - Math.pow(s, 1.7), 2);
        const up = V.norm(V.lerp(WUP, A.F.up, sm((s - 0.3) / 0.7)));
        const eye = V.lerp(O.eye, A.eye, b), target = V.lerp(O.target, A.F.p, sm(s * 1.4));
        const nm = sm((t - 21.8) / 1.25);
        if (nm <= 0) return { eye, target, up };
        const N = namePose(t);
        return { eye: V.lerp(eye, N.eye, nm), target: V.lerp(target, N.target, nm), up: V.norm(V.lerp(up, N.up, nm)) };
      }
      const A = namePose(23.6), s2 = (t - 23.6) / 4.4, b = s2 < 0.5 ? 4 * s2 * s2 * s2 : 1 - Math.pow(-2 * s2 + 2, 3) / 2;
      const d = V.sub(EF, A.eye), side = V.norm(V.cross(d, WUP));
      const eye = V.add(V.lerp(A.eye, EF, b), V.mul(side, Math.sin(Math.PI * b) * V.len(d) * 0.10));
      return { eye, target: V.lerp(A.target, TF, b), up: V.norm(V.lerp(A.up, WUP, sm(b))) };
    }
    function viewProj(ps) { return M.mul(M.perspective(FOV, ASPECT, 0.03, 90), M.lookAt(ps.eye, ps.target, ps.up)); }

    // ---- legibility / mirroring / clipping check for the focal rows ----
    function focalReport(t, bbox) {
      const ps = pose(t), VP = viewProj(ps), P = eff(FOCAL, t), res = [];
      const proj = (tx, v) => { const u = (2 * tx - 1) / profG(0, v, P), p = surfPos(P, u, v);
        const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13],
          w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15];
        return { x: (x / w * 0.5 + 0.5) * FW, y: (1 - (y / w * 0.5 + 0.5)) * FH, w, u }; };
      [[k0 + 1, ID.french, 'French'], [k0, ID.english, 'English'], [k0 - 1, ID.bengali, 'Bengali']].forEach(([k, ph, name]) => {
        const bb = bbox[ph], tx0 = bb.x0 / 512, tx1 = (bb.x1 + 1) / 512;
        const vb = (k + 0.5) / fr - 0.5 * (bb.y1 - bb.y0 + 1) / 128 / fr, vt = (k + 0.5) / fr + 0.5 * (bb.y1 - bb.y0 + 1) / 128 / fr;
        const tl = proj(tx0, vt), tr = proj(tx1, vt), bl = proj(tx0, vb), br = proj(tx1, vb);
        const pts = [tl, tr, bl, br], m = 6;
        const inside = pts.every(p => p.x > m && p.x < FW - m && p.y > m && p.y < FH - m && p.w > 0);
        const mirrored = !(tr.x > tl.x && br.x > bl.x && tl.y < bl.y && tr.y < br.y);
        const halfNeed = Math.max(Math.abs(tx0 - 0.5), Math.abs(tx1 - 0.5)), halfHave = 0.5 * 0.93 * Math.min(profG(0, vb, P), profG(0, vt, P));
        res.push({ line: name, mirrored, insideFrame: inside, insidePetalOutline: halfNeed <= halfHave, outlineMargin: +(halfHave - halfNeed).toFixed(3),
          widthPx: Math.round(Math.hypot(tr.x - tl.x, tr.y - tl.y)), glyphHeightPx: Math.round(Math.hypot(tl.x - bl.x, tl.y - bl.y)),
          phonePtHeight: +(Math.hypot(tl.x - bl.x, tl.y - bl.y) * 390 / FW).toFixed(1) });
      });
      return res;
    }

    // Is the gold name on screen, un-mirrored and inside the frame? (uses the real ink bounds of atlas cell 143)
    function nameReport(t, bbox) {
      const ps = pose(t), VP = viewProj(ps), P = eff(41, t), bb = bbox[143];
      const tx0 = bb.x0 / 512, tx1 = (bb.x1 + 1) / 512, vb = 0.5 - 0.5 * (bb.y1 - bb.y0 + 1) / 128, vt = 0.5 + 0.5 * (bb.y1 - bb.y0 + 1) / 128;
      const pr = (tx, v) => { const p = surfPos(P, 2 * tx - 1, v);
        const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13], w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15];
        return { x: (x / w * 0.5 + 0.5) * FW, y: (1 - (y / w * 0.5 + 0.5)) * FH, w }; };
      const tl = pr(tx0, vt), tr = pr(tx1, vt), bl = pr(tx0, vb), br = pr(tx1, vb), pts = [tl, tr, bl, br], m = 6;
      return { t, mirrored: !(tr.x > tl.x && br.x > bl.x && tl.y < bl.y && tr.y < br.y), insideFrame: pts.every(p => p.x > m && p.x < FW - m && p.y > m && p.y < FH - m && p.w > 0),
        widthPx: Math.round(Math.hypot(tr.x - tl.x, tr.y - tl.y)), widthFracOfFrame: +(Math.hypot(tr.x - tl.x, tr.y - tl.y) / FW).toFixed(2),
        centreXY: [Math.round((tl.x + br.x) / 2), Math.round((tl.y + br.y) / 2)], glyphHeightPx: Math.round(Math.hypot(tl.x - bl.x, tl.y - bl.y)) };
    }
    return { home: { T: TF, az: AZF, el: ELF, d: DF }, nameView: { T: NAME_P, tilt: NAME_TILT, d: dName }, nameReport, I, NINST, MESH_N, MAXROWS, STRIDE, layout, pack, eff, pose, namePose, dName, viewProj, focalReport, ID, FOCAL, k0, vF, dFinal, FOV, ASPECT, DURATION };
  }

  window.Scene = { create, M, V, NINST, MESH_N, MAXROWS, STRIDE, DURATION, FOV, ASPECT, FW, FH, GOLD, sm, clamp, lerp, surfPos, profG };
})();
