// The cloth itself: points on a grid, held together by lengths that may not stretch, resting on the car's true shape. No drawing in here, so it also runs in Node.
// All in the covered car's own metres, as in the car files: x towards the nose, y up, z towards the next car (in the room that is to the left).
export function clothCore(cfg) {
  const { NX, NZ, LEN, WID, R } = cfg, N = NX * NZ, dS = LEN / (NX - 1);
  const f64 = () => new Float64Array(N), px = f64(), py = f64(), pz = f64(), qx = f64(), qy = f64(), qz = f64();
  const vx = f64(), vy = f64(), vz = f64(), nx = f64(), ny = f64(), nz = f64(), far = new Uint8Array(N), hit = new Uint8Array(N);
  // the pattern the cloth is cut to: a long sheet with rounded corners, a little wider in the middle, where the roof is. i runs from the tail to the nose, j across
  const cs = new Float32Array(N), ct = new Float32Array(N), sst = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const half = s => { const a = Math.abs(s) - (LEN / 2 - R), w = WID / 2 - cfg.slim * (sst(.1, 2.5, s) + .5 * sst(1.2, 3, -s)); /* as wide as the car is high there */ return a <= 0 ? w : w - R + Math.sqrt(Math.max(0, R * R - a * a)); };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const s = -LEN / 2 + i * dS, k = j * NX + i; cs[k] = s; ct[k] = (2 * j / (NZ - 1) - 1) * half(s); }
  // the hem is cut fuller than the middle, like a skirt, so it hangs in folds down the sides and round the nose
  const rest = (a, b) => { const s = (cs[a] + cs[b]) / 2, t = (ct[a] + ct[b]) / 2, fs = 1 + cfg.flare * sst(.9, 1.9, Math.abs(t)), ft = 1 + cfg.flare * sst(LEN / 2 - 1.1, LEN / 2, Math.abs(s)); return Math.hypot((cs[a] - cs[b]) * fs, (ct[a] - ct[b]) * ft); };
  // the six kinds of thread: along, across, two slants, and two long ones that keep it from folding too sharply
  const KIND = [[1, 0, 1], [0, 1, 1], [1, 1, .35], [1, -1, .35], [2, 0, .06], [0, 2, .06]].map(([di, dj, k]) => {
    const i0 = 0, i1 = NX - di, j0 = dj < 0 ? -dj : 0, j1 = dj > 0 ? NZ - dj : NZ, r = new Float32Array(N); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const a = j * NX + i; r[a] = rest(a, a + di + dj * NX); }
    return { step: di + dj * NX, i0, i1, j0, j1, r2: r.map(x => x * x), k };
  });
  const pts = { px, py, pz };
  // ---------- what it lies on ----------
  const solids = [];                                             // { n:[nx,ny,nz], c, x0, d:Uint8Array, at:[x,z] }: a car as a grid of distances, half of it, the other half mirrored
  const walls = { x0: -9, x1: 99, z0: -99, z1: 99, post: null }; // post: [x0, x1, z0, z1]
  const T = .028;                                                // how far the threads stay off the paint
  let room = 0; const ROOM = .02;                    // round the door mirrors a little more, once the cloth moves: their corners are sharper than the net is fine
  const G = [0, 0, 0, 0];
  function dist(s, x, y, z) {                                    // distance to a car's surface and the way out of it
    x -= s.x; z -= s.z; const sg = z < 0 ? -1 : 1; z = Math.abs(z); const [a, b, c] = s.n, u = (x - s.x0) / s.c, v = y / s.c, w = z / s.c; if (u < 0 || v < 0 || w < 0 || u >= a - 1 || v >= b - 1 || w >= c - 1) return false;
    const i = u | 0, j = v | 0, k = w | 0, f = u - i, g = v - j, h = w - k, d = s.d, o = (i * b + j) * c + k, bc = b * c;
    const d0 = d[o], d1 = d[o + 1], d2 = d[o + c], d3 = d[o + c + 1], d4 = d[o + bc], d5 = d[o + bc + 1], d6 = d[o + bc + c], d7 = d[o + bc + c + 1], H = 1 - h, K = 1 - g, F = 1 - f;
    const a0 = d0 * H + d1 * h, a1 = d2 * H + d3 * h, a2 = d4 * H + d5 * h, a3 = d6 * H + d7 * h, e0 = a0 * K + a1 * g, e1 = a2 * K + a3 * g;
    G[3] = (e0 * F + e1 * f) * .0025 - .4; if (G[3] > .1) return true;
    let gx = e1 - e0, gy = (a1 - a0) * F + (a3 - a2) * f, gz = ((d1 - d0) * K + (d3 - d2) * g) * F + ((d5 - d4) * K + (d7 - d6) * g) * f, l = Math.sqrt(gx * gx + gy * gy + gz * gz); if (l < 1e-3) { gx = 0; gy = 1; gz = 0; l = 1; }
    G[0] = gx / l; G[1] = gy / l; G[2] = gz / l * sg; return true;
  }
  function rub(k, x, y, z, a, b, c, dep, mu) {                   // friction: takes away the part of the step that runs along the surface, as far as the pressure allows
    let ex = x - qx[k], ey = y - qy[k], ez = z - qz[k]; const n = ex * a + ey * b + ez * c; ex -= n * a; ey -= n * b; ez -= n * c;
    const l = Math.sqrt(ex * ex + ey * ey + ez * ez), m = mu * dep; if (l > 1e-9) { const q = l <= m ? 1 : m / l; px[k] = x - ex * q; py[k] = y - ey * q; pz[k] = z - ez * q; } else { px[k] = x; py[k] = y; pz[k] = z; }
    if (n > 0) { qx[k] += n * a; qy[k] += n * b; qz[k] += n * c; } // being pushed out of a surface is no speed: without this the points hop on the paint
  }
  const mu = { car: .32, floor: .5 };
  // once a picture: which points are too far from a car to reach it before the next one
  function scout(dt) { let hv = 0; for (const o of hands) hv = Math.max(hv, Math.min(9, 60 * Math.hypot(o.tx - o.x, o.ty - o.y, o.tz - o.z)));
    for (let k = 0; k < N; k++) { const v = Math.max(hv, Math.sqrt(vx[k] * vx[k] + vy[k] * vy[k] + vz[k] * vz[k])), m = .12 + v * dt * 1.3; let b = 0; for (let n = 0; n < solids.length; n++) { const s = solids[n]; if (!s.on) continue; const w = s.n, X = px[k] - s.x, Z = Math.abs(pz[k] - s.z); if (X < s.x0 - m || X > s.x0 + w[0] * s.c + m || Z > w[2] * s.c + m || py[k] > w[1] * s.c + m) continue; G[3] = -1; if (m < .23 && dist(s, px[k], py[k], pz[k]) && G[3] > m) continue; b |= 1 << n; } far[k] = b; } }
  function collide() {
    const po = walls.post, S = solids.length;
    for (let k = 0; k < N; k++) {
      let x = px[k], y = py[k], z = pz[k]; hit[k] = 0;
      if (far[k]) for (let n = 0; n < S; n++) { const s = solids[n]; if (!(far[k] >> n & 1) || !dist(s, x, y, z)) continue; let p = T - G[3]; if (n === 0) { const e = x - s.x, w = Math.abs(z - s.z); if (e > .62 && e < 1.12 && w > .88 && w < 1.3 && y > .75) p += room; } if (p > 0) { hit[k] = 1; rub(k, x + G[0] * p, y + G[1] * p, z + G[2] * p, G[0], G[1], G[2], p, mu.car); x = px[k]; y = py[k]; z = pz[k]; } }
      if (y < .014) { hit[k] |= 2; rub(k, x, .014, z, 0, 1, 0, .014 - y, mu.floor); x = px[k]; z = pz[k]; }
      if (x < walls.x0) px[k] = walls.x0; if (z > walls.z1) pz[k] = walls.z1; if (z < walls.z0) pz[k] = walls.z0;
      if (po && x < po[1] && z > po[2] && z < po[3]) { if (po[1] - x < po[3] - z) px[k] = po[1]; else pz[k] = po[3]; } // a pillar, on the side away from the next car
    }
  }
  // ---------- one kind of thread ----------
  // (a length is judged by its square: near enough for threads that hardly stretch, and no root to take)
  function threads(K, back) {
    const { step, i0, i1, j0, j1, r2, k: st } = K, soft = st < .1, hard = st * .5, weak = st * .2, some = hands.length > 0, d = back ? -1 : 1, n = i1 - i0;
    for (let jj = j0; jj < j1; jj++) { const j = back ? j1 - 1 - jj + j0 : jj; let a = j * NX + (back ? i1 - 1 : i0); for (let m = 0; m < n; m++, a += d) {
      const b = a + step, ax = px[a], ay = py[a], az = pz[a], bx = px[b], by = py[b], bz = pz[b], dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz, L2 = r2[a], e = l2 - L2; if (soft && e > 0) continue; // the long ones only push
      let ca = e / (l2 + L2 + 1e-9) * (e > 0 ? hard : weak), cb = ca; // hard to stretch, easy to crumple
      if (some) { const ha = held[a], hb = held[b]; if (ha) { if (hb) continue; cb += ca; ca = 0; } else if (hb) { ca += cb; cb = 0; } }
      px[a] = ax + dx * ca; py[a] = ay + dy * ca; pz[a] = az + dz * ca; px[b] = bx - dx * cb; py[b] = by - dy * cb; pz[b] = bz - dz * cb;
    } }
  }
  // ---------- hands: each holds a patch of cloth ----------
  const held = new Uint8Array(N), hands = [];
  function grab(k, x, y, z, rad = .17) {                         // k: the point nearest to the finger
    const h = { k, x, y, z, tx: x, ty: y, tz: z, vx: 0, vy: 0, vz: 0, ids: [], off: [], w: [] };
    for (let i = 0; i < N; i++) { const d = Math.hypot(cs[i] - cs[k], ct[i] - ct[k]); if (d < rad) { h.ids.push(i); h.off.push([px[i] - px[k], py[i] - py[k], pz[i] - pz[k], d / rad]); held[i] = 1; } }
    hands.push(h); return h;
  }
  function drop(h) { const i = hands.indexOf(h); if (i < 0) return; hands.splice(i, 1); held.fill(0); for (const o of hands) for (const k of o.ids) held[k] = 1; for (const k of h.ids) { vx[k] = h.vx * .9; vy[k] = h.vy * .9; vz[k] = h.vz * .9; } }
  const push = { x: 0, y: 0, z: 0 };                             // a steady pull on what still lies on the car, once it is on its way down
  let drag = .25, billow = 3.2;
  function substep(h, back) {
    const damp = Math.exp(-drag * h), g = 9.81 * h, bl = 1 - Math.exp(-billow * h), P = push.x || push.y || push.z;
    for (let k = 0; k < N; k++) {
      let a = vx[k] * damp, b = vy[k] * damp - g, c = vz[k] * damp; const n = (a * nx[k] + b * ny[k] + c * nz[k]) * bl; a -= n * nx[k]; b -= n * ny[k]; c -= n * nz[k]; // air stands against the flat side
      if (P && (hit[k] & 1)) { a += push.x * h; b += push.y * h; c += push.z * h; }
      const s2 = a * a + b * b + c * c; if (s2 > 144) { const q = 12 / Math.sqrt(s2); a *= q; b *= q; c *= q; }
      qx[k] = px[k]; qy[k] = py[k]; qz[k] = pz[k]; px[k] += a * h; py[k] += b * h; pz[k] += c * h;
    }
    for (const o of hands) {
      let ex = o.tx - o.x, ey = o.ty - o.y, ez = o.tz - o.z; const l = Math.hypot(ex, ey, ez), m = 9 * h, g = Math.min(1, 60 * h), f = g * (l * g > m ? m / (l * g) : 1);
      ex *= f; ey *= f; ez *= f; o.x += ex; o.y += ey; o.z += ez; o.vx += (ex / h - o.vx) * .1; o.vy += (ey / h - o.vy) * .1; o.vz += (ez / h - o.vz) * .1;
      o.ids.forEach((k, i) => { const d = o.off[i], q = .55; px[k] = o.x + d[0] * q; py[k] = o.y + d[1] * q - d[3] * .02; pz[k] = o.z + d[2] * q; }); // gathered a little, as in a fist
      // no point may be further from the hand than the cloth between them is long: this is what keeps a pull from looking like rubber
      const k0 = o.k, s0 = cs[k0], t0 = ct[k0], X = px[k0], Y = py[k0], Z = pz[k0];
      for (let k = 0; k < N; k++) { if (held[k]) continue; const a = cs[k] - s0, b = ct[k] - t0, L2 = (a * a + b * b) * 1.12, dx = px[k] - X, dy = py[k] - Y, dz = pz[k] - Z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > L2) { const q = Math.sqrt(L2 / d2); px[k] = X + dx * q; py[k] = Y + dy * q; pz[k] = Z + dz * q; } }
    }
    for (let i = 0; i < 6; i++) threads(KIND[back ? 5 - i : i], back);
    apart(h); collide();
    const ih = 1 / h; for (let k = 0; k < N; k++) { vx[k] = (px[k] - qx[k]) * ih; vy[k] = (py[k] - qy[k]) * ih; vz[k] = (pz[k] - qz[k]) * ih; }
  }
  function normals({ px, py, pz } = pts) {
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, a = i ? k - 1 : k, b = i < NX - 1 ? k + 1 : k, c = j ? k - NX : k, d = j < NZ - 1 ? k + NX : k, ux = px[b] - px[a], uy = py[b] - py[a], uz = pz[b] - pz[a], wx = px[d] - px[c], wy = py[d] - py[c], wz = pz[d] - pz[c];
      const x = wy * uz - wz * uy, y = wz * ux - wx * uz, z = wx * uy - wy * ux, l = Math.sqrt(x * x + y * y + z * z) || 1; nx[k] = x / l; ny[k] = y / l; nz[k] = z / l; // up on a cloth that lies flat
    }
  }
  // ---------- cloth on cloth: points that come too close push each other away, so folds have body and a heap is a heap ----------
  // Who is near whom is looked up once a beat; the pushing happens a little in every round, together with the threads. (It used to come in one blow after
  // the last round. The threads answered that blow with speed, the next blow came, and the cloth trembled as long as it was held.)
  const CELL = .06, HS = 16384, head = new Int32Array(HS), next = new Int32Array(N), THICK = .05; let pa = new Int32Array(4 * N), pb = new Int32Array(4 * N), pairs = 0;
  const hash = (a, b, c) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (HS - 1);
  const HALF = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (a > 0 || a === 0 && (b > 0 || b === 0 && c > 0)) HALF.push([Math.imul(a, 73856093), Math.imul(b, 19349663), Math.imul(c, 83492791)]);
  function neighbours() {
    head.fill(-1); for (let k = 0; k < N; k++) { const h = hash(Math.floor(px[k] / CELL), Math.floor(py[k] / CELL), Math.floor(pz[k] / CELL)); next[k] = head[h]; head[h] = k; }
    const T2 = CELL * CELL; pairs = 0;
    for (let k = 0; k < N; k++) {
      const x = px[k], y = py[k], z = pz[k], ki = k % NX, kj = (k / NX) | 0, A = Math.imul(Math.floor(x / CELL), 73856093), B = Math.imul(Math.floor(y / CELL), 19349663), D = Math.imul(Math.floor(z / CELL), 83492791);
      for (let e = -1; e < 13; e++) { // its own box and half of the boxes round it: every pair is met once
        let m; if (e < 0) m = next[k]; else { const q = HALF[e]; m = head[((A + q[0]) ^ (B + q[1]) ^ (D + q[2])) & (HS - 1)]; }
        for (; m >= 0; m = next[m]) {
          const dx = px[m] - x, dy = py[m] - y, dz = pz[m] - z; if (dx * dx + dy * dy + dz * dz >= T2) continue;
          const mj = (m / NX) | 0, di = m - mj * NX - ki, dj = mj - kj; if (di * di + dj * dj <= 2 || held[k] && held[m]) continue;
          if (pairs === pa.length) { const f = o => { const n = new Int32Array(o.length * 2); n.set(o); return n; }; pa = f(pa); pb = f(pb); } pa[pairs] = k; pb[pairs++] = m;
        }
      }
    }
  }
  function apart(h) {
    const T2 = THICK * THICK, most = OPEN * h;
    for (let i = 0; i < pairs; i++) {
      const k = pa[i], m = pb[i], dx = px[m] - px[k], dy = py[m] - py[k], dz = pz[m] - pz[k], d2 = dx * dx + dy * dy + dz * dz; if (d2 >= T2 || d2 < 1e-10) continue;
      const d = Math.sqrt(d2), q = Math.min((THICK - d) * .25, most) / d, ux = dx * q, uy = dy * q, uz = dz * q;
      // layers that touch also rub off each other's speed
      const rx = (px[m] - qx[m] - px[k] + qx[k]) * RUB, ry = (py[m] - qy[m] - py[k] + qy[k]) * RUB, rz = (pz[m] - qz[m] - pz[k] + qz[k]) * RUB;
      if (!held[k]) { px[k] -= ux; py[k] -= uy; pz[k] -= uz; qx[k] -= rx; qy[k] -= ry; qz[k] -= rz; } if (!held[m]) { px[m] += ux; py[m] += uy; pz[m] += uz; qx[m] += rx; qy[m] += ry; qz[m] += rz; }
    }
  }
  const OPEN = .2, RUB = .1, SOFT = .25;                         // OPEN: a crumpled heap opens this fast, metres a second. Faster, and it jumps; without speed, and the threads win and pull it into a ball
  // velvet is thick and dull: a point takes on the speed of the four round it, so short shivers die out while the cloth as a whole moves freely
  function dull(s) { for (const v of [vx, vy, vz]) for (let j = 1; j < NZ - 1; j++) for (let k = j * NX + 1, e = k + NX - 2; k < e; k++) v[k] += ((v[k - 1] + v[k + 1] + v[k - NX] + v[k + NX]) * .25 - v[k]) * s; }
  let flip = false;
  const ROUNDS = 8;                                              // always: with fewer the threads hold less well, and the cloth shivers
  function step(dt, rounds = ROUNDS) { room = Math.min(ROOM, room + dt * .06); normals(); scout(dt); neighbours(); const h = dt / rounds; for (let i = 0; i < rounds; i++) { substep(h, flip); dull(SOFT); flip = !flip; } }
  // Time goes in even beats of 1/60 s, whatever the screen does, and what is shown lies between the last two beats: pictures that come early, late or not at all change nothing in how the cloth moves.
  const BEAT = 1 / 60, was = [0, 1, 2].map(() => new Float64Array(N)), shown = { px: new Float64Array(N), py: new Float64Array(N), pz: new Float64Array(N) }; let left = 0;
  // A finger that rests: once the cloth has swung out, it grips the paint like cloth that lies still, and comes to a dead stop. No finger is quite still, so
  // it counts as resting while it stays within 4 dots of where it was on average (o.dots: its place on the screen). Moving on wakes the cloth.
  let quiet = 1, calmT = 0; const HOLD = .5;
  function watch() {
    let still = hands.length > 0; for (const o of hands) {
      if (!o.dots) { still = false; continue; } const [x, y] = o.dots, a = o.mid ||= [x, y], l = Math.hypot(x - a[0], y - a[1]) / 4, q = l > 1 ? 1 - .7 / l : BEAT; a[0] += (x - a[0]) * q; a[1] += (y - a[1]) * q; if (l > 1) still = false;
    }
    calmT = still ? Math.min(.8, calmT + (pace < .3 ? BEAT : BEAT * .5)) : hands.length ? Math.max(0, calmT - BEAT * 6) : 0; quiet = 1 - sst(.12, .8, calmT);
  }
  function start() { left = 0; room = 0; quiet = 1; calmT = 0; pace = 0; was[0].set(px); was[1].set(py); was[2].set(pz); shown.px.set(px); shown.py.set(py); shown.pz.set(pz); }
  function slow(q) { for (const [p, w, v] of [[px, was[0], vx], [py, was[1], vy], [pz, was[2], vz]]) for (let k = 0; k < N; k++) { p[k] = w[k] + (p[k] - w[k]) * q; v[k] *= q; } } // the last beat goes only part of its way
  function advance(dt, after) {
    left += dt; let beats = 0; for (const o of hands) { o.to = [o.tx, o.ty, o.tz]; o.from ||= [o.x, o.y, o.z]; }
    while (left >= 0 && beats < 2) {
      left -= BEAT; beats++; const u = Math.max(0, Math.min(1, 1 - (BEAT + left) / dt)); // where the finger was at the moment this beat is about, between the last two times it was seen
      for (const o of hands) { o.tx = o.from[0] + (o.to[0] - o.from[0]) * u; o.ty = o.from[1] + (o.to[1] - o.from[1]) * u; o.tz = o.from[2] + (o.to[2] - o.from[2]) * u; }
      was[0].set(px); was[1].set(py); was[2].set(pz); watch(); if (quiet === 0) continue;
      const m = mu.car; mu.car += (Math.max(HOLD, m) - m) * (1 - quiet); step(BEAT); mu.car = m;
      clock(); if (quiet < 1) slow(quiet); if (after) after(BEAT);
    }
    if (left > 0) left = 0; for (const o of hands) { [o.tx, o.ty, o.tz] = o.to; o.from = o.to; }
    const f = 1 + left / BEAT, S = [shown.px, shown.py, shown.pz], P = [px, py, pz]; for (let a = 0; a < 3; a++) { const s = S[a], p = P[a], w = was[a]; for (let k = 0; k < N; k++) s[k] = w[k] + (p[k] - w[k]) * f; }
  }
  let pace = 0; const speed = () => pace;                        // how fast the cloth really gets on, from beat to beat
  function clock() { let m = 0; const [a, b, c] = was; for (let k = 0; k < N; k += 3) { const x = px[k] - a[k], y = py[k] - b[k], z = pz[k] - c[k]; m += x * x + y * y + z * z; } pace = Math.sqrt(m / (N / 3)) / BEAT; }
  return { N, NX, NZ, LEN, WID, cs, ct, px, py, pz, vx, vy, vz, nx, ny, nz, hit, solids, walls, mu, push, hands, grab, drop, step, advance, start, slow, shown, get quiet() { return quiet; }, normals, speed, still() { vx.fill(0); vy.fill(0); vz.fill(0); }, set drag(v) { drag = v; }, get drag() { return drag; }, set billow(v) { billow = v; } };
}
