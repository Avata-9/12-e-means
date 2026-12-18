import { seq } from './presentation.js';
const M = 720,
  E = 6,
  cap = (n, a, b) => Math.max(a, Math.min(n, b)),
  round = (v, p = 4) => v.toFixed(p),
  vec = (p, d = 3) => `(${round(p[0], d)}, ${round(p[1], d)})`;
const plus = (p, q, f = 1, g = 1) => [p[0] * f + q[0] * g, p[1] * f + q[1] * g],
  scale = (p, v) => [p[0] * v, p[1] * v];
function near(p, c) {
  let id = 0,
    d = Infinity;
  for (let j = 0; j < c.length; j++) {
    let a = p[0] - c[j][0],
      b = p[1] - c[j][1],
      v = a * a + b * b;
    if (v < d) {
      id = j;
      d = v;
    }
  }
  return [id, d];
}
function scores(P, c) {
  let s = 0,
    cnt = c.map(() => 0);
  for (let p of P) {
    let [i, v] = near(p, c);
    cnt[i]++;
    s += v;
  }
  return { loss: s / M, cnt, used: cnt.filter(Boolean).length };
}
function experiment(cfg, rev = false) {
  let { K, B, alpha, cos, scene, seed, revive } = cfg;
  if (rev) {
    K = 6;
    scene = 0;
    B = 72;
    alpha = 0.36;
    cos = false;
  }
  let state = seed * 91 + 23;
  const rand = () => (state = (1664525 * state + 1013904223) >>> 0) / 4294967296,
    normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(Math.PI * 2 * rand());
  const hubs = [
    [0.28, 0.29],
    [0.925, 0.19],
    [1.66, 0.28],
    [0.4, 0.75],
    [1.1, 0.7],
    [1.76, 0.78],
  ];
  const cnts = rev
    ? [95, 75, 85, 265, 95, 105]
    : scene === 2
      ? [285, 130, 110, 110, 73, 12]
      : [126, 117, 134, 119, 124, 100];
  let P = [];
  hubs.forEach(([a, b], j) => {
    for (let l = 0; l < cnts[j]; l++) {
      const f = scene === 1 ? 1.48 : 1,
        h = normal(),
        w = normal(),
        sz = rev && j === 3 ? 1.28 : 1;
      P.push([
        cap(a + (0.093 + 0.023 * (j % 2)) * f * sz * h, 0.02, 1.98),
        cap(b + (0.079 * w + (j % 2 ? 0.044 : -0.028) * h) * f, 0.025, 0.975),
      ]);
    }
  });
  const init = [
    [0.16, 0.49],
    [0.72, 0.31],
    [1.44, 0.41],
    [0.61, 0.88],
    [1.29, 0.53],
    [1.9, 0.59],
    [0.98, 0.91],
    [0.41, 0.1],
  ].slice(0, K);
  if (K === 4) init.splice(0, 4, [0.24, 0.43], [1.54, 0.19], [0.55, 0.78], [1.21, 0.64]);
  if (rev)
    init.splice(
      0,
      6,
      [0.28, 0.27],
      [0.925, 0.19],
      [1.66, 0.28],
      [0.4, 0.74],
      [1.28, 0.72],
      [0.051, 0.058],
    );
  if (rev) {
    for (let i = 0; i < P.length; i++)
      if (near(P[i], init)[0] === 5) P[i] = [0.285 + 0.035 * normal(), 0.27 + 0.025 * normal()];
  }
  let batches = M / B,
    T = batches * E,
    frames = [],
    sides = seq(2).map((j) => ({
      c: init.map((p) => p.slice()),
      N: init.map(() => 1),
      S: init.map((p) => p.slice()),
      changes: 0,
      total: 0,
      ema: rev || j === 1,
      restore: rev ? j === 1 : j === 1 && revive,
    })),
    order,
    events = [];
  let cache = init.map(() => [0, 0]),
    counts = init.map(() => 0);
  for (let t = 0; t <= T; t++) {
    let it = (t - 1) % batches;
    if (t && it === 0) {
      order = seq(M);
      for (let i = M - 1; i > 0; i--) {
        let j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      cache = init.map(() => [0, 0]);
      counts = init.map(() => 0);
    }
    let ids = t ? order.slice(it * B, (it + 1) * B) : [],
      weight = cos ? 0.03 + (alpha - 0.03) * 0.5 * (1 + Math.cos((Math.PI * (t - 1)) / (T - 1))) : alpha;
    let pair = sides.map((v, side) => {
      let { c, N, S } = v,
        n = init.map(() => 0),
        s = init.map(() => [0, 0]),
        assign = [],
        ev = [],
        next = c,
        afterN = N,
        afterS = S,
        details = [],
        updated = false;
      for (let i of ids) {
        let j = near(P[i], c)[0];
        assign.push(j);
        n[j]++;
        s[j] = plus(s[j], P[i]);
      }
      if (t && v.ema) {
        updated = true;
        afterN = N.map((a, j) => a * (1 - weight) + n[j] * weight);
        afterS = S.map((a, j) => plus(a, s[j], 1 - weight, weight));
        next = afterS.map((a, j) => (afterN[j] > 1e-12 ? scale(a, 1 / afterN[j]) : c[j]));
        details = next.map((a, j) => ({
          N: N[j],
          S: S[j],
          n: n[j],
          s: s[j],
          N1: afterN[j],
          S1: afterS[j],
          u: a,
        }));
        if (v.restore && t % 5 === 0) {
          let cutoff = afterN.reduce((a, b) => a + b, 0) / (K * 10);
          let dead = seq(K).filter((j) => afterN[j] < cutoff);
          for (let j of dead) {
            const src = afterN.indexOf(Math.max(...afterN)),
              mid = next[src],
              r = afterN[src] / 2;
            const l = [Math.max(0.001, mid[0] - 0.025), mid[1]],
              h = [Math.min(1.999, mid[0] + 0.025), mid[1]];
            ev.push({ t, j, src, cutoff, old: afterN[j], mass: r * 2, mid, l, h, from: next[j] });
            next[j] = h;
            next[src] = l;
            afterN[j] = r;
            afterN[src] = r;
            afterS[j] = scale(h, r);
            afterS[src] = scale(l, r);
          }
        }
      } else if (t) {
        for (let j = 0; j < K; j++) {
          counts[j] += n[j];
          cache[j] = plus(cache[j], s[j]);
        }
        if (it === batches - 1) {
          updated = true;
          next = c.map((a, j) => (counts[j] ? scale(cache[j], 1 / counts[j]) : a));
        }
      }
      v.c = next;
      v.N = afterN;
      v.S = afterS;
      v.changes += +updated;
      v.total += ev.length;
      if (side === 1) events.push(...ev);
      return {
        c: next,
        pre: c,
        N: afterN,
        S: afterS,
        details,
        n,
        s,
        assign,
        ev,
        changes: v.changes,
        total: v.total,
        updated,
        ...scores(P, next),
      };
    });
    frames.push({ t, ids, pair, weight: t ? weight : alpha });
  }
  return { P, init, T, K, B, batches, frames, events };
}
function cell(c, j) {
  let p = [
      [0, 0],
      [2, 0],
      [2, 1],
      [0, 1],
    ],
    a = c[j];
  for (let b of c) {
    if (b === a) continue;
    let x = b[0] - a[0],
      y = b[1] - a[1],
      v = (x * (a[0] + b[0]) + y * (a[1] + b[1])) / 2;
    let half = (h) => h[0] * x + h[1] * y - v,
      newp = [];
    for (let i = 0; i < p.length; i++) {
      let l = p[i],
        r = p[(i + 1) % p.length],
        s = half(l),
        t = half(r);
      if (s <= 0) newp.push(l);
      if (s <= 0 != t <= 0) {
        let u = s / (s - t);
        newp.push(plus(l, r, 1 - u, u));
      }
    }
    p = newp;
  }
  return p;
}

function drawBoard(canvas, data, f, side, opt, centers, rev, index) {
  if (!canvas || !canvas.clientWidth || !canvas.clientHeight) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(2, Math.max(1.5, devicePixelRatio || 1)),
    W = Math.round(w * dpr),
    H = Math.round(h * dpr);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const g = canvas.getContext('2d'),
    r = Math.min(w / 2, h),
    ox = (w - 2 * r) / 2,
    oy = (h - r) / 2,
    X = (p) => p[0] * r + ox,
    Y = (p) => p[1] * r + oy,
    u = Math.min(1.35, Math.max(0.67, r / 290));
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const ink = side ? '#c13917' : '#035c50',
    strong = side ? '#ab2c0c' : '#02463e',
    light = side ? '#fa5928' : '#00826b',
    cream = '#faf7ed',
    dark = '#182420',
    a = f.pair[side];
  g.fillStyle = side ? '#f7e9da' : '#e6eee4';
  g.fillRect(0, 0, w, h);
  function stroke(ps, col, width = 1, dash = []) {
    g.beginPath();
    ps.forEach((p, i) => (i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p))));
    g.strokeStyle = col;
    g.lineWidth = width * u;
    g.setLineDash(dash);
    g.stroke();
    g.setLineDash([]);
  }
  function dot(p, size, fill, stroke, lw = 1) {
    g.beginPath();
    g.arc(X(p), Y(p), size * u, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = lw * u;
      g.stroke();
    }
  }
  if (opt.zones)
    centers.forEach((c, j) => {
      const ps = cell(centers, j);
      if (!ps.length) return;
      g.save();
      g.beginPath();
      ps.forEach((p, i) => (i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p))));
      g.closePath();
      g.fillStyle = ink + (j === index ? '10' : j % 3 === 1 ? '07' : '00');
      g.fill();
      g.strokeStyle = ink + '4f';
      g.lineWidth = 0.85 * u;
      g.stroke();
      g.clip();
      if (j === index) {
        g.lineWidth = 0.8 * u;
        g.strokeStyle = ink + '20';
        g.beginPath();
        for (let x = -h; x < w; x += 5 * u) {
          g.moveTo(x, h);
          g.lineTo(x + h, 0);
        }
        g.stroke();
      }
      g.restore();
    });
  // A fine coordinate lattice, not additional samples.
  g.fillStyle = ink + '38';
  for (let i = 1; i < 20; i++)
    for (let j = 1; j < 10; j++) {
      const x = ox + (r * i) / 10,
        y = oy + (r * j) / 10;
      g.fillRect(x - 2, y - 0.4, 4, 0.8);
      g.fillRect(x - 0.4, y - 2, 0.8, 4);
    }
  const now = new Set(f.ids);
  for (let j = 0; j < data.P.length; j++) if (!now.has(j)) dot(data.P[j], 2.56, ink + 'a6');
  if (opt.rays) f.ids.forEach((j, k) => stroke([data.P[j], a.pre[a.assign[k]]], strong + '87', 0.95));
  f.ids.forEach((j) => dot(data.P[j], 3.85, light, cream, 1));
  if (opt.paths)
    centers.forEach((p, j) => {
      let old = data.init[j];
      for (let k = 1; k <= f.t; k++) {
        let step = data.frames[k].pair[side],
          q = k === f.t ? p : step.c[j],
          split = step.ev.some((ev) => ev.j === j);
        if (old[0] !== q[0] || old[1] !== q[1]) {
          stroke([old, q], cream, 4.1, split ? [5, 5] : []);
          stroke([old, q], split ? ink : dark, 1.9, split ? [5, 5] : []);
          if (k > 1 && !split) dot(old, 2.15, dark);
        }
        old = q;
      }
      dot(data.init[j], 5.6, cream, dark, 1.8);
    });
  centers.forEach((p, j) => {
    let sel = index === j;
    if (sel) dot(p, 15.6, '#fff6', dark, 1.4);
    dot(p, sel ? 11 : 9, a.cnt[j] ? dark : '#832424', cream, 1.5);
    g.save();
    g.translate(X(p), Y(p));
    g.scale(u, u);
    g.lineWidth = 2;
    g.strokeStyle = cream;
    g.beginPath();
    g.moveTo(-4.4, 0);
    g.lineTo(4.4, 0);
    g.moveTo(0, -4.4);
    g.lineTo(0, 4.4);
    g.stroke();
    g.restore();
  });
  let p = centers[index],
    x = X(p),
    y = Y(p),
    dx = x > w * 0.72 || (rev && side === 0 && f.t < 5) ? -1 : 1;
  if (x < 100) dx = 1;
  let dy = y < 0.42 * h ? 1 : -1;
  if (!rev && index === 0) dy = y > h * 0.38 && y < h * 0.64 ? 1 : -1;
  if (y < 60) dy = 1;
  let len = 44 * u,
    xx = x + dx * len,
    yy = y + dy * len,
    tx = xx + dx * 12 * u,
    ax = tx + (dx > 0 ? 0 : -39 * u);
  g.beginPath();
  g.moveTo(x + dx * 11 * u, y + dy * 11 * u);
  g.lineTo(xx, yy);
  g.lineTo(tx, yy);
  g.strokeStyle = dark;
  g.lineWidth = 1.25 * u;
  g.stroke();
  g.fillStyle = dark;
  g.fillRect(ax, yy - 11 * u, 39 * u, 22 * u);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fffaf1';
  g.font = `bold ${13 * u}px Inter,Arial`;
  g.fillText('C' + (index + 1), ax + 19.5 * u, yy + 0.7 * u);
}

export { M, cap, round, vec, plus, near, experiment, drawBoard };
