// Checks that a car folder fits the garage.   npm run check cars/<name>
import fs from 'node:fs';
import path from 'node:path';
import { validateBytes } from 'gltf-validator';
import { PART_NAMES, readCar } from './car.mjs';

const KNOWN_KEYS =
  'name short latin maker about paint color length ev next cloth open sounds'.split(' ');
const SOUNDS =
  'horn door_open door_shut hood_open hood_shut hatch_open hatch_shut lock park seat'.split(' ');
const UNREADABLE_EXTENSIONS = ['KHR_draco_mesh_compression', 'KHR_texture_basisu'];
/** Names that people give to parts, but that the page doesn't know. */
const LOOKS_LIKE_A_PART =
  /door|wheel|hood|bonnet|hatch|trunk|boot|eye|seat|cabin|interior|车门|车轮/i;

const folder = process.argv[2];
if (!folder) {
  console.error('用法：npm run check cars/车的文件夹');
  process.exit(2);
}
const inFolder = (file) => path.join(folder, file);

// ---------- what to say ----------

let errors = 0;
let warnings = 0;

/** Has to be changed. */
function fail(text) {
  errors++;
  console.log(`✗ ${text}`);
}

/** Worth a look. */
function warn(text) {
  warnings++;
  console.log(`! ${text}`);
}

function finish() {
  const more = warnings ? `，另有 ${warnings} 处值得再看一眼` : '';
  console.log(errors ? `\n有 ${errors} 处要改。` : `\n可以停进车库了${more}。`);
  process.exit(errors ? 1 : 0);
}

/** Without this there is no point in going on. */
function giveUp(text) {
  fail(text);
  finish();
}

const inCentimetres = (metres) => `${Math.round(metres * 100)} 厘米`;

// ---------- car.json ----------

function checkInfo() {
  let info;
  try {
    info = JSON.parse(fs.readFileSync(inFolder('car.json'), 'utf8'));
  } catch (error) {
    giveUp(`car.json 读不出来：${error.message}`);
  }
  if (!info.name) fail('car.json 里没有 name（车名）');
  if (!(info.length > 1.5 && info.length < 8)) {
    fail('car.json 里的 length（车长，单位米）没写，或者不像一辆车的长度');
  }
  for (const key in info) {
    if (!KNOWN_KEYS.includes(key)) warn(`car.json 里的 ${key} 不认识，网页不会用它`);
  }
  if (info.color && !/^#[0-9a-f]{6}$/i.test(info.color)) fail('color 要写成 #rrggbb');
  for (const [name, file] of Object.entries(info.sounds ?? {})) {
    if (!SOUNDS.includes(name))
      warn(`sounds 里的 ${name} 不认识，可以用的有：${SOUNDS.join('、')}`);
    if (!fs.existsSync(inFolder(file))) fail(`找不到声音文件 ${file}`);
  }
  if (info.cloth && !fs.existsSync(inFolder('cloth.glb'))) {
    fail('写了 "cloth": true，却没有 cloth.glb。车排进最后一个车位以后运行 npm run cloth');
  }
}

// ---------- car.glb as a file ----------

/** The description at the start of a GLB file says which extensions are needed to read it. */
function readRequiredExtensions(bytes) {
  try {
    const length = bytes.readUInt32LE(12);
    return JSON.parse(bytes.subarray(20, 20 + length)).extensionsRequired ?? [];
  } catch {
    return giveUp('car.glb 不是一个完整的 GLB 文件');
  }
}

async function checkFile() {
  if (!fs.existsSync(inFolder('car.glb'))) giveUp('没有 car.glb');
  const bytes = fs.readFileSync(inFolder('car.glb'));
  const required = readRequiredExtensions(bytes);
  for (const extension of UNREADABLE_EXTENSIONS) {
    if (!required.includes(extension)) continue;
    giveUp(`car.glb 用了 ${extension}，网页解不开。导出时关掉它，要压缩就用 meshopt`);
  }
  const { issues } = await validateBytes(new Uint8Array(bytes), {
    ignoredIssues: ['UNSUPPORTED_EXTENSION'],
  });
  const problems = issues.messages.filter(({ severity }) => severity === 0);
  for (const { message, pointer } of problems.slice(0, 8)) {
    fail(`car.glb 不合 glTF 标准：${message} ${pointer ?? ''}`);
  }
  if (problems.length) finish();
  const megabytes = bytes.length / 1e6;
  if (megabytes > 12) {
    warn(`car.glb 有 ${megabytes.toFixed(0)} MB，最好小于 12 MB。压缩的办法见 SKILL.md`);
  }
  return megabytes;
}

// ---------- the model ----------

const sumTriangles = ({ meshes }) => meshes.reduce((sum, mesh) => sum + mesh.triangleCount, 0);

function checkModel(car) {
  const { info, root, rawLength, rawWidth } = car;
  if (!car.meshes.length) giveUp('car.glb 里没有任何形状');
  if (rawWidth > rawLength) {
    giveUp('车是横着的。车头要朝 +Z（Blender 里朝 -Y），车顶朝 +Y（Blender 里朝 +Z）');
  }
  const scale = info.length / rawLength;
  if (Math.abs(scale - 1) > 0.03) {
    warn(
      `模型长 ${rawLength.toFixed(2)}，网页会放大 ${scale.toFixed(2)} 倍，让它正好 ${info.length} 米`,
    );
  }
  const triangles = sumTriangles(car);
  if (triangles > 3e5) {
    warn(`${Math.round(triangles / 1e4)} 万个三角形，手机会吃力，最好少于 30 万`);
  }
  if (root.listAnimations().length || root.listSkins().length) {
    warn('动画和骨骼用不上，网页只看静止的样子');
  }
}

function checkNames({ scene }) {
  const counts = {};
  scene.traverse((node) => {
    const name = node.getName();
    if (PART_NAMES.test(name)) {
      counts[name] = (counts[name] ?? 0) + 1;
    } else if (LOOKS_LIKE_A_PART.test(name) && !node.getParentNode()) {
      warn(`节点叫 ${name}，网页不认识这个名字，会当成车身的一部分`);
    }
  });
  for (const [name, count] of Object.entries(counts)) {
    if (count > 1) fail(`有 ${count} 个节点都叫 ${name}，只能有一个`);
  }
}

/** A box round everything that belongs to a part. Null for a part without a shape. */
function boxAround({ meshes }, part) {
  const corners = meshes.filter((mesh) => mesh.part === part).flatMap((mesh) => mesh.readCorners());
  if (!corners.length) return null;
  const reduce = (pick) =>
    corners.reduce((sum, corner) => sum.map((value, axis) => pick(value, corner[axis])));
  const min = reduce((a, b) => Math.min(a, b));
  const max = reduce((a, b) => Math.max(a, b));
  return { min, max, middle: min.map((value, axis) => (value + max[axis]) / 2) };
}

/** Where each kind of part turns, how far its origin is from there, and how far it may be. */
const TURNS_ABOUT = {
  wheel: {
    place: '车轴中心',
    distance: ([x, y], { middle }) => Math.hypot(x - middle[0], y - middle[1]),
    allowed: 0.03,
  },
  door: { place: '车门前沿的铰链', distance: ([x], { max }) => Math.abs(x - max[0]), allowed: 0.3 },
  hood: { place: '前盖后沿的铰链', distance: ([x], { min }) => Math.abs(x - min[0]), allowed: 0.3 },
  hatch: {
    place: '后备箱盖上沿的铰链',
    distance: ([x, y], { max }) => Math.hypot(x - max[0], y - max[1]),
    allowed: 0.3,
  },
};

/** Left and right, front and back, and each hinge where it belongs. */
function checkPart(car, name) {
  const { origins } = car;
  const [kind, corner = ''] = name.split('_');
  const origin = origins[name];
  const box = boxAround(car, name);
  if (!box) {
    fail(`${name} 里没有形状`);
    return;
  }
  const isLeft = box.middle[2] < 0;
  if ((corner.endsWith('l') && !isLeft) || (corner.endsWith('r') && isLeft)) {
    fail(`${name} 在车的另一边。左右按坐在车里的人算`);
  }
  const partBehind = corner.startsWith('f') && origins[`${kind}_r${corner[1]}`];
  if (partBehind && origin[0] < partBehind[0]) fail(`${name} 在后面，车头车尾反了`);
  const { place, distance, allowed } = TURNS_ABOUT[kind];
  const off = distance(origin, box);
  if (off > allowed) {
    fail(
      `${name} 的原点离${place}有 ${inCentimetres(off)}，转起来会飞出去。把节点的原点移到${place}`,
    );
  }
}

const findLamps = ({ meshes }, kind) => meshes.filter(({ material }) => material.startsWith(kind));

function checkLamps(car) {
  const lamps = findLamps(car, 'lamp_head');
  if (!lamps.length) return;
  const isAtFrontRight = ([x, , z]) => x > 0 && z > 0;
  if (!lamps.some((mesh) => mesh.readCorners().some(isAtFrontRight))) {
    fail('lamp_head（大灯）不在车头，或者只有左边有');
  }
}

const findEyes = ({ origins }) => ['eye_1', 'eye_2', 'eye_3'].filter((name) => origins[name]);

function checkEyes(car) {
  const eyes = findEyes(car);
  if (eyes.length && !car.origins.eye_1) fail('有后排的 eye，却没有前排的 eye_1');
  eyes.forEach((name, i) => {
    const [x, y, z] = car.origins[name];
    const fromMiddle = Math.abs(z);
    const isInCar = Math.abs(x) <= car.length / 2 && fromMiddle <= car.width / 2;
    const isAtHeadHeight = y >= 0.7 && y <= car.height - 0.05;
    if (!isInCar || !isAtHeadHeight || fromMiddle < 0.1) {
      const where = `离地 ${y.toFixed(2)} 米，离中线 ${fromMiddle.toFixed(2)} 米`;
      fail(`${name} 不在车里坐着的人眼睛的位置（${where}）`);
    }
    const nameBefore = eyes[i - 1];
    if (i && x > car.origins[nameBefore][0]) fail(`${name} 应该在 ${nameBefore} 后面`);
  });
}

// ---------- what this car can do ----------

function describe(car, megabytes) {
  const { info, origins } = car;
  const [length, width, height] = [car.length, car.width, car.height].map((size) =>
    size.toFixed(2),
  );
  const triangles = Math.round(sumTriangles(car) / 1e3);
  console.log(
    `\n${info.name}：长 ${length} 米，宽 ${width} 米，高 ${height} 米，` +
      `${triangles} 千个三角形，${megabytes.toFixed(1)} MB`,
  );

  const countParts = (kind) => Object.keys(origins).filter((name) => name.startsWith(kind)).length;
  const howMany = (count, all) => (count < all ? `${count} 个` : '齐了');
  const wheels = countParts('wheel');
  const doors = countParts('door');
  const rows = findEyes(car).length;
  const hasLamp = (...kinds) => kinds.some((kind) => findLamps(car, kind).length);
  const abilities = [
    [wheels, `车轮${howMany(wheels, 4)}`, '没有 wheel_…：车能动，轮子不转'],
    [doors, `车门${howMany(doors, 4)}`, '没有 door_…：车门打不开'],
    [origins.hood, '前盖能开', '没有 hood：前盖打不开'],
    [origins.hatch, '后备箱能开', '没有 hatch：后备箱打不开'],
    [rows, `能坐 ${rows} 排`, '没有 eye_1：没有“坐进去”'],
    [origins.cabin, '内饰单独分开了', '没有 cabin：内饰会和车身一样亮'],
    [hasLamp('lamp_head'), '大灯会亮', '没有 lamp_head：大灯不亮，也不照地'],
    [hasLamp('lamp_tail', 'lamp_brake'), '尾灯会亮', '没有 lamp_tail：尾灯不亮'],
    [hasLamp('mirror'), '后视镜照得见后面', '没有 mirror：后视镜只是普通的亮面'],
    [info.sounds?.horn, '有喇叭声', '没有 horn：没有“按喇叭”'],
  ];
  for (const [isThere, yes, no] of abilities) console.log(isThere ? `✓ ${yes}` : `· ${no}`);
  const silent = SOUNDS.filter((name) => name !== 'horn' && !info.sounds?.[name]);
  if (silent.length) console.log(`· 没有声音，会安静：${silent.join('、')}`);
}

checkInfo();
const megabytes = await checkFile();
const car = await readCar(folder);
checkModel(car);
checkNames(car);
for (const name in car.origins) {
  if (/^(door|hood|hatch|wheel)/.test(name)) checkPart(car, name);
}
checkLamps(car);
checkEyes(car);
describe(car, megabytes);
finish();
