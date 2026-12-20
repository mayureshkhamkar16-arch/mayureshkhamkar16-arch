// one-for-all logo build: pure function of time. window.seek(t) paints frame t (see lib/motion.js).
// One continuous take: luminous pens trace every part of the mark, glass fills the traced shapes,
// the mark slides into the lockup and the wordmark and signature are traced letter by letter.
// Nothing ever appears by cut, fade or swap: every shape is a stroke drawn from its start, and
// every fill is a wipe that grows out of a traced outline. Timing is in seconds (t); HITS in beats.
import * as M from './lib/motion.js';

const { W, H, FORMAT, E, prog, lerp, clamp, kf, noise1 } = M;

const PERIOD = 0.66678;                       // beats.json period (90 bpm)
const B = (s) => +(s / PERIOD).toFixed(3);    // seconds -> beats, for HITS

// Brand tokens, sampled from the supplied keyframes. Accent = the wordmark blue.
const C = {
  ink: '#011353', sigInk: '#0d216d', accent: '#0057fd', accent2: '#1f74ff', sig: '#0a3ff5',
  code: '#048cfb', layers: '#fe9330', pencil: '#eb52db', chart: '#0fd087',
};

// ================================================================ stroke primitives
// A stroke is a dense polyline with cumulative lengths. `ink` (optional, per segment) marks pen-up
// hops inside one stroke (between the contours of a letter).
const hyp = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function mk(pts, ink = null) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hyp(pts[i - 1], pts[i]));
  return { pts, ink, cum, L: cum[cum.length - 1] };
}
function at(S, d) {
  d = clamp(d, 0, S.L);
  let lo = 0, hi = S.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S.cum[m] <= d) lo = m; else hi = m; }
  const seg = S.cum[hi] - S.cum[lo] || 1, f = (d - S.cum[lo]) / seg;
  const a = S.pts[lo], b = S.pts[hi];
  return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), i: lo };
}
// Path of the portion [d0, d1] of S (pen-up segments skipped).
function sub(ctx, S, d0, d1) {
  ctx.beginPath();
  if (d1 <= d0) return;
  const a = at(S, d0), b = at(S, d1);
  let down = false;
  for (let i = a.i; i <= b.i; i++) {
    if (S.ink && !S.ink[i]) { down = false; continue; }
    const s = i === a.i ? [a.x, a.y] : S.pts[i];
    const e = i === b.i ? [b.x, b.y] : S.pts[i + 1];
    if (!down) ctx.moveTo(s[0], s[1]);
    ctx.lineTo(e[0], e[1]);
    down = true;
  }
}
const closedPath = (ctx, S) => { ctx.beginPath(); S.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };

// Rounded polygon: corners replaced by quadratic arcs. Closed: starts on edge V[N-1]..V[0], near V[0].
function rpoly(V, r, closed = true, n = 8) {
  const out = [], N = V.length;
  for (let i = 0; i < N; i++) {
    if (!closed && (i === 0 || i === N - 1)) { out.push(V[i]); continue; }
    const p = V[i], a = V[(i - 1 + N) % N], b = V[(i + 1) % N];
    const da = hyp(p, a), db = hyp(p, b), rr = Math.min(r, da / 2, db / 2);
    const p1 = [p[0] + ((a[0] - p[0]) / da) * rr, p[1] + ((a[1] - p[1]) / da) * rr];
    const p2 = [p[0] + ((b[0] - p[0]) / db) * rr, p[1] + ((b[1] - p[1]) / db) * rr];
    for (let k = 0; k <= n; k++) {
      const t = k / n, m = 1 - t;
      out.push([m * m * p1[0] + 2 * m * t * p[0] + t * t * p2[0], m * m * p1[1] + 2 * m * t * p[1] + t * t * p2[1]]);
    }
  }
  if (closed) out.push(out[0].slice());
  return out;
}
const line = (...V) => V.map((p) => p.slice());
function bez(p0, p1, p2, p3, n = 40) {
  const out = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, m = 1 - t;
    out.push([0, 1].map((j) => m ** 3 * p0[j] + 3 * m * m * t * p1[j] + 3 * m * t * t * p2[j] + t ** 3 * p3[j]));
  }
  return out;
}
// Dense resample of a polyline so partial draws and tails stay smooth on long straight edges.
function dense(pts, step = 4) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const n = Math.max(1, Math.ceil(hyp(pts[i - 1], pts[i]) / step));
    for (let k = 1; k <= n; k++) out.push([lerp(pts[i - 1][0], pts[i][0], k / n), lerp(pts[i - 1][1], pts[i][1], k / n)]);
  }
  return out;
}
const st = (pts, ink) => mk(dense(pts), ink);

// ================================================================ timeline segments + pens
// seg = one stroke drawn (or travelled) over [t0, t1]. Components draw their segs; pens ride them.
const SEGS = [];
function seg(S, t0, t1, { ease = E.inOutSine, space = 'mark', move = false } = {}) {
  const g = { S, t0, t1, ease, space, move, p: (t) => ease(prog(t, t0, t1)) };
  SEGS.push(g);
  return g;
}
const PENS = [];
const pen = (size, ...segs) => { const p = { size, segs: segs.flat() }; PENS.push(p); return p; };

// ================================================================ mark geometry (mark space, cube centre = 0,0)
const A = 100, R = 115.5;
const V = { T: [0, -R], UL: [-A, -R / 2], UR: [A, -R / 2], C0: [0, 0], LL: [-A, R / 2], LR: [A, R / 2], BO: [0, R] };
const FACE = {
  top: [V.T, V.UR, V.C0, V.UL],
  left: [V.UL, V.C0, V.BO, V.LL],
  right: [V.C0, V.UR, V.LR, V.BO],
};
const TOPC = [0, -R / 2];

// --- P0 enters from off-frame and traces the cube corner by corner (Euler path, one retrace)
const enter = seg(st(bez([-470, 300], [-360, 190], [-230, 20], V.UL, 60)), 0, 0.6, { ease: E.outCubic, move: true });
const cubeOrder = ['UL', 'T', 'UR', 'C0', 'UL', 'LL', 'BO', 'C0', 'UR', 'LR', 'BO'];
const cubeEdges = [];
{
  let t = 0.6;
  for (let i = 1; i < cubeOrder.length; i++) {
    const retrace = cubeOrder[i - 1] === 'C0' && cubeOrder[i] === 'UR' && i > 3;
    const d = retrace ? 0.16 : 0.235;
    cubeEdges.push(seg(st(line(V[cubeOrder[i - 1]], V[cubeOrder[i]])), t, t + d, { ease: E.inOutCubic, move: retrace }));
    t += d;
  }
}
const CUBE_DONE = cubeEdges[cubeEdges.length - 1].t1;            // ~2.95

// glass rises inside the cube: sides first, then the lid
const FILL = { left: [3.0, 3.85], right: [3.2, 4.05], top: [3.6, 4.35] };
// P0 rides the rising glass up to the lid, then traces the sparkle
const rise = seg(st(line(V.BO, V.C0, TOPC)), CUBE_DONE, 3.95, { ease: E.inOutSine, move: true });
function starPts(cx, cy, ry, rx, n = 14) {
  const tips = [[0, -ry], [rx, 0], [0, ry], [-rx, 0]], out = [];
  for (let i = 0; i < 4; i++) {
    const a = tips[i], b = tips[(i + 1) % 4], c = [(a[0] + b[0]) * 0.12, (a[1] + b[1]) * 0.12];
    for (let k = 0; k < n; k++) { const t = k / n, m = 1 - t; out.push([cx + m * m * a[0] + 2 * m * t * c[0] + t * t * b[0], cy + m * m * a[1] + 2 * m * t * c[1] + t * t * b[1]]); }
  }
  out.push(out[0].slice());
  return out;
}
const STAR = mk(starPts(TOPC[0], TOPC[1], 33, 27));
const toStar = seg(st(line(TOPC, [0, TOPC[1] - 33])), 3.95, 4.05, { move: true });
const star = seg(STAR, 4.05, 4.6);
const STAR_FILL = [4.45, 4.75];

// --- tiles: rounded glass squares, outline -> fill -> symbol -> connector into the cube
const TS = 130, TR = 30, TH = TS / 2;
function tileOutline([x, y], mirror) {
  const v = mirror
    ? [[x - TH, y + TH], [x + TH, y + TH], [x + TH, y - TH], [x - TH, y - TH]]
    : [[x + TH, y + TH], [x - TH, y + TH], [x - TH, y - TH], [x + TH, y - TH]];
  return mk(rpoly(v, TR, true, 10).flatMap((p, i, a) => (i ? dense([a[i - 1], p], 4).slice(1) : [p])));
}
const tr = (c, pts, rot = 0) => pts.map(([x, y]) => [c[0] + x * Math.cos(rot) - y * Math.sin(rot), c[1] + x * Math.sin(rot) + y * Math.cos(rot)]);

const TILES = {
  code: { c: [-170, -200], col: C.code, conn: ['#1d93fc', '#8ad6ff'], mirror: false, tint: ['rgba(251,253,255,0.97)', 'rgba(212,231,255,0.93)'] },
  layers: { c: [170, -200], col: C.layers, conn: ['#fd9e50', '#ffd6ae'], mirror: true, tint: ['rgba(255,253,251,0.97)', 'rgba(255,221,194,0.93)'] },
  pencil: { c: [-235, 35], col: C.pencil, conn: ['#f27cfb', '#ffc8ff'], mirror: false, tint: ['rgba(254,250,255,0.97)', 'rgba(246,212,248,0.93)'] },
  chart: { c: [235, 35], col: C.chart, conn: ['#2aeeb5', '#b0ffe8'], mirror: true, tint: ['rgba(244,255,251,0.97)', 'rgba(204,248,229,0.93)'] },
};
for (const k in TILES) TILES[k].S = tileOutline(TILES[k].c, TILES[k].mirror);

// symbol strokes (tile-local, centre 0,0), drawn in order with short pen-up hops between
const SYM = {
  code: { w: 9, parts: [line([-17, -21], [-37, 0], [-17, 21]), line([-7, 25], [7, -25]), line([17, -21], [37, 0], [17, 21])] },
  layers: { w: 7, fillFirst: true, parts: [rpoly([[0, -31], [33, -15], [0, 1], [-33, -15]], 4, true, 4), line([-33, -2], [0, 14], [33, -2]), line([-33, 11], [0, 27], [33, 11])] },
  pencil: { w: 5, rot: (3 * Math.PI) / 4, fillFirst: true, parts: [rpoly([[-34, -11], [17, -11], [37, 0], [17, 11], [-34, 11]], 3, true, 4), line([17, -11], [17, 11]), line([-23, -11], [-23, 11])] },
  chart: { w: 14, parts: [line([-24, 26], [-24, 8]), line([0, 26], [0, -4]), line([24, 26], [24, -18])] },
};

// connectors: tile -> cube (the last point tucks just inside the cube edge)
const CONN = {
  code: bez([-170, -135], [-170, -95], [-132, -66], [-92, -54], 40),
  layers: bez([170, -135], [170, -95], [132, -66], [92, -54], 40),
  pencil: bez([-170, 35], [-142, 35], [-128, 24], [-96, 24], 40),
  chart: bez([170, 35], [142, 35], [128, 24], [96, 24], 40),
};

// Build one tile's full sequence for a pen arriving at its outline start at time t.
// Returns { segs (all pen segs, in order), outline, fill:[a,b], sym: [segs], conn, symFill:[a,b] }
function tileRun(k, t) {
  const T = TILES[k], Y = SYM[k], out = { segs: [] };
  out.outline = seg(T.S, t, t + 0.68, { ease: E.inOutSine });
  out.fill = [t + 0.5, t + 0.9];
  out.segs.push(out.outline);
  let cur = T.S.pts[T.S.pts.length - 1], tt = t + 0.68;
  out.sym = [];
  Y.parts.forEach((part, i) => {
    const pts = tr(T.c, part, Y.rot || 0);
    const hop = seg(st(line(cur, pts[0])), tt, tt + (i ? 0.06 : 0.1), { move: true });
    tt = hop.t1;
    const d = i === 0 ? 0.26 : 0.16;
    const s = seg(st(pts), tt, tt + d, { ease: E.inOutSine });
    out.sym.push(s); out.segs.push(hop, s);
    cur = pts[pts.length - 1]; tt += d;
  });
  if (Y.fillFirst) out.symFill = [out.sym[0].t1 - 0.06, out.sym[0].t1 + 0.24];
  const cp = CONN[k];
  const hop = seg(st(line(cur, cp[0])), tt, tt + 0.12, { move: true });
  out.conn = seg(st(cp), hop.t1, hop.t1 + 0.42, { ease: E.inOutCubic });
  out.segs.push(hop, out.conn);
  out.end = out.conn.t1;
  return out;
}

// halo arcs: the pen splits at the sparkle and sweeps out to the first two tiles (kf03)
const starTip = [0, TOPC[1] - 33];
const haloL = seg(st(bez(starTip, [-30, -150], [-120, -95], TILES.code.S.pts[0], 50)), 4.6, 5.3, { ease: E.inOutSine, move: true });
const haloR = seg(st(bez(starTip, [30, -150], [120, -95], TILES.layers.S.pts[0], 50)), 4.66, 5.42, { ease: E.inOutSine, move: true });
const RUN = {};
RUN.code = tileRun('code', haloL.t1);
RUN.layers = tileRun('layers', haloR.t1);
const toPencil = seg(st(bez(CONN.code[40], [-150, -30], [-150, 90], TILES.pencil.S.pts[0], 40)), RUN.code.end, RUN.code.end + 0.34, { move: true });
RUN.pencil = tileRun('pencil', toPencil.t1);
const toChart = seg(st(bez(CONN.layers[40], [150, -30], [150, 90], TILES.chart.S.pts[0], 40)), RUN.layers.end, RUN.layers.end + 0.34, { move: true });
RUN.chart = tileRun('chart', toChart.t1);

// --- arrow (glass, through the cube onto the platform) and the two layered platforms
const ARROW = mk(dense(rpoly([[0, -40], [13, -40], [13, 146], [44, 146], [0, 196], [-44, 146], [-13, 146], [-13, -40]], 3, true, 4), 3));
const ta = Math.max(RUN.pencil.end, RUN.chart.end - 0.1);
const toArrow = seg(st(bez(CONN.pencil[40], [-60, 0], [-30, -40], ARROW.pts[0], 30)), RUN.pencil.end, ta + 0.42, { move: true });
const arrow = seg(ARROW, toArrow.t1, toArrow.t1 + 0.85, { ease: E.inOutSine });
const ARROW_FILL = [arrow.t1 - 0.2, arrow.t1 + 0.25];

const rh = (cy, a = 122, b = 70) => ({ F: [0, cy + b], L: [-a, cy], Bk: [0, cy - b], R: [a, cy] });
const P1 = rh(184), P2 = rh(214);
const RH2 = mk(dense(rpoly([P2.F, P2.R, P2.Bk, P2.L], 6, true, 6), 4));
const toRh2 = seg(st(bez(CONN.chart[40], [180, 90], [120, 290], RH2.pts[0], 40)), RUN.chart.end, RUN.chart.end + 0.45, { move: true });
const rh2 = seg(RH2, toRh2.t1, toRh2.t1 + 0.8, { ease: E.inOutSine });
const RH2_FILL = [rh2.t1 - 0.15, rh2.t1 + 0.35];
const tRh1 = Math.max(rh2.t1 + 0.22, arrow.t1 + 0.3);
const dropP0 = seg(st(line(ARROW.pts[ARROW.pts.length - 1], [0, 196], P1.F)), arrow.t1, tRh1, { move: true, ease: E.inCubic });
const upP1 = seg(st(line(RH2.pts[RH2.pts.length - 1], P1.F)), rh2.t1, tRh1, { move: true });
const rh1R = seg(st(line(P1.F, P1.R, P1.Bk)), tRh1, tRh1 + 0.5);
const rh1L = seg(st(line(P1.F, P1.L, P1.Bk)), tRh1, tRh1 + 0.5);
const RH1 = mk(rpoly([P1.F, P1.R, P1.Bk, P1.L], 6, true, 6));
const RH1_FILL = [rh1R.t1 - 0.1, rh1R.t1 + 0.4];
const MARK_DONE = RH1_FILL[1];

// ================================================================ cameras
// card space: the 900x800 panel of the supplied keyframes. stage() maps it to the frame.
const CARD = { w: 900, h: 800 };
function stage() {
  if (FORMAT.portrait) return { x: 90, y: 560, s: 1 };
  if (FORMAT.square) { const s = 1.08; return { x: (W - CARD.w * s) / 2, y: (H - CARD.h * s) / 2, s }; }
  const s = 1.26; return { x: (W - CARD.w * s) / 2, y: (H - CARD.h * s) / 2 + 8, s };
}
// mark -> card. One continuous camera: tight on the cube, eases out as the tiles arrive,
// then slides the finished mark into the lockup position.
const LOCK = { x: 222, y: 392, s: 0.55 };
const T_LOCK = [MARK_DONE - 0.05, MARK_DONE + 1.15];
function cam(t) {
  const early = kf(t, [[0, [450, 392, 1.5]], [4.3, [450, 392, 1.32]], [6.6, [450, 395, 1.0]]], E.inOutSine);
  const k = E.inOutCubic(prog(t, T_LOCK[0], T_LOCK[1]));
  const s = early[2] * (LOCK.s / early[2]) ** k;            // log-space zoom: a constant-rate dolly
  return { x: lerp(early[0], LOCK.x, k), y: lerp(early[1], LOCK.y, k), s };
}
const toCard = (c, [x, y]) => [c.x + x * c.s, c.y + y * c.s];

// ================================================================ lockup (card space)
const DIV = { x: 412, y0: 296, y1: 492 };
const WORD = { x: 448, base: 366, size: 70 };
const PILL = { x: 448, y: 404, w: 374, h: 72 };
const SIG = { x: 514, base: 450, size: 31 };
const PSTAR = [482, 440];
let G = null;   // glyph data, built in init()
const GLOW = {}, GLOW_SZ = 300;   // per-tile coloured halo sprites, prerendered in init()
let GRAIN = null;                 // 256px seeded noise tile for dithering the gradients

// ================================================================ drawing helpers
let CS = 1;     // current mark->screen scale (set per frame; a pure function of t)
const lw = (w) => w / Math.sqrt(CS);

function edge(ctx, S, d0, d1, w = 2.3, alpha = 0.95) {
  if (d1 <= d0) return;
  sub(ctx, S, d0, d1);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = `rgba(255,255,255,${0.22 * alpha})`; ctx.lineWidth = lw(w * 3.4); ctx.stroke();
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`; ctx.lineWidth = lw(w); ctx.stroke();
}
const drawn = (ctx, g, t, w, a) => edge(ctx, g.S, 0, g.S.L * g.p(t), w, a);

// Tapered ribbon along S up to progress p: thin ends, full width mid-length (the "all" underline).
function taper(ctx, S, p, wMax) {
  const d1 = S.L * p, n = Math.max(2, Math.ceil(d1 / 3)), A1 = [], A2 = [];
  for (let k = 0; k <= n; k++) {
    const d = (d1 * k) / n, a = at(S, d), f = at(S, Math.min(S.L, d + 1)), b = at(S, Math.max(0, d - 1));
    const tx = f.x - b.x, ty = f.y - b.y, l = Math.hypot(tx, ty) || 1;
    const w = (wMax * Math.sin(Math.PI * (d / S.L)) ** 0.6 + 0.8) / 2;
    A1.push([a.x - (ty / l) * w, a.y + (tx / l) * w]); A2.push([a.x + (ty / l) * w, a.y - (tx / l) * w]);
  }
  ctx.beginPath();
  [...A1, ...A2.reverse()].forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
  ctx.closePath();
}
// Wipe fill: `paint` fills the clip `shape` up to a front moving along dir (unit vector).
// The front carries a bright band that cools as the fill completes.
function wipe(ctx, shape, pts, dir, p, paint, band = true) {
  if (p <= 0) return;
  const proj = pts.map(([x, y]) => x * dir[0] + y * dir[1]);
  const lo = Math.min(...proj) - 2, hi = Math.max(...proj) + 2, f = lerp(lo, hi, p);
  const nx = -dir[1], ny = dir[0], BIG = 4000;
  ctx.save();
  shape(); ctx.clip();
  ctx.beginPath();
  ctx.moveTo(dir[0] * lo + nx * BIG - dir[0] * BIG, dir[1] * lo + ny * BIG - dir[1] * BIG);
  ctx.lineTo(dir[0] * f + nx * BIG, dir[1] * f + ny * BIG);
  ctx.lineTo(dir[0] * f - nx * BIG, dir[1] * f - ny * BIG);
  ctx.lineTo(dir[0] * lo - nx * BIG - dir[0] * BIG, dir[1] * lo - ny * BIG - dir[1] * BIG);
  ctx.closePath(); ctx.clip();
  paint();
  ctx.restore();
  if (band && p < 1) {
    ctx.save(); shape(); ctx.clip();
    const k = Math.sin(Math.PI * p), wb = 26;
    const gr = ctx.createLinearGradient(dir[0] * (f - wb), dir[1] * (f - wb), dir[0] * (f + 3), dir[1] * (f + 3));
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(wb / (wb + 3), `rgba(255,255,255,${0.75 * k})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gr; ctx.fillRect(-BIG, -BIG, 2 * BIG, 2 * BIG);
    ctx.restore();
  }
}
const polyShape = (ctx, pts) => () => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };

// ================================================================ background
function scene() {   // the rect the background ribbons live in (card in 9x16, frame otherwise)
  return FORMAT.portrait ? { x: 90, y: 560, w: 900, h: 800 } : { x: 0, y: 0, w: W, h: H };
}
function blob(ctx, x, y, r, col) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function ribbons(ctx, r, t) {
  const X = (u) => r.x + u * r.w, Y = (v) => r.y + v * r.h;
  const dr = noise1(t * 0.15, 4) * 0.01;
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
  // warm glass sheet bottom-right (kf: peach wedge under the lower ribbon)
  const g = ctx.createLinearGradient(X(0.7), Y(0.8), X(1), Y(1));
  g.addColorStop(0, 'rgba(255,214,180,0)'); g.addColorStop(1, 'rgba(255,205,165,0.55)');
  ctx.beginPath(); ctx.moveTo(X(0.55), Y(1.05)); ctx.bezierCurveTo(X(0.72), Y(0.92 - dr), X(0.85), Y(0.82), X(1.05), Y(0.77));
  ctx.lineTo(X(1.05), Y(1.05)); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
  ctx.restore();
}
// Panel = the sharp glass card of the keyframes (9:16) or the whole frame (16:9).
function panel(ctx, r, t) {
  const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w * 0.85, r.y + r.h);
  g.addColorStop(0, '#94c7fb'); g.addColorStop(0.45, '#bccffb'); g.addColorStop(0.8, '#c4d6fc'); g.addColorStop(1, '#d6c3c6');
  ctx.fillStyle = g; ctx.fillRect(r.x, r.y, r.w, r.h);
  const m = Math.max(r.w, r.h), d = (k) => noise1(t * 0.12, k) * 0.03;
  blob(ctx, r.x + r.w * (0.0 + d(1)), r.y + r.h * (0.5 + d(2)), m * 0.42, 'rgba(118,148,232,0.55)');
  blob(ctx, r.x + r.w * (0.05 + d(3)), r.y + r.h * (0.02 + d(4)), m * 0.4, 'rgba(140,200,252,0.7)');
  blob(ctx, r.x + r.w * (1.0 + d(5)), r.y + r.h * (1.0 + d(6)), m * 0.42, 'rgba(222,196,198,0.85)');
  blob(ctx, r.x + r.w * (0.97 + d(7)), r.y + r.h * (0.8 + d(8)), m * 0.24, 'rgba(255,214,186,0.2)');
  blob(ctx, r.x + r.w * (0.25 + d(9)), r.y + r.h * (0.95 + d(10)), m * 0.35, 'rgba(196,216,253,0.6)');
  // the lockup breathes light into the panel as it completes (kf08: centre lifts to #dbe5fc)
  const lift = E.inOutSine(prog(t, T_LOCK[0], T_LOCK[1] + 3));
  if (lift > 0) blob(ctx, r.x + r.w * 0.5, r.y + r.h * 0.5, m * 0.5, `rgba(236,243,255,${0.6 * lift})`);
  ribbons(ctx, r, t);
}
function background(ctx, t) {
  const r = scene();
  if (!FORMAT.portrait) { panel(ctx, r, t); return; }
  const g = ctx.createLinearGradient(0, 0, W * 0.55, H);
  g.addColorStop(0, '#a4d0fc'); g.addColorStop(0.4, '#b6ccfa'); g.addColorStop(0.75, '#c2d4fc'); g.addColorStop(1, '#cfc4d0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const m = Math.max(W, H), d = (k) => noise1(t * 0.12, k) * 0.03;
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
  ctx.save(); M.rrect(ctx, r.x, r.y, r.w, r.h, 28); ctx.clip();
  panel(ctx, r, t);
  ctx.restore();
  M.rrect(ctx, r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5, 28);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
}

// ================================================================ the mark
const FACE_DIR = { left: [0, -1], right: [0, -1], top: [0.0, 1] };
function paintFace(ctx, name, t) {
  const pts = FACE[name];
  let g;
  if (name === 'top') {
    g = ctx.createLinearGradient(0, -R, 0, 0);
    g.addColorStop(0, 'rgba(242,247,255,0.95)'); g.addColorStop(1, 'rgba(168,204,253,0.9)');
  } else if (name === 'left') {
    g = ctx.createLinearGradient(-A, -R / 2, 0, R);
    g.addColorStop(0, 'rgba(176,210,254,0.86)'); g.addColorStop(0.55, 'rgba(58,118,252,0.92)'); g.addColorStop(1, 'rgba(146,188,253,0.86)');
  } else {
    g = ctx.createLinearGradient(0, 0, A, R / 2);
    g.addColorStop(0, 'rgba(96,156,253,0.88)'); g.addColorStop(0.6, 'rgba(140,190,254,0.85)'); g.addColorStop(1, 'rgba(196,222,255,0.84)');
  }
  ctx.fillStyle = g; ctx.fillRect(-300, -300, 600, 600);
  // inner glow toward the cube's heart: refraction of the light through the glass
  const rg = ctx.createRadialGradient(name === 'right' ? 30 : -30, 25, 0, 0, 20, 110);
  rg.addColorStop(0, name === 'top' ? 'rgba(255,255,255,0.0)' : 'rgba(30,100,252,0.32)'); rg.addColorStop(1, 'rgba(30,100,252,0)');
  ctx.fillStyle = rg; ctx.fillRect(-300, -300, 600, 600);
  // soft inner rim
  polyShape(ctx, pts)();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = lw(14); ctx.stroke();
  // moving specular: drifts slowly, sweeps fully once at the end
  const sp = lerp(-1.3, 1.3, E.inOutSine(prog(t, 19.0, 20.0)));
  const sx = noise1(t * 0.3, name.length) * 10;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const lg = ctx.createLinearGradient(-120 + sx, -120, 120 + sx, 120);
  lg.addColorStop(clamp(0.1 + sp * 0.4), 'rgba(255,255,255,0)');
  lg.addColorStop(clamp(0.2 + sp * 0.4), 'rgba(255,255,255,0.16)');
  lg.addColorStop(clamp(0.3 + sp * 0.4), 'rgba(255,255,255,0)');
  ctx.fillStyle = lg; ctx.fillRect(-300, -300, 600, 600);
  ctx.restore();
}
function drawCube(ctx, t) {
  const bl = E.inOutSine(prog(t, FILL.left[0], FILL.top[1]));
  if (bl > 0) {
    const g = ctx.createRadialGradient(0, 10, 0, 0, 10, 200);
    g.addColorStop(0, `rgba(150,195,255,${0.55 * bl})`); g.addColorStop(1, 'rgba(150,195,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-210, -200, 420, 420);
  }
  // glass first (behind the edges), each rising out of its traced outline
  for (const name of ['left', 'right', 'top']) {
    const pts = FACE[name], [a, b] = FILL[name];
    const p = E.inOutSine(prog(t, a, b));
    wipe(ctx, polyShape(ctx, pts), pts, FACE_DIR[name], p, () => paintFace(ctx, name, t));
  }
  for (const g of cubeEdges) if (!g.move) drawn(ctx, g, t, 2.4);
  // sparkle on the lid
  const sp = E.inOutSine(prog(t, STAR_FILL[0], STAR_FILL[1]));
  wipe(ctx, () => closedPath(ctx, STAR), STAR.pts, [0, 1], sp, () => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-60, -120, 120, 120);
  });
  if (sp > 0) {
    const tw = 1 + 0.25 * Math.sin(t * 2.4) * prog(t, 18.3, 18.8);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gg = ctx.createRadialGradient(TOPC[0], TOPC[1], 0, TOPC[0], TOPC[1], 34 * tw);
    gg.addColorStop(0, `rgba(255,255,255,${0.2 * sp})`); gg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gg; ctx.fillRect(-60, -120, 120, 130);
    ctx.restore();
  }
  drawn(ctx, star, t, 2.2);
}

function drawTile(ctx, k, t) {
  const T = TILES[k], Y = SYM[k], RN = RUN[k];
  const fp = E.inOutSine(prog(t, RN.fill[0], RN.fill[1]));
  // coloured bloom under the tile grows with its glass
  if (fp > 0 && GLOW[k]) {
    ctx.save(); ctx.globalAlpha = 0.75 * fp;
    ctx.drawImage(GLOW[k], T.c[0] - GLOW_SZ / 2, T.c[1] - GLOW_SZ / 2 + 6);
    ctx.restore();
  }
  const dir = k === 'code' || k === 'pencil' ? [0.6, -0.8] : [-0.6, -0.8];
  wipe(ctx, () => closedPath(ctx, T.S), T.S.pts, dir, fp, () => {
    const g = ctx.createLinearGradient(T.c[0], T.c[1] - TH, T.c[0], T.c[1] + TH);
    g.addColorStop(0, T.tint[0]); g.addColorStop(1, T.tint[1]);
    ctx.fillStyle = g; ctx.fillRect(T.c[0] - TH - 2, T.c[1] - TH - 2, TS + 4, TS + 4);
    // glass top highlight
    const h = ctx.createLinearGradient(0, T.c[1] - TH, 0, T.c[1]);
    h.addColorStop(0, 'rgba(255,255,255,0.55)'); h.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = h; ctx.fillRect(T.c[0] - TH, T.c[1] - TH, TS, TH);
  });
  if (fp > 0) {
    closedPath(ctx, T.S); ctx.lineJoin = 'round';
    ctx.strokeStyle = T.col + Math.round(0x70 * fp).toString(16).padStart(2, '0'); ctx.lineWidth = 5; ctx.stroke();
  }
  drawn(ctx, RN.outline, t, 2.6);
  // symbol: first part may be filled (layers' top sheet, the pencil body)
  if (Y.fillFirst) {
    const S0 = RN.sym[0].S, p = E.inOutSine(prog(t, RN.symFill[0], RN.symFill[1]));
    const dir = Y.rot ? [Math.cos(Y.rot), Math.sin(Y.rot)] : [0, 1];
    wipe(ctx, () => closedPath(ctx, S0), S0.pts, dir, p, () => {
      ctx.fillStyle = T.col; ctx.fillRect(T.c[0] - 70, T.c[1] - 70, 140, 140);
    }, false);
  }
  RN.sym.forEach((s, i) => {
    const p = s.p(t);
    if (p <= 0) return;
    sub(ctx, s.S, 0, s.S.L * p);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const w = Y.fillFirst && i > 0 ? Y.w * 0.75 : Y.w;
    ctx.strokeStyle = Y.fillFirst && k === 'pencil' && i > 0 ? 'rgba(255,255,255,0.85)' : T.col;
    ctx.lineWidth = w; ctx.stroke();
  });
}
function drawConn(ctx, k, t) {
  const g = RUN[k].conn, p = g.p(t);
  if (p <= 0) return;
  const S = g.S, T = TILES[k];
  sub(ctx, S, 0, S.L * p);
  ctx.lineCap = 'round';
  ctx.strokeStyle = T.conn[0] + '45'; ctx.lineWidth = 24; ctx.stroke();
  const a = S.pts[0], b = S.pts[S.pts.length - 1];
  const gr = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
  gr.addColorStop(0, T.conn[0]); gr.addColorStop(1, T.conn[1]);
  ctx.strokeStyle = gr; ctx.lineWidth = 11; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3; ctx.stroke();
}
function drawPlatform(ctx, S, fill, segs, t, dir) {
  const p = E.inOutSine(prog(t, fill[0], fill[1]));
  wipe(ctx, () => closedPath(ctx, S), S.pts, dir, p, () => {
    const g = ctx.createLinearGradient(0, S.pts[0][1] - 140, 0, S.pts[0][1]);
    g.addColorStop(0, 'rgba(242,247,255,0.78)'); g.addColorStop(1, 'rgba(204,224,255,0.62)');
    ctx.fillStyle = g; ctx.fillRect(-200, 0, 400, 400);
  });
  if (p > 0) {
    const pts = S.pts, ys = pts.map((q) => q[1]), cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath(); ctx.moveTo(-122, cy); ctx.lineTo(0, cy + 70); ctx.lineTo(122, cy);
    const g = ctx.createLinearGradient(-122, 0, 122, 0);
    g.addColorStop(0, `rgba(236,130,255,${0.35 * p})`); g.addColorStop(0.5, `rgba(255,255,255,${0.3 * p})`); g.addColorStop(1, `rgba(150,200,255,${0.3 * p})`);
    ctx.strokeStyle = g; ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
  }
  for (const g of segs) drawn(ctx, g, t, 2.4);
}
function drawArrow(ctx, t) {
  const p = E.inOutSine(prog(t, ARROW_FILL[0], ARROW_FILL[1]));
  wipe(ctx, () => closedPath(ctx, ARROW), ARROW.pts, [0, 1], p, () => {
    const g = ctx.createLinearGradient(0, -40, 0, 196);
    g.addColorStop(0, 'rgba(228,244,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0.98)');
    ctx.fillStyle = g; ctx.fillRect(-40, -45, 80, 245);
  });
  drawn(ctx, arrow, t, 2.4);
}
function drawShadow(ctx, t) {
  const p = E.inOutSine(prog(t, RH2_FILL[0], RH1_FILL[1]));
  const q = E.inOutSine(prog(t, FILL.left[0], FILL.top[1])) * 0.5;
  const a = Math.max(p, q);
  if (a <= 0) return;
  ctx.save(); ctx.translate(0, lerp(150, 268, p)); ctx.scale(1, 0.32);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 170);
  g.addColorStop(0, `rgba(70,110,230,${0.32 * a})`); g.addColorStop(1, 'rgba(70,110,230,0)');
  ctx.fillStyle = g; ctx.fillRect(-200, -200, 400, 400);
  ctx.restore();
}

function drawMark(ctx, t) {
  drawShadow(ctx, t);
  drawPlatform(ctx, rh2.S, RH2_FILL, [rh2], t, [0, -1]);
  drawPlatform(ctx, RH1, RH1_FILL, [rh1R, rh1L], t, [0, -1]);
  for (const k of ['code', 'layers', 'pencil', 'chart']) drawConn(ctx, k, t);
  drawCube(ctx, t);
  drawArrow(ctx, t);
  for (const k of ['code', 'layers', 'pencil', 'chart']) drawTile(ctx, k, t);
}

// ================================================================ lockup: divider, wordmark, signature
let divider, swoosh, pillOut, pillStar, toDiv, toPill, toStarP, PILL_S, PSTAR_S;
function buildLockup() {
  // glyph strokes in card space, each with its own timing and spark
  const place = (line, X, base, size, t0, stagger, dur) => line.glyphs.map((g, i) => {
    const k = size / 100;
    const contours = g.contours.map((c) => c.map(([x, y]) => [X + x * k, base + y * k]));
    const pts = [], ink = [];
    contours.forEach((c, ci) => {
      if (ci) ink.push(false);                         // pen-up hop to the next contour
      c.forEach((p, j) => { pts.push(p); if (j) ink.push(true); });
    });
    const S = mk(pts, ink);
    const t1 = t0 + i * stagger;
    const xs = contours.flat().map((p) => p[0]);
    return { ch: g.ch, color: g.color, contours, S, g: seg(S, t1, t1 + dur, { space: 'card', ease: E.inOutSine }),
      fill: [t1 + dur * 0.62, t1 + dur * 1.25], x0: Math.min(...xs), x1: Math.max(...xs) };
  });
  const tW = T_LOCK[1] + 0.7;
  G.wordG = place(G.word, WORD.x, WORD.base, WORD.size, tW, 0.12, 0.5);
  const all = G.wordG.slice(-3), ax0 = all[0].x0, ax1 = all[2].x1;
  const tS = G.wordG[G.wordG.length - 1].g.t1 - 0.25;
  swoosh = seg(st(bez([ax0 - 6, WORD.base + 22], [ax0 + 30, WORD.base + 15], [ax1 - 25, WORD.base + 9], [ax1 + 16, WORD.base - 1], 30)), tS, tS + 0.38, { space: 'card', ease: E.inOutCubic });
  // pill outline starts top-right, runs counter-clockwise
  const { x, y, w, h } = PILL, r = h / 2, pts = [];
  pts.push([x + w - r, y], [x + r, y]);
  for (let k = 1; k <= 24; k++) { const a = -Math.PI / 2 - (Math.PI * k) / 24; pts.push([x + r + r * Math.cos(a), y + r + r * Math.sin(a)]); }
  pts.push([x + w - r, y + h]);
  for (let k = 1; k <= 24; k++) { const a = Math.PI / 2 - (Math.PI * k) / 24; pts.push([x + w - r + r * Math.cos(a), y + r + r * Math.sin(a)]); }
  PILL_S = mk(dense(pts, 4));
  toPill = seg(st(line(swoosh.S.pts[swoosh.S.pts.length - 1], [x + w - r + 8, y - 4], PILL_S.pts[0])), swoosh.t1, swoosh.t1 + 0.14, { space: 'card', move: true });
  pillOut = seg(PILL_S, toPill.t1, toPill.t1 + 0.62, { space: 'card', ease: E.inOutSine });
  PSTAR_S = mk(starPts(PSTAR[0], PSTAR[1], 17, 13, 10));
  toStarP = seg(st(line(PILL_S.pts[PILL_S.pts.length - 1], [x + w - 30, y + h / 2], PSTAR_S.pts[0])), pillOut.t1, pillOut.t1 + 0.18, { space: 'card', move: true, ease: E.inOutSine });
  pillStar = seg(PSTAR_S, toStarP.t1, toStarP.t1 + 0.28, { space: 'card' });
  G.sigG = place(G.sig, SIG.x, SIG.base, SIG.size, pillStar.t1 - 0.05, 0.045, 0.32);

  // divider: P0 leaves the mark and draws it top -> bottom, then hops to the first letter
  const c = cam(T_LOCK[1] + 0.1);
  const from = toCard(c, P1.Bk);
  toDiv = seg(st(bez(from, [from[0] + 60, from[1] - 40], [DIV.x - 10, DIV.y0 - 60], [DIV.x, DIV.y0], 30)), T_LOCK[1] - 0.05, T_LOCK[1] + 0.25, { space: 'card', move: true });
  divider = seg(st(line([DIV.x, DIV.y0], [DIV.x, DIV.y1])), toDiv.t1, toDiv.t1 + 0.32, { space: 'card', ease: E.inOutCubic });
  const g0 = G.wordG[0].g;
  const hop = seg(st(bez([DIV.x, DIV.y1], [DIV.x + 20, DIV.y1 - 60], [g0.S.pts[0][0] - 20, g0.S.pts[0][1] + 40], g0.S.pts[0], 20)), divider.t1, g0.t0, { space: 'card', move: true });

  // pens
  PENS[0].segs.push(toDiv, divider, hop, g0);
  G.wordG.slice(1).forEach((q) => pen(0.55, q.g));
  pen(0.6, swoosh, toPill, pillOut, toStarP, pillStar);
  G.sigG.forEach((q) => pen(0.35, q.g));
}

function drawGlyphs(ctx, list, t, palette, outlineW) {
  for (const q of list) {
    const p = q.g.p(t);
    if (p <= 0) continue;
    const col = palette(q);
    const fp = E.inOutSine(prog(t, q.fill[0], q.fill[1]));
    if (fp > 0) {
      const shape = () => { ctx.beginPath(); for (const c of q.contours) c.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1]))); };
      wipe(ctx, shape, q.contours.flat(), [0.94, -0.34], fp, () => { ctx.fillStyle = col; ctx.fillRect(q.x0 - 30, 200, q.x1 - q.x0 + 60, 320); }, true);
    }
    // the traced outline stays until the fill swallows it
    const oa = 1 - fp * 0.85;
    sub(ctx, q.S, 0, q.S.L * p);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255,255,255,${0.9 * oa})`; ctx.lineWidth = outlineW; ctx.stroke();
  }
}
function drawLockup(ctx, t) {
  // divider: a thin glass rule, brightest in the middle
  const dp = divider.p(t);
  if (dp > 0) {
    const g = ctx.createLinearGradient(0, DIV.y0, 0, DIV.y1);
    g.addColorStop(0, 'rgba(1,30,120,0)'); g.addColorStop(0.5, 'rgba(1,30,120,0.8)'); g.addColorStop(1, 'rgba(1,30,120,0)');
    sub(ctx, divider.S, 0, divider.S.L * dp);
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = g; ctx.lineWidth = 2.4; ctx.stroke();
  }
  const accentFill = ctx.createLinearGradient(G.wordG[8].x0, 0, G.wordG[10].x1, 0);
  accentFill.addColorStop(0, C.accent); accentFill.addColorStop(1, C.accent2);
  drawGlyphs(ctx, G.wordG, t, (q) => (q.color === 'accent' ? accentFill : C.ink), 1.8);
  const sp = swoosh.p(t);
  if (sp > 0) { taper(ctx, swoosh.S, sp, 5.2); ctx.fillStyle = accentFill; ctx.fill(); }
  // pill: soft glass capsule
  const pf = E.inOutSine(prog(t, pillOut.t1 - 0.2, pillOut.t1 + 0.25));
  if (pf > 0) {
    ctx.save(); ctx.globalAlpha = pf;
    ctx.shadowColor = 'rgba(40,80,200,0.26)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
    M.rrect(ctx, PILL.x, PILL.y, PILL.w, PILL.h, PILL.h / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.01)'; ctx.fill();
    ctx.restore();
  }
  wipe(ctx, () => M.rrect(ctx, PILL.x, PILL.y, PILL.w, PILL.h, PILL.h / 2), PILL_S.pts, [1, 0], pf, () => {
    const g = ctx.createLinearGradient(0, PILL.y, 0, PILL.y + PILL.h);
    g.addColorStop(0, 'rgba(255,255,255,0.98)'); g.addColorStop(1, 'rgba(232,240,254,0.96)');
    ctx.fillStyle = g; ctx.fillRect(PILL.x - 4, PILL.y - 4, PILL.w + 8, PILL.h + 8);
  });
  {
    const p = pillOut.p(t);
    if (p > 0) {
      sub(ctx, PILL_S, 0, PILL_S.L * p);
      ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();
    }
  }
  const ps = E.inOutSine(prog(t, pillStar.t1 - 0.08, pillStar.t1 + 0.2));
  wipe(ctx, () => closedPath(ctx, PSTAR_S), PSTAR_S.pts, [0, 1], ps, () => {
    const g = ctx.createLinearGradient(PSTAR[0] - 13, PSTAR[1] - 17, PSTAR[0] + 13, PSTAR[1] + 17);
    g.addColorStop(0, '#2a90ff'); g.addColorStop(1, '#0a4cf7');
    ctx.fillStyle = g; ctx.fillRect(PSTAR[0] - 20, PSTAR[1] - 20, 40, 40);
  }, false);
  { const p = pillStar.p(t); if (p > 0) { sub(ctx, PSTAR_S, 0, PSTAR_S.L * p); ctx.strokeStyle = `rgba(37,99,235,${1 - ps})`; ctx.lineWidth = 1.8; ctx.stroke(); } }
  const sigAccent = ctx.createLinearGradient(G.sigG[7].x0, 0, G.sigG[14].x1, 0);
  sigAccent.addColorStop(0, C.sig); sigAccent.addColorStop(1, '#1a5cff');
  drawGlyphs(ctx, G.sigG, t, (q) => (q.color === 'accent' ? sigAccent : C.sigInk), 1.1);
  // closing sheen across the pill
  const sh = prog(t, 19.4, 20.2);
  if (sh > 0 && sh < 1) {
    ctx.save(); M.rrect(ctx, PILL.x, PILL.y, PILL.w, PILL.h, PILL.h / 2); ctx.clip();
    const sx = lerp(PILL.x - 120, PILL.x + PILL.w + 120, E.inOutSine(sh));
    const g = ctx.createLinearGradient(sx - 60, 0, sx + 60, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(PILL.x, PILL.y, PILL.w, PILL.h);
    ctx.restore();
  }
}

// ================================================================ pens + comet tails (card space)
function segPoint(g, t, c) {
  const q = at(g.S, g.S.L * g.p(t));
  return g.space === 'mark' ? toCard(c, [q.x, q.y]) : [q.x, q.y];
}
function penState(P, t, c) {
  const s = P.segs;
  if (!s.length || t < s[0].t0) return null;
  let g = s[0];
  for (const x of s) if (x.t0 <= t) g = x;
  const last = s[s.length - 1];
  const life = clamp((t - s[0].t0) / 0.12) * (1 - clamp((t - last.t1) / 0.3));
  if (life <= 0) return null;
  return { pos: segPoint(g, t, c), life, g };
}
// tail: the last stretch behind the tip glows hot and cools; after the stroke ends it retracts
function tail(ctx, g, t, c, size) {
  if (t < g.t0 || t > g.t1 + 0.3) return;
  const d1 = g.S.L * g.p(t), len = (90 * size) / (g.space === 'mark' ? c.s : 1);
  const d0 = Math.max(0, d1 - len * (1 - clamp((t - g.t1) / 0.3)));
  if (d1 - d0 < 0.5) return;
  ctx.save();
  if (g.space === 'mark') { ctx.translate(c.x, c.y); ctx.scale(c.s, c.s); }
  const k = g.space === 'mark' ? 1 / c.s : 1;
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = lerp(d0, d1, i / N), b = lerp(d0, d1, (i + 1) / N), f = (i + 1) / N;
    sub(ctx, g.S, a, b);
    ctx.strokeStyle = `rgba(255,214,186,${0.28 * f})`; ctx.lineWidth = 10 * size * k * f; ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.85 * f})`; ctx.lineWidth = 2.6 * size * k; ctx.stroke();
  }
  ctx.restore();
}
function drawPens(ctx, t, c) {
  for (const P of PENS) for (const g of P.segs) tail(ctx, g, t, c, P.size);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const P of PENS) {
    const s = penState(P, t, c);
    if (!s) continue;
    const [x, y] = s.pos, z = P.size, l = s.life;
    const flick = 1 + 0.08 * noise1(t * 30, P.segs.length);
    let g = ctx.createRadialGradient(x, y, 0, x, y, 46 * z * flick);
    g.addColorStop(0, `rgba(255,255,255,${0.95 * l})`); g.addColorStop(0.14, `rgba(255,240,226,${0.75 * l})`);
    g.addColorStop(0.4, `rgba(255,196,170,${0.22 * l})`); g.addColorStop(1, 'rgba(255,180,160,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 50 * z, y - 50 * z, 100 * z, 100 * z);
    // horizontal lens streak (kf01)
    ctx.save(); ctx.translate(x, y); ctx.scale(5.5, 0.14);
    g = ctx.createRadialGradient(0, 0, 0, 0, 0, 22 * z);
    g.addColorStop(0, `rgba(255,236,220,${0.7 * l})`); g.addColorStop(1, 'rgba(255,236,220,0)');
    ctx.fillStyle = g; ctx.fillRect(-22 * z, -22 * z, 44 * z, 44 * z);
    ctx.restore();
    ctx.fillStyle = `rgba(255,255,255,${l})`; ctx.beginPath(); ctx.arc(x, y, 3.4 * z, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ================================================================ pens for the mark
pen(1, enter, cubeEdges, rise, toStar, star, haloL, RUN.code.segs, toPencil, RUN.pencil.segs, toArrow, arrow, dropP0, rh1R);
pen(0.85, haloR, RUN.layers.segs, toChart, RUN.chart.segs, toRh2, rh2, upP1, rh1L);

// ================================================================ sound: every accent on the picture
const corners = cubeEdges.filter((g) => !g.move).map((g, i) => [B(g.t1), `cube corner ${i}`, 'tick', { gain: 0.12, pan: -0.2 + i * 0.04 }]);
const HITS = [
  [B(0.12), 'pen ignites', 'swell', { len: 0.5, gain: 0.12 }],
  ...corners,
  [B(FILL.left[0] + 0.3), 'glass rises', 'whoosh', { len: 0.9, from: 300, to: 1400, gain: 0.12 }],
  [B(star.t1), 'sparkle', 'bell', { pitch: 'A6', gain: 0.18 }],
  [B(haloL.t1), 'code tile', 'blip', { pitch: 'D6', gain: 0.1, pan: -0.4 }],
  [B(haloR.t1), 'layers tile', 'blip', { pitch: 'F#6', gain: 0.1, pan: 0.4 }],
  [B(RUN.code.conn.t1), 'code plugs in', 'pop', { pitch: 'A5', gain: 0.14, pan: -0.3 }],
  [B(RUN.layers.conn.t1), 'layers plugs in', 'pop', { pitch: 'D6', gain: 0.14, pan: 0.3 }],
  [B(RUN.pencil.outline.t0), 'pencil tile', 'blip', { pitch: 'E6', gain: 0.1, pan: -0.5 }],
  [B(RUN.chart.outline.t0), 'chart tile', 'blip', { pitch: 'A6', gain: 0.1, pan: 0.5 }],
  [B(RUN.pencil.conn.t1), 'pencil plugs in', 'pop', { pitch: 'B5', gain: 0.14, pan: -0.3 }],
  [B(RUN.chart.conn.t1), 'chart plugs in', 'pop', { pitch: 'E6', gain: 0.14, pan: 0.3 }],
  [B(arrow.t1), 'arrow closes', 'tok', { pitch: 'D5', gain: 0.18 }],
  [B(rh1R.t1), 'platform lands', 'thud', { gain: 0.2 }],
  [B((T_LOCK[0] + T_LOCK[1]) / 2), 'slide to lockup', 'whoosh', { len: 0.7, from: 1600, to: 500, gain: 0.14 }],
];

M.film({
  fonts: [M.font(100, 700, 'Display')],
  hits: HITS,
  samples: 8,
  // film grain after the blur accumulation: dithers the soft gradients against banding
  post(ctx, u, t) {
    if (!GRAIN) return;
    const f = Math.round(t * 60);
    ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.07;
    ctx.translate(-M.hash01(f, 3) * 256, -M.hash01(f, 5) * 256);
    ctx.fillStyle = ctx.createPattern(GRAIN, 'repeat'); ctx.fillRect(0, 0, W + 256, H + 256);
  },
  async init() {
    G = await fetch('assets/glyphs.json').then((r) => r.json());
    for (const k in TILES) {
      const cv = document.createElement('canvas'); cv.width = cv.height = GLOW_SZ;
      const c = cv.getContext('2d'); c.filter = 'blur(20px)';
      M.rrect(c, (GLOW_SZ - TS - 16) / 2, (GLOW_SZ - TS - 16) / 2, TS + 16, TS + 16, TR + 8); c.fillStyle = TILES[k].col; c.fill();
      GLOW[k] = cv;
    }
    GRAIN = document.createElement('canvas'); GRAIN.width = GRAIN.height = 256;
    { const c = GRAIN.getContext('2d'), im = c.createImageData(256, 256), r = M.mulberry32(7);
      for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (r() - 0.5) * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      c.putImageData(im, 0, 0); }
    buildLockup();
    HITS.push(
      [B(divider.t0), 'divider', 'click', { gain: 0.12 }],
      ...G.wordG.map((q, i) => [B(q.g.t0 + 0.05), `letter ${q.ch}`, 'blip', { pitch: ['D6', 'E6', 'F#6', 'A6', 'B6', 'D7', 'E7', 'F#7', 'A7', 'B7', 'D8'][i], gain: 0.05 }]),
      [B(swoosh.t1), 'swoosh', 'whoosh', { len: 0.35, from: 900, to: 3000, gain: 0.1 }],
      [B(pillStar.t1), 'signature star', 'bell', { pitch: 'D7', gain: 0.14 }],
      [B(G.sigG[0].g.t0), 'signature types on', 'type', { n: 15, len: 0.85, gain: 0.08 }],
      [B(G.sigG[14].fill[1]), 'lockup complete', 'bell', { pitch: 'D6', gain: 0.22 }],
      [B(G.sigG[14].fill[1]), 'lockup weight', 'sub', { len: 0.8, gain: 0.25 }],
    );
    HITS.sort((a, b) => a[0] - b[0]);
    window.HITS = HITS;
    // self-check: every pen must move continuously (no jumps between consecutive segs)
    for (const [pi, P] of PENS.entries()) for (let i = 1; i < P.segs.length; i++) {
      const a = P.segs[i - 1], b = P.segs[i], tc = b.t0;
      const pa = segPoint(a, tc, cam(tc)), pb = segPoint(b, tc, cam(tc));
      const jump = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
      if (jump > 2 || b.t0 < a.t1 - 1e-6) console.error(`pen ${pi} seg ${i}: jump ${jump.toFixed(1)}px, overlap ${(a.t1 - b.t0).toFixed(3)}s`);
    }
  },
  draw(ctx, u, t) {
    background(ctx, t);
    const s = stage(), c = cam(t);
    CS = c.s * s.s;
    ctx.save();
    ctx.translate(s.x, s.y); ctx.scale(s.s, s.s);
    // slow dolly-in through the lockup and the hold: the camera never parks
    const z = 1 + 0.03 * E.inOutSine(prog(t, T_LOCK[0], 21));
    ctx.translate(450, 395); ctx.scale(z, z); ctx.translate(-450, -395);
    ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.s, c.s);
    drawMark(ctx, t);
    ctx.restore();
    drawLockup(ctx, t);
    drawPens(ctx, t, c);
    ctx.restore();
  },
});
