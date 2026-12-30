// Lets the velvet cloth fall on the car in the last bay, and writes down where it comes to rest: cars/<name>/cloth.glb.
// Run it again after changing that car, or the car beside it.   npm run cloth [folder of the garage]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document } from '@gltf-transform/core';
import { createCloth } from '../../src/cloth/physics.js';
import { findParkingPlace } from '../../src/car/parking.js';
import { io, readCar } from './car.mjs';
import { measureShape } from './car-shape.mjs';

const THIS_GARAGE = fileURLToPath(new URL('../..', import.meta.url));
const garageFolder = path.resolve(process.argv[2] ?? THIS_GARAGE);

const BACK_WALL = -5.75;
const BAY_WIDTH = 2.6;
/** The points of the cloth are about this far apart, in metres. */
const SPACING = 0.068;

const names = JSON.parse(
  fs.readFileSync(path.join(garageFolder, 'garage.json'), 'utf8'),
).cars.slice(0, 8);
const bayCount = Math.max(4, names.length);
const lastName = names[bayCount - 1];
if (!lastName) {
  console.error(
    `最后一个车位（${bayCount} 号）是空的。绒布只能盖在这个车位的车上，用 "" 占住前面的空位，把车排到最后。`,
  );
  process.exit(1);
}
const readCarNamed = (name) => readCar(path.join(garageFolder, 'cars', name));

const parkedAt = ({ length, origins }) => {
  const wheels = Object.keys(origins).filter((name) => name.startsWith('wheel'));
  const axles = wheels.map((name) => origins[name][0]);
  return findParkingPlace(BACK_WALL, length, axles).place;
};

// ---------- the cars and the cloth ----------

const car = await readCarNamed(lastName);
const place = parkedAt(car);
const shapes = [measureShape(car)];
const besideName = names[bayCount - 2];
const beside = besideName ? await readCarNamed(besideName) : null;
if (beside) shapes.push(measureShape(beside));

/** FORMAT.md says what these mean. */
const length = car.length + 1.38;
const width = 2 * shapes[0].half + 1.53 * car.height;
const size = {
  NX: Math.round(length / SPACING) + 1,
  NZ: Math.round(width / SPACING) | 1, // an odd number, so that one row lies along the middle
  LEN: length,
  WID: width,
  R: 0.8,
  slim: 0.45,
  flare: 0.4,
};

const cloth = createCloth(size);
cloth.cars.push({ ...shapes[0], on: true, x: 0, z: 0 });
if (beside) cloth.cars.push({ ...shapes[1], on: true, x: parkedAt(beside) - place, z: BAY_WIDTH });
Object.assign(cloth.walls, {
  back: BACK_WALL + 0.015 - place,
  right: -2.4,
  pillar: [-9, BACK_WALL + 0.66 - place, -1.96, -1.39],
});

// ---------- the fall ----------

/** Random, but the same every time. */
let seed = 33;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}

/** Spread out above the car, in uneven waves, or it would come down in perfectly even folds. */
function spreadAbove() {
  const { along, across } = cloth.pattern;
  const waves = Array.from({ length: 9 }, () => ({
    alongFrequency: random() * 5 + 2,
    acrossFrequency: random() * 5 - 2.5,
    phase: random() * 6.28,
    height: random() * 0.1,
  }));
  along.forEach((s, k) => {
    const t = across[k];
    const x = s * 0.93 + 0.06;
    const behindWall = Math.max(0, cloth.walls.back + 0.02 - x);
    const wave = waves.reduce(
      (sum, { alongFrequency, acrossFrequency, phase, height }) =>
        sum + height * Math.sin(s * alongFrequency * 1.6 + t * acrossFrequency * 0.3 + phase),
      0,
    );
    cloth.px[k] = x + behindWall;
    cloth.pz[k] = t * 0.93;
    cloth.py[k] = car.height + 0.23 + wave * (0.3 + Math.min(1, Math.abs(t) / 1.6)) - behindWall;
  });
}

/** Six seconds. At first the cloth is slippery, so that it hangs evenly. Then it settles and grips. */
function letItFall() {
  const { feel } = cloth;
  for (let i = 0; i < 360; i++) {
    feel.gripOnPaint = i > 120 ? 0.3 : 0.12;
    feel.gripOnFloor = i > 270 ? 0.5 : 0.04;
    if (i < 90) feel.drag = 1.5;
    else feel.drag = i < 240 ? 2.5 : 8;
    cloth.step(1 / 60, 14);
  }
}

spreadAbove();
letItFall();

// ---------- the file ----------

const document = new Document();
const buffer = document.createBuffer();
const scene = document.createScene();

function addNode(name, attribute, type, values, extras) {
  const accessor = document.createAccessor().setType(type).setArray(values).setBuffer(buffer);
  const primitive = document.createPrimitive().setAttribute(attribute, accessor);
  const mesh = document.createMesh(name).addPrimitive(primitive);
  scene.addChild(document.createNode(name).setMesh(mesh).setExtras(extras));
}

const { px, py, pz } = cloth;
const points = Array.from(px, (x, k) => [x, py[k], pz[k]]).flat();
addNode('cloth', 'POSITION', 'VEC3', new Float32Array(points), size);
shapes.forEach(({ d: distances, ...extras }, i) => {
  const filledUp = new Uint8Array(Math.ceil(distances.length / 4) * 4); // four numbers go together in the file
  filledUp.set(distances);
  addNode(`car${i}`, '_D', 'VEC4', filledUp, extras);
});

const file = path.join(garageFolder, 'cars', lastName, 'cloth.glb');
await io.write(file, document);
console.log(`绒布盖好了：${path.relative(process.cwd(), file)}`);
if (!car.info.cloth) {
  console.log('还要在这辆车的 car.json 里写上 "cloth": true，网页才会用它。');
}
