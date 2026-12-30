// The velvet cloth over the car in the last bay: what happens to it, and when.
import * as THREE from 'three';
import { announce, approach, byId, buzz, reducedMotion } from '../page.js';
import { loadBakedModel } from '../models.js';
import { scene } from '../scene.js';
import { NOSE_OUT, ROOM } from '../room-size.js';
import { endSway, state } from '../state.js';
import { playClothFalling, playClothSliding, wakeSound } from '../sound.js';
import { endOpening, lightOverLastBays } from '../ceiling-lights.js';
import { selectCar } from '../selection.js';
import { endZoom } from '../view/zoom.js';
import { settle } from '../view/camera.js';
import { blendView } from '../view/view.js';
import { createCloth } from './physics.js';
import { createFloorShade, drawFloorShade, showFloorShade } from './floor-shade.js';
import { createSheet, drawSheet, sheetAmount, showSheet } from './sheet.js';
import { createStack, showStack, stackAmount } from './stack.js';
import { carUnderCloth, cloth, isOnCar } from './state.js';
import { velvetBrightness } from './velvet.js';

export { carUnderCloth } from './state.js';
export { distanceToCloth } from './fingers.js';

const { clamp, smoothstep } = THREE.MathUtils;

// ---------- from the file ----------

/** Where the points come to rest on the car, one list for each axis. */
let atRest = null;
/** How many points lie on the car then. */
let countAtRest = 0;

/** Without its file, the car simply has no cloth. */
export async function loadCloth() {
  if (!cloth.car) return;
  try {
    const file = await loadBakedModel(`${cloth.car.info.folder}cloth.glb`);
    const sheet = file.getObjectByName('cloth');
    const places = sheet.geometry.attributes.position.array;
    atRest = [0, 1, 2].map((axis) => places.filter((_, i) => i % 3 === axis));
    cloth.physics = createCloth(sheet.userData);
    const lyingOn = cloth.neighbour ? ['car0', 'car1'] : ['car0'];
    for (const name of lyingOn) {
      const shape = file.getObjectByName(name);
      if (!shape) continue;
      cloth.physics.cars.push({
        ...shape.userData,
        d: shape.geometry.attributes._d.array,
        x: 0,
        z: 0,
        on: true,
      });
    }
  } catch (error) {
    console.warn('no cloth', error);
  }
}

/** Once the cars stand in their bays. */
export function fitCloth() {
  if (!cloth.physics) return;
  const { car, neighbour, group, physics } = cloth;
  group.position.set(car.bay, 0, car.parkedZ);
  group.rotation.y = NOSE_OUT;
  scene.add(group);
  group.updateMatrixWorld(true);
  const [, shapeBeside] = physics.cars;
  if (shapeBeside) {
    shapeBeside.x = neighbour.parkedZ - car.parkedZ;
    shapeBeside.z = car.bay - neighbour.bay;
  }
  Object.assign(physics.walls, {
    back: ROOM.back + 0.015 - car.parkedZ,
    right: car.bay - ROOM.right + 0.03,
    pillar: [-99, ROOM.back + 0.66 - car.parkedZ, car.bay - 6.235, car.bay - 5.665],
  });
  createSheet();
  createFloorShade();
  createStack();
  layOnCar();
  countAtRest = countPointsOnCar(...atRest);
  showClothButtons();
}

function redraw() {
  drawSheet();
  drawFloorShade();
  cloth.version++;
}

// ---------- on the car ----------

/** The car itself needn't be drawn while the cloth lies still on it. */
function showCar(visible) {
  cloth.car.body.visible = cloth.car.shadow.visible = visible;
}

/** At once, exactly where it rests. */
export function layOnCar() {
  const { physics } = cloth;
  physics.px.set(atRest[0]);
  physics.py.set(atRest[1]);
  physics.pz.set(atRest[2]);
  physics.restHere();
  Object.assign(physics.feel.pull, { x: 0, y: 0, z: 0 });
  Object.assign(cloth, { stage: 'covering', cover: 1, isAwake: false });
  isUnveiled = hasStartedToSlide = false;
  sheetAmount.value = 1;
  stackAmount.value = 0;
  showCar(false);
  cloth.car.covered = true;
  redraw();
}

function countPointsOnCar(px, py, pz) {
  const halfLength = cloth.car.length / 2 + 0.13;
  const halfWidth = cloth.physics.cars[0].half + 0.16;
  let number = 0;
  for (let k = 0; k < px.length; k++) {
    if (py[k] > 0.55 && Math.abs(px[k]) < halfLength && Math.abs(pz[k]) < halfWidth) number++;
  }
  return number;
}

export function wakeCloth() {
  cloth.isAwake = true;
  cloth.idleTime = 0;
  showCar(true);
  if (cloth.stage === 'covering') cloth.stage = 'loose';
}

// ---------- off the car ----------

/** The car has been shown off, and its lamps have greeted. */
let isUnveiled = false;
/** Its own weight has taken it, and one has heard it go. */
let hasStartedToSlide = false;
let slidingTime = 0;

function unveil() {
  if (isUnveiled) return;
  isUnveiled = true;
  const { car } = cloth;
  showTip(false);
  car.covered = false;
  car.flash = 1;
  buzz(12);
  announce(`${car.info.name}亮相了。`);
  showClothButtons();
}

function foldUp() {
  if (cloth.stage !== 'fallen') return;
  cloth.stage = 'folded';
  cloth.isAwake = false;
  showClothButtons();
}

export function letGoOfCloth(hand) {
  const { x, z } = hand.speed;
  const speed = Math.hypot(x, z);
  if (speed > 0.3) Object.assign(cloth.direction, { x: x / speed, z: z / speed });
  cloth.physics.letGo(hand);
  cloth.idleTime = 0;
}

/** An unseen hand takes the front hem, for people who press the car's button instead of pulling. */
let unseenHand = null;

function pullOff() {
  const { physics, stage } = cloth;
  if (!isOnCar() || stage === 'returning' || unseenHand) return;
  if (reducedMotion) {
    wakeCloth();
    cloth.stage = 'fallen';
    cloth.cover = 0;
    unveil();
    foldUp();
    return;
  }
  const { along, across, length } = physics.pattern;
  const fromHem = (k) => Math.hypot(along[k] - (length / 2 - 1.1), across[k]);
  let point = 0;
  for (let k = 1; k < along.length; k++) if (fromHem(k) < fromHem(point)) point = k;
  wakeCloth();
  showTip(false);
  cloth.isUnderstood = true;
  const hand = physics.grab(point, 0.3);
  unseenHand = { hand, start: { ...hand.at }, time: 0 };
}

/** Forward and up in a curve, then down. */
function moveUnseenHand(dt) {
  const { hand, start } = unseenHand;
  const time = (unseenHand.time += dt);
  const lift = 0.25 * Math.sin(Math.min(3.1, time * 2.4)) - Math.max(0, time - 0.8) * 0.5;
  hand.goal.x = start.x + Math.min(3.9, time * time * 2.3);
  hand.goal.y = Math.max(0.35, start.y + lift);
  hand.goal.z = start.z + 0.25 * Math.sin(time * 1.5);
  if (time <= 1.75) return;
  unseenHand = null;
  letGoOfCloth(hand);
  Object.assign(cloth.direction, { x: 1, z: 0 });
}

// ---------- back on the car ----------

let returningTime = 0;

/** isWatched: go and stand close to it. */
export function putBack(isWatched) {
  if (!cloth.physics || cloth.isWaiting || cloth.physics.hands.length) return;
  if (cloth.stage === 'covering' || cloth.stage === 'returning') return;
  cloth.isWaiting = true;
  if (state.selected >= 0) selectCar(-1);
  cloth.car.parking = true;
  cloth.car.pushAfterReturn = 0;
  if (isWatched) {
    cloth.isNear = true;
    endZoom();
    aimClose();
  }
  announce('盖上绒布。');
  showClothButtons();
}

/** Hangs spread out in the air above the car. The tail end hangs down the wall. */
function startReturning() {
  const { car, physics } = cloth;
  const { px, py, pz, pattern, walls, feel } = physics;
  Object.assign(cloth, { isWaiting: false, stage: 'returning', cover: 1, isAwake: true });
  returningTime = 0;
  isUnveiled = false;
  Object.assign(feel, { gripOnPaint: 0.1, drag: 0.6, billow: 5 });
  Object.assign(feel.pull, { x: 0, y: 0, z: 0 });
  car.covered = true;
  pattern.along.forEach((s, k) => {
    const t = pattern.across[k];
    const x = s * 0.93 + 0.06;
    const behindWall = Math.max(0, walls.back + 0.02 - x);
    const waves = 0.05 * Math.sin(s * 3.1 + t) + 0.05 * Math.sin(t * 4.3 + 1);
    px[k] = x + behindWall;
    py[k] = car.height + 0.58 + waves - 0.12 * (t / 2.6) ** 2 - behindWall;
    pz[k] = clamp(t * 0.86, walls.right, 9);
  });
  physics.restHere();
  sheetAmount.value = 0;
  showClothButtons();
}

/** Falls by itself, and is led more and more to where it rests. */
function updateReturning(dt) {
  const { physics } = cloth;
  const { px, py, pz, vx, vy, vz } = physics;
  let share = 0;
  physics.advance(dt, (beat) => {
    returningTime += beat;
    const lead = smoothstep(returningTime, 0.75, 2.1);
    share = reducedMotion || lead >= 1 ? 1 : 1 - Math.exp(-beat * lead * lead * 14);
    if (!share) return;
    for (let k = 0; k < px.length; k++) {
      px[k] += (atRest[0][k] - px[k]) * share;
      py[k] += (atRest[1][k] - py[k]) * share;
      pz[k] += (atRest[2][k] - pz[k]) * share;
      vx[k] *= 1 - share;
      vy[k] *= 1 - share;
      vz[k] *= 1 - share;
    }
  });
  if (returningTime < 1.6) playClothSliding(Math.min(2.5, physics.getPace()));
  if (share < 1) {
    redraw();
    showCar(true);
    return;
  }
  layOnCar();
  Object.assign(physics.feel, { gripOnPaint: 0.32, billow: 3.2 });
  showClothButtons();
  if (cloth.isNear && !cloth.isUnderstood) showTip(true);
}

// ---------- each picture ----------

function fade(dt) {
  const { stage, isWaiting } = cloth;
  let speed = 3.2;
  if (stage === 'folded') speed = -2.6;
  else if (isWaiting && stage !== 'returning') speed = -3;
  sheetAmount.value = clamp(sheetAmount.value + speed * dt, 0, 1);
}

/** It can't stay on the floor when a car wants to drive there. */
function isInTheWay() {
  const { car, neighbour, stage } = cloth;
  if (stage !== 'fallen') return false;
  return Math.abs(car.travel) > 0.03 || neighbour?.travel > 0.3 || state.selected >= 0;
}

function showAmounts(dt) {
  const isStacked = cloth.stage === 'folded' && !cloth.isWaiting;
  const step = reducedMotion ? 1 : dt * 2.6;
  stackAmount.value = clamp(stackAmount.value + (isStacked ? step : -step), 0, 1);
  velvetBrightness.value = 1 + 0.45 * (1 - lightOverLastBays());
  showSheet();
  showFloorShade(sheetAmount.value);
  showStack();
}

/** Once more than half of it hangs off, its own weight takes the rest along. Returns whether it does. */
function slideByItself(dt) {
  const { physics, cover, direction } = cloth;
  const { feel, hands } = physics;
  const slides = !hands.length && cover < 0.56 && cover > 0 && slidingTime < 6;
  if (slides) slidingTime += dt;
  else if (hands.length) slidingTime = 0;
  if (!slides) {
    Object.assign(feel.pull, { x: 0, y: 0, z: 0 });
    return false;
  }
  const x = direction.x + 0.9;
  const z = direction.z * 0.7;
  const long = Math.hypot(x, z) || 1;
  Object.assign(feel.pull, { x: (x / long) * 7, y: 1.2, z: (z / long) * 7 });
  cloth.idleTime = Math.min(cloth.idleTime, 1);
  return true;
}

/** How the cloth feels: slippery while it is pulled or slides, and heavier and heavier while nobody touches it. */
function setFeel(dt, slides) {
  const { physics, cover, idleTime } = cloth;
  const { feel, hands } = physics;
  const isHeld = hands.length > 0;
  if (slides) {
    feel.gripOnPaint = 0.02;
  } else {
    const isPulled = cover < 0.85 && (isHeld || idleTime < 1.2);
    feel.gripOnPaint += ((isPulled ? 0.12 : 0.32) - feel.gripOnPaint) * (1 - Math.exp(-dt * 9));
  }
  if (isHeld) feel.drag = 0.3;
  else feel.drag = clamp(0.35 + (idleTime - 1.2) * 3, 0.35, 9);
}

function followHands(dt) {
  const { physics, direction } = cloth;
  const [hand] = physics.hands;
  if (!hand) {
    cloth.idleTime += dt;
    return;
  }
  cloth.idleTime = 0;
  const { x, z } = hand.speed;
  const speed = Math.hypot(x, z);
  if (speed <= 0.5) return;
  direction.x += (x / speed - direction.x) * 0.1;
  direction.z += (z / speed - direction.z) * 0.1;
}

function updateMoving(dt) {
  const { physics, car } = cloth;
  if (unseenHand) moveUnseenHand(dt);
  followHands(dt);
  cloth.cover =
    cloth.stage === 'fallen'
      ? 0
      : countPointsOnCar(physics.px, physics.py, physics.pz) / countAtRest;
  car.covered = cloth.cover > 0.5;
  const slides = slideByItself(dt);
  setFeel(dt, slides);

  // Comes softly to rest when nobody holds it.
  const isHeld = physics.hands.length > 0;
  const liveliness = isHeld || slides ? 1 : 1 - smoothstep(cloth.idleTime, 1.3, 3.2);
  const stoodStill = physics.getFreedom() === 0;
  physics.advance(dt, () => liveliness < 1 && physics.slowDown(liveliness));
  if (!stoodStill || physics.getFreedom()) redraw();

  if (cloth.cover < 0.08 && cloth.stage === 'loose') {
    cloth.stage = 'fallen';
    cloth.idleTime = 0;
    unveil();
  }
  const pace = physics.getPace();
  if (pace > 0.25 && liveliness > 0.5 && physics.getFreedom() > 0.5) playClothSliding(pace);
  if (slides && !hasStartedToSlide) {
    hasStartedToSlide = true;
    playClothFalling();
  }
  const isAtRest = (cloth.idleTime > 1.2 && pace < 0.05) || cloth.idleTime > 3.2;
  if (isHeld || slides || !isAtRest) return;
  cloth.isAwake = false;
  physics.stopSpeeds();
}

export function updateCloth(dt) {
  const { car, neighbour, physics } = cloth;
  if (!physics) return;
  const isCarHome = !car.returning && !car.parking && state.selected < 0;
  if (cloth.isWaiting && isCarHome && sheetAmount.value <= 0) startReturning();
  fade(dt);
  if (isInTheWay()) foldUp();
  const [, shapeBeside] = physics.cars;
  if (shapeBeside) {
    const isAway = state.selected === neighbour.index || neighbour.returning;
    shapeBeside.on = !isAway && Math.abs(neighbour.travel) < 0.2;
  }
  showAmounts(dt);
  if (!cloth.isAwake) return;
  if (cloth.stage === 'returning') updateReturning(dt);
  else updateMoving(dt);
}

/** Changes whenever the cloth looks different. */
export const clothVersion = () => cloth.version + sheetAmount.value * 7 + stackAmount.value * 13;

// ---------- standing close to it ----------

/** How far the view has come close, from 0 to 1. */
let nearness = 0;
/** From which side one looks, and where a finger has turned that. */
const side = { azimuth: 0, elevation: 0 };
const sideGoal = { azimuth: 0, elevation: 0 };

export const isNearCloth = () => cloth.isNear;

function aimClose() {
  const isWide = innerWidth >= innerHeight;
  Object.assign(
    sideGoal,
    isWide ? { azimuth: -0.2, elevation: 0.13 } : { azimuth: -0.06, elevation: 0.4 },
  );
  if (nearness < 0.02) Object.assign(side, sideGoal);
}

export function turnCloseView(across, down) {
  sideGoal.azimuth = clamp(sideGoal.azimuth - across, -0.95, 0.3);
  sideGoal.elevation = clamp(sideGoal.elevation + down, 0.02, 1.15);
}

export function stepClose() {
  cloth.isNear = true;
  endZoom();
  endSway();
  endOpening();
  aimClose();
  if (!cloth.isUnderstood && cloth.stage === 'covering') showTip(true);
  announce('按住绒布，往外拖，就能揭开。');
  showClothButtons();
}

export function stepBack() {
  if (!cloth.isNear) return;
  cloth.isNear = false;
  endZoom();
  showTip(false);
  foldUp();
  showClothButtons();
}

/** Changes the view that the page is about to use. */
export function aimAtCloth(view, dt) {
  if (!cloth.physics) return;
  nearness = settle(nearness, cloth.isNear ? 1 : 0, approach(3.2, dt));
  if (!nearness) return;
  for (const name in side) side[name] += (sideGoal[name] - side[name]) * approach(9, dt);
  const { car } = cloth;
  const aspect = innerWidth / innerHeight;
  const isWide = aspect >= 1;
  const target = isWide
    ? new THREE.Vector3(car.bay - 0.1, 0.72, car.parkedZ + 1.5)
    : new THREE.Vector3(car.bay - 0.1, 0.35, car.parkedZ + 1.7);
  const half = isWide ? Math.max(1.75, 3.1 / aspect) : Math.max(1.55 / aspect, 2.6);
  const lens = isWide ? { fov: 36, lift: 0 } : { fov: 32, lift: 0.04 };
  blendView(view, { ...side, ...lens, target, half }, smoothstep(nearness, 0, 1));
}

// ---------- words and buttons ----------

export function showTip(visible) {
  byId('cloth-tip').hidden = !visible;
}

/** While the cloth covers it, the car's own button takes it off. Afterwards another one puts it back. */
function showClothButtons() {
  const { car } = cloth;
  const isCovered = Boolean(carUnderCloth());
  byId('cover-button').hidden = isCovered;
  document.querySelector(`[data-car="${car.index}"]`).lastChild.textContent = isCovered
    ? '揭开看看'
    : car.info.short;
}

/**
 * The page is about to bring out this car, or to put one back (-1). Returns true when the cloth comes first:
 * a covered car's button brings one closer, and then takes off its cloth.
 */
export function clothTakesOver(index) {
  if (!cloth.physics) return false;
  if (index >= 0 && index === carUnderCloth()?.index) {
    if (state.selected >= 0) selectCar(-1);
    if (cloth.isWaiting) return true;
    if (cloth.isNear) pullOff();
    else stepClose();
    return true;
  }
  if (index >= 0) {
    if (cloth.isNear) {
      cloth.isNear = false;
      showTip(false);
    }
    foldUp();
  }
  setTimeout(showClothButtons);
  return false;
}

export function listenToClothButtons() {
  if (!cloth.physics) return;
  byId('cover-button').addEventListener('click', () => {
    wakeSound();
    endOpening();
    putBack(true);
  });
  byId('tidy').addEventListener('click', () => {
    if (cloth.stage === 'loose') putBack(false); // straightens a cloth that hangs askew as well
  });
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.selected < 0) stepBack();
  });
}
