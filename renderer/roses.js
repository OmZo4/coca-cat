// /roses: a 3D bouquet where every petal, leaf and ribbon is written with his words.
//   /roses                     default message
//   /roses your text           your message on top
//   /roses tag | your text     also changes what the little tag says
(() => {
  const { g, rand, clamp, ease, easeInOut } = S;
  const WORDS = ['nhebek', 'twahachtek rouhi', 'nmout aalik', 'ya hob 9albi', 'te quiero', 'ela'];
  const PETAL_TEXT = WORDS.join('*') + '*'; // * is drawn as a heart
  const parts = S.text.split('|').map((x) => x.trim());
  const TAG = (parts.length > 1 && parts[0]) || 'for Ela';
  const MESSAGE = (parts.length > 1 ? parts.slice(1).join(' ') : parts[0]) || 'Every petal says nhebek';
  document.getElementById('title').textContent = MESSAGE;

  // ---------- timeline (seconds) ----------
  const FIRST_BLOOM = 2.6, BLOOM = 3.4, T_TAG = 5.2, T_TITLE = 9.5, T_CAT = 8;

  // ---------- where things are (y up, bouquet about 2.7 tall) ----------
  const KNOT = [0, -0.5, 0];
  const V = {
    add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mix: (a, b, k) => a.map((v, i) => v + (b[i] - v) * k),
  };
  // center, size, direction it faces, start, colors (deep, middle, edge)
  const PINK = [[0.42, 0.0, 0.10], [0.95, 0.07, 0.36], [1.0, 0.50, 0.72]];
  const WINE = [[0.30, 0.0, 0.05], [0.80, 0.03, 0.17], [1.0, 0.34, 0.46]];
  const BLUSH = [[0.62, 0.10, 0.22], [1.0, 0.42, 0.56], [1.0, 0.80, 0.84]];
  const ROSES = [
    { c: [0.0, 0.36, 0.50], s: 0.50, n: [0.02, 0.80, 0.62], at: 0.0, col: PINK },
    { c: [-0.50, 0.66, 0.12], s: 0.39, n: [-0.36, 0.80, 0.52], at: 1.3, col: BLUSH },
    { c: [0.50, 0.64, 0.14], s: 0.40, n: [0.36, 0.80, 0.52], at: 2.0, col: WINE },
    { c: [0.02, 0.93, -0.12], s: 0.38, n: [0.0, 0.85, 0.55], at: 2.7, col: PINK },
    { c: [-0.60, 0.20, 0.36], s: 0.31, n: [-0.48, 0.62, 0.66], at: 3.4, col: WINE },
    { c: [0.60, 0.18, 0.38], s: 0.32, n: [0.48, 0.62, 0.66], at: 4.0, col: BLUSH },
  ];

  // ---------- letters ----------
  const CHARS = 'abcdefghijklmnopqrstuvwxyz9*. ';
  const gi = (ch) => Math.max(0, CHARS.indexOf(ch));
  function makeAtlas() {
    const a = document.createElement('canvas'); a.width = 512; a.height = 256;
    const x = a.getContext('2d');
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.font = 'bold 56px Consolas, "DejaVu Sans Mono", monospace';
    [...CHARS].forEach((ch, i) => {
      const cx = (i % 8) * 64 + 32, cy = Math.floor(i / 8) * 64 + 32;
      if (ch === '*') {
        x.beginPath(); x.moveTo(cx, cy + 20);
        x.bezierCurveTo(cx - 40, cy - 6, cx - 20, cy - 34, cx, cy - 12);
        x.bezierCurveTo(cx + 20, cy - 34, cx + 40, cy - 6, cx, cy + 20); x.fill();
      } else x.fillText(ch, cx, cy + 15);
    });
    return a;
  }

  // ---------- geometry that doesn't bend: leaves, stems, paper, ribbon ----------
  // point: pos3 tangent3 normal3 color3 birth glyph size alpha  = 16 floats
  const pts = [], tris = [];
  const put = (arr, p, t, n, c, birth, glyph, size, alpha) => arr.push(...p, ...t, ...n, ...c, birth, glyph, size, alpha);
  // grid surface: f(u,v) -> pos, with solid dark backing
  function solid(f, nu, nv, color, birth, alpha = 1) {
    const at = (u, v) => {
      const p = f(u, v), e = 0.004;
      const n = V.norm(V.cross(V.sub(f(u + e, v), p), V.sub(f(u, v + e), p)));
      return [p, n, birth(u, v)];
    };
    const G = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) G.push(at(i / nu, j / nv));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b = a + nv + 1;
      for (const k of [a, b, a + 1, a + 1, b, b + 1]) put(tris, G[k][0], [1, 0, 0], G[k][1], color, G[k][2], 0, 0, alpha);
    }
  }
  // text along u at a fixed v
  function write(f, v, text, step, size, color, birth, alpha = 1, off = 0) {
    let len = 0, prev = f(0, v), k = off;
    const N = 400;
    let next = 0;
    for (let i = 1; i <= N; i++) {
      const u = i / N, p = f(u, v), d = Math.hypot(...V.sub(p, prev));
      if (len >= next) {
        const e = 0.004, n = V.norm(V.cross(V.sub(f(u + e, v), p), V.sub(f(u, v + e), p)));
        const ch = text[k++ % text.length];
        const c = typeof color === 'function' ? color(u, v) : color;
        if (ch !== ' ') put(pts, p, V.norm(V.sub(p, prev)), n, c, birth(u, v), gi(ch), size, typeof alpha === 'function' ? alpha(u, v) : alpha);
        next += step;
      }
      len += d; prev = p;
    }
  }

  const GREEN = [0.20, 0.62, 0.40], GREEN2 = [0.42, 0.85, 0.58], DKGREEN = [0.012, 0.07, 0.045];
  const SILK = [0.98, 0.88, 0.90], PAPER = [0.86, 0.74, 0.80], DKPAPER = [0.085, 0.045, 0.07];

  // paper cone, opening up from the knot. a = around (0 is the front), s = up
  const back = (a) => (1 - Math.cos(a)) / 2;
  const paper = (a, s) => {
    const r = 0.12 + 0.80 * Math.pow(s, 0.82) + 0.020 * Math.sin(a * 17) * s + 0.035 * Math.pow(s, 6) * Math.sin(a * 5 + 1);
    const top = 0.34 + 1.06 * back(a) + 0.05 * Math.sin(a * 5 + 1);
    return [Math.sin(a) * r, KNOT[1] + 0.02 + s * top, Math.cos(a) * r * 0.78];
  };
  const ring = (u) => (u - 0.5) * Math.PI * 2;
  const bPaper = (u, v) => 0.7 + v * 1.5;
  solid((u, v) => paper(ring(u), v), 120, 14, DKPAPER, bPaper);
  for (let i = 0; i < 96; i++) { // pleats: lines of letters running up the paper
    const a = (i / 96) * Math.PI * 2;
    const fold = 0.5 + 0.5 * Math.sin(a * 17);
    write((u, v) => paper(a + v * 0.02, u), 0, 'nhebek*ela*', 0.034, 0.030, V.mix([0.45, 0.32, 0.40], SILK, fold), (u) => bPaper(0, u), (u) => 0.35 + 0.5 * fold * (1 - u * 0.4), i * 3);
  }
  for (const [s, al] of [[0.995, 1], [0.955, 0.75]]) write((u, v) => paper(ring(u), v), s, 'ya hob 9albi*', 0.036, 0.040, SILK, bPaper, al);

  // below the knot
  const skirt = (a, s) => {
    const r = 0.11 + 0.20 * Math.pow(s, 0.9) + 0.012 * Math.sin(a * 15) * s;
    return [Math.sin(a) * r, KNOT[1] - 0.02 - s * 0.78 - 0.02 * Math.sin(a * 5) * s, Math.cos(a) * r * 0.8];
  };
  const bSkirt = (u, v) => 0.5 + v * 1.1;
  solid((u, v) => skirt(ring(u), v), 60, 8, DKPAPER, bSkirt);
  for (let i = 0; i < 54; i++) {
    const a = (i / 54) * Math.PI * 2, fold = 0.5 + 0.5 * Math.sin(a * 15);
    write((u, v) => skirt(a + v * 0.02, u), 0, 'ela*nhebek*', 0.032, 0.029, V.mix([0.42, 0.30, 0.38], PAPER, fold), (u) => bSkirt(0, u), 0.45 + 0.45 * fold, i * 5);
  }

  // satin ribbon: two loops, two tails, a knot
  const strips = [];
  for (const sd of [-1, 1]) {
    strips.push({ // loop
      len: 1, t0: 1.9, f: (u, v) => {
        const a = u * Math.PI, w = (v - 0.5) * (0.085 + 0.05 * Math.sin(a));
        return [sd * (0.03 + 0.50 * Math.pow(Math.sin(a), 0.8)), KNOT[1] + 0.02 + 0.13 * Math.sin(2 * a) + 0.07 * Math.sin(a) + w, 0.20 + 0.05 * Math.cos(a) + w * 0.5];
      },
    });
    strips.push({ // tail
      len: 1, t0: 2.2, f: (u, v) => {
        const w = (v - 0.5) * (0.075 + 0.045 * u);
        return [sd * (0.02 + 0.30 * Math.pow(u, 0.75)) + w * 0.97, KNOT[1] - 0.86 * u - 0.12 * u * v * sd * (sd > 0 ? 1 : -1) * 0.4, 0.19 + 0.13 * Math.sin(u * 2.6) + 0.02 * Math.sin(u * 9 + sd)];
      },
    });
  }
  strips.push({ len: 0, t0: 1.7, f: (u, v) => { // knot
    const a = (u - 0.5) * 2.6, w = v - 0.5;
    return [Math.sin(a) * 0.085, KNOT[1] + 0.01 + w * 0.15 * (1 - 0.25 * Math.cos(a)), 0.17 + Math.cos(a) * 0.085];
  } });
  for (const r of strips) {
    const birth = (u) => r.t0 + u * 0.9;
    solid(r.f, 48, 4, [0.17, 0.10, 0.135], birth);
    const rows = r.len ? 6 : 7;
    for (let j = 0; j < rows; j++) {
      const v = (j + 0.5) / rows, edge = Math.abs(v - 0.5) * 2;
      write(r.f, v, 'nhebek*ela*', 0.0235, j === 0 || j === rows - 1 ? 0.030 : 0.026,
        (u) => V.mix([0.66, 0.50, 0.57], [1, 0.95, 0.96], clamp(0.35 + 0.4 * Math.sin(u * 11 + 1) + edge * 0.4)), birth, 1, j * 4);
    }
  }

  // stems up to each rose
  const line = (a, b, bend) => (u) => {
    const p = V.mix(a, b, u), k = Math.sin(u * Math.PI);
    return [p[0] + bend[0] * k, p[1] + bend[1] * k, p[2] + bend[2] * k];
  };
  function stem(a, b, bend, rows, w, t0) {
    const f = line(a, b, bend);
    for (let j = 0; j < rows; j++) write((u, v) => { const p = f(u); return [p[0] + (j - (rows - 1) / 2) * w + v * 0.01, p[1], p[2]]; }, 0, 'coca*', 0.03, 0.028, j % 2 ? GREEN : GREEN2, (u) => t0 + u * 1.4, 0.9, j * 2);
  }
  for (const r of ROSES) stem(KNOT, V.add(r.c, V.norm(r.n), -0.05), [0, 0, 0.05], 3, 0.018, 0.8);

  // round eucalyptus leaves: a small disc, written across
  function leaf(c, n, r, t0) {
    for (const q of ROSES) if (Math.hypot(...V.sub(c, V.add(q.c, V.norm(q.n), 0.1 * q.s))) < q.s * 0.92 + r * 0.5) return; // would poke through a rose
    n = V.norm(n);
    const u = V.norm(V.cross([0, 1, 0.01], n)), v = V.cross(n, u);
    const at = (x, y) => V.add(V.add(V.add(c, u, x), v, y), n, -0.35 * (x * x + y * y) / r);
    const K = 14;
    for (let i = 0; i < K; i++) {
      const a = (i / K) * 6.2832, b = ((i + 1) / K) * 6.2832;
      for (const p of [at(0, 0), at(Math.cos(a) * r, Math.sin(a) * r), at(Math.cos(b) * r, Math.sin(b) * r)]) put(tris, p, u, n, DKGREEN, t0, 0, 0, 1);
    }
    const st = 0.0235; let k = Math.floor(rand(0, 5));
    for (let y = -r * 0.86; y <= r * 0.9; y += st) {
      const h = Math.sqrt(Math.max(0, r * r - y * y)) * 0.95;
      for (let x = -h; x <= h; x += st * 0.86) {
        const e = Math.hypot(x, y) / r;
        put(pts, at(x, y), u, n, V.mix(GREEN, GREEN2, clamp(e * e * 0.9 + (y / r) * 0.25)), t0 + rand(0, 0.35), gi('coca*'[k++ % 5]), 0.027, 0.95);
      }
    }
  }
  const SPRIGS = 17;
  for (let i = 0; i < SPRIGS; i++) {
    const a = (i / SPRIGS) * Math.PI * 2 + 0.18;
    const b = back(a), R = rand(0.86, 1.02);
    const end = [Math.sin(a) * R, 0.16 + b * 1.02 + rand(-0.03, 0.08), Math.cos(a) * R * 0.62];
    const start = paper(a, 0.35), bend = [Math.sin(a) * 0.14, -0.05, Math.cos(a) * 0.05 + 0.03];
    const f = line(start, end, bend);
    stem(start, end, bend, 1, 0, 1.3);
    for (let j = 0; j < 4; j++) {
      const u = 0.52 + j * 0.16, p = f(u), side = j % 2 ? 1 : -1, r = rand(0.056, 0.078) * (1.08 - j * 0.07);
      const c = V.add(p, [Math.cos(a) * side * 0.07 + Math.sin(a) * 0.03, 0.02 + side * 0.03, 0.04]);
      leaf(c, [Math.sin(a) * 0.5 + rand(-0.3, 0.3), 0.35 + rand(-0.2, 0.3), 1], r, 1.9 + u * 0.8 + rand(0, 0.5));
    }
  }
  // leaves tucked right under the roses
  for (const r of ROSES) for (let j = 0; j < 5; j++) {
    const a = rand(0, 6.28), d = r.s * rand(1.0, 1.15);
    leaf([r.c[0] + Math.cos(a) * d, r.c[1] + Math.sin(a) * d * 0.55 - 0.05, r.c[2] - 0.14], [Math.cos(a) * 0.5, 0.5, 1], rand(0.055, 0.075), 2 + rand(0, 1));
  }
  // baby's breath: clouds of tiny white hearts between the roses
  for (let i = 0; i < 46; i++) {
    const a = rand(0, 6.28), R = Math.sqrt(rand(0.12, 1)) * 0.93;
    const b = back(a) * R;
    const c = [Math.sin(a) * R, 0.42 + b * 0.78 + (1 - R) * 0.45, Math.cos(a) * R * 0.6 + 0.05];
    for (let j = 0; j < 15; j++) {
      const q = V.norm([rand(-1, 1), rand(-1, 1), rand(-1, 1)]), d = rand(0.01, 0.075);
      put(pts, V.add(c, q, d), [1, rand(-0.3, 0.3), 0], [0, 0, 1], V.mix([1, 0.80, 0.88], [1, 1, 1], Math.random()), 2.4 + rand(0, 2), gi(Math.random() < 0.4 ? '*' : 'nhebk'[j % 5]), rand(0.022, 0.034), 0.9);
    }
  }

  // ---------- roses: the surface is computed on the graphics card so it can open ----------
  const TH0 = -2 * Math.PI, TH1 = 15 * Math.PI, NX = 13;
  const rosePts = [], roseGrid = [], roseIdx = [];
  const X = (th) => { const m = ((3.6 * th) % 6.28319 + 6.28319) % 6.28319; const q = 1.25 * Math.pow(1 - m / Math.PI, 2) - 0.25; return 1 - 0.5 * q * q; };
  const radius = (x, th) => { const ph = Math.PI / 2 * Math.exp(-th / (8 * Math.PI)); const y = 1.95653 * x * x * Math.pow(1.27689 * x - 1, 2) * Math.sin(ph); return X(th) * (x * Math.sin(ph) + y * Math.cos(ph)); };
  {
    let k = 0;
    const xs = [0.30, 0.40, 0.49, 0.575, 0.655, 0.73, 0.80, 0.87, 0.935, 0.992];
    for (const x of xs) {
      const edge = x > 0.98, step = edge ? 0.050 : 0.044;
      let th = TH0 + rand(0, 0.1);
      while (th < TH1) {
        // x, theta, glyph, size
        const ch = PETAL_TEXT[k++ % PETAL_TEXT.length];
        if (ch !== ' ') rosePts.push(x, th, gi(ch), edge ? 0.066 : 0.055);
        // the petal edge also rises and falls: use the real length
        const r = radius(x, th), e = 0.01, r2 = radius(x, th + e);
        th += step / Math.max(0.12, Math.hypot(r, (r2 - r) / e));
      }
    }
    const NT = 680;
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NX; j++) roseGrid.push(j / NX, TH0 + (i / NT) * (TH1 - TH0), 0, 0);
    for (let i = 0; i < NT; i++) for (let j = 0; j < NX; j++) { const a = i * (NX + 1) + j, b = a + NX + 1; roseIdx.push(a, b, a + 1, a + 1, b, b + 1); }
  }

  // ---------- loose petals floating around ----------
  // u, v on the petal, glyph, size, then 4 random numbers
  const petPts = [], petTris = [];
  for (let i = 0; i < 46; i++) {
    const s = [Math.random(), Math.random(), Math.random(), i / 46];
    const word = WORDS[i % WORDS.length].replace(/ /g, '*') + '*';
    let k = 0;
    for (let y = 0.8; y >= -0.8; y -= 0.32) { const w = Math.sqrt(1 - y * y); for (let x = -w * 0.8; x <= w * 0.8; x += 0.29) petPts.push(x, y, gi(word[k++ % word.length]), 0.026, ...s); }
    const K = 12;
    for (let j = 0; j < K; j++) { const a = j / K * 6.2832, b = (j + 1) / K * 6.2832; petTris.push(0, 0, 0, 0, ...s, Math.cos(a), Math.sin(a), 0, 0, ...s, Math.cos(b), Math.sin(b), 0, 0, ...s); }
  }

  // ---------- WebGL ----------
  const cv = document.getElementById('gl');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  const DIST = 6.2;
  let quality = 1, slow = 0, last = 0; // drops the resolution a little if her PC can't keep up
  let view = null;

  const HEAD = `#version 300 es
precision highp float;
uniform mat4 uP; uniform mat3 uR; uniform vec3 uShift; uniform float uT, uPx, uPts;
vec3 toView(vec3 p){ return uR * p + uShift; }
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
`;
  // shared ending: turns a surface point into either solid backing or a letter
  const EMIT = `
out vec4 vC; flat out vec2 vCell; flat out vec2 vRot; out float vL;
void emit(vec3 vp, vec3 tan, float glyph, float size, vec4 col){
  gl_Position = uP * vec4(vp, 1.0);
  vC = col;
  if (uPts > 0.5) {
    gl_Position.z -= 0.012 * gl_Position.w * 0.35;
    gl_PointSize = max(2.0, size * uPx / -vp.z * 1.45);
    vec4 q = uP * vec4(vp + tan * 0.01, 1.0);
    vec2 d = q.xy / q.w - gl_Position.xy / gl_Position.w;
    d.x *= uP[1][1] / uP[0][0];
    d = length(d) > 1e-6 ? normalize(d) : vec2(1.0, 0.0);
    if (d.x < 0.0) d = -d;            // never upside down
    vRot = d; vCell = vec2(mod(glyph, 8.0), floor(glyph / 8.0));
  }
}
`;
  const FS = `#version 300 es
precision highp float;
in vec4 vC; flat in vec2 vCell; flat in vec2 vRot; uniform float uPts; uniform sampler2D uA; out vec4 o;
void main(){
  if (uPts > 0.5) {
    vec2 q = gl_PointCoord - 0.5;               // y down
    q = vec2(q.x * vRot.x - q.y * vRot.y, q.x * vRot.y + q.y * vRot.x) * 1.45;
    if (max(abs(q.x), abs(q.y)) > 0.48) discard;
    float a = texture(uA, (vCell + q + 0.5) / vec2(8.0, 4.0), -0.7).a * vC.a;
    if (a < 0.02) discard;
    o = vec4(vC.rgb * a, a);
  } else { if (vC.a < 0.01) discard; o = vec4(vC.rgb * vC.a, vC.a); }
}`;
  const VS_STATIC = `${HEAD}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aT; layout(location=2) in vec3 aN; layout(location=3) in vec3 aC; layout(location=4) in vec4 aM;
${EMIT}
void main(){
  float k = clamp((uT - aM.x) / 1.1, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 3.0);
  vec3 p = aP;
  float sway = max(0.0, p.y + 0.3);
  p.x += sin(uT * 1.1 + p.y * 2.0 + p.z * 3.0) * 0.010 * sway; p.z += cos(uT * 0.9 + p.x * 3.0) * 0.010 * sway;
  float al = aM.w;
  if (uPts > 0.5) { // letters fly in from a swirl around the bouquet
    float h = hash(dot(aP, vec3(1.3, 2.7, 5.1)));
    float an = h * 6.283 + (1.0 - e) * 2.6;
    vec3 far = vec3(cos(an) * (1.0 + h), aP.y * 0.4 - 0.6 + h * 1.2, sin(an) * (0.7 + h));
    p = mix(far, p, e); al *= smoothstep(0.0, 0.5, k);
  } else al *= step(1.0, k + 0.12);
  vec3 vp = toView(p), n = normalize(uR * aN);
  if (n.z < 0.0) n = -n;
  float li = 0.55 + 0.6 * max(0.0, dot(n, normalize(vec3(-0.35, 0.65, 0.7))));
  float wave = pow(max(0.0, sin(uT * 0.9 - aP.y * 2.2 + aP.x * 0.8)), 12.0); // a shine passing by
  float tw = 0.88 + 0.12 * sin(uT * 2.0 + hash(aP.x + aP.y * 3.0) * 40.0);
  vec3 c = aC * li * (uPts > 0.5 ? tw * (1.0 + 0.5 * wave) : 1.0);
  emit(vp, uR * aT, aM.y, aM.z, vec4(c, al));
}`;
  const VS_ROSE = `${HEAD}
layout(location=0) in vec4 aQ;
uniform vec3 uC; uniform mat3 uB; uniform float uS, uK, uSeed; uniform vec3 uC0, uC1, uC2;
${EMIT}
const float PI = 3.14159265;
vec3 surf(float x, float th){
  float age = clamp((th + 2.0 * PI) / (17.0 * PI), 0.0, 1.0);     // 0 outside petals, 1 the heart of the rose
  float k = smoothstep(0.0, 1.0, clamp(uK * 1.75 - age * 0.75, 0.0, 1.0));
  float ph = 0.5 * PI * exp(-th / (8.0 * PI)) * mix(0.16 + 0.10 * (1.0 - age), 1.0, k);
  ph += 0.018 * sin(uT * 1.3 + th * 0.7 + uSeed) * k;             // breathing
  float m = mod(3.6 * th, 2.0 * PI), q = 1.25 * pow(1.0 - m / PI, 2.0) - 0.25;
  float X = 1.0 - 0.5 * q * q;
  X *= 1.0 + 0.022 * sin(th * 11.0 + uSeed) * x * x;              // slightly wavy petals
  float y = 1.95653 * x * x * pow(1.27689 * x - 1.0, 2.0) * sin(ph);
  float r = X * (x * sin(ph) + y * cos(ph)), h = X * (x * cos(ph) - y * sin(ph));
  return vec3(r * cos(th), r * sin(th), h - 0.25);
}
void main(){
  float x = aQ.x, th = aQ.y;
  float grow = mix(0.45, 1.0, smoothstep(0.0, 0.8, uK)) * smoothstep(-0.32, 0.0, uK) * uS;
  vec3 p = surf(x, th), pt = surf(x, th + 0.02), px = surf(x + 0.02, th);
  vec3 n = normalize(uR * uB * cross(pt - p, px - p) + 1e-5);
  if (n.z < 0.0) n = -n;
  vec3 c = uC; float sw = max(0.0, c.y + 0.3);
  c.x += sin(uT * 1.1 + c.y * 2.0 + c.z * 3.0) * 0.010 * sw; c.z += cos(uT * 0.9 + c.x * 3.0) * 0.010 * sw;
  vec3 vp = toView(c + uB * p * grow);
  float age = clamp((th + 2.0 * PI) / (17.0 * PI), 0.0, 1.0);
  float li = 0.36 + 0.34 * age + 0.80 * max(0.0, dot(n, normalize(vec3(-0.30, 0.75, 0.62))));
  float ao = mix(smoothstep(0.18, 0.95, x), 1.0, age * 0.55);                            // darker down between the petals
  vec3 col = mix(uC1, uC2, (1.0 - age * 0.85) * smoothstep(0.35, 1.0, x) * 0.75);
  col = mix(uC0, col, ao);
  col = mix(col, uC2, smoothstep(0.93, 1.0, x) * (0.65 - age * 0.4));
  float al = smoothstep(-0.30, -0.12, uK);
  if (uPts > 0.5) {
    float wave = pow(max(0.0, sin(uT * 0.9 - uC.y * 2.2 - p.y * 1.4 + uC.x * 0.8)), 10.0);
    col *= li * (1.25 + 0.55 * wave) * (0.9 + 0.1 * sin(uT * 2.2 + hash(th + x) * 40.0));
    emit(vp, uR * uB * (pt - p), aQ.z, aQ.w * grow, vec4(col, al));
  } else emit(vp, vec3(1,0,0), 0.0, 0.0, vec4(col * li * 0.36, al > 0.5 ? 1.0 : 0.0));
}`;
  const VS_PETAL = `${HEAD}
layout(location=0) in vec4 aQ; layout(location=1) in vec4 aS;
uniform float uAsp;
${EMIT}
mat3 rot(vec3 a){ vec3 s = sin(a), c = cos(a);
  return mat3(c.y*c.z, c.y*s.z, -s.y, s.x*s.y*c.z-c.x*s.z, s.x*s.y*s.z+c.x*c.z, s.x*c.y, c.x*s.y*c.z+s.x*s.z, c.x*s.y*s.z-s.x*c.z, c.x*c.y); }
void main(){
  float life = 9.0 + aS.x * 7.0, t = uT - 3.0 - aS.w * 9.0, f = fract(t / life), on = step(0.0, t);
  float wide = min(uAsp, 1.9) * 1.9;
  vec3 c = vec3((aS.y * 2.0 - 1.0) * wide + sin(uT * 0.5 + aS.z * 20.0) * 0.22, 2.1 - f * 4.2, (aS.z - 0.42) * 2.6);
  mat3 M = rot(vec3(uT * (0.5 + aS.x), aS.y * 6.0 + uT * 0.6, aS.z * 6.0 + uT * 0.3));
  vec2 q = aQ.xy; float sz = 0.050 + 0.022 * aS.x;
  vec3 l = vec3(q.x * 0.8, q.y, 0.45 * dot(q, q) - 0.2);
  vec3 vp = c + M * l * sz + vec3(0.0, 0.0, uShift.z);
  vec3 n = M * normalize(vec3(-q.x * 0.9, -q.y * 0.9, 1.0)); n *= sign(n.z + 1e-5);
  float li = 0.45 + 0.7 * max(0.0, dot(n, normalize(vec3(-0.3, 0.7, 0.65))));
  vec3 col = mix(vec3(0.95, 0.08, 0.34), vec3(1.0, 0.55, 0.74), clamp(aS.x + q.y * 0.3, 0.0, 1.0)) * li;
  float al = on * smoothstep(0.0, 0.08, f) * smoothstep(1.0, 0.9, f);
  if (uPts > 0.5) emit(vp, M[0], aQ.z, aQ.w, vec4(col * 1.2, al)); else emit(vp, vec3(1,0,0), 0.0, 0.0, vec4(col * 0.45, al * 0.96));
}`;
  const VS_FULL = `#version 300 es
out vec2 uv; void main(){ uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
  const FS_BLUR = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uA; uniform vec2 uD; out vec4 o;
void main(){ o = texture(uA, uv) * 0.227; vec2 a = uD * 1.3846, b = uD * 3.2308;
  o += (texture(uA, uv + a) + texture(uA, uv - a)) * 0.3162 + (texture(uA, uv + b) + texture(uA, uv - b)) * 0.0703; }`;
  const FS_OUT = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uA, uG; out vec4 o;
void main(){ vec4 c = texture(uA, uv); vec3 gl = texture(uG, uv).rgb; vec3 add = gl * 0.75;
  o = vec4(c.rgb + add * (1.0 - c.rgb * 0.5), min(1.0, c.a + max(add.r, max(add.g, add.b)) * 0.45)); }`;

  function setup() {
    const prog = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
      return { p, u };
    };
    const vao = (data, sizes, idx) => {
      const v = gl.createVertexArray(); gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      const stride = sizes.reduce((a, b) => a + b, 0); let o = 0;
      sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, o * 4); o += n; });
      if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); }
      gl.bindVertexArray(null);
      return { v, n: idx ? idx.length : data.length / stride };
    };
    const A = { st: prog(VS_STATIC, FS), ro: prog(VS_ROSE, FS), pe: prog(VS_PETAL, FS), bl: prog(VS_FULL, FS_BLUR), out: prog(VS_FULL, FS_OUT) };
    const M = {
      sp: vao(pts, [3, 3, 3, 3, 4]), sm: vao(tris, [3, 3, 3, 3, 4]),
      rp: vao(rosePts, [4]), rm: vao(roseGrid, [4], roseIdx),
      pp: vao(petPts, [4, 4]), pm: vao(petTris, [4, 4]), full: gl.createVertexArray(),
    };
    const atlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, makeAtlas());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 3);

    let W = 0, H = 0, ms, main, ga, gb, rbs = [];
    const target = (w, h) => {
      const t = gl.createTexture(), f = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f, w, h };
    };
    function size() {
      const d = Math.min(window.devicePixelRatio || 1, 2) * quality, w = Math.round(S.W * d), h = Math.round(S.H * d);
      if (w === W && h === H) return;
      for (const x of [main, ga, gb]) if (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }
      rbs.forEach((r) => gl.deleteRenderbuffer(r)); if (ms) gl.deleteFramebuffer(ms);
      W = cv.width = w; H = cv.height = h;
      const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
      ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
      rbs = [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([fmt, at]) => {
        const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); return r;
      });
      main = target(w, h); ga = target(w >> 2, h >> 2); gb = target(w >> 2, h >> 2);
    }

    // each rose's own directions
    for (const r of ROSES) { const n = V.norm(r.n), u = V.norm(V.cross([0, 1, -0.001], n)), v = V.cross(n, u); r.B = new Float32Array([...(Math.abs(r.n[0]) < 0.1 ? [1, 0, 0] : u), ...(Math.abs(r.n[0]) < 0.1 ? V.cross(n, [1, 0, 0]) : v), ...n]); }

    return (t, cam) => {
      size();
      const common = (a, points) => {
        gl.useProgram(a.p);
        gl.uniformMatrix4fv(a.u.uP, false, cam.P); gl.uniform1f(a.u.uT, t); gl.uniform1f(a.u.uPts, points);
        gl.uniform3fv(a.u.uShift, cam.shift);
        if (a.u.uR) gl.uniformMatrix3fv(a.u.uR, false, cam.R);
        if (a.u.uPx) gl.uniform1f(a.u.uPx, cam.P[5] * H / 2);
        if (a.u.uAsp) gl.uniform1f(a.u.uAsp, S.W / S.H);
      };
      const roses = (points) => {
        common(A.ro, points);
        const m = points ? M.rp : M.rm; gl.bindVertexArray(m.v);
        ROSES.forEach((r, i) => {
          const k = (t - FIRST_BLOOM - r.at) / BLOOM;
          if (k < -0.32) return;
          const u = A.ro.u;
          gl.uniform3fv(u.uC, r.c); gl.uniformMatrix3fv(u.uB, false, r.B); gl.uniform1f(u.uS, r.s * 1.02);
          gl.uniform1f(u.uK, k > 0 ? 1 - Math.pow(1 - Math.min(1, k), 2) : k); gl.uniform1f(u.uSeed, i * 2.4);
          gl.uniform3fv(u.uC0, r.col[0]); gl.uniform3fv(u.uC1, r.col[1]); gl.uniform3fv(u.uC2, r.col[2]);
          if (points) gl.drawArrays(gl.POINTS, 0, m.n); else gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
        });
      };
      gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, W, H);
      gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlas);
      // dark solid shapes first (they hide what is behind), then the letters
      common(A.st, 0); gl.bindVertexArray(M.sm.v); gl.drawArrays(gl.TRIANGLES, 0, M.sm.n);
      roses(0);
      common(A.pe, 0); gl.bindVertexArray(M.pm.v); gl.drawArrays(gl.TRIANGLES, 0, M.pm.n);
      gl.depthMask(false);
      common(A.st, 1); gl.bindVertexArray(M.sp.v); gl.drawArrays(gl.POINTS, 0, M.sp.n);
      roses(1);
      common(A.pe, 1); gl.bindVertexArray(M.pp.v); gl.drawArrays(gl.POINTS, 0, M.pp.n);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, main.f);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      // glow
      gl.bindVertexArray(M.full); gl.useProgram(A.bl.p);
      let src = main;
      for (const [dst, dx, dy] of [[ga, 1, 0], [gb, 0, 1], [ga, 2.2, 0], [gb, 0, 2.2]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h); gl.bindTexture(gl.TEXTURE_2D, src.t);
        gl.uniform2f(A.bl.u.uD, dx / dst.w, dy / dst.h); gl.drawArrays(gl.TRIANGLES, 0, 3); src = dst;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(A.out.p);
      gl.bindTexture(gl.TEXTURE_2D, main.t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gb.t);
      gl.uniform1i(A.out.u.uA, 0); gl.uniform1i(A.out.u.uG, 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);
    };
  }
  let draw = null;
  if (gl) { try { draw = setup(); } catch (e) { console.error(e); } }
  cv.addEventListener('webglcontextlost', () => { draw = null; });

  // ---------- camera: slow turn, and the bouquet leans toward her mouse ----------
  let mx = 0, my = 0, lx = 0, ly = 0;
  addEventListener('mousemove', (e) => { mx = (e.clientX / S.W) * 2 - 1; my = (e.clientY / S.H) * 2 - 1; });
  function camera(t) {
    lx += (mx - lx) * 0.05; ly += (my - ly) * 0.05;
    const ya = Math.sin(t * 0.32) * 0.30 + (1 - ease(t / 5)) * -1.2 + lx * 0.28, pi = 0.10 + Math.sin(t * 0.23) * 0.035 + ly * 0.10;
    const cy = Math.cos(ya), sy = Math.sin(ya), cp = Math.cos(pi), sp = Math.sin(pi);
    const R = new Float32Array([cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy]); // columns
    const asp = S.W / S.H, half = Math.max(1.66, 1.28 / asp), f = DIST / half, n = 2, fr = 12;
    const P = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (fr + n) / (n - fr), -1, 0, 0, 2 * fr * n / (n - fr), 0]);
    return { R, P, f, asp, shift: [0, -0.07, -DIST] };
  }
  const project = (p) => {
    const { R, f, shift } = view;
    const x = R[0] * p[0] + R[3] * p[1] + R[6] * p[2] + shift[0], y = R[1] * p[0] + R[4] * p[1] + R[7] * p[2] + shift[1], z = R[2] * p[0] + R[5] * p[1] + R[8] * p[2] + shift[2];
    return [S.W / 2 + x / -z * f * S.H / 2, S.H / 2 - y / -z * f * S.H / 2];
  };

  function drawTag(t) {
    const k = ease((t - T_TAG) / 1.2);
    if (k <= 0) return;
    const u = view.f / DIST * S.H / 2;            // pixels for one unit
    const [ax, ay] = project([0.05, KNOT[1] - 0.02, 0.27]);
    const swing = Math.sin(t * 1.4) * 0.05 + (1 - k) * -0.9;
    const L = 0.34 * u;
    g.font = `600 ${Math.round(0.072 * u)}px "Segoe Script", "Segoe Print", "Brush Script MT", cursive`;
    const w = Math.max(0.36 * u, g.measureText(TAG).width + 0.17 * u), h = 0.17 * u, r = 0.025 * u;
    g.save();
    g.globalAlpha = clamp(k * 2);
    g.translate(ax, ay); g.rotate(0.80 + swing);
    g.strokeStyle = '#f3dbe2'; g.lineWidth = Math.max(1, 0.006 * u);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, 0.04 * u, L, 0); g.stroke();
    g.translate(L, 0); g.rotate(-0.42 + swing * 0.6);
    g.shadowColor = 'rgba(255,120,170,.55)'; g.shadowBlur = 0.06 * u;
    g.fillStyle = 'rgba(38,12,27,.96)';
    g.beginPath(); g.roundRect(-0.03 * u, -h / 2, w, h, r); g.fill();
    g.shadowBlur = 0; g.stroke();
    g.beginPath(); g.arc(0.012 * u, 0, 0.013 * u, 0, 6.29); g.stroke();
    g.fillStyle = '#ffe6ee'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(TAG, w / 2 + 0.005 * u, 0.005 * u);
    g.restore();
  }

  function drawCoca(t) {
    const k = (t - T_CAT) / 2.6;
    if (k <= 0) return;
    const h = 0.52 * view.f / DIST * S.H / 2, u = S.H / 2 * view.f / DIST;
    const [, fy] = project([0, KNOT[1] - 0.80, 0]);
    const tx = Math.max(S.W / 2 - 0.86 * u, h * 0.45), feet = Math.min(S.H - 6, fy + 0.04 * u);
    if (k < 1) { // walks in from the left (walk pictures face right)
      const fr = ['walk1', 'walk2', 'walk3', 'walk2'][Math.floor(t * 7) % 4];
      S.drawCat(fr, -h + (tx + h) * easeInOut(k), feet, h * 0.92);
    } else { // sits down, looks up at the roses, falls in love
      const s = t - T_CAT - 2.6;
      S.drawCat(s < 1.6 ? 'lookup' : s % 9 < 5.5 ? 'love' : 'content', tx, feet, h * (1 + 0.012 * Math.sin(t * 2.2)));
    }
  }

  const show = (id) => document.getElementById(id).classList.add('show');
  for (const n of ['walk1', 'walk2', 'walk3', 'lookup', 'love', 'content']) S.img(n);
  setTimeout(() => show('shade'), 60);
  setTimeout(() => show('title'), T_TITLE * 1000);
  S.hint(T_TITLE + 3);
  S.closable(0); // one click closes it, any time
  S.run((t) => {
    view = camera(t);
    slow = t - last > 0.036 && t - last < 0.5 ? slow + 1 : Math.max(0, slow - 0.5); last = t;
    if (slow > 30 && quality > 0.5) { quality -= 0.2; slow = 0; }
    if (draw) draw(t, view);
    drawTag(t);
    drawCoca(t);
  }, 300);
})();
