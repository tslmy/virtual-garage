// Makes the cars that the tests use, all of them from the plain box in tests/box-car. They go into tests/.cars, which is
// not kept in the repository.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PART_NAMES, io } from '../skills/make-car/car.mjs';

export const TEST_CARS = fileURLToPath(new URL('.cars/', import.meta.url));
const BOX_CAR = fileURLToPath(new URL('box-car/', import.meta.url));
const SOME_SOUND = fileURLToPath(new URL('../snd/bump.mp3', import.meta.url));
const CLOTH_TOOL = fileURLToPath(new URL('../skills/make-car/cloth.mjs', import.meta.url));

/** The box has no horn of its own, so it borrows a sound of the garage. */
function copyBoxCar(folder) {
  fs.cpSync(BOX_CAR, folder, { recursive: true });
  fs.copyFileSync(SOME_SOUND, path.join(folder, 'horn.mp3'));
}

/** Copies the box car and changes its 3D model. change gets a function that finds a node by its name. */
async function makeCar(name, change) {
  const folder = path.join(TEST_CARS, name);
  copyBoxCar(folder);
  if (!change) return;
  const file = path.join(folder, 'car.glb');
  const document = await io.read(file);
  const nodes = document.getRoot().listNodes();
  change((nodeName) => nodes.find((node) => node.getName() === nodeName), nodes);
  await io.write(file, document);
}

/** Moves the point that a part turns about, and leaves its shape where it is. */
function moveOrigin(node, [dx, dy, dz]) {
  const move = (moved, sign) => {
    const [x, y, z] = moved.getTranslation();
    moved.setTranslation([x + sign * dx, y + sign * dy, z + sign * dz]);
  };
  move(node, 1);
  for (const child of node.listChildren()) move(child, -1);
}

/** A garage of its own, with a covered box beside another one. */
async function makeCoveredCar() {
  const garage = fs.mkdtempSync(path.join(TEST_CARS, 'garage-'));
  const lastTwo = { cars: ['', '', 'box', 'covered'] };
  fs.writeFileSync(path.join(garage, 'garage.json'), JSON.stringify(lastTwo));
  for (const name of ['box', 'covered']) {
    copyBoxCar(path.join(garage, 'cars', name));
  }
  const infoFile = path.join(garage, 'cars/covered/car.json');
  const info = JSON.parse(fs.readFileSync(infoFile, 'utf8'));
  fs.writeFileSync(infoFile, JSON.stringify({ ...info, cloth: true }));
  execFileSync(process.execPath, [CLOTH_TOOL, garage]);
  fs.renameSync(path.join(garage, 'cars/covered'), path.join(TEST_CARS, 'covered'));
  fs.rmSync(garage, { recursive: true });
}

export default async function buildTestCars() {
  fs.rmSync(TEST_CARS, { recursive: true, force: true });
  fs.mkdirSync(TEST_CARS);
  await makeCar('box');
  await makeCar('only-a-shell', (find, nodes) => {
    for (const node of nodes) if (PART_NAMES.test(node.getName())) node.setName('');
  });
  await makeCar('swapped-doors', (find) => {
    const [left, right] = [find('door_fl'), find('door_fr')];
    left.setName('door_fr');
    right.setName('door_fl');
  });
  await makeCar('wrong-hinge', (find) => moveOrigin(find('door_fl'), [0, 0, -0.9]));
  await makeCar('broken');
  fs.writeFileSync(path.join(TEST_CARS, 'broken/car.json'), '{ "name": "多了一个逗号", }');
  await makeCoveredCar();
}
