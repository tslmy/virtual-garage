// Checks that a car folder fits the garage.   npm run check cars/<name>
import fs from 'node:fs'; import path from 'node:path'; import validator from 'gltf-validator'; import { getBounds } from '@gltf-transform/core'; import { readCar, NAMES } from './car.mjs';
const dir = process.argv[2]; if (!dir) { console.error('用法：npm run check cars/车的文件夹'); process.exit(2); }
let bad = 0, soft = 0; const no = t => { bad++; console.log('✗ ' + t); }, hm = t => { soft++; console.log('! ' + t); }, ok = t => console.log('✓ ' + t), end = () => { console.log(bad ? `\n有 ${bad} 处要改。` : `\n可以停进车库了${soft ? `，另有 ${soft} 处值得再看一眼` : ''}。`); process.exit(bad ? 1 : 0); };
const KEYS = ['name', 'short', 'latin', 'maker', 'about', 'paint', 'color', 'length', 'ev', 'next', 'cloth', 'open', 'sounds'], SOUNDS = ['horn', 'door_open', 'door_shut', 'hood_open', 'hood_shut', 'hatch_open', 'hatch_shut', 'lock', 'park', 'seat'];

let info; try { info = JSON.parse(fs.readFileSync(path.join(dir, 'car.json'), 'utf8')); } catch (e) { no('car.json 读不出来：' + e.message); end(); }
if (!info.name) no('car.json 里没有 name（车名）'); if (!(info.length > 1.5 && info.length < 8)) no('car.json 里的 length（车长，单位米）没写，或者不像一辆车的长度');
for (const k in info) if (!KEYS.includes(k)) hm(`car.json 里的 ${k} 不认识，网页不会用它`); if (info.color && !/^#[0-9a-f]{6}$/i.test(info.color)) no('color 要写成 #rrggbb');
for (const [k, f] of Object.entries(info.sounds || {})) { if (!SOUNDS.includes(k)) hm(`sounds 里的 ${k} 不认识，可以用的有：${SOUNDS.join('、')}`); if (!fs.existsSync(path.join(dir, f))) no(`找不到声音文件 ${f}`); }

const file = path.join(dir, 'car.glb'); if (!fs.existsSync(file)) { no('没有 car.glb'); end(); }
const bytes = fs.readFileSync(file); let need = []; try { need = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()).extensionsRequired || []; } catch (e) { no('car.glb 不是一个完整的 GLB 文件'); end(); }
for (const x of ['KHR_draco_mesh_compression', 'KHR_texture_basisu']) if (need.includes(x)) { no(`car.glb 用了 ${x}，网页解不开。导出时关掉它，要压缩就用 meshopt`); end(); }
const report = await validator.validateBytes(new Uint8Array(bytes), { ignoredIssues: ['UNSUPPORTED_EXTENSION'] }); for (const m of report.issues.messages.filter(m => m.severity === 0).slice(0, 8)) no(`car.glb 不合 glTF 标准：${m.message} ${m.pointer || ''}`); if (report.issues.numErrors) end();

const car = await readCar(dir), { at, meshes, root, scene } = car, has = n => at[n], tris = meshes.reduce((s, m) => s + m.count / 3, 0), lamp = k => meshes.filter(m => m.material.startsWith(k)), boxOf = n => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const m of meshes) if (m.part === n) for (const p of m.points()) p.forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); }); return { lo, hi, mid: lo.map((v, i) => (v + hi[i]) / 2) }; };
if (!meshes.length) { no('car.glb 里没有任何形状'); end(); }
if (car.wide > car.raw) { no('车是横着的。车头要朝 +Z（Blender 里朝 -Y），车顶朝 +Y（Blender 里朝 +Z）'); end(); }
const off = info.length / car.raw; if (Math.abs(off - 1) > .03) hm(`模型长 ${car.raw.toFixed(2)}，网页会放大 ${off.toFixed(2)} 倍，让它正好 ${info.length} 米`);
if (tris > 3e5) hm(`${Math.round(tris / 1e4)} 万个三角形，手机会吃力，最好少于 30 万`); if (bytes.length > 12e6) hm(`car.glb 有 ${(bytes.length / 1e6).toFixed(0)} MB，最好小于 12 MB。压缩的办法见 SKILL.md`);
if (root.listAnimations().length || root.listSkins().length) hm('动画和骨骼用不上，网页只看静止的样子');
const seen = {}; scene.traverse(o => { const n = o.getName(); if (NAMES.test(n)) seen[n] = (seen[n] || 0) + 1; else if (/door|wheel|hood|bonnet|hatch|trunk|boot|eye|seat|cabin|interior|车门|车轮/i.test(n) && !o.getParentNode()) hm(`节点叫 ${n}，网页不认识这个名字，会当成车身的一部分`); }); for (const n in seen) if (seen[n] > 1) no(`有 ${seen[n]} 个节点都叫 ${n}，只能有一个`);

// left and right, front and back, and each hinge where it belongs. Here x runs to the nose, y up, z to the car's right
const parts = Object.keys(at).filter(n => /door|hood|hatch|wheel/.test(n)), cm = v => Math.round(v * 100) + ' 厘米';
for (const n of parts) {
  const p = at[n], b = boxOf(n); if (b.lo[0] === 9) { no(`${n} 里没有形状`); continue; }
  if (/_.l$/.test(n) && b.mid[2] > 0 || /_.r$/.test(n) && b.mid[2] < 0) no(`${n} 在车的另一边。左右按坐在车里的人算`);
  if (/_f.$/.test(n) && has(n.replace('_f', '_r')) && p[0] < at[n.replace('_f', '_r')][0]) no(`${n} 在后面，车头车尾反了`);
  const far = n.startsWith('wheel') ? Math.hypot(p[0] - b.mid[0], p[1] - b.mid[1]) : n.startsWith('door') ? Math.abs(p[0] - b.hi[0]) : n === 'hood' ? Math.abs(p[0] - b.lo[0]) : Math.hypot(p[0] - b.hi[0], p[1] - b.hi[1]), where = n.startsWith('wheel') ? '车轴中心' : n.startsWith('door') ? '车门前沿的铰链' : n === 'hood' ? '前盖后沿的铰链' : '后备箱盖上沿的铰链';
  if (far > (n.startsWith('wheel') ? .03 : .3)) no(`${n} 的原点离${where}有 ${cm(far)}，转起来会飞出去。把节点的原点移到${where}`);
}
if (lamp('lamp_head').length && !lamp('lamp_head').some(m => m.points().some(p => p[0] > 0 && p[2] > 0))) no('lamp_head（大灯）不在车头，或者只有左边有');
const eyes = ['eye_1', 'eye_2', 'eye_3'].filter(has); if (eyes.length && !has('eye_1')) no('有后排的 eye，却没有前排的 eye_1'); for (const [i, n] of eyes.entries()) { const [x, y, z] = at[n]; if (Math.abs(x) > car.L / 2 || y < .7 || y > car.H - .05 || Math.abs(z) > car.W / 2 || Math.abs(z) < .1) no(`${n} 不在车里坐着的人眼睛的位置（离地 ${y.toFixed(2)} 米，离中线 ${Math.abs(z).toFixed(2)} 米）`); if (i && x > at[eyes[i - 1]][0]) no(`${n} 应该在 ${eyes[i - 1]} 后面`); }
if (info.cloth && !fs.existsSync(path.join(dir, 'cloth.glb'))) no('写了 "cloth": true，却没有 cloth.glb。车排进最后一个车位以后运行 npm run cloth');

const list = (t, on, else_) => on ? ok(t) : console.log('· ' + else_), of = (re, n) => { const c = parts.filter(p => re.test(p)).length; return c ? (c < n ? `${c} 个` : '齐了') : 0; };
console.log(`\n${info.name}：长 ${car.L.toFixed(2)} 米，宽 ${car.W.toFixed(2)} 米，高 ${car.H.toFixed(2)} 米，${Math.round(tris / 1e3)} 千个三角形，${(bytes.length / 1e6).toFixed(1)} MB`);
list(`车轮${of(/wheel/, 4)}`, of(/wheel/, 4), '没有 wheel_…：车能动，轮子不转'); list(`车门${of(/door/, 4)}`, of(/door/, 4), '没有 door_…：车门打不开'); list('前盖能开', has('hood'), '没有 hood：前盖打不开'); list('后备箱能开', has('hatch'), '没有 hatch：后备箱打不开');
list(`能坐 ${eyes.length} 排`, eyes.length, '没有 eye_1：没有“坐进去”'); list('内饰单独分开了', has('cabin'), '没有 cabin：内饰会和车身一样亮'); list('大灯会亮', lamp('lamp_head').length, '没有 lamp_head：大灯不亮，也不照地'); list('尾灯会亮', lamp('lamp_tail').length + lamp('lamp_brake').length, '没有 lamp_tail：尾灯不亮'); list('后视镜照得见后面', lamp('mirror').length, '没有 mirror：后视镜只是普通的亮面');
list('有喇叭声', info.sounds?.horn, '没有 horn：没有“按喇叭”'); const quiet = SOUNDS.slice(1).filter(k => !info.sounds?.[k]); if (quiet.length) console.log('· 没有声音，会安静：' + quiet.join('、'));
end();
