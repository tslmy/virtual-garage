// Lets the velvet cloth fall on the car in the last bay and writes down where it comes to rest: cars/<name>/cloth.glb.   npm run cloth
// Run it again after changing that car, or the car beside it.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { Document } from '@gltf-transform/core'; import { readCar, io } from './car.mjs'; import { clothCore } from '../../cloth-core.js';
const top = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), cars = JSON.parse(fs.readFileSync(path.join(top, 'garage.json'), 'utf8')).cars.slice(0, 8), bays = Math.max(4, cars.length), dir = i => path.join(top, 'cars', cars[i]);
if (!cars[bays - 1]) { console.error(`最后一个车位（${bays} 号）是空的。绒布只能盖在这个车位的车上，用 "" 占住前面的空位，把车排到最后。`); process.exit(1); }

// a car's smooth outer shape: how far each spot of a grid is from the skin. Half a car (z >= 0); the page mirrors it
function shape({ meshes, L, H }) {
  const C = .025, X = Math.max(2.95, L / 2 + .45), Z = 1.45, Y = -.2, nx = Math.floor(2 * X / C) + 1, nz = Math.floor(Z / C) + 1, ny = Math.floor((Math.max(2.1, H + .4) - Y) / C) + 1; let h = new Float32Array(nx * nz);
  for (const m of meshes) if (m.part !== 'cabin') { const P = m.points(); for (let t = 0; t < P.length; t += 3) { const [a, b, c] = [P[t], P[t + 1], P[t + 2]], n = Math.min(160, Math.max(1, Math.ceil(Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2])) / C * 1.3)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, [x, y, z] = a.map((q, k) => q + u * (b[k] - q) + v * (c[k] - q)), o = Math.round((x + X) / C) * nz + Math.round(Math.abs(z) / C); if (Math.abs(z) < Z && y > h[o]) h[o] = y; } } }
  const pass = (src, best) => { const out = new Float32Array(src.length); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { let v = src[i * nz + j]; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const p = i + a, q = Math.abs(j + b); if (p >= 0 && p < nx && q < nz) v = best(v, src[p * nz + q]); } out[i * nz + j] = v; } return out; };
  h = pass(pass(h, Math.max), Math.min);                          // small gaps are closed
  // exact distances in three passes, one for each direction (Felzenszwalb and Huttenlocher)
  const S = [nx, ny, nz], step = [ny * nz, nz, 1], solid = (i, j, k) => h[i * nz + k] > Math.max(.02, j * C + Y);
  const far = inside => { const d = new Float32Array(nx * ny * nz); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) d[i * step[0] + j * nz + k] = solid(i, j, k) === inside ? 0 : 1e6;
    for (const ax of [2, 1, 0]) { const n = S[ax], st = step[ax], f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), [p, q] = [0, 1, 2].filter(a => a !== ax);
      for (let a = 0; a < S[p]; a++) for (let b = 0; b < S[q]; b++) { const o = a * step[p] + b * step[q]; for (let i = 0; i < n; i++) f[i] = d[o + i * st]; let k = 0; v[0] = 0; z[0] = -1e9; z[1] = 1e9;
        for (let i = 1; i < n; i++) { let s; while ((s = (f[i] + i * i - f[v[k]] - v[k] * v[k]) / (2 * i - 2 * v[k])) <= z[k]) k--; v[++k] = i; z[k] = s; z[k + 1] = 1e9; }
        k = 0; for (let i = 0; i < n; i++) { while (z[k + 1] < i) k++; d[o + i * st] = (i - v[k]) ** 2 + f[v[k]]; } } }
    return d.map(Math.sqrt); };
  const outer = far(true), inner = far(false); let d = outer.map((v, i) => (v - inner[i]) * C);
  for (const ax of [0, 1, 2]) { const e = new Float32Array(d.length), st = step[ax], n = S[ax]; for (let o = 0; o < d.length; o++) { const i = Math.floor(o / st) % n, a = i || ax < 2 ? Math.max(0, i - 1) : 1, b = Math.min(n - 1, i + 1); e[o] = .24 * d[o + (a - i) * st] + .52 * d[o] + .24 * d[o + (b - i) * st]; } d = e; } // softened by about 2 cm
  const n = [Math.ceil(nx / 2), Math.ceil((ny - 8) / 2), Math.ceil(nz / 2)], out = new Uint8Array(n[0] * n[1] * n[2]); let o = 0;
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) out[o++] = Math.max(0, Math.min(255, Math.round((d[2 * i * step[0] + (2 * j + 8) * nz + 2 * k] + .4) / .0025)));
  let half = 0; for (let k = 0; k < nz; k++) { let c = 0; for (let i = 0; i < nx; i++) if (h[i * nz + k] > .5) c++; if (c * C > L * .4) half = k * C; } // half the body's width, without the door mirrors
  return { n, c: C * 2, x0: -X, half, d: out };
}
const stand = ({ at, L }) => { const rear = Math.min(-L * .3, ...Object.keys(at).filter(n => n.startsWith('wheel')).map(n => at[n][0])), stop = -4.73 - rear; return stop + (-.62 - L / 2 - stop) * .6; }; // where layout() in the page parks a car

const car = await readCar(dir(bays - 1)), beside = cars[bays - 2] && await readCar(dir(bays - 2)), me = shape(car), z0 = stand(car), d = .068, LEN = car.L + 1.38, WID = 2 * me.half + 1.53 * car.H;
const cfg = { NX: Math.round(LEN / d) + 1, NZ: Math.round(WID / d) | 1, LEN, WID, R: .8, slim: .45, flare: .4 }, c = clothCore(cfg), shapes = [me];
c.solids.push({ on: true, x: 0, z: 0, ...me }); if (beside) { shapes.push(shape(beside)); c.solids.push({ on: true, x: stand(beside) - z0, z: 2.6, ...shapes[1] }); }
Object.assign(c.walls, { x0: -5.735 - z0, z0: -2.40, post: [-9, -5.09 - z0, -1.96, -1.39] });
let s = 33; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, W = [...Array(9)].map(() => [rnd() * 5 + 2, rnd() * 5 - 2.5, rnd() * 6.28, rnd()]);
for (let k = 0; k < c.N; k++) { const x = c.cs[k] * .93 + .06, over = Math.max(0, c.walls.x0 + .02 - x); c.px[k] = x + over; c.pz[k] = c.ct[k] * .93; c.py[k] = car.H + .23 + W.reduce((a, [f, g, p, q]) => a + .1 * q * Math.sin(c.cs[k] * f * 1.6 + c.ct[k] * g * .3 + p), 0) * (.3 + Math.min(1, Math.abs(c.ct[k]) / 1.6)) - over; }
c.mu.car = .12; c.mu.floor = .04; for (let f = 0; f < 360; f++) { if (f > 120) c.mu.car = .3; if (f > 270) c.mu.floor = .5; c.drag = f < 90 ? 1.5 : f < 240 ? 2.5 : 8; c.step(1 / 60, 14); }

const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), put = (name, sem, type, array, extras) => scene.addChild(doc.createNode(name).setExtras(extras).setMesh(doc.createMesh(name).addPrimitive(doc.createPrimitive().setAttribute(sem, doc.createAccessor().setType(type).setArray(array).setBuffer(buf)))));
put('cloth', 'POSITION', 'VEC3', Float32Array.from({ length: c.N * 3 }, (_, i) => [c.px, c.py, c.pz][i % 3][i / 3 | 0]), cfg);
shapes.forEach(({ d, ...info }, i) => { const pad = new Uint8Array(Math.ceil(d.length / 4) * 4); pad.set(d); put('car' + i, '_D', 'VEC4', pad, info); });
const out = path.join(dir(bays - 1), 'cloth.glb'); await io.write(out, doc); console.log(`绒布盖好了：${path.relative(process.cwd(), out)}，最后还在动 ${c.speed().toFixed(3)} 米每秒`);
if (!car.info.cloth) console.log('还要在这辆车的 car.json 里写上 "cloth": true，网页才会用它。');
