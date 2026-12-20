// one-for-all logo animation (sting): pure function of time. window.seek(t) paints frame t.
// The finished pieces move into place: a light streak bursts, the 3-D glass cube spins in and
// lands, the tiles spring out of it on elastic connectors, the arrow and platforms slam home,
// the mark slides into the lockup, letters bounce up, the pill expands, a shine sweeps across.
// Colours are sampled from the supplied keyframes. Timing in seconds; HITS in beats.
import * as M from './lib/motion.js';

const { W, H, FORMAT, E, prog, lerp, clamp, noise1, spring } = M;
const PERIOD = 0.66692;
const B = (s) => +(s / PERIOD).toFixed(3);
const sp = (t, t0, cfg) => spring(t - t0, cfg);          // spring step at t0 (seconds)
const SOFT = { stiffness: 90, damping: 13 };              // cube spin: one settle overshoot
const POP = { stiffness: 260, damping: 15 };              // pops: ~12% overshoot
const SNAP = { stiffness: 380, damping: 24 };             // fast, tiny overshoot
const GLIDE = { stiffness: 70, damping: 15 };             // camera: slow, no visible bounce

const C = {
  ink: '#011353', sigInk: '#0d216d', accent: '#0057fd', accent2: '#1f74ff', sig: '#0a3ff5',
  code: '#048cfb', layers: '#fe9330', pencil: '#eb52db', chart: '#0fd087',
};

// ================================================================ small geometry helpers
const hyp = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function mk(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hyp(pts[i - 1], pts[i]));
  return { pts, cum, L: cum[cum.length - 1] };
}
function at(S, d) {
  d = clamp(d, 0, S.L);
  let lo = 0, hi = S.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S.cum[m] <= d) lo = m; else hi = m; }
  const f = (d - S.cum[lo]) / (S.cum[hi] - S.cum[lo] || 1), a = S.pts[lo], b = S.pts[hi];
  return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f) };
}
function rpoly(V, r, n = 8) {
  const out = [], N = V.length;
  for (let i = 0; i < N; i++) {
    const p = V[i], a = V[(i - 1 + N) % N], b = V[(i + 1) % N];
    const da = hyp(p, a), db = hyp(p, b), rr = Math.min(r, da / 2, db / 2);
    const p1 = [p[0] + ((a[0] - p[0]) / da) * rr, p[1] + ((a[1] - p[1]) / da) * rr];
    const p2 = [p[0] + ((b[0] - p[0]) / db) * rr, p[1] + ((b[1] - p[1]) / db) * rr];
    for (let k = 0; k <= n; k++) { const t = k / n, m = 1 - t; out.push([m * m * p1[0] + 2 * m * t * p[0] + t * t * p2[0], m * m * p1[1] + 2 * m * t * p[1] + t * t * p2[1]]); }
  }
  return out;
}
function bez(p0, p1, p2, p3, n = 30) {
  const out = [];
  for (let k = 0; k <= n; k++) { const t = k / n, m = 1 - t; out.push([0, 1].map((j) => m ** 3 * p0[j] + 3 * m * m * t * p1[j] + 3 * m * t * t * p2[j] + t ** 3 * p3[j])); }
  return out;
}
function starPts(cx, cy, ry, rx, n = 12) {
  const tips = [[0, -ry], [rx, 0], [0, ry], [-rx, 0]], out = [];
  for (let i = 0; i < 4; i++) {
    const a = tips[i], b = tips[(i + 1) % 4], c = [(a[0] + b[0]) * 0.12, (a[1] + b[1]) * 0.12];
    for (let k = 0; k < n; k++) { const t = k / n, m = 1 - t; out.push([cx + m * m * a[0] + 2 * m * t * c[0] + t * t * b[0], cy + m * m * a[1] + 2 * m * t * c[1] + t * t * b[1]]); }
  }
  return out;
}
const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
const strokeLine = (ctx, pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); };
function rgba(c, a) { const [r, g, b] = M.hexRgb(c); return `rgba(${r},${g},${b},${a})`; }
// Tapered ribbon along S up to progress p (the "all" underline).
function taper(ctx, S, p, wMax) {
  const d1 = S.L * p, n = Math.max(2, Math.ceil(d1 / 3)), A1 = [], A2 = [];
  for (let k = 0; k <= n; k++) {
    const d = (d1 * k) / n, a = at(S, d), f = at(S, Math.min(S.L, d + 1)), b = at(S, Math.max(0, d - 1));
    const tx = f.x - b.x, ty = f.y - b.y, l = Math.hypot(tx, ty) || 1;
    const w = (wMax * Math.sin(Math.PI * (d / S.L)) ** 0.6 + 0.8) / 2;
    A1.push([a.x - (ty / l) * w, a.y + (tx / l) * w]); A2.push([a.x + (ty / l) * w, a.y - (tx / l) * w]);
  }
  poly(ctx, [...A1, ...A2.reverse()]);
}
function glow(ctx, x, y, r, col, a) {
  if (a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
// Bright point with a horizontal lens streak (kf01's light).
function flare(ctx, x, y, z, a) {
  if (a <= 0) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  let g = ctx.createRadialGradient(x, y, 0, x, y, 46 * z);
  g.addColorStop(0, `rgba(255,255,255,${0.95 * a})`); g.addColorStop(0.14, `rgba(255,240,226,${0.7 * a})`);
  g.addColorStop(0.4, `rgba(255,196,170,${0.2 * a})`); g.addColorStop(1, 'rgba(255,180,160,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 50 * z, y - 50 * z, 100 * z, 100 * z);
  ctx.translate(x, y); ctx.scale(6, 0.13);
  g = ctx.createRadialGradient(0, 0, 0, 0, 0, 24 * z);
  g.addColorStop(0, `rgba(255,236,220,${0.75 * a})`); g.addColorStop(1, 'rgba(255,236,220,0)');
  ctx.fillStyle = g; ctx.fillRect(-24 * z, -24 * z, 48 * z, 48 * z);
  ctx.restore();
}

// ================================================================ timeline (seconds)
const T = {
  streak: [0.0, 0.5],        // light flies in and bursts at the cube's centre
  cube: 0.4,                 // spin-in starts (spring)
  star: 1.3,
  tiles: [1.45, 1.53, 1.61, 1.69],
  icons: 0.3,                // after each tile's launch
  arrow: 2.15, rh2: 2.25, rh1: 2.33, impact: 2.45,
  lock: 3.0, divider: 3.25,
  word: 3.45, wordStagger: 0.045,
  swoosh: 4.0, pill: 4.15, pstar: 4.3, sig: 4.38, sigStagger: 0.022,
  shine: 5.0, twinkle: 5.25,
};

// ================================================================ the mark (mark space, cube centre = 0,0)
const A = 100, R = 115.5, HALF = 70.71;   // iso cube: edge 141.4 -> hexagon half-width 100
const CV = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map((v) => v.map((c) => c * HALF));
const CF = [
  { v: [4, 5, 6, 7], n: [0, 0, 1] }, { v: [1, 0, 3, 2], n: [0, 0, -1] },
  { v: [5, 1, 2, 6], n: [1, 0, 0] }, { v: [0, 4, 7, 3], n: [-1, 0, 0] },
  { v: [7, 6, 2, 3], n: [0, 1, 0] }, { v: [0, 1, 5, 4], n: [0, -1, 0] },
];
const ISO_YAW = Math.PI / 4, ISO_PITCH = Math.atan(1 / Math.SQRT2);
function rot([x, y, z], yaw, pitch) {
  const c = Math.cos(yaw), s = Math.sin(yaw), x1 = x * c + z * s, z1 = -x * s + z * c;
  const cp = Math.cos(pitch), sn = Math.sin(pitch);
  return [x1, -(y * cp - z1 * sn), y * sn + z1 * cp];
}
// Cube pose at t: spins ~1.25 turns in from a flat-ish angle, drops in, squashes on landing.
function cubePose(t) {
  const k = sp(t, T.cube, SOFT);
  const grow = sp(t, T.cube, POP);
  const yaw = ISO_YAW - (1 - k) * Math.PI * 2.5;
  const pitch = ISO_PITCH + (1 - k) * 0.55;
  const drop = (1 - sp(t, T.cube, { stiffness: 140, damping: 16 })) * -120;
  const land = M.wobble(t - (T.cube + 0.55), 2.6, 6);                 // squash-and-settle
  const sq = t > T.cube + 0.55 ? 0.07 * land : 0;
  const arrowHit = t > T.impact ? 0.03 * M.wobble(t - T.impact, 3, 7) : 0;
  return { yaw, pitch, scale: Math.max(0, grow), dy: drop, sx: 1 + sq + arrowHit, sy: 1 - sq - arrowHit };
}
const TOP_C = [0, -R / 2];

const TS = 130, TR = 30, TH = TS / 2;
const TILES = {
  code: { c: [-170, -200], col: C.code, conn: ['#1d93fc', '#8ad6ff'], tint: ['rgba(251,253,255,0.97)', 'rgba(212,231,255,0.93)'], attach: [0, TH], anchor: [-92, -54], spin: -0.5 },
  layers: { c: [170, -200], col: C.layers, conn: ['#fd9e50', '#ffd6ae'], tint: ['rgba(255,253,251,0.97)', 'rgba(255,221,194,0.93)'], attach: [0, TH], anchor: [92, -54], spin: 0.5 },
  pencil: { c: [-235, 35], col: C.pencil, conn: ['#f27cfb', '#ffc8ff'], tint: ['rgba(254,250,255,0.97)', 'rgba(246,212,248,0.93)'], attach: [TH, 0], anchor: [-96, 24], spin: -0.4 },
  chart: { c: [235, 35], col: C.chart, conn: ['#2aeeb5', '#b0ffe8'], tint: ['rgba(244,255,251,0.97)', 'rgba(204,248,229,0.93)'], attach: [-TH, 0], anchor: [96, 24], spin: 0.4 },
};
const TILE_KEYS = ['code', 'layers', 'pencil', 'chart'];
const TILE_SHAPE = rpoly([[TH, TH], [-TH, TH], [-TH, -TH], [TH, -TH]], TR, 10);   // tile-local
const SYM = {
  code: { w: 9, parts: [[[-17, -21], [-37, 0], [-17, 21]], [[-7, 25], [7, -25]], [[17, -21], [37, 0], [17, 21]]] },
  layers: { w: 7, fill: rpoly([[0, -31], [33, -15], [0, 1], [-33, -15]], 4, 4), parts: [[[-33, -2], [0, 14], [33, -2]], [[-33, 11], [0, 27], [33, 11]]] },
  pencil: { w: 4, rot: (3 * Math.PI) / 4, fill: rpoly([[-34, -11], [17, -11], [37, 0], [17, 11], [-34, 11]], 3, 4), parts: [[[17, -11], [17, 11]], [[-23, -11], [-23, 11]]], partCol: 'rgba(255,255,255,0.85)' },
  chart: { w: 14, parts: [[[-24, 26], [-24, 8]], [[0, 26], [0, -4]], [[24, 26], [24, -18]]] },
};
function tileState(k, t) {
  const i = TILE_KEYS.indexOf(k), t0 = T.tiles[i], Tl = TILES[k];
  const f = sp(t, t0, { stiffness: 170, damping: 14 });
  return {
    f, x: lerp(0, Tl.c[0], f), y: lerp(-10, Tl.c[1], f),
    s: lerp(0.25, 1, clamp(f * 1.3)) * clamp(f * 5), rot: (1 - f) * Tl.spin,
    icon: sp(t, t0 + T.icons, POP),
  };
}

const rh = (cy, a = 122, b = 70) => [[0, cy + b], [a, cy], [0, cy - b], [-a, cy]];
const RH1 = rpoly(rh(184), 6, 6), RH2 = rpoly(rh(214), 6, 6);
const ARROW = rpoly([[0, -40], [13, -40], [13, 146], [44, 146], [0, 196], [-44, 146], [-13, 146], [-13, -40]], 3, 4);

// ================================================================ cameras
const CARD = { w: 900, h: 800 };
function stage() {
  if (FORMAT.portrait) return { x: 90, y: 560, s: 1 };
  if (FORMAT.square) { const s = 1.08; return { x: (W - CARD.w * s) / 2, y: (H - CARD.h * s) / 2, s }; }
  const s = 1.26; return { x: (W - CARD.w * s) / 2, y: (H - CARD.h * s) / 2 + 8, s };
}
const LOCK = { x: 222, y: 392, s: 0.55 };
function cam(t) {
  const a = { x: 450, y: 395, s: lerp(1.12, 1.0, E.inOutSine(prog(t, 0.4, 2.6))) };
  const k = sp(t, T.lock, GLIDE);
  return { x: lerp(a.x, LOCK.x, k), y: lerp(a.y, LOCK.y, k), s: a.s * (LOCK.s / a.s) ** k };
}
const toCard = (c, [x, y]) => [c.x + x * c.s, c.y + y * c.s];

// ================================================================ background (same panel as the keyframes)
function scene() { return FORMAT.portrait ? { x: 90, y: 560, w: 900, h: 800 } : { x: 0, y: 0, w: W, h: H }; }
function blob(ctx, x, y, r, col) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function ribbons(ctx, r, t) {
  const X = (u) => r.x + u * r.w, Y = (v) => r.y + v * r.h, dr = noise1(t * 0.3, 4) * 0.012;
  const curves = [
    [[-0.05, 0.2 + dr], [0.12, 0.13], [0.24, 0.06], [0.32, -0.03], 0.85],
    [[-0.05, 0.26 + dr], [0.1, 0.2], [0.25, 0.11], [0.36, -0.03], 0.35],
    [[0.55, 1.03], [0.72, 0.92 - dr], [0.85, 0.82], [1.05, 0.77], 0.9],
    [[0.62, 1.04], [0.78, 0.95 - dr], [0.9, 0.86], [1.05, 0.83], 0.4],
  ];
  ctx.save(); ctx.lineCap = 'round';
  for (const [a, b, c, d, al] of curves) {
    const pts = [a, b, c, d].map(([u, v]) => [X(u), Y(v)]);
    ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]);
    ctx.strokeStyle = `rgba(255,255,255,${0.16 * al})`; ctx.lineWidth = 14; ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.75 * al})`; ctx.lineWidth = 2.2; ctx.stroke();
  }
  const g = ctx.createLinearGradient(X(0.7), Y(0.8), X(1), Y(1));
  g.addColorStop(0, 'rgba(255,214,180,0)'); g.addColorStop(1, 'rgba(255,205,165,0.5)');
  ctx.beginPath(); ctx.moveTo(X(0.55), Y(1.05)); ctx.bezierCurveTo(X(0.72), Y(0.92 - dr), X(0.85), Y(0.82), X(1.05), Y(0.77));
  ctx.lineTo(X(1.05), Y(1.05)); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
  ctx.restore();
}
function panel(ctx, r, t) {
  const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w * 0.85, r.y + r.h);
  g.addColorStop(0, '#94c7fb'); g.addColorStop(0.45, '#bccffb'); g.addColorStop(0.8, '#c4d6fc'); g.addColorStop(1, '#d6c3c6');
  ctx.fillStyle = g; ctx.fillRect(r.x, r.y, r.w, r.h);
  const m = Math.max(r.w, r.h), d = (k) => noise1(t * 0.3, k) * 0.03;
  blob(ctx, r.x + r.w * (0.0 + d(1)), r.y + r.h * (0.5 + d(2)), m * 0.42, 'rgba(118,148,232,0.55)');
  blob(ctx, r.x + r.w * (0.05 + d(3)), r.y + r.h * (0.02 + d(4)), m * 0.4, 'rgba(140,200,252,0.7)');
  blob(ctx, r.x + r.w * (1.0 + d(5)), r.y + r.h * (1.0 + d(6)), m * 0.42, 'rgba(222,196,198,0.85)');
  blob(ctx, r.x + r.w * (0.97 + d(7)), r.y + r.h * (0.8 + d(8)), m * 0.24, 'rgba(255,214,186,0.2)');
  blob(ctx, r.x + r.w * (0.25 + d(9)), r.y + r.h * (0.95 + d(10)), m * 0.35, 'rgba(196,216,253,0.6)');
  const lift = E.inOutSine(prog(t, T.lock, T.lock + 2.5));
  if (lift > 0) blob(ctx, r.x + r.w * 0.5, r.y + r.h * 0.5, m * 0.5, `rgba(236,243,255,${0.6 * lift})`);
  ribbons(ctx, r, t);
}
function background(ctx, t) {
  const r = scene();
  if (!FORMAT.portrait) { panel(ctx, r, t); return; }
  const g = ctx.createLinearGradient(0, 0, W * 0.55, H);
  g.addColorStop(0, '#a4d0fc'); g.addColorStop(0.4, '#b6ccfa'); g.addColorStop(0.75, '#c2d4fc'); g.addColorStop(1, '#cfc4d0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const m = Math.max(W, H), d = (k) => noise1(t * 0.3, k) * 0.03;
  blob(ctx, W * (0.1 + d(1)), H * (0.12 + d(2)), m * 0.42, 'rgba(150,206,253,0.75)');
  blob(ctx, W * (0.0 + d(3)), H * (0.5 + d(4)), m * 0.3, 'rgba(122,150,230,0.6)');
  blob(ctx, W * (0.95 + d(5)), H * (0.12 + d(6)), m * 0.35, 'rgba(202,214,252,0.7)');
  blob(ctx, W * (1.0 + d(7)), H * (0.97 + d(8)), m * 0.32, 'rgba(214,190,196,0.9)');
  blob(ctx, W * (0.95 + d(9)), H * (0.82 + d(10)), m * 0.2, 'rgba(253,216,192,0.5)');
  blob(ctx, W * (0.2 + d(11)), H * (0.92 + d(12)), m * 0.32, 'rgba(196,216,253,0.7)');
  ctx.save();
  ctx.shadowColor = 'rgba(60,90,180,0.2)'; ctx.shadowBlur = 44; ctx.shadowOffsetY = 16;
  M.rrect(ctx, r.x, r.y, r.w, r.h, 28); ctx.fillStyle = '#b9cdfb'; ctx.fill();
  ctx.restore();
  ctx.save(); M.rrect(ctx, r.x, r.y, r.w, r.h, 28); ctx.clip(); panel(ctx, r, t); ctx.restore();
  M.rrect(ctx, r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5, 28);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
}

// ================================================================ drawing the mark
let CS = 1;                         // mark -> screen scale this frame
const lw = (w) => w / Math.sqrt(CS);
const GLOW = {}, GLOW_SZ = 300;
let GRAIN = null, G = null;
const SHINE = (t) => E.inOutSine(prog(t, T.shine, T.shine + 0.9));   // 0..1 sweep across the lockup

function sideColour(k) {          // k: 0 = left-facing (deep), 1 = right-facing (light)
  const a = [58, 118, 252], b = [150, 196, 254];
  return a.map((v, i) => Math.round(lerp(v, b[i], clamp(k))));
}
function drawCube(ctx, t) {
  const P = cubePose(t);
  if (P.scale <= 0.001) return;
  ctx.save();
  ctx.translate(0, P.dy + R * (1 - P.sy));               // squash pivots on the bottom vertex
  ctx.scale(P.scale * P.sx, P.scale * P.sy);
  const pv = CV.map((v) => rot(v, P.yaw, P.pitch));
  // glass bloom behind
  glow(ctx, 0, 10, 210, '#96c3ff', 0.55 * clamp(P.scale));
  const faces = CF.map((f) => {
    const n = rot(f.n, P.yaw, P.pitch), pts = f.v.map((i) => [pv[i][0], pv[i][1]]);
    const cx = pts.reduce((s, p) => s + p[0], 0) / 4, cy = pts.reduce((s, p) => s + p[1], 0) / 4;
    return { n, pts, cx, cy, top: f.n[1] === 1 };
  });
  const back = faces.filter((f) => f.n[2] <= 0), front = faces.filter((f) => f.n[2] > 0);
  // back faces: seen through the glass
  for (const f of back) {
    poly(ctx, f.pts); ctx.fillStyle = 'rgba(90,140,252,0.18)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = lw(1.6); ctx.lineJoin = 'round'; ctx.stroke();
  }
  for (const f of front) {
    ctx.save(); poly(ctx, f.pts); ctx.clip();
    const facing = -f.n[1];                                    // screen-up component: lids read light
    let base;
    if (f.top || facing < -0.5) base = [214, 232, 254];
    else base = sideColour(0.5 + f.cx / (A * 1.25));
    const lightK = 0.55 + 0.45 * f.n[2];
    const [r, g, b] = base.map((v) => Math.round(lerp(255, v, 0.35 + 0.65 * lightK)));
    ctx.fillStyle = `rgba(${r},${g},${b},0.9)`; ctx.fillRect(-200, -200, 400, 400);
    // depth core: deep blue towards the cube's heart
    const core = ctx.createRadialGradient(f.cx * 0.4, f.cy * 0.4 + 20, 0, 0, 20, 120);
    core.addColorStop(0, f.top ? 'rgba(255,255,255,0.25)' : 'rgba(30,100,252,0.35)'); core.addColorStop(1, 'rgba(30,100,252,0)');
    ctx.fillStyle = core; ctx.fillRect(-200, -200, 400, 400);
    // glass sheen from the face's upper edge
    const ys = f.pts.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const sh = ctx.createLinearGradient(0, y0, 0, y1);
    sh.addColorStop(0, 'rgba(255,255,255,0.4)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = sh; ctx.fillRect(-200, -200, 400, 400);
    // moving specular band: travels with the spin, then the end shine
    const spin = (P.yaw * 60) % 400, sx = -200 + ((spin + 400) % 400) + lerp(-300, 300, SHINE(t));
    ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createLinearGradient(sx - 60, -120, sx + 60, 120);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.18)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg; ctx.fillRect(-200, -200, 400, 400);
    ctx.globalCompositeOperation = 'source-over';
    poly(ctx, f.pts); ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = lw(14); ctx.stroke();
    ctx.restore();
  }
  for (const f of front) {
    poly(ctx, f.pts); ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = lw(8); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = lw(2.4); ctx.stroke();
  }
  // sparkle pops on the lid once the cube has settled
  const s = sp(t, T.star, POP);
  if (s > 0) {
    const lid = faces.find((f) => f.top);
    ctx.save(); ctx.translate(lid.cx, lid.cy); ctx.rotate((1 - s) * -1.6); ctx.scale(s, s);
    glow(ctx, 0, 0, 40, '#ffffff', 0.25);
    poly(ctx, starPts(0, 0, 33, 27)); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
function drawShadow(ctx, t) {
  const P = cubePose(t), pl = sp(t, T.rh2, POP);
  const a = clamp(P.scale) * (1 - clamp(-P.dy / 200));
  if (a <= 0) return;
  ctx.save(); ctx.translate(0, lerp(150, 268, clamp(pl))); ctx.scale(1, 0.32);
  glow(ctx, 0, 0, 170, '#466ee6', 0.32 * a);
  ctx.restore();
}
function connPath(k, ts) {
  const Tl = TILES[k], end = [ts.x + Tl.attach[0] * ts.s, ts.y + Tl.attach[1] * ts.s], a = Tl.anchor;
  const vert = Tl.attach[1] !== 0;
  const c1 = vert ? [end[0], lerp(end[1], a[1], 0.5)] : [lerp(end[0], a[0], 0.4), end[1]];
  const c2 = vert ? [lerp(end[0], a[0], 0.5), a[1] - 10] : [lerp(end[0], a[0], 0.7), a[1]];
  return bez(end, c1, c2, a, 30);
}
function drawConn(ctx, k, t) {
  const ts = tileState(k, t);
  if (ts.f <= 0.02) return;
  const Tl = TILES[k], pts = connPath(k, ts);
  ctx.lineCap = 'round'; strokeLine(ctx, pts);
  ctx.strokeStyle = Tl.conn[0] + '45'; ctx.lineWidth = 24; ctx.stroke();
  const g = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[30][0], pts[30][1]);
  g.addColorStop(0, Tl.conn[0]); g.addColorStop(1, Tl.conn[1]);
  ctx.strokeStyle = g; ctx.lineWidth = 11; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3; ctx.stroke();
  // energy pulse runs down the tether once, as the tile locks in
  const pu = prog(t, T.tiles[TILE_KEYS.indexOf(k)] + 0.25, T.tiles[TILE_KEYS.indexOf(k)] + 0.75);
  if (pu > 0 && pu < 1) {
    const q = pts[Math.round(pu * 30)];
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, q[0], q[1], 18, '#ffffff', 0.8 * Math.sin(Math.PI * pu)); ctx.restore();
  }
}
function drawTile(ctx, k, t) {
  const ts = tileState(k, t), Tl = TILES[k], Y = SYM[k];
  if (ts.s <= 0.01) return;
  ctx.save();
  ctx.translate(ts.x, ts.y); ctx.rotate(ts.rot); ctx.scale(ts.s, ts.s);
  if (GLOW[k]) { ctx.globalAlpha = 0.75; ctx.drawImage(GLOW[k], -GLOW_SZ / 2, -GLOW_SZ / 2 + 6); ctx.globalAlpha = 1; }
  poly(ctx, TILE_SHAPE);
  const g = ctx.createLinearGradient(0, -TH, 0, TH);
  g.addColorStop(0, Tl.tint[0]); g.addColorStop(1, Tl.tint[1]);
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  const h = ctx.createLinearGradient(0, -TH, 0, 0);
  h.addColorStop(0, 'rgba(255,255,255,0.55)'); h.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = h; ctx.fillRect(-TH, -TH, TS, TH);
  const sx = lerp(-260, 260, SHINE(t));
  if (SHINE(t) > 0 && SHINE(t) < 1) {
    ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createLinearGradient(sx - 50, -80, sx + 50, 80);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.35)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg; ctx.fillRect(-TH, -TH, TS, TS);
  }
  ctx.restore();
  poly(ctx, TILE_SHAPE); ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba(Tl.col, 0.45); ctx.lineWidth = 5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.4; ctx.stroke();
  // icon pops in with its own spring
  if (ts.icon > 0) {
    ctx.save(); ctx.scale(ts.icon, ts.icon);
    if (Y.rot) ctx.rotate(Y.rot);
    if (Y.fill) { poly(ctx, Y.fill); ctx.fillStyle = Tl.col; ctx.fill(); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    Y.parts.forEach((p) => { strokeLine(ctx, p); ctx.strokeStyle = Y.partCol || Tl.col; ctx.lineWidth = Y.w; ctx.stroke(); });
    ctx.restore();
  }
  ctx.restore();
}
function drawArrow(ctx, t) {
  const k = sp(t, T.arrow, SNAP);
  if (k <= 0) return;
  // shoots down from inside the lid, stretched while fast
  const v = Math.max(0, 1 - k);
  ctx.save();
  ctx.translate(0, lerp(-170, 0, k));
  ctx.scale(1 - 0.15 * v, 1 + 0.5 * v);
  ctx.globalAlpha = clamp(k * 4);
  poly(ctx, ARROW);
  const g = ctx.createLinearGradient(0, -40, 0, 196);
  g.addColorStop(0, 'rgba(228,244,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0.98)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = lw(8); ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = lw(2.4); ctx.stroke();
  ctx.restore();
}
function drawPlatform(ctx, pts, t, t0) {
  const k = sp(t, t0, POP);
  if (k <= 0) return;
  ctx.save();
  ctx.translate(0, (1 - k) * 90); ctx.scale(lerp(0.5, 1, k), lerp(0.5, 1, k));
  ctx.globalAlpha = clamp(k * 3);
  poly(ctx, pts);
  const ys = pts.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), cy = (y0 + y1) / 2;
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, 'rgba(242,247,255,0.78)'); g.addColorStop(1, 'rgba(204,224,255,0.62)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = lw(8); ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = lw(2.4); ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath(); ctx.moveTo(-122, cy); ctx.lineTo(0, cy + 70); ctx.lineTo(122, cy);
  const e = ctx.createLinearGradient(-122, 0, 122, 0);
  e.addColorStop(0, 'rgba(236,130,255,0.35)'); e.addColorStop(0.5, 'rgba(255,255,255,0.3)'); e.addColorStop(1, 'rgba(150,200,255,0.3)');
  ctx.strokeStyle = e; ctx.lineWidth = 10; ctx.stroke();
  ctx.restore();
}
function drawImpact(ctx, t) {
  const p = prog(t, T.impact, T.impact + 0.6);
  if (p <= 0 || p >= 1) return;
  const e = E.outCubic(p);
  ctx.save(); ctx.translate(0, 184); ctx.scale(1, 0.58);
  ctx.beginPath(); ctx.arc(0, 0, lerp(30, 230, e), 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - p)})`; ctx.lineWidth = lerp(8, 1, e); ctx.stroke();
  ctx.restore();
}
function drawMark(ctx, t) {
  drawShadow(ctx, t);
  drawPlatform(ctx, RH2, t, T.rh2);
  drawPlatform(ctx, RH1, t, T.rh1);
  drawImpact(ctx, t);
  for (const k of TILE_KEYS) drawConn(ctx, k, t);
  drawCube(ctx, t);
  drawArrow(ctx, t);
  for (const k of TILE_KEYS) drawTile(ctx, k, t);
}

// ================================================================ lockup (card space)
const DIV = { x: 412, y0: 296, y1: 492 };
const WORD = { x: 448, base: 366, size: 70 };
const PILL = { x: 448, y: 404, w: 374, h: 72 };
const SIG = { x: 514, base: 450, size: 31 };
const PSTAR = [482, 440];
let SWOOSH = null;
function glyphs(line, X, base, size) {
  const k = size / 100;
  return line.glyphs.map((g) => {
    const xs = g.contours.flat().map((p) => X + p[0] * k);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), cx = (x0 + x1) / 2;
    const path = new Path2D();
    for (const c of g.contours) c.forEach(([x, y], i) => (i ? path.lineTo(X + x * k - cx, y * k) : path.moveTo(X + x * k - cx, y * k)));
    return { ch: g.ch, color: g.color, path, cx, x0, x1 };
  });
}
function drawWord(ctx, t) {
  ctx.save();
  ctx.beginPath(); ctx.rect(WORD.x - 40, WORD.base - 90, 520, 90 + 22); ctx.clip();   // letters rise out of the baseline
  G.wg.forEach((q, i) => {
    const k = sp(t, T.word + i * T.wordStagger, { stiffness: 230, damping: 17 });
    if (k <= 0) return;
    ctx.save();
    ctx.translate(q.cx, WORD.base + (1 - k) * 95);
    ctx.rotate((1 - k) * 0.25);
    if (q.color === 'accent') { const pop = 1 + 0.12 * M.ring(t - (T.word + i * T.wordStagger + 0.25), 2.2, 5); ctx.scale(pop, pop); }
    ctx.fillStyle = q.color === 'accent' ? C.accent : C.ink;
    ctx.fill(G.wg[i].path);
    ctx.restore();
  });
  ctx.restore();
  // shine across the letters
  const s = SHINE(t);
  if (s > 0 && s < 1) {
    ctx.save();
    const clip = new Path2D();
    G.wg.forEach((q) => clip.addPath(q.path, new DOMMatrix().translate(q.cx, WORD.base)));
    ctx.clip(clip);
    const sx = lerp(WORD.x - 120, WORD.x + 540, s);
    const g = ctx.createLinearGradient(sx - 50, 0, sx + 50, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(WORD.x - 40, WORD.base - 90, 520, 100);
    ctx.restore();
  }
  const u = E.outCubic(prog(t, T.swoosh, T.swoosh + 0.4));
  if (u > 0) { taper(ctx, SWOOSH, u, 5.2); ctx.fillStyle = C.accent; ctx.fill(); }
}
function drawPill(ctx, t) {
  const k = sp(t, T.pill, { stiffness: 200, damping: 18 });
  if (k <= 0) return;
  const w = lerp(PILL.h, PILL.w, k), sc = lerp(0.6, 1, clamp(k * 2));
  ctx.save();
  ctx.translate(PILL.x, PILL.y + PILL.h / 2); ctx.scale(sc, sc); ctx.translate(-PILL.x, -(PILL.y + PILL.h / 2));
  ctx.globalAlpha = clamp(k * 4);
  ctx.save();
  ctx.shadowColor = 'rgba(40,80,200,0.26)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
  M.rrect(ctx, PILL.x, PILL.y, w, PILL.h, PILL.h / 2);
  const g = ctx.createLinearGradient(0, PILL.y, 0, PILL.y + PILL.h);
  g.addColorStop(0, 'rgba(255,255,255,0.98)'); g.addColorStop(1, 'rgba(232,240,254,0.96)');
  ctx.fillStyle = g; ctx.fill();
  ctx.restore();
  M.rrect(ctx, PILL.x, PILL.y, w, PILL.h, PILL.h / 2); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save(); M.rrect(ctx, PILL.x, PILL.y, w, PILL.h, PILL.h / 2); ctx.clip();
  // star spins in
  const s = sp(t, T.pstar, POP);
  if (s > 0) {
    ctx.save(); ctx.translate(PSTAR[0], PSTAR[1]); ctx.rotate((1 - s) * -3.14); ctx.scale(s, s);
    const sg = ctx.createLinearGradient(-13, -17, 13, 17); sg.addColorStop(0, '#2a90ff'); sg.addColorStop(1, '#0a4cf7');
    poly(ctx, starPts(0, 0, 17, 13)); ctx.fillStyle = sg; ctx.fill();
    ctx.restore();
  }
  // signature slides in letter by letter
  G.sg.forEach((q, i) => {
    const kk = sp(t, T.sig + i * T.sigStagger, SNAP);
    if (kk <= 0) return;
    ctx.save(); ctx.globalAlpha = clamp(kk * 1.5);
    ctx.translate(q.cx - (1 - kk) * 26, SIG.base);
    ctx.fillStyle = q.color === 'accent' ? C.sig : C.sigInk; ctx.fill(q.path);
    ctx.restore();
  });
  const sh = SHINE(t - 0.25);
  if (sh > 0 && sh < 1) {
    const sx = lerp(PILL.x - 120, PILL.x + PILL.w + 120, sh);
    const lg = ctx.createLinearGradient(sx - 60, 0, sx + 60, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.5)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lg; ctx.fillRect(PILL.x, PILL.y, PILL.w, PILL.h);
  }
  ctx.restore();
  ctx.restore();
}
function drawLockup(ctx, t) {
  const d = sp(t, T.divider, SNAP);
  if (d > 0) {
    const mid = (DIV.y0 + DIV.y1) / 2, h = ((DIV.y1 - DIV.y0) / 2) * d;
    const g = ctx.createLinearGradient(0, mid - h, 0, mid + h);
    g.addColorStop(0, 'rgba(1,30,120,0)'); g.addColorStop(0.5, 'rgba(1,30,120,0.8)'); g.addColorStop(1, 'rgba(1,30,120,0)');
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(DIV.x - 3, mid - h, 6, 2 * h);
    ctx.fillStyle = g; ctx.fillRect(DIV.x - 1.2, mid - h, 2.4, 2 * h);
  }
  drawWord(ctx, t);
  drawPill(ctx, t);
}

// ================================================================ lights
function drawLights(ctx, t, c) {
  // opening streak: flies in from the left and bursts where the cube is born
  const p = prog(t, T.streak[0], T.streak[1]);
  if (t < T.streak[1] + 0.35) {
    const e = E.inOutCubic(p), from = [-160, 250], to = toCard(c, [0, 0]);
    const x = lerp(from[0], to[0], e), y = lerp(from[1], to[1], e) - Math.sin(Math.PI * e) * 70;
    const burst = prog(t, T.streak[1] - 0.05, T.streak[1] + 0.35);
    flare(ctx, x, y, 1 + 1.6 * Math.sin(Math.PI * burst), 1 - burst * burst);
    if (burst > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath(); ctx.arc(to[0], to[1], lerp(20, 260, E.outCubic(burst)), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - burst)})`; ctx.lineWidth = lerp(6, 1, burst); ctx.stroke();
      ctx.restore();
    }
  }
  // star twinkles: cube lid star and pill star
  const tw = prog(t, T.twinkle, T.twinkle + 0.7);
  if (tw > 0 && tw < 1) {
    const a = Math.sin(Math.PI * tw);
    const lid = toCard(c, [0, -R / 2]);
    flare(ctx, lid[0], lid[1], 0.55, a);
    const pw = prog(t, T.twinkle + 0.25, T.twinkle + 0.95);
    if (pw > 0 && pw < 1) flare(ctx, PSTAR[0], PSTAR[1], 0.4, Math.sin(Math.PI * pw));
  }
  // arrow impact flash
  const im = prog(t, T.impact - 0.02, T.impact + 0.3);
  if (im > 0 && im < 1) { const q = toCard(c, [0, 196]); flare(ctx, q[0], q[1], 0.8, Math.sin(Math.PI * im)); }
}

// ================================================================ sound
const HITS = [
  [B(0.05), 'streak in', 'whoosh', { len: 0.5, from: 500, to: 2600, gain: 0.18 }],
  [B(T.streak[1]), 'burst', 'swell', { len: 0.4, gain: 0.12 }],
  [B(T.cube + 0.35), 'cube spins', 'whoosh', { len: 0.7, from: 2400, to: 500, gain: 0.16 }],
  [B(T.cube + 0.55), 'cube lands', 'thud', { gain: 0.35 }],
  [B(T.star + 0.08), 'star pops', 'bell', { pitch: 'A6', gain: 0.2 }],
  ...T.tiles.map((t0, i) => [B(t0 + 0.12), `tile ${TILE_KEYS[i]}`, 'pop', { pitch: ['D6', 'F#6', 'A5', 'B5'][i], gain: 0.16, pan: [-0.4, 0.4, -0.6, 0.6][i] }]),
  ...T.tiles.map((t0, i) => [B(t0 + T.icons + 0.05), `icon ${TILE_KEYS[i]}`, 'blip', { pitch: ['A6', 'D7', 'E6', 'F#6'][i], gain: 0.08, pan: [-0.4, 0.4, -0.6, 0.6][i] }]),
  [B(T.arrow), 'arrow shoots', 'whoosh', { len: 0.3, from: 3000, to: 600, gain: 0.16 }],
  [B(T.impact), 'arrow lands', 'impact', { gain: 0.35 }],
  [B(T.lock + 0.35), 'slide to lockup', 'whoosh', { len: 0.7, from: 1600, to: 500, gain: 0.14 }],
  [B(T.divider), 'divider', 'click', { gain: 0.12 }],
  [B(T.word + 0.05), 'letters rise', 'type', { n: 11, len: 0.5, gain: 0.08 }],
  [B(T.swoosh + 0.2), 'underline', 'whoosh', { len: 0.35, from: 900, to: 3000, gain: 0.12 }],
  [B(T.pill + 0.05), 'pill', 'pop', { pitch: 'D6', gain: 0.14 }],
  [B(T.pstar + 0.1), 'pill star', 'bell', { pitch: 'D7', gain: 0.14 }],
  [B(T.shine), 'shine', 'swell', { len: 0.6, gain: 0.12 }],
  [B(T.twinkle), 'final', 'bell', { pitch: 'D6', gain: 0.22 }],
  [B(T.twinkle), 'final weight', 'sub', { len: 0.8, gain: 0.25 }],
].sort((a, b) => a[0] - b[0]);

M.film({
  fonts: [M.font(100, 700, 'Display')],
  hits: HITS,
  samples: 8,
  post(ctx, u, t) {
    if (!GRAIN) return;
    const f = Math.round(t * 60);
    ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.07;
    ctx.translate(-M.hash01(f, 3) * 256, -M.hash01(f, 5) * 256);
    ctx.fillStyle = ctx.createPattern(GRAIN, 'repeat'); ctx.fillRect(0, 0, W + 256, H + 256);
  },
  async init() {
    const raw = await fetch('assets/glyphs.json').then((r) => r.json());
    G = { wg: glyphs(raw.word, WORD.x, WORD.base, WORD.size), sg: glyphs(raw.sig, SIG.x, SIG.base, SIG.size) };
    const ax0 = G.wg[8].x0, ax1 = G.wg[10].x1;
    SWOOSH = mk(bez([ax0 - 6, WORD.base + 22], [ax0 + 30, WORD.base + 15], [ax1 - 25, WORD.base + 9], [ax1 + 16, WORD.base - 1], 30));
    for (const k of TILE_KEYS) {
      const cv = document.createElement('canvas'); cv.width = cv.height = GLOW_SZ;
      const c = cv.getContext('2d'); c.filter = 'blur(20px)';
      M.rrect(c, (GLOW_SZ - TS - 16) / 2, (GLOW_SZ - TS - 16) / 2, TS + 16, TS + 16, TR + 8); c.fillStyle = TILES[k].col; c.fill();
      GLOW[k] = cv;
    }
    GRAIN = document.createElement('canvas'); GRAIN.width = GRAIN.height = 256;
    const gc = GRAIN.getContext('2d'), im = gc.createImageData(256, 256), r = M.mulberry32(7);
    for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (r() - 0.5) * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    gc.putImageData(im, 0, 0);
    // self-check: the settled cube is exactly the keyframes' iso hexagon
    const top = rot([HALF, HALF, -HALF], ISO_YAW, ISO_PITCH);
    if (Math.abs(top[0]) > 0.01 || Math.abs(top[1] + R) > 0.2) console.error('iso cube mismatch', top);
  },
  draw(ctx, u, t) {
    background(ctx, t);
    const s = stage(), c = cam(t);
    CS = c.s * s.s;
    ctx.save();
    ctx.translate(s.x, s.y); ctx.scale(s.s, s.s);
    const z = 1 + 0.03 * E.inOutSine(prog(t, T.lock + 0.5, 8));     // slow push through the hold
    ctx.translate(450, 395); ctx.scale(z, z); ctx.translate(-450, -395);
    ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.s, c.s);
    drawMark(ctx, t);
    ctx.restore();
    drawLockup(ctx, t);
    drawLights(ctx, t, c);
    ctx.restore();
  },
});
