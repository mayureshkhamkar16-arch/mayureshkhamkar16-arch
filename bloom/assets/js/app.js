(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const intro = $('intro');
  const form = $('nameForm');
  const input = $('nameInput');
  const error = $('nameError');
  const gift = $('gift');
  const giftName = $('giftName');
  const garden = $('garden');
  const sweater = $('sweater');
  const song = $('song');
  const musicBtn = $('music');
  const toast = $('toast');

  let currentName = '';
  let runId = 0; // cancels an in-flight build when a new one starts

  // Same rule as clean_name() in index.php
  const cleanName = (raw) =>
    raw.replace(/[^\p{L}\p{M}\s.'\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);

  // Same rule as clean_msg() in index.php
  const cleanMsg = (raw) => Array.from(raw.replace(/[\p{Cc}\s]+/gu, ' ').trim()).slice(0, 160).join('');

  const giftMsg = cleanMsg(document.body.dataset.msg || '');
  const giftFrom = cleanName(document.body.dataset.from || '');

  function giftUrl(name, msg, from) {
    const u = new URL(location.pathname, location.origin);
    u.searchParams.set('name', name);
    if (msg) u.searchParams.set('msg', msg);
    if (from) u.searchParams.set('from', from);
    return u;
  }

  // Warm, big-sibling tone. Shuffled deck so lines don't repeat until all are seen.
  const KIND_LINES = [
    'You are doing better than you think. Keep going.',
    'Some flowers bloom a little later. They are still flowers.',
    'Be gentle with yourself. You are still growing.',
    'You don\'t have to be perfect to be amazing.',
    'Every expert was once a beginner. Start anyway.',
    'Mistakes just mean you are trying. Keep trying.',
    'Bad days are just chapters, not the whole story.',
    'Keep your heart kind and your dreams big.',
    'Your future self is already proud of you.',
    'Small steps every day still take you very far.',
    'Eat well, sleep on time, and drink your water.',
    'Rest is not lazy. Take care of yourself.',
    'Ask questions. Curious people go far.',
    'Be loud about the things you love.',
    'Never let anyone make you feel small. You were made to bloom.',
    'Read good books, keep good friends, dream big dreams.',
    'Your kindness matters more than you know.',
    'The sun comes back every morning. So can you.',
    'Hard work and a good heart will take you anywhere.',
    'Be the kind of friend you would want to have.',
    'Wear your name proudly. It suits you.',
    'A cozy sweater for a cozy soul.',
    'On cold days, remember there are people rooting for you.',
    'Learn one new thing today, even if it is tiny.',
    'Laugh often. Life is better that way.',
    'Believe in yourself the way your family believes in you.',
    'Stay curious, stay kind, and stay you.',
    'Whatever you are working on, you have got this.',
  ];
  let deck = [];
  const nextLine = () => {
    if (!deck.length) deck = [...KIND_LINES].sort(() => Math.random() - 0.5);
    return deck.pop();
  };
  const signature = () => (giftFrom ? `with good wishes, ${giftFrom}` : 'from someone who is always cheering for you');

  const graphemes = (s) =>
    'Segmenter' in Intl
      ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment)
      : Array.from(s);

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  /* ------------------------------------------------------------------ */
  /* Background petals                                                   */
  /* ------------------------------------------------------------------ */
  function startPetals() {
    if (reduceMotion) return;
    const c = $('petals');
    const ctx = c.getContext('2d');
    const colors = ['#f4b6c2', '#f9d0d8', '#eaa3b3', '#fde2e4', '#e8c3dd'];
    let w, h, dpr;
    const petals = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = c.clientWidth; h = c.clientHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener('resize', resize);

    const count = Math.min(26, Math.round(w / 40));
    for (let i = 0; i < count; i++) {
      petals.push({
        x: rand(0, w), y: rand(-h, h), r: rand(5, 10), rot: rand(0, Math.PI * 2),
        vy: rand(0.25, 0.7), vr: rand(-0.02, 0.02), sway: rand(0.4, 1.2), phase: rand(0, 6), color: pick(colors),
      });
    }

    const tick = (t) => {
      ctx.clearRect(0, 0, w, h);
      for (const p of petals) {
        p.y += p.vy;
        p.rot += p.vr;
        const x = p.x + Math.sin(t / 1400 + p.phase) * 18 * p.sway;
        if (p.y > h + 20) { p.y = -20; p.x = rand(0, w); }
        ctx.save();
        ctx.translate(x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------ */
  /* Garden (procedural SVG flowers)                                     */
  /* ------------------------------------------------------------------ */
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };

  const PETAL_SETS = [
    { fill: '#f7a8b8', edge: '#e48499', inner: '#fcd3dc' }, // pink
    { fill: '#fbc4a6', edge: '#ee9f7c', inner: '#fde0cf' }, // peach
    { fill: '#cdb4f0', edge: '#a98ad8', inner: '#e7dafb' }, // lavender
    { fill: '#fff8f0', edge: '#e9d6cc', inner: '#ffffff' }, // cream
    { fill: '#e8798f', edge: '#c9566f', inner: '#f6aebb' }, // rose
  ];

  // x, height, lean (viewBox units, ground at y=700). Tall at the sides, short bouquet in front.
  const LAYOUT = [
    [40, 430, 30], [120, 520, 18], [205, 380, 40], [285, 260, 30], [165, 250, -10],
    [960, 440, -30], [880, 530, -18], [795, 370, -40], [715, 250, -28], [835, 240, 12],
    [395, 120, 10], [455, 90, -6], [520, 130, 8], [585, 95, -10], [640, 120, -14], [345, 70, 4], [690, 75, -4],
  ];

  function petalPath(r, w) {
    return `M0 0 C ${w} ${-r * 0.3}, ${w} ${-r * 0.9}, 0 ${-r} C ${-w} ${-r * 0.9}, ${-w} ${-r * 0.3}, 0 0Z`;
  }

  function grow(node, keyframes, opts) {
    if (reduceMotion) return;
    node.animate(keyframes, { fill: 'backwards', easing: SPRING, ...opts });
  }

  function buildFlower(x, h, lean, delay, parent = garden) {
    const set = pick(PETAL_SETS);
    const short = h < 200;
    const type = short ? pick(['daisy', 'cosmos', 'tulip']) : pick(['cosmos', 'cosmos', 'daisy', 'tulip']);
    const size = short ? rand(26, 36) : rand(34, 48);

    const root = el('g', { transform: `translate(${x} 700)` }, parent);
    const flower = el('g', { class: 'flower' }, root);
    flower.addEventListener('animationend', () => flower.classList.remove('wiggle'));
    flower.addEventListener('click', () => flower.classList.add('wiggle'));

    // stem
    const cx = lean * 0.2, cy = -h * 0.55;
    const stem = el('path', {
      d: `M0 0 Q ${cx} ${cy} ${lean} ${-h}`,
      fill: 'none', stroke: '#7fa27e', 'stroke-width': short ? 4 : 5, 'stroke-linecap': 'round',
    }, flower);
    const stemMs = short ? 700 : 1200;
    if (!reduceMotion) {
      const len = stem.getTotalLength();
      stem.style.strokeDasharray = len;
      stem.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }],
        { duration: stemMs, delay, easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    }

    // leaves along the stem (quadratic bezier point)
    const qp = (t) => [2 * (1 - t) * t * cx + t * t * lean, 2 * (1 - t) * t * cy + t * t * -h];
    const leafCount = short ? 1 : 2;
    for (let i = 0; i < leafCount; i++) {
      const t = short ? 0.4 : 0.3 + i * 0.25;
      const [lx, ly] = qp(t);
      const side = i % 2 ? -1 : 1;
      const g = el('g', { transform: `translate(${lx} ${ly}) rotate(${side > 0 ? -35 : -145})` }, flower);
      const s = short ? 0.6 : 1;
      const leaf = el('path', {
        class: 'leaf',
        d: `M0 0 C ${12 * s} ${-14 * s}, ${36 * s} ${-14 * s}, ${48 * s} 0 C ${36 * s} ${10 * s}, ${12 * s} ${10 * s}, 0 0Z`,
        fill: '#9bbf98', stroke: '#7fa27e', 'stroke-width': 1,
      }, g);
      grow(leaf, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 700, delay: delay + stemMs * t });
    }

    const head = el('g', { transform: `translate(${lean} ${-h})` }, flower);
    buildHead(head, type, size, set, delay + stemMs - 120);
    return root;
  }

  function buildHead(head, type, size, set, bloomAt) {
    if (type === 'tulip') {
      const parts = [[-22, set.edge], [22, set.edge], [0, set.fill]];
      parts.forEach(([rot, fill], i) => {
        const g = el('g', { transform: `rotate(${rot})` }, head);
        const p = el('path', { class: 'petal', d: petalPath(size * 1.05, size * 0.5), fill, stroke: set.edge, 'stroke-width': 1 }, g);
        grow(p, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 800, delay: bloomAt + i * 90 });
      });
      return;
    }

    const layers = type === 'daisy'
      ? [{ n: 14, r: size, w: size * 0.18, fill: set.fill, off: 0 }]
      : [{ n: 8, r: size, w: size * 0.42, fill: set.fill, off: 0 }, { n: 8, r: size * 0.62, w: size * 0.3, fill: set.inner, off: 22.5 }];

    let k = 0;
    for (const L of layers) {
      for (let i = 0; i < L.n; i++) {
        const g = el('g', { transform: `rotate(${L.off + (360 / L.n) * i})` }, head);
        const p = el('path', { class: 'petal', d: petalPath(L.r, L.w), fill: L.fill, stroke: set.edge, 'stroke-width': 1 }, g);
        grow(p, [{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'scale(1) rotate(0deg)' }],
          { duration: 750, delay: bloomAt + k++ * 35 });
      }
    }
    const center = el('circle', { class: 'bud', r: size * 0.24, fill: '#f3c35f', stroke: '#d9a23d', 'stroke-width': 1.5 }, head);
    grow(center, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 600, delay: bloomAt + k * 35 });
  }

  const planted = [];
  function plant(e) {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(garden.getScreenCTM().inverse());
    planted.push(buildFlower(Math.max(20, Math.min(980, pt.x)), Math.max(60, Math.min(560, 700 - pt.y)), rand(-20, 20), 0));
    if (planted.length > 25) planted.shift().remove();
    navigator.vibrate?.(8);
  }

  function buildGarden() {
    garden.replaceChildren();
    planted.length = 0;
    LAYOUT.forEach(([x, h, lean], i) => buildFlower(x, h, lean, 150 + i * 110 + rand(0, 120)));
  }

  /* ------------------------------------------------------------------ */
  /* Sweater: designed on a tiny grid, then knitted stitch by stitch      */
  /* ------------------------------------------------------------------ */
  const COLS = 96, ROWS = 92;
  const THEMES = {
    rose:     { body: '#d98a9b', rib: '#b9566f', cream: '#fff4e8', accent: '#8fae8e' },
    lavender: { body: '#b7a2dd', rib: '#8e74c2', cream: '#fff6ee', accent: '#f3b5c4' },
    sage:     { body: '#9dbb98', rib: '#6f936b', cream: '#fffaf0', accent: '#e89aac' },
    cocoa:    { body: '#a7735f', rib: '#7d5040', cream: '#fbefe1', accent: '#e7b9a3' },
    midnight: { body: '#3d4a73', rib: '#2a3354', cream: '#fdf3e6', accent: '#e9a1b2' },
  };
  let yarn = THEMES.rose;

  const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
  const DIAMOND = ['..X..', '.XXX.', 'XXXXX', '.XXX.', '..X..'];

  function sweaterPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(36, 6);
    ctx.quadraticCurveTo(48, 17, 60, 6);
    ctx.lineTo(74, 11); ctx.lineTo(91, 64); ctx.lineTo(79, 68); ctx.lineTo(72, 36);
    ctx.lineTo(72, 88); ctx.lineTo(24, 88); ctx.lineTo(24, 36);
    ctx.lineTo(17, 68); ctx.lineTo(5, 64); ctx.lineTo(22, 11);
    ctx.closePath();
  }

  function stamp(ctx, bitmap, x0, y0, color) {
    ctx.fillStyle = color;
    bitmap.forEach((row, y) => [...row].forEach((ch, x) => ch === 'X' && ctx.fillRect(x0 + x, y0 + y, 1, 1)));
  }

  // Pick the biggest font that fits the chest, trying 1 line then a balanced 2-line split.
  function fitName(ctx, name) {
    const options = [[name]];
    const words = name.split(' ');
    if (words.length > 1) {
      let best = null;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
        const diff = Math.abs(a.length - b.length);
        if (!best || diff < best.diff) best = { lines: [a, b], diff };
      }
      options.push(best.lines);
    }
    let winner = { lines: [name], size: 7 };
    for (const lines of options) {
      for (let size = 17; size >= 7; size--) {
        ctx.font = `800 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
        const fits = lines.every((l) => ctx.measureText(l).width <= 44) && lines.length * size * 1.05 <= 34;
        if (fits) { if (size > winner.size) winner = { lines, size }; break; }
      }
    }
    return winner;
  }

  function designGrid(name) {
    const c = document.createElement('canvas');
    c.width = COLS; c.height = ROWS;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    sweaterPath(ctx);
    ctx.fillStyle = yarn.body;
    ctx.fill();
    ctx.save();
    ctx.clip();

    // Fair Isle bands
    for (let x = 0; x < COLS; x += 2) { ctx.fillStyle = yarn.cream; ctx.fillRect(x, 19, 1, 1); ctx.fillRect(x + 1, 29, 1, 1); }
    for (let x = 1; x < COLS; x += 10) stamp(ctx, HEART, x, 21, yarn.cream);
    for (let x = 0; x < COLS; x += 2) { ctx.fillStyle = yarn.accent; ctx.fillRect(x, 72, 1, 1); ctx.fillRect(x + 1, 80, 1, 1); }
    for (let x = 2; x < COLS; x += 8) stamp(ctx, DIAMOND, x, 74, yarn.accent);

    // ribbing: hem, cuffs, neckline
    ctx.strokeStyle = yarn.rib;
    ctx.lineCap = 'butt';
    ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(20, 88); ctx.lineTo(76, 88); ctx.stroke();
    ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(5, 64); ctx.lineTo(17, 68); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(91, 64); ctx.lineTo(79, 68); ctx.stroke();
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(36, 6); ctx.quadraticCurveTo(48, 17, 60, 6); ctx.stroke();

    ctx.restore();

    // the name, on its own mask so its soft edges can't snap to the accent yarn
    const m = document.createElement('canvas');
    m.width = COLS; m.height = ROWS;
    const mctx = m.getContext('2d', { willReadFrequently: true });
    const { lines, size } = fitName(mctx, name);
    mctx.font = `800 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    mctx.fillStyle = '#000';
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';
    const lh = size * 1.05;
    lines.forEach((l, i) => mctx.fillText(l, 48, 51 + (i - (lines.length - 1) / 2) * lh));
    const mask = mctx.getImageData(0, 0, COLS, ROWS).data;

    // snap every cell to a yarn colour (or empty)
    const palette = Object.values(yarn).map((hex) => [
      parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), hex,
    ]);
    const data = ctx.getImageData(0, 0, COLS, ROWS).data;
    const grid = new Array(COLS * ROWS);
    for (let i = 0; i < grid.length; i++) {
      const o = i * 4;
      if (data[o + 3] < 128) { grid[i] = null; continue; }
      let best = null, bd = Infinity;
      for (const [r, g, b, hex] of palette) {
        const d = (data[o] - r) ** 2 + (data[o + 1] - g) ** 2 + (data[o + 2] - b) ** 2;
        if (d < bd) { bd = d; best = hex; }
      }
      grid[i] = mask[o + 3] >= 128 ? yarn.cream : best;
    }
    return grid;
  }

  const shade = (hex, amt) => {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(v + amt)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  };

  // One pre-rendered "V" stitch per colour, slightly taller than its cell so rows overlap like real knit.
  function makeSprites(cw, ch) {
    const sprites = {};
    for (const hex of Object.values(yarn)) {
      const s = document.createElement('canvas');
      s.width = Math.ceil(cw); s.height = Math.ceil(ch * 1.5);
      const x = s.getContext('2d');
      const grad = x.createLinearGradient(0, 0, 0, s.height);
      grad.addColorStop(0, shade(hex, 28));
      grad.addColorStop(0.55, hex);
      grad.addColorStop(1, shade(hex, -34));
      x.fillStyle = grad;
      x.strokeStyle = shade(hex, -48);
      x.lineWidth = Math.max(0.5, cw * 0.06);
      for (const side of [-1, 1]) {
        x.beginPath();
        x.ellipse(cw * (0.5 + side * 0.2), ch * 0.75, cw * 0.26, ch * 0.62, side * 0.5, 0, Math.PI * 2);
        x.fill();
        x.stroke();
      }
      sprites[hex] = s;
    }
    return sprites;
  }

  const knit = { grid: null, rowsDone: 0, k: null };

  // Resizing the canvas clears it, so callers redraw finished rows after this.
  function sizeSweater() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    sweater.width = Math.round(sweater.clientWidth * dpr);
    sweater.height = Math.round(sweater.clientHeight * dpr);
    const cw = sweater.width / COLS, ch = sweater.height / ROWS;
    knit.k = { ctx: sweater.getContext('2d'), cw, ch, sprites: makeSprites(cw, ch) };
    return knit.k;
  }

  function drawRow(k, row) {
    const y = ROWS - 1 - row; // knit bottom-up
    for (let x = 0; x < COLS; x++) {
      const hex = knit.grid[y * COLS + x];
      if (hex) k.ctx.drawImage(k.sprites[hex], x * k.cw, (y - 0.5) * k.ch);
    }
  }

  function redrawSweater() {
    if (!knit.grid) return;
    const k = sizeSweater();
    for (let r = 0; r < knit.rowsDone; r++) drawRow(k, r);
  }

  function knitSweater(name, id, duration) {
    knit.grid = designGrid(name);
    knit.rowsDone = 0;
    const k = sizeSweater();
    k.ctx.clearRect(0, 0, sweater.width, sweater.height);

    return new Promise((resolve) => {
      if (reduceMotion) {
        for (let r = 0; r < ROWS; r++) drawRow(k, r);
        knit.rowsDone = ROWS;
        return resolve();
      }
      const start = performance.now();
      const step = () => {
        if (id !== runId) return resolve();
        const target = Math.min(ROWS, Math.ceil(((performance.now() - start) / duration) * ROWS));
        while (knit.rowsDone < target) drawRow(knit.k, knit.rowsDone++); // knit.k is swapped on resize
        knit.rowsDone < ROWS ? requestAnimationFrame(step) : resolve();
      };
      requestAnimationFrame(step);
    });
  }

  let resizeTimer;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(redrawSweater, 150);
  });

  /* ------------------------------------------------------------------ */
  /* Name letters                                                        */
  /* ------------------------------------------------------------------ */
  function writeName(name) {
    giftName.replaceChildren();
    giftName.setAttribute('aria-label', name);
    graphemes(name).forEach((g, i) => {
      const s = document.createElement('span');
      s.className = 'ch';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = g === ' ' ? ' ' : g;
      s.style.animationDelay = `${300 + i * 90}ms`;
      giftName.appendChild(s);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Music                                                               */
  /* ------------------------------------------------------------------ */
  function setPlaying(on) { musicBtn.setAttribute('aria-pressed', String(on)); }

  function fadeIn(audio, to = 0.8, ms = 2500) {
    audio.volume = 0;
    const t0 = performance.now();
    const f = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      audio.volume = to * p;
      if (p < 1 && !audio.paused) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }

  function playSong() {
    if (!song) return;
    musicBtn.hidden = false;
    if (!song.paused) return;
    song.play().then(() => { setPlaying(true); fadeIn(song); }).catch(() => setPlaying(false));
  }

  if (song) {
    musicBtn.addEventListener('click', () => {
      if (song.paused) playSong();
      else { song.pause(); setPlaying(false); }
    });
    song.addEventListener('error', () => { musicBtn.hidden = true; });
  }

  /* ------------------------------------------------------------------ */
  /* Sparkle burst on tap                                                */
  /* ------------------------------------------------------------------ */
  let sparks = 0;
  function burst(x, y, n = 8) {
    if (reduceMotion || sparks > 60) return;
    const colors = ['#e48499', '#f7a8b8', '#b9566f', '#cdb4f0', '#fbc4a6'];
    for (let i = 0; i < n; i++) {
      const s = el('svg', { class: 'spark', viewBox: '0 0 24 24', 'aria-hidden': 'true' });
      el('path', {
        d: Math.random() < 0.5
          ? 'M12 21s-7-4.4-9.3-8.9C1 8.7 3.2 5 6.7 5c2 0 3.3 1 5.3 3 2-2 3.3-3 5.3-3 3.5 0 5.7 3.7 4 7.1C19 16.6 12 21 12 21z'
          : 'M12 2C17 7 17 17 12 22 7 17 7 7 12 2z',
        fill: pick(colors),
      }, s);
      s.style.left = `${x - 10}px`;
      s.style.top = `${y - 10}px`;
      document.body.appendChild(s);
      sparks++;
      const a = (Math.PI * 2 * i) / n + rand(-0.3, 0.3);
      const d = rand(50, 110);
      s.animate([
        { transform: 'translate(0,0) scale(0.4)', opacity: 1 },
        { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - 30}px) scale(1) rotate(${rand(-40, 40)}deg)`, opacity: 0 },
      ], { duration: rand(800, 1200), easing: 'cubic-bezier(0.22,1,0.36,1)' }).onfinish = () => { s.remove(); sparks--; };
    }
  }

  /* ------------------------------------------------------------------ */
  /* Flow                                                                */
  /* ------------------------------------------------------------------ */
  function showToast(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => { toast.hidden = true; }, 2400);
  }

  async function openGift(name) {
    const id = ++runId;
    currentName = name;
    document.title = `For ${name}`;
    history.replaceState(null, '', giftUrl(name, giftMsg, giftFrom).search);

    intro.classList.add('leaving');
    await new Promise((r) => setTimeout(r, reduceMotion ? 0 : 500));
    if (id !== runId) return;
    intro.hidden = true;
    gift.hidden = false;
    gift.classList.remove('done');

    writeName(name);
    buildGarden();
    await knitSweater(name, id, 4200);
    if (id !== runId) return;
    gift.classList.add('done');
    const r = sweater.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, 14);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = cleanName(input.value);
    if (!name) {
      error.hidden = false;
      input.focus();
      input.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 300 });
      return;
    }
    error.hidden = true;
    playSong(); // must run inside the click/submit gesture for autoplay rules
    openGift(name);
  });

  input.addEventListener('input', () => { error.hidden = true; });

  $('again').addEventListener('click', () => {
    runId++;
    gift.hidden = true;
    intro.hidden = false;
    intro.classList.remove('leaving');
    input.value = currentName;
    input.select();
  });

  /* ---------- letter ---------- */
  const letter = $('letter');
  const letterText = $('letterText');
  $('envelope').addEventListener('click', () => {
    const text = giftMsg || nextLine();
    letter.querySelector('.letter-sig').textContent = signature();
    letter.showModal();
    letterText.setAttribute('aria-label', text);
    if (reduceMotion) { letterText.textContent = text; return; }
    const chars = graphemes(text);
    let i = 0;
    letterText.textContent = '';
    clearInterval(letterText.t);
    letterText.t = setInterval(() => {
      letterText.textContent += chars[i++];
      if (i >= chars.length) clearInterval(letterText.t);
    }, 38);
  });

  /* ---------- yarn colours ---------- */
  const swatches = document.querySelectorAll('.swatch');
  swatches.forEach((b) => {
    b.style.background = `linear-gradient(135deg, ${THEMES[b.dataset.theme].body} 50%, ${THEMES[b.dataset.theme].cream} 50%)`;
    b.addEventListener('click', async () => {
      if (yarn === THEMES[b.dataset.theme]) return;
      yarn = THEMES[b.dataset.theme];
      swatches.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      const id = ++runId;
      await knitSweater(currentName, id, 1800);
      if (id === runId) gift.classList.add('done');
    });
  });

  /* ---------- share a new one ---------- */
  const maker = $('maker');
  const makerName = $('makerName');
  const makerMsg = $('makerMsg');
  const makerError = $('makerError');

  async function shareUrl(url, title) {
    try {
      if (navigator.share) { await navigator.share({ title, text: 'Something made just for you. Turn your sound on.', url }); return; }
      await navigator.clipboard.writeText(url);
      showToast('Link copied. Send it to them.');
    } catch (err) {
      if (err && err.name === 'AbortError') return; // user closed the share sheet
      window.prompt('Copy this link:', url);
    }
  }

  $('share').addEventListener('click', () => {
    makerError.hidden = true;
    maker.showModal();
    makerName.focus();
  });
  maker.querySelector('[data-close]').addEventListener('click', () => maker.close());
  // click on the backdrop closes either sheet
  [maker, letter].forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  $('makerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = cleanName(makerName.value);
    if (!name) { makerError.hidden = false; makerName.focus(); return; }
    maker.close();
    shareUrl(giftUrl(name, cleanMsg(makerMsg.value), cleanName($('makerFrom').value)).href, `For ${name}`);
  });

  /* ---------- save as photo (1080x1350, Instagram portrait) ---------- */
  async function savePhoto() {
    const W = 1080, H = 1350;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#fdf4f1'); bg.addColorStop(1, '#f4d3da');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);

    const sw = 780, sh = (sw * ROWS) / COLS;
    x.save();
    x.shadowColor = 'rgba(120,50,70,0.25)'; x.shadowBlur = 50; x.shadowOffsetY = 30;
    x.drawImage(sweater, (W - sw) / 2, H - 60 - sh, sw, sh);
    x.restore();

    const svg = garden.cloneNode(true);
    svg.setAttribute('xmlns', SVG_NS); svg.setAttribute('width', '1000'); svg.setAttribute('height', '700');
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await img.decode();
    x.drawImage(img, 0, H - 20 - W * 0.7, W, W * 0.7);

    await Promise.all([document.fonts.load('600 150px "Dancing Script"'), document.fonts.load('italic 400 40px Fraunces')]).catch(() => {});
    x.textAlign = 'center';
    x.fillStyle = '#8a6670';
    x.font = 'italic 400 40px Fraunces, Georgia, serif';
    x.fillText('for', W / 2, 200);
    let size = 150;
    do { x.font = `600 ${size}px "Dancing Script", cursive`; size -= 6; } while (x.measureText(currentName).width > W - 120 && size > 60);
    x.fillStyle = '#b9566f';
    x.fillText(currentName, W / 2, 340);
    if (song) {
      x.fillStyle = '#8a6670';
      x.font = 'italic 400 34px Fraunces, Georgia, serif';
      x.fillText(`${musicBtn.querySelector('.music-title').textContent}`, W / 2, 420);
    }

    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sweater-for-${currentName.replace(/\s+/g, '-')}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return url;
  }

  const saveBtn = $('save');
  saveBtn.addEventListener('click', async () => {
    if (saveBtn.disabled) return;
    saveBtn.disabled = true;
    try {
      celebrate(await savePhoto());
    } catch {
      showToast("Couldn't save. Try a screenshot instead.");
    } finally {
      saveBtn.disabled = false;
    }
  });

  /* ---------- the big thank-you moment after download ---------- */
  const yay = $('yay');
  const yayLine = $('yayLine');

  function showLine(text) {
    yayLine.replaceChildren();
    yayLine.setAttribute('aria-label', text);
    text.split(' ').forEach((w, i) => {
      const s = document.createElement('span');
      s.className = 'w';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = w;
      s.style.animationDelay = `${500 + i * 70}ms`;
      yayLine.append(s, ' ');
    });
  }

  function celebrate(url) {
    $('yayImg').src = url;
    $('yayCap').textContent = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    yay.querySelector('.yay-sig').textContent = signature();
    showLine(nextLine());
    yay.showModal();
    confetti();
    bloomBackground();
    yay.addEventListener('close', () => URL.revokeObjectURL(url), { once: true });
  }

  // Behind the celebration: a garden grows from the bottom, and flower heads keep blooming and fading.
  function bloomBackground() {
    const yg = $('yayGarden');
    yg.replaceChildren();
    // viewBox matches the screen's shape so the garden spans the full width without stretching
    const vw = Math.max(400, (700 * yg.clientWidth) / yg.clientHeight);
    yg.setAttribute('viewBox', `0 0 ${vw} 700`);
    const n = Math.max(14, Math.min(40, Math.round(vw / 45)));
    const mid = Math.min(vw * 0.26, 380); // keep the middle low so the message stays readable
    const xs = Array.from({ length: n }, (_, i) => 20 + i * ((vw - 40) / (n - 1)) + rand(-15, 15)).sort(() => Math.random() - 0.5);
    xs.forEach((x, i) => {
      const center = Math.abs(x - vw / 2) < mid;
      buildFlower(x, center ? rand(90, 200) : rand(220, 560), rand(-30, 30), 150 + i * (1800 / n), yg);
    });

    const bg = $('yayBloom');
    bg.replaceChildren();
    const w = bg.clientWidth, h = bg.clientHeight;
    bg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const addHead = (delay) => {
      const g = el('g', { transform: `translate(${rand(20, w - 20)} ${rand(20, h * 0.7)}) rotate(${rand(0, 360)})` }, bg);
      buildHead(g, pick(['daisy', 'cosmos', 'cosmos']), rand(16, 34), pick(PETAL_SETS), delay);
      return g;
    };
    if (reduceMotion) { for (let i = 0; i < 10; i++) addHead(0); return; }

    clearInterval(bloomBackground.t);
    bloomBackground.t = setInterval(() => {
      if (!yay.open) return clearInterval(bloomBackground.t);
      if (bg.childElementCount > 22) return;
      const g = addHead(0);
      // live a few seconds, then fade away
      g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, delay: rand(3200, 5200), fill: 'forwards' })
        .onfinish = () => g.remove();
    }, 420);
  }

  $('yayNext').addEventListener('click', () => {
    showLine(nextLine());
    const r = $('yayNext').getBoundingClientRect();
    burst(r.left + r.width / 2, r.top, 10);
  });

  // Two cannons from the bottom corners, hearts + petals + dots, then gravity.
  function confetti() {
    if (reduceMotion) return;
    const c = $('confetti');
    const ctx = c.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr; c.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = ['#e48499', '#f7a8b8', '#b9566f', '#cdb4f0', '#fbc4a6', '#8fae8e', '#f3c35f'];
    const heart = new Path2D('M0 3.5C-1.8 1-4.5 1.2-4.5 -1.2-4.5 -3 -2.6 -4.2-1 -3.2L0 -2.3 1 -3.2C2.6 -4.2 4.5 -3 4.5 -1.2 4.5 1.2 1.8 1 0 3.5z');
    const parts = [];
    for (let i = 0; i < 170; i++) {
      const left = i % 2 === 0;
      const a = (left ? -Math.PI / 3 : (-2 * Math.PI) / 3) + rand(-0.35, 0.35);
      const v = rand(11, 19) * Math.min(1.35, h / 800 + 0.45);
      parts.push({
        x: left ? 0 : w, y: h, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        r: rand(4, 8), rot: rand(0, 6), vr: rand(-0.2, 0.2), kind: i % 3, color: pick(colors), delay: i < 120 ? 0 : 25,
      });
    }
    let frame = 0;
    const tick = () => {
      if (!yay.open) return ctx.clearRect(0, 0, w, h);
      frame++;
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of parts) {
        if (frame < p.delay) { alive++; continue; }
        p.vy += 0.22; p.vx *= 0.99; p.vy *= 0.99;
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (p.y > h + 20) continue;
        alive++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.kind === 0) { ctx.scale(p.r / 4, p.r / 4); ctx.fill(heart); }
        else if (p.kind === 1) { ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.5, 0, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); }
        ctx.restore();
      }
      if (alive) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  sweater.addEventListener('click', () => {
    sweater.classList.remove('hug');
    void sweater.offsetWidth; // restart the CSS animation
    sweater.classList.add('hug');
  });

  gift.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, dialog')) return;
    burst(e.clientX, e.clientY);
    if (!e.target.closest('.sweater, .flower, .swatches, .envelope')) plant(e);
  });

  startPetals();
  if (!document.body.dataset.name) input.focus({ preventScroll: true });
})();
