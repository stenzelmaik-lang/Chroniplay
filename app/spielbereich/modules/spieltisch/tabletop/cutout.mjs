/**
 * Cuts a figure out of its picture. Pure arithmetic on pixels, without network or outside services.
 * Runs in a worker so the table never stalls, and just the same in the tests.
 * 1. A picture that is already cut out only gets a clean edge. 2. Otherwise the backdrop is learned, first from the
 * border of the picture, then from the picture itself, and the figure is separated by the smallest cut. 3. The edge is
 * computed finely at full size. The score at the end says how good it is: nothing doubtful is passed off as finished.
 */
const HEIGHT = 900;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), min = Math.min, max = Math.max;
/* Picture and colour */
/** Shrinks by area. Alpha weights the colours, so transparent pixels never bleed in. */
export function shrink(d, w, h, W, H) {
 const o = new Float32Array(W * H * 4);
 for (let Y = 0; Y < H; Y++) {
  const y0 = Math.floor(Y * h / H), y1 = max(y0 + 1, Math.floor((Y + 1) * h / H));
  for (let X = 0; X < W; X++) {
   const x0 = Math.floor(X * w / W), x1 = max(x0 + 1, Math.floor((X + 1) * w / W)); let r = 0, g = 0, b = 0, a = 0, n = 0;
   for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * w + x) * 4, k = d[i + 3]; r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; a += k; n++;
   }
   const i = (Y * W + X) * 4, k = a || 1; o[i] = r / k; o[i + 1] = g / k; o[i + 2] = b / k; o[i + 3] = a / n;
  }
 }
 return o;
}
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }), cubic = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
/** Colours in which equal distances also look equal (CIELAB). */
function toLab(d, n) {
 const o = new Float32Array(n * 3);
 for (let i = 0; i < n; i++) {
  const r = LINEAR[d[i * 4] | 0], g = LINEAR[d[i * 4 + 1] | 0], b = LINEAR[d[i * 4 + 2] | 0], x = cubic((.4124 * r + .3576 * g + .1805 * b) / .9505), y = cubic(.2126 * r + .7152 * g + .0722 * b), z = cubic((.0193 * r + .1192 * g + .9505 * b) / 1.089);
  o[i * 3] = 116 * y - 16; o[i * 3 + 1] = 500 * (x - y); o[i * 3 + 2] = 200 * (y - z);
 }
 return o;
}
const inside = (i, n) => i < 0 ? 0 : i >= n ? n - 1 : i;
const colorDistance = (L, i, j) => Math.hypot(L[i * 3] - L[j * 3], L[i * 3 + 1] - L[j * 3 + 1], L[i * 3 + 2] - L[j * 3 + 2]);
/* Smallest cut (Boykov and Kolmogorov) */
/** `cap`: eight neighbours per pixel, d ^ 1 is always the opposite one. `tr`: above zero pulls to the figure, below to the backdrop. Whole numbers, so nothing gets stuck. */
export function minCut(n, off, cap, tr) {
 const tree = new Uint8Array(n), parent = new Int8Array(n).fill(-1), stamp = new Int32Array(n), reach = new Int32Array(n), queued = new Uint8Array(n), ring = new Int32Array(n + 1), ROOT = 8, ORPHAN = 9, FAR = 1e9;
 let head = 0, tail = 0, clock = 0, current = -1; const orphans = [];
 const wake = i => { if (!queued[i]) { queued[i] = 1; ring[tail] = i; tail = tail === n ? 0 : tail + 1; } };
 for (let i = 0; i < n; i++) if (tr[i]) { tree[i] = tr[i] > 0 ? 1 : 2; parent[i] = ROOT; reach[i] = 1; wake(i); }
 while (true) {
  if (current < 0 || !tree[current]) {
   current = -1;
   while (head !== tail) { const i = ring[head]; head = head === n ? 0 : head + 1; queued[i] = 0; if (tree[i]) { current = i; break; } }
   if (current < 0) break;
  }
  const i = current, side = tree[i]; let a = -1, r = 0;
  for (let d = 0; d < 8; d++) {
   const j = i + off[d]; if (!(side === 1 ? cap[i * 8 + d] : j >= 0 && j < n && cap[j * 8 + (d ^ 1)])) continue; const b = tree[j];
   if (!b) {
    tree[j] = side; parent[j] = d ^ 1; stamp[j] = stamp[i]; reach[j] = reach[i] + 1; wake(j);
   } else if (b !== side) { if (side === 1) { a = i; r = d; } else { a = j; r = d ^ 1; } break; } else if (stamp[j] <= stamp[i] && reach[j] > reach[i]) {
    parent[j] = d ^ 1; stamp[j] = stamp[i]; reach[j] = reach[i] + 1;
   }
  }
  clock++;
  if (a < 0) { current = -1; continue; }
  // A path is found: push through as much as its narrowest part allows.
  const b = a + off[r]; let f = cap[a * 8 + r], x = a;
  while (parent[x] !== ROOT) { const e = parent[x]; x += off[e]; f = min(f, cap[x * 8 + (e ^ 1)]); }
  f = min(f, tr[x]); x = b;
  while (parent[x] !== ROOT) { const e = parent[x]; f = min(f, cap[x * 8 + e]); x += off[e]; }
  f = min(f, -tr[x]); cap[a * 8 + r] -= f; cap[b * 8 + (r ^ 1)] += f; x = a;
  while (parent[x] !== ROOT) {
   const e = parent[x], p = x + off[e]; cap[x * 8 + e] += f;
   if (!(cap[p * 8 + (e ^ 1)] -= f)) { parent[x] = ORPHAN; orphans.push(x); }
   x = p;
  }
  if (!(tr[x] -= f)) { parent[x] = ORPHAN; orphans.push(x); }
  x = b;
  while (parent[x] !== ROOT) {
   const e = parent[x], p = x + off[e]; cap[p * 8 + (e ^ 1)] += f;
   if (!(cap[x * 8 + e] -= f)) { parent[x] = ORPHAN; orphans.push(x); }
   x = p;
  }
  if (!(tr[x] += f)) { parent[x] = ORPHAN; orphans.push(x); }
  // Whoever lost the connection looks for a new parent or becomes free.
  while (orphans.length) {
   const o = orphans.pop(), s = tree[o]; let best = -1, shortest = FAR;
   for (let d = 0; d < 8; d++) {
    const j = o + off[d]; if (j < 0 || j >= n || tree[j] !== s || !(s === 1 ? cap[j * 8 + (d ^ 1)] : cap[o * 8 + d]) || parent[j] === ORPHAN) continue; let y = j, l = 0;
    while (true) {
     if (stamp[y] === clock) { l += reach[y]; break; }
     const e = parent[y]; l++;
     if (e === ROOT) { stamp[y] = clock; reach[y] = 1; break; }
     if (e === ORPHAN) { l = FAR; break; }
     y += off[e];
    }
    if (l < FAR) { if (l < shortest) { shortest = l; best = d; } for (y = j; stamp[y] !== clock; y += off[parent[y]]) { stamp[y] = clock; reach[y] = l--; } }
   }
   if (best >= 0) { parent[o] = best; stamp[o] = clock; reach[o] = shortest + 1; continue; }
   for (let d = 0; d < 8; d++) {
    const j = o + off[d]; if (j < 0 || j >= n || tree[j] !== s) continue; if (s === 1 ? cap[j * 8 + (d ^ 1)] : cap[o * 8 + d]) wake(j); const e = parent[j];
    if (e >= 0 && e < ROOT && j + off[e] === o) { parent[j] = ORPHAN; orphans.push(j); }
   }
   tree[o] = 0; parent[o] = -1;
  }
 }
 return tree;
}
/* Colour mixtures */
const CLUSTERS = 5;
/** Learns five colour clouds from the chosen pixels. Returns how badly a colour fits them. */
function learnColors(L, members) {
 const n = members.length, K = min(CLUSTERS, max(1, n >> 3)); if (!n) return () => 60; const m = new Float64Array(K * 3), group = new Uint8Array(n);
 let i0 = 0, farthest = -1;
 for (let k = 0; k < K; k++) {
  if (k) {
   farthest = -1;
   for (let q = 0; q < n; q += max(1, n >> 11)) {
    const i = members[q]; let near = 1e9;
    for (let c = 0; c < k; c++) near = min(near, (L[i * 3] - m[c * 3]) ** 2 + (L[i * 3 + 1] - m[c * 3 + 1]) ** 2 + (L[i * 3 + 2] - m[c * 3 + 2]) ** 2);
    if (near > farthest) { farthest = near; i0 = i; }
   }
  } else i0 = members[n >> 1];
  for (let c = 0; c < 3; c++) m[k * 3 + c] = L[i0 * 3 + c];
 }
 const s = new Float64Array(K * 4);
 for (let r = 0; r < 7; r++) {
  s.fill(0);
  for (let q = 0; q < n; q++) {
   const i = members[q]; let k = 0, near = 1e9;
   for (let c = 0; c < K; c++) {
    const e = (L[i * 3] - m[c * 3]) ** 2 + (L[i * 3 + 1] - m[c * 3 + 1]) ** 2 + (L[i * 3 + 2] - m[c * 3 + 2]) ** 2;
    if (e < near) { near = e; k = c; }
   }
   group[q] = k; s[k * 4]++; for (let c = 0; c < 3; c++) s[k * 4 + 1 + c] += L[i * 3 + c];
  }
  for (let k = 0; k < K; k++) if (s[k * 4]) for (let c = 0; c < 3; c++) m[k * 3 + c] = s[k * 4 + 1 + c] / s[k * 4];
 }
 const C = new Float64Array(K * 6), G = [];
 for (let q = 0; q < n; q++) {
  const i = members[q], k = group[q], x = L[i * 3] - m[k * 3], y = L[i * 3 + 1] - m[k * 3 + 1], z = L[i * 3 + 2] - m[k * 3 + 2]; C[k * 6] += x * x; C[k * 6 + 1] += x * y;
  C[k * 6 + 2] += x * z; C[k * 6 + 3] += y * y; C[k * 6 + 4] += y * z; C[k * 6 + 5] += z * z;
 }
 for (let k = 0; k < K; k++) {
  const N = s[k * 4]; if (N < 4) continue;
  const [a, b, c, d, e, f] = [0, 1, 2, 3, 4, 5].map(q => C[k * 6 + q] / N + ([0, 3, 5].includes(q) ? 2.2 : 0)), A = d * f - e * e, B = c * e - b * f, E = b * e - c * d, det = a * A + b * B + c * E;
  if (!(det > 0)) continue;
  G.push([m[k * 3], m[k * 3 + 1], m[k * 3 + 2], A / det, B / det, E / det, (a * f - c * c) / det, (b * c - a * e) / det, (a * d - b * b) / det, N / n / Math.sqrt(det)]);
 }
 return i => {
  const l = L[i * 3], a = L[i * 3 + 1], b = L[i * 3 + 2]; let p = 0;
  for (const g of G) {
   const x = l - g[0], y = a - g[1], z = b - g[2];
   p += g[9] * Math.exp(-.5 * (x * (g[3] * x + 2 * (g[4] * y + g[5] * z)) + y * (g[6] * y + 2 * g[7] * z) + g[8] * z * z));
  }
  return -Math.log(p + 1e-13);
 };
}
/* Masks */
/** Distance to the nearest pixel with f(i), capped. */
function distanceTo(w, h, f, limit = 99) {
 const n = w * h, d = new Uint8Array(n).fill(limit); for (let i = 0; i < n; i++) if (f(i)) d[i] = 0;
 for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const i = y * w + x; if (x && d[i - 1] + 1 < d[i]) d[i] = d[i - 1] + 1; if (y && d[i - w] + 1 < d[i]) d[i] = d[i - w] + 1;
 }
 for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
  const i = y * w + x; if (x < w - 1 && d[i + 1] + 1 < d[i]) d[i] = d[i + 1] + 1; if (y < h - 1 && d[i + w] + 1 < d[i]) d[i] = d[i + w] + 1;
 }
 return d;
}
/** Connected areas of m === value. */
function regions(m, w, h, value) {
 const n = w * h, id = new Int32Array(n), l = [null], st = new Int32Array(n);
 for (let s = 0; s < n; s++) {
  if (m[s] !== value || id[s]) continue; const k = l.length, F = { n: 0, border: 0, x0: w, x1: 0, y0: h, y1: 0 }; l.push(F); let p = 0; st[p++] = s; id[s] = k;
  while (p) {
   const i = st[--p], x = i % w, y = (i / w) | 0; F.n++; if (!x || !y || x === w - 1 || y === h - 1) F.border++; F.x0 = min(F.x0, x); F.x1 = max(F.x1, x);
   F.y0 = min(F.y0, y); F.y1 = max(F.y1, y);
   if (x && m[i - 1] === value && !id[i - 1]) { id[i - 1] = k; st[p++] = i - 1; }
   if (x < w - 1 && m[i + 1] === value && !id[i + 1]) { id[i + 1] = k; st[p++] = i + 1; }
   if (y && m[i - w] === value && !id[i - w]) { id[i - w] = k; st[p++] = i - w; }
   if (y < h - 1 && m[i + w] === value && !id[i + w]) { id[i + w] = k; st[p++] = i + w; }
  }
 }
 return { id, l };
}
/** Crumbs away, pinholes closed. */
function tidy(m, w, h, small = .04, hole = .0025, isBackdrop = () => false) {
 let { id, l } = regions(m, w, h, 1); if (l.length < 2) return m; const largest = max(...l.slice(1).map(f => f.n));
 for (let i = 0; i < m.length; i++) if (m[i] && l[id[i]].n < largest * small) m[i] = 0; ({ id, l } = regions(m, w, h, 0)); const sum = new Float32Array(l.length);
 for (let i = 0; i < m.length; i++) if (!m[i] && isBackdrop(i)) sum[id[i]]++;
 for (let i = 0; i < m.length; i++) if (!m[i]) {
  const f = l[id[i]]; if (!f.border && (f.n < 5 || f.n < largest * hole && sum[id[i]] < f.n * .8 || f.n < largest * .03 && sum[id[i]] < f.n * .5)) m[i] = 1;
 }
 return m;
}
/* Backdrop */
/** A calm backdrop (studio, gradient, green screen) can be described from the border as one smooth surface. */
function backdropFromBorder(L, w, h) {
 const P = [], b = max(2, Math.round(w * .03)), take = (x, y) => P.push(y * w + x);
 for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (y < b * 1.5 || x < b && y < h * .9 || x >= w - b && y < h * .9) take(x, y);
 const basis = i => {
  const x = (i % w) / w * 2 - 1, y = ((i / w) | 0) / h * 2 - 1; return [1, x, y, x * x, y * y, x * y];
 }, B = P.map(basis), G = new Float64Array(P.length).fill(1), k = [0, 1, 2].map(() => new Float64Array(6));
 const solve = c => {
  const A = Array.from({ length: 6 }, () => new Float64Array(7));
  P.forEach((i, q) => {
   const g = G[q], v = B[q];
   for (let r = 0; r < 6; r++) { for (let s = 0; s < 6; s++) A[r][s] += g * v[r] * v[s]; A[r][6] += g * v[r] * L[i * 3 + c]; }
  });
  for (let r = 0; r < 6; r++) A[r][r] += r > 2 ? P.length * .012 : 1e-6;
  for (let r = 0; r < 6; r++) {
   let p = r; for (let s = r + 1; s < 6; s++) if (Math.abs(A[s][r]) > Math.abs(A[p][r])) p = s; [A[r], A[p]] = [A[p], A[r]]; const v = A[r][r] || 1e-9;
   for (let s = r; s < 7; s++) A[r][s] /= v;
   for (let t = 0; t < 6; t++) if (t !== r) { const f = A[t][r]; if (f) for (let s = r; s < 7; s++) A[t][s] -= f * A[r][s]; }
  }
  return A.map(z => z[6]);
 };
 const medianOf = c => { const l = P.map(i => L[i * 3 + c]).sort((a, z) => a - z); return l[l.length >> 1]; };
 for (let c = 0; c < 3; c++) k[c][0] = medianOf(c); let rest = [];
 const deviation = (i, v) => {
  let d = 0;
  for (let c = 0; c < 3; c++) { let s = -L[i * 3 + c]; for (let r = 0; r < 6; r++) s += k[c][r] * v[r]; d += s * s * (c ? 1 : .5); }
  return Math.sqrt(d);
 };
 for (let r = 0; r < 6; r++) {
  rest = P.map((i, q) => deviation(i, B[q])); const s = [...rest].sort((a, z) => a - z)[rest.length >> 1] * 1.6 + 1.5;
  rest.forEach((x, q) => { G[q] = x < s * 3 ? 1 / (1 + (x / s) ** 2) : 0; });
  for (let c = 0; c < 3; c++) k[c] = solve(c);
 }
 rest = P.map((i, q) => deviation(i, B[q])).sort((a, z) => a - z); const D = new Float32Array(w * h), T = new Float32Array(w * h), C = new Float32Array(w * h);
 let lightness = 0;
 for (let i = 0; i < w * h; i++) {
  const v = basis(i); D[i] = deviation(i, v); let s = -L[i * 3]; for (let r = 0; r < 6; r++) s += k[0][r] * v[r]; T[i] = s; lightness += s + L[i * 3];
  C[i] = Math.sqrt(max(0, D[i] ** 2 - s * s * .5));
 }
 return { D, darker: T, tint: C, lightness: lightness / (w * h), median: rest[rest.length >> 1], most: rest[Math.floor(rest.length * .8)] };
}
/** Floods from the border whatever fits the surface or only gently departs from it (shadow, light cone). */
function flood(L, w, h, F, tight, reach, step) {
 const n = w * h, m = new Uint8Array(n), st = new Int32Array(n); let p = 0;
 const start = i => { if (!m[i] && F.D[i] < tight * 1.3) { m[i] = 1; st[p++] = i; } };
 for (let x = 0; x < w; x++) { start(x); start((h - 1) * w + x); }
 for (let y = 0; y < h; y++) { start(y * w); start(y * w + w - 1); }
 while (p) {
  const i = st[--p], x = i % w, y = (i / w) | 0;
  for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !m[j] && (F.D[j] < tight || F.D[j] < reach && colorDistance(L, i, j) < step)) {
   m[j] = 1; st[p++] = j;
  }
 }
 return m;
}
/** How much edge lies between a pixel and the border? Figures are surrounded by edges. */
function edgeIslands(L, w, h) {
 const n = w * h, d = new Float32Array(n).fill(1e9); for (let x = 0; x < w; x++) d[x] = 0; for (let y = 0; y < h * .85; y++) d[y * w] = d[y * w + w - 1] = 0;
 const visit = (i, j) => { const s = d[j] + max(0, colorDistance(L, i, j) - 1.6) + .02; if (s < d[i]) d[i] = s; };
 for (let r = 0; r < 4; r++) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
   const i = y * w + x; if (x) visit(i, i - 1);
   if (y) { visit(i, i - w); if (x) visit(i, i - w - 1); if (x < w - 1) visit(i, i - w + 1); }
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
   const i = y * w + x; if (x < w - 1) visit(i, i + 1);
   if (y < h - 1) { visit(i, i + w); if (x < w - 1) visit(i, i + w + 1); if (x) visit(i, i + w - 1); }
  }
 }
 return d;
}
/** Where does someone usually stand in a picture? Head at the top in the middle, wider below. */
const usualPose = (u, v) => {
 const half = v < .06 ? .06 : v < .2 ? .1 + (v - .06) * .4 : v < .34 ? .16 + (v - .2) * .9 : .285, a = Math.abs(u - .5) / half;
 return 1 / (1 + Math.exp((a - 1.15) * 5)) * clamp((v - .01) / .05, 0, 1);
};
/* Separating */
const FIXED = 1 << 26;
/** Learning and cutting in turn. `mark`: 0 surely backdrop, 1 rather backdrop, 2 rather figure, 3 surely figure. */
function cutOut(L, w, h, mark, { rounds = 4, prior = null, weight = 0, seam = 46 } = {}) {
 const W = w + 2, n = W * (h + 2), off = [1, -1, W, -W, W + 1, -W - 1, W - 1, 1 - W], cell = i => ((i / w | 0) + 1) * W + i % w + 1, N = w * h; let s = 0, z = 0;
 for (let y = 0; y < h; y += 2) for (let x = 0; x < w - 1; x += 2) {
  const i = y * w + x; s += min(40, colorDistance(L, i, i + 1) ** 2); z++;
  if (y < h - 1) { s += min(40, colorDistance(L, i, i + w) ** 2); z++; }
 }
 const beta = 1 / (2 * max(.8, s / z)), edges = new Int32Array(n * 8);
 for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const i = y * w + x, a = cell(i);
  for (const [d, dx, dy] of [[0, 1, 0], [2, 0, 1], [4, 1, 1], [6, -1, 1]]) {
   const X = x + dx, Y = y + dy; if (X < 0 || X >= w || Y >= h) continue;
   const j = Y * w + X, c = Math.round((seam * Math.exp(-beta * colorDistance(L, i, j) ** 2) + 1.2) / (d > 3 ? 1.414 : 1) * 64);
   edges[a * 8 + d] = edges[(a + off[d]) * 8 + (d ^ 1)] = c;
  }
 }
 const m = Uint8Array.from(mark, x => x > 1 ? 1 : 0); let figure, ground;
 for (let r = 0; r < rounds; r++) {
  const A = [], B = []; for (let i = 0; i < N; i++) (m[i] ? A : B).push(i); if (A.length < 20 || B.length < 20) break; figure = learnColors(L, A);
  ground = learnColors(L, B); const tr = new Int32Array(n);
  for (let i = 0; i < N; i++) tr[cell(i)] = mark[i] === 3 ? FIXED : mark[i] === 0 ? -FIXED : Math.round(clamp(ground(i) - figure(i) + (prior ? weight * prior[i] : 0), -40, 40) * 64);
  const b = minCut(n, off, edges.slice(), tr); let changed = 0;
  for (let i = 0; i < N; i++) { const x = b[cell(i)] === 1 ? 1 : 0; if (x !== m[i]) { m[i] = x; changed++; } }
  if (changed < N * .0004) break;
 }
 return { m, figure, ground };
}
/** Score from 0 to 1: does the cut lie on real edges, and does the area look like a figure? */
function grade(L, m, w, h) {
 const n = w * h; let inner = 0, pairs = 0, sharp = 0, sides = 0, top = 0, bottom = 0, outline = 0; for (let i = 0; i < n; i++) inner += m[i];
 if (!inner) return { score: 0, share: 0, edge: 0, shape: 0, border: 0, bottom: 0 };
 for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const i = y * w + x; if (!m[i]) continue; if (!x || x === w - 1) sides++; if (!y) top++; if (y === h - 1) bottom++;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
   const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h || m[Y * w + X]) continue; outline++;
   const p = clamp(y - dy, 0, h - 1) * w + clamp(x - dx, 0, w - 1), q = clamp(y + dy * 2, 0, h - 1) * w + clamp(x + dx * 2, 0, w - 1); pairs++;
   sharp += clamp((max(colorDistance(L, p, q), colorDistance(L, i, Y * w + X) * 1.3) - 2.5) / 9, 0, 1);
  }
 }
 if (bottom > w * .3) for (const x of [0, w - 1]) {
  // The shoulders of a bust may touch the lower sides, a strip of floor may not.
  let y = h - 1, broad = 0; while (y > h * .4 && m[y * w + x]) y--; const z = max(0, y - Math.round(h * .05)); for (let q = 0; q < w; q++) broad += m[z * w + q];
  if (h - 1 - y > h * .25 || broad > w * .45) sides -= h - 1 - y; else if (h - 1 - y > h * .02) sides += h * .2;
 }
 const edge = pairs ? sharp / pairs : 0, share = inner / n, shape = clamp(1.25 - outline / (Math.sqrt(inner) * 13), 0, 1), { l } = regions(m, w, h, 1), whole = max(...l.slice(1).map(f => f.n)) / inner, border = (sides / (2 * h) * 2.2 + top / w * 1.6);
 const score = clamp((edge - .28) / .5, 0, 1) * clamp((share - .035) / .06, 0, 1) * clamp((.82 - share) / .2, 0, 1) * (.35 + .65 * shape) ** .5 * whole * clamp(1.08 - border, 0, 1);
 return { score: clamp(score, 0, 1), share, edge, shape, border, bottom: bottom / w };
}
/** A cast shadow is darker than the backdrop but has its colour and no hard edge outwards. It is taken off from outside until a real edge comes. */
function withoutShadow(L, m, w, h, F) {
 let y0 = h, y1 = 0, whole = 0;
 for (let i = 0; i < m.length; i++) if (m[i]) { const y = i / w | 0; whole++; if (y < y0) y0 = y; if (y > y1) y1 = y; }
 const from = y0 + (y1 - y0) * .72, o = m.slice(), st = [], kind = i => F.darker[i] > 2.5 && F.tint[i] < 6 && F.D[i] < 34; let removed = 0;
 const visit = (i, j) => { if (o[i] && (i / w | 0) > from && kind(i) && (j < 0 || colorDistance(L, i, j) < 5)) { o[i] = 0; removed++; st.push(i); } };
 for (let y = Math.ceil(from); y < h; y++) for (let x = 0; x < w; x++) {
  const i = y * w + x; if (!m[i]) continue; if (x && !m[i - 1]) visit(i, i - 1); if (x < w - 1 && !m[i + 1]) visit(i, i + 1); if (y < h - 1 && !m[i + w]) visit(i, i + w);
 }
 while (st.length) {
  const i = st.pop(), x = i % w; if (x) visit(i - 1, i); if (x < w - 1) visit(i + 1, i); if (i >= w) visit(i - w, i); if (i + w < m.length) visit(i + w, i);
 }
 if (removed < whole * .004 || removed > whole * .22) return m; tidy(o, w, h, .035, .002, i => F.D[i] < 8);
 return grade(L, o, w, h).edge >= grade(L, m, w, h).edge - .004 ? o : m;
}
/** Looks for the figure in the small picture. */
function findFigure(L, w, h) {
 const n = w * h, F = backdropFromBorder(L, w, h), ways = [], finish = (kind, m, ground) => {
  tidy(m, w, h, .035, .002, ground); const b = grade(L, m, w, h); ways.push({ kind, m, ...b });
 };
 if (F.median < 5) for (const [tight, reach, step] of [[6 + F.median, 24, 1.7], [4 + F.median * .7, 13, 1.1], [9 + F.median, 34, 2.6]]) {
  // Calm backdrop: three floods of different courage, the best one wins.
  const f = flood(L, w, h, F, tight, reach, step); let full = 0; for (let i = 0; i < n; i++) full += f[i]; if (full < n * .12 || full > n * .97) continue;
  const toGround = distanceTo(w, h, i => !f[i], 9), toFigure = distanceTo(w, h, i => f[i], 9), mark = new Uint8Array(n);
  for (let i = 0; i < n; i++) mark[i] = f[i] ? toGround[i] > 3 ? 0 : 1 : toFigure[i] > 4 && F.D[i] > tight ? 3 : F.D[i] < tight * .8 ? 1 : 2;
  const { m } = cutOut(L, w, h, mark, { rounds: 3 }); tidy(m, w, h, .035, .002, i => F.D[i] < tight); finish('calm', withoutShadow(L, m, w, h, F), i => F.D[i] < tight);
 }
 if (!ways.some(x => x.score > .72)) {
  // Busy backdrop: edge islands and the usual pose give a start.
  const d = edgeIslands(L, w, h), s = Float32Array.from(d).sort(), high = s[Math.floor(n * .93)] || 1, prior = new Float32Array(n), value = new Float32Array(n);
  for (let i = 0; i < n; i++) {
   const u = usualPose((i % w + .5) / w, ((i / w | 0) + .5) / h); value[i] = min(1, d[i] / high) * .55 + u * .45; if (u < .04) value[i] *= .5; prior[i] = u * 2 - 1;
  }
  for (const [from, weight] of [[.56, 2.6], [.68, 1.4]]) {
   const mark = new Uint8Array(n), b = max(1, Math.round(w * .018));
   for (let i = 0; i < n; i++) { const x = i % w, y = i / w | 0; mark[i] = x < b || x >= w - b || y < b ? (y > h * .72 && y >= b ? 1 : 0) : value[i] > from ? 2 : 1; }
   const { m } = cutOut(L, w, h, mark, { rounds: 6, prior, weight, seam: 58 }); finish('busy', m);
  }
 }
 const rank = x => x.score + (x.kind === 'calm' ? .06 : 0); ways.sort((a, b) => rank(b) - rank(a)); const b = ways[0]; if (!b) return null; const before = b.m.slice();
 // A note in the hand, the tip of a shoe: small, sharply bounded parts only another way has seen are added.
 for (const o of ways.slice(1)) {
  const t = new Uint8Array(n); let whole = 0;
  for (let i = 0; i < n; i++) { whole += b.m[i]; t[i] = o.m[i] && !b.m[i] ? 1 : 0; }
  const { id, l } = regions(t, w, h, 1), touching = new Float32Array(l.length), free = new Float32Array(l.length), sharp = new Float32Array(l.length);
  for (let i = 0; i < n; i++) if (t[i]) {
   const x = i % w, y = i / w | 0, k = id[i]; if (x < 1 || y < 1 || x > w - 2 || y > h - 2) continue;
   for (const j of [i - 1, i + 1, i - w, i + w]) if (b.m[j]) touching[k]++;
   else if (!t[j]) {
    free[k]++; const p = inside(i * 2 - j, n), q = inside(j * 2 - i, n); sharp[k] += clamp((max(colorDistance(L, p, q), colorDistance(L, i, j) * 1.3) - 2.5) / 9, 0, 1);
   }
  }
  const good = l.map((f, k) => !!f && !f.border && f.n > whole * .0012 && f.n < whole * .06 && touching[k] > 2 && free[k] > 0 && sharp[k] / free[k] > .6 && touching[k] > Math.sqrt(f.n) * .25);
  for (let i = 0; i < n; i++) if (t[i] && good[id[i]]) b.m[i] = 1;
 }
 if (ways[1]) {
  let same = 0, union = 0;
  for (let i = 0; i < n; i++) { same += before[i] & ways[1].m[i]; union += before[i] | ways[1].m[i]; }
  b.agreement = union ? same / union : 0;
 } else b.agreement = 1;
 b.score = b.kind === 'calm' ? b.score * (.76 + .24 * b.agreement) * (F.lightness < 24 ? .88 : 1) * (F.most > 7 ? .7 : 1) : min(.55, b.score * (.4 + .3 * b.agreement));
 /* With a busy backdrop it always stays a suggestion. */
 return { ...b, calm: F.median };
}
/* Fine edge */
/** Box average over r pixels, weighted, for k values per pixel. */
function blur(a, w, h, r, k) {
 const o = new Float32Array(a.length), s = new Float64Array(k);
 for (let y = 0; y < h; y++) {
  s.fill(0); let n = 0;
  for (let x = -r; x < w; x++) {
   const p = x + r, q = x - r - 1;
   if (p < w) { for (let c = 0; c < k; c++) s[c] += a[(y * w + p) * k + c]; n++; }
   if (q >= 0) { for (let c = 0; c < k; c++) s[c] -= a[(y * w + q) * k + c]; n--; }
   if (x >= 0) for (let c = 0; c < k; c++) o[(y * w + x) * k + c] = s[c] / n;
  }
 }
 const z = new Float32Array(a.length);
 for (let x = 0; x < w; x++) {
  s.fill(0); let n = 0;
  for (let y = -r; y < h; y++) {
   const p = y + r, q = y - r - 1;
   if (p < h) { for (let c = 0; c < k; c++) s[c] += o[(p * w + x) * k + c]; n++; }
   if (q >= 0) { for (let c = 0; c < k; c++) s[c] -= o[(q * w + x) * k + c]; n--; }
   if (y >= 0) for (let c = 0; c < k; c++) z[(y * w + x) * k + c] = s[c] / n;
  }
 }
 return z;
}
/** The coarse mask becomes a soft edge at full size, and the colour of the old backdrop is taken out of it. */
function refineEdge(d, w, h, m, W, H) {
 const n = w * h, t = new Float32Array(n), at = (x, y) => m[clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)];
 for (let y = 0; y < h; y++) {
  const Y = (y + .5) * H / h - .5, a = Math.floor(Y), v = Y - a;
  for (let x = 0; x < w; x++) {
   const X = (x + .5) * W / w - .5, b = Math.floor(X), u = X - b;
   t[y * w + x] = (at(b, a) * (1 - u) + at(b + 1, a) * u) * (1 - v) + (at(b, a + 1) * (1 - u) + at(b + 1, a + 1) * u) * v;
  }
 }
 const s = max(1, Math.round(w / W)), coarse = blur(t, w, h, s, 1), r = s * 4, A = new Float32Array(n * 4), B = new Float32Array(n * 4);
 for (let i = 0; i < n; i++) {
  const Z = coarse[i] > .97 ? A : coarse[i] < .03 ? B : null;
  if (Z) { for (let c = 0; c < 3; c++) Z[i * 4 + c] = d[i * 4 + c]; Z[i * 4 + 3] = 1; }
 }
 const f = blur(A, w, h, r, 4), g = blur(B, w, h, r, 4), a = new Float32Array(n);
 for (let i = 0; i < n; i++) {
  const k = coarse[i];
  if (k > .97 || k < .03) { a[i] = k > .5 ? 1 : 0; continue; }
  const x = f[i * 4 + 3], y = g[i * 4 + 3];
  if (x < .002 || y < .002) { a[i] = clamp((k - .3) / .4, 0, 1); continue; }
  let o = 0, q = 0;
  for (let c = 0; c < 3; c++) { const F = f[i * 4 + c] / x, G = g[i * 4 + c] / y; o += (d[i * 4 + c] - G) * (F - G); q += (F - G) ** 2; }
  const sure = q / (q + 900), tint = clamp(o / (q || 1), 0, 1), shape = clamp((k - .25) / .5, 0, 1);
  a[i] = clamp((tint * sure + shape * (1 - sure)) * .72 + shape * .28, 0, 1);
 }
 const z = blur(a, w, h, 1, 1), o = new Uint8ClampedArray(n * 4);
 for (let i = 0; i < n; i++) {
  const k = clamp(((a[i] * .5 + z[i] * .5) - .12) / .76, 0, 1), y = g[i * 4 + 3], x = f[i * 4 + 3]; o[i * 4 + 3] = k * 255;
  for (let c = 0; c < 3; c++) o[i * 4 + c] = d[i * 4 + c]; if (!(k < .995 && k > 0 && y > .002 && x > .002)) continue; let near = 0, broad = 0; const R = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
   const G = g[i * 4 + c] / y, F = f[i * 4 + c] / x; R[c] = (d[i * 4 + c] - (1 - k) * G) / max(k, .12); near += (R[c] - G) * (F - G); broad += (F - G) ** 2;
  }
  // If only backdrop is left of a pixel, it takes the colour of the figure beside it.
  const sure = broad / (broad + 700), u = clamp(((near / (broad || 1)) * sure + 1 - sure - .4) / .45, 0, 1) * clamp(k / .4, 0, 1);
  for (let c = 0; c < 3; c++) { const F = f[i * 4 + c] / x, v = d[i * 4 + c]; o[i * 4 + c] = clamp(R[c] * u + F * (1 - u), min(v, F) - 26, max(v, F) + 26); }
 }
 return o;
}
/**
 * Green and blue studio walls also shine through where the figure encloses them: the handle of a bag, between arm and body.
 * Nothing else on a figure is that green or blue, so this tone may go everywhere. `o` is the finished sheet.
 */
function removeWall(o, d, w, h) {
 const n = w * h, s = [0, 0, 0]; let k = 0;
 for (let i = 0; i < n; i += 3) if (o[i * 4 + 3] < 8) { for (let c = 0; c < 3; c++) s[c] += d[i * 4 + c]; k++; }
 if (k < 200) return o; const c = s[1] > s[2] ? 1 : 2, a = 0, b = 3 - c, saturation = (s[c] - max(s[a], s[b])) / k; if (saturation < 55) return o; let from = 0, m = 0;
 for (let i = 0; i < n; i += 7) if (o[i * 4 + 3] < 8) { from += Math.abs(d[i * 4 + c] - max(d[i * 4 + a], d[i * 4 + b]) - saturation); m++; }
 if (from / m > saturation * .4) return o;
 for (let i = 0; i < n; i++) {
  const j = i * 4; if (!o[j + 3]) continue; const r = max(o[j + a], o[j + b]), q = (o[j + c] - r) / saturation; if (q < .22) continue;
  o[j + 3] *= 1 - clamp((q - .34) / .3, 0, 1); o[j + c] = min(o[j + c], r + saturation * .12);
 }
 /* The shadow on the floor is the same wall, only darker. It goes from outside and only at the very bottom, so dark clothes stay. */
 let y0 = h, y1 = 0;
 for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 2) if (o[(y * w + x) * 4 + 3] > 90) { y0 = min(y0, y); y1 = y; }
 const tone = saturation * k / s[c], bottom = Math.round(y1 - (y1 - y0) * .24), open = [], seen = new Uint8Array(n);
 const isShadow = i => { const v = d[i * 4 + c]; return v > 34 && (v - max(d[i * 4 + a], d[i * 4 + b])) / v > tone * .58; };
 for (let y = max(1, bottom); y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (o[i * 4 + 3] < 40 && isShadow(i)) { seen[i] = 1; open.push(i); } }
 while (open.length) {
  const i = open.pop(), x = i % w, y = i / w | 0;
  for (const [p, q] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
   const j = q * w + p; if (p < 0 || q < bottom || p >= w || q >= h || seen[j] || !isShadow(j)) continue; seen[j] = 1; o[j * 4 + 3] = 0; open.push(j);
  }
 }
 for (let y = max(2, bottom - 4); y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
  const i = y * w + x; if (!o[i * 4 + 3] || o[i * 4 + 3] > 215) continue; let solid = 0;
  for (let v = -2; v < 3 && !solid; v++) for (let u = -2; u < 3; u++) if (o[(i + v * w + u) * 4 + 3] > 225) { solid = 1; break; }
  if (!solid) o[i * 4 + 3] = 0;
 }
 return o;
 // The last breath of the shadow's edge.
}
/* From start to end */
/** A picture (RGBA) in, the figure out: { d, w, h, score, kind, pose }. `pose`: full, half or portrait. `whole` also returns the uncropped sheet. */
export function cutFigure(d, w, h, { whole = false } = {}) {
 const n = w * h, k = min(1, 224 / max(w * 1.15, h * .8)), W = max(24, Math.round(w * k)), H = max(24, Math.round(h * k)); let clear = 0;
 for (let i = 3; i < n * 4; i += 4) if (d[i] < 20) clear++; let o, score, kind;
 if (clear > n * .03) {
  // Already cut out: haze and crumbs away, edge smoothed.
  kind = 'ready'; const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = d[i * 4 + 3] > 110 ? 1 : 0; tidy(m, w, h, .012, .0004);
  const near = distanceTo(w, h, i => m[i], 9); o = Uint8ClampedArray.from(d); const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = m[i] ? max(d[i * 4 + 3] / 255, .5) : near[i] < 3 ? d[i * 4 + 3] / 255 : 0; const z = blur(a, w, h, 1, 1);
  for (let i = 0; i < n; i++) o[i * 4 + 3] = clamp((min(a[i], z[i] * 1.25) - .16) / .68, 0, 1) * 255; score = 1;
 } else {
  const v = shrink(d, w, h, W, H), L = toLab(v, W * H), f = findFigure(L, W, H); if (!f || !f.share) return { d: null, w, h, score: 0, kind: 'none', pose: 'half' };
  o = removeWall(refineEdge(d, w, h, f.m, W, H), d, w, h); score = f.score; kind = f.kind;
 }
 let x0 = w, x1 = -1, y0 = h, y1 = -1, broad = 0; const rows = new Int32Array(h);
 for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (o[(y * w + x) * 4 + 3] > 90) {
  x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); rows[y]++;
 }
 if (x1 < 0) return { d: null, w, h, score: 0, kind: 'none', pose: 'half' }; for (let y = max(0, h - 3); y < h; y++) broad = max(broad, rows[y]);
 const q = 4, a = max(0, x0 - q), b = min(w, x1 + q + 1), c = max(0, y0 - q), e = min(h, y1 + q + 1), bw = b - a, bh = e - c, result = new Uint8ClampedArray(bw * bh * 4);
 for (let y = 0; y < bh; y++) result.set(o.subarray(((c + y) * w + a) * 4, ((c + y) * w + b) * 4), y * bw * 4);
 const shape = bh / bw, pose = broad > (x1 - x0) * .55 && shape < 1.5 ? 'portrait' : shape > 2.05 && broad < (x1 - x0) * .5 ? 'full' : 'half';
 return { d: result, w: bw, h: bh, score, kind, pose, origin: [a, c], ...whole && { full: o } };
}
/* In the browser */
const makeCanvas = (w, h) => typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
/** Image file in, cut-out figure as image file out: { blob, w, h, score, pose }. Without a figure there is no blob. The original stays untouched. */
export async function cutImage(file) {
 const picture = await createImageBitmap(file), k = min(1, HEIGHT / picture.height, HEIGHT * 1.2 / picture.width), w = max(1, Math.round(picture.width * k)), h = max(1, Math.round(picture.height * k));
 const g = makeCanvas(w, h).getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(picture, 0, 0, w, h); picture.close();
 const { d, score, pose, w: width, h: height } = cutFigure(g.getImageData(0, 0, w, h).data, w, h); if (!d) return { score, pose };
 const cut = makeCanvas(width, height); cut.getContext('2d').putImageData(new ImageData(d, width, height), 0, 0);
 const blob = cut.convertToBlob ? await cut.convertToBlob({ type: 'image/webp', quality: .9 }) : await new Promise(done => cut.toBlob(done, 'image/webp', .9));
 return { blob, w: width, h: height, score, pose };
}
