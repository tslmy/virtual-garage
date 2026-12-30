// Two fingers, a mouse wheel or a trackpad: the camera flies in and out.
//
// What the fingers hold is the grip: a spot in the room that stays under them. On the way in the lens widens, and a view
// from above sinks, as if one came down and walked up to the car.
import * as THREE from 'three';
import { canvas, approach } from '../page.js';
import { camera } from '../scene.js';
import { ROOM } from '../room-size.js';
import { endSway, state, sway, turning } from '../state.js';
import { endOpening } from '../ceiling-lights.js';
import { carBoxes } from '../car/cars.js';
import { carsOnRay, firstHit, rayAt } from '../touch.js';
import { inside, seatedCar } from '../inside/state.js';
import { turnHead } from '../inside/look-around.js';
import { distanceToCloth, isNearCloth } from '../cloth/cloth.js';
import { view } from './camera.js';
import { axesOf, blendView, copyView, createView, eyeOf, lensHeight } from './view.js';

const { clamp, lerp, radToDeg } = THREE.MathUtils;

/** The closest picture is this wide, in metres. */
const CLOSEST = 0.9;
const SEAT_HEIGHT = 0.9;

/** The view as it is without fingers. */
const usual = createView();

/**
 * Where the fingers send the camera, and how far it has come.
 * closeness: 0 is the usual view, 1 the closest. azimuth and elevation: how far it has turned from the usual view.
 */
const createZoom = () => ({
  target: new THREE.Vector3(),
  half: 1,
  closeness: 0,
  azimuth: 0,
  elevation: 0,
});
const goal = createZoom();
const reached = createZoom();

let isZoomed = false;
/** How much of the zoom shows: 1 while zoomed, then it fades on the way back. */
let strength = 0;

const grip = new THREE.Vector3();
/** How far the grip was from the fingers when they took hold, in dots. */
const slip = new THREE.Vector2();
/** The next movement of the fingers takes hold of a new spot. */
let needsGrip = true;

export const isZooming = () => isZoomed;
export const zoomAmount = () => reached.closeness * strength;

/** Back to the usual view. */
export function endZoom() {
  isZoomed = false;
}

export function loseGrip() {
  needsGrip = true;
}

// ---------- from the usual view to the zoomed one ----------

/** Turns a view and widens its lens, by as much of the zoom as amount says. */
function applyTurn(target, { closeness, azimuth, elevation }, amount = 1) {
  const lens = lensHeight(target);
  const wideLens = Math.max(lens, camera.aspect < 1 ? 0.47 : 0.37);
  target.fov = 2 * radToDeg(Math.atan(lens * (wideLens / lens) ** (closeness * amount)));
  target.azimuth += azimuth * amount;
  target.elevation = clamp(
    target.elevation + elevation * amount,
    0.012,
    Math.max(1.3, target.elevation),
  );
  return target;
}

/** The view that the fingers ask for. */
const goalView = () => applyTurn({ ...usual, target: goal.target, half: goal.half }, goal);

/** Changes the view that the page is about to use. */
export function flyToFingers(current, dt) {
  copyView(current, usual);
  if (isZoomed) {
    slideClear();
    const soft = approach(30, dt);
    reached.target.lerp(goal.target, soft);
    for (const name of ['half', 'closeness', 'azimuth', 'elevation']) {
      reached[name] = lerp(reached[name], goal[name], soft);
    }
  } else {
    strength = strength < 0.0005 ? 0 : strength * (1 - approach(4, dt));
    if (!strength) return;
  }
  blendView(current, { target: reached.target, half: reached.half }, strength);
  applyTurn(current, reached, strength);
}

// ---------- the grip ----------

/** What lies under a finger: a car, the cloth, or else the room. From above, the seats. */
function findSpot(event) {
  const { origin, direction } = rayAt(event);
  const floor = inside.choosing ? SEAT_HEIGHT : 0;
  const near = { x: ROOM.left, y: floor, z: ROOM.back };
  const far = { x: ROOM.right, y: ROOM.ceiling, z: ROOM.front };
  const walls = ['x', 'y', 'z']
    .map((axis) => ((direction[axis] > 0 ? far : near)[axis] - origin[axis]) / direction[axis])
    .filter((distance) => distance > 0);
  const things = inside.choosing
    ? []
    : carsOnRay().map((car) => firstHit(car.surfaces)?.distance ?? Infinity);
  const distance = Math.min(...walls, ...things, distanceToCloth(event));
  rayAt(event).at(distance, grip);
}

/** The camera stays where it is, but what it looks at is now as far away as what the fingers hold. */
function takeGrip(x, y) {
  needsGrip = false;
  findSpot({ clientX: x, clientY: y });
  // A finger on the black outside holds the nearest edge of the garage.
  grip.clamp(
    new THREE.Vector3(ROOM.left, 0, ROOM.back),
    new THREE.Vector3(ROOM.right, ROOM.ceiling, ROOM.front),
  );
  const seen = grip.clone().project(camera);
  slip.set(((seen.x + 1) / 2) * innerWidth - x, ((1 - seen.y) / 2) * innerHeight - y);

  const wanted = goalView();
  const eye = eyeOf(wanted);
  const { back } = axesOf(wanted);
  const distance = Math.max(0.3, eye.clone().sub(grip).dot(back));
  goal.half = distance * lensHeight(wanted);
  goal.target.copy(eye).addScaledVector(back, -distance);
}

/** The first movement of the fingers: goes on from the view as it is, wherever that is on its way. */
function startZoom() {
  for (const name of ['closeness', 'azimuth', 'elevation']) reached[name] *= strength;
  reached.target.copy(view.target);
  reached.half = view.half;
  reached.azimuth += sway.x;
  reached.elevation += sway.y;
  usual.azimuth -= sway.x;
  usual.elevation -= sway.y;
  sway.x = sway.y = 0;
  endSway();
  Object.assign(goal, reached, { target: goal.target.copy(reached.target) });
  isZoomed = needsGrip = true;
  strength = 1;
}

// ---------- moving ----------

/** How close the view is once this share of the usual picture is in view: all the way when it is the least possible. */
function closenessAt(factor, share, next, least) {
  const { closeness } = goal;
  if (factor > 1) {
    if (share <= least * 1.001) return 1;
    return 1 - ((1 - closeness) * Math.log(next / least)) / Math.log(share / least);
  }
  return share < 0.999 ? (closeness * Math.log(next)) / Math.log(share) : closeness * factor;
}

/**
 * Never past the edge of the usual picture. Whoever turned the view may already look past it, and is only led back
 * while going out. outside: how far that view goes past the middle.
 */
function keepInPicture(eye, axes, shareInView, outside) {
  const metresPerDot = (Math.max(0, 1 - shareInView.next) * shareInView.full * 2) / innerHeight;
  const middleX = innerWidth / 2 - camera.view.offsetX;
  const middleY = innerHeight / 2 - camera.view.offsetY;
  const fromEye = goal.target.clone().sub(eye);
  const pullBack = (axis, low, high) => {
    const place = fromEye.dot(axis);
    const allowed = outside.dot(axis);
    const kept = clamp(place, Math.min(low, allowed), Math.max(high, allowed));
    goal.target.addScaledVector(axis, kept - place);
  };
  pullBack(axes.right, -middleX * metresPerDot, (innerWidth - middleX) * metresPerDot);
  pullBack(axes.up, (middleY - innerHeight) * metresPerDot, middleY * metresPerDot);
}

/** Makes the picture `factor` times as large. The spot under x, y goes along by dx, dy. */
export function zoomBy(factor, x, y, dx = 0, dy = 0) {
  if (seatedCar()) {
    turnHead(dx, dy, factor);
    return;
  }
  endOpening();
  turning.automatic = false;
  if (!isZoomed) startZoom();
  if (needsGrip) takeGrip(x, y);

  const axes = axesOf(usual);
  const eye = eyeOf(usual);
  const full = eye.clone().sub(grip).dot(axes.back) * lensHeight(usual); // `half` of the usual view, at the grip
  const least = Math.min(0.9, CLOSEST / 2 / full / Math.min(1, camera.aspect));
  const share = goal.half / full;
  const next = clamp(share / factor, least, Math.max(1, share));

  const before = goal.closeness;
  goal.closeness = closenessAt(factor, share, next, least);
  if (goal.closeness < before) {
    // On the way out the view turns back.
    goal.azimuth *= goal.closeness / before;
    goal.elevation *= goal.closeness / before;
  } else if (state.selected < 0 && !isNearCloth()) {
    goal.elevation -= Math.max(0, usual.elevation - 0.5) * (goal.closeness - before);
  }

  const outside = goal.target.clone().sub(eye);
  if (next > share) outside.multiplyScalar(Math.max(0, 1 - next) / Math.max(1e-6, 1 - share));

  // Puts the grip back under the fingers.
  goal.half = next * full;
  const { right, up } = axesOf(goalView());
  const metresPerDot = (goal.half / innerHeight) * 2;
  const fromMiddleX = x + dx + slip.x - (innerWidth / 2 - camera.view.offsetX);
  const fromMiddleY = y + dy + slip.y - (innerHeight / 2 - camera.view.offsetY);
  goal.target
    .copy(grip)
    .addScaledVector(right, -fromMiddleX * metresPerDot)
    .addScaledVector(up, fromMiddleY * metresPerDot);

  keepInPicture(eye, axes, { next, full }, outside);
  slideClear();
  if (next >= 1 && factor < 1) endZoom();
}

/** Close up, a finger beside the cars takes the camera round the spot it flew to. */
export function orbit(dx, dy) {
  goal.azimuth = clamp(goal.azimuth - dx * 0.006, -1.4, 1.4);
  goal.elevation = clamp(
    goal.elevation + dy * 0.005,
    0.05 - usual.elevation,
    1.25 - usual.elevation,
  );
  slideClear();
}

// ---------- out of the way of cars and walls ----------

const hall = new THREE.Box3(
  new THREE.Vector3(ROOM.left + 0.5, 0.2, ROOM.back + 0.75),
  new THREE.Vector3(ROOM.right - 0.5, 2.5, ROOM.front - 0.75),
);
const SIDES = [
  ['x', 'min'],
  ['x', 'max'],
  ['y', 'max'],
  ['z', 'min'],
  ['z', 'max'],
];

/** Pushes a place out of a box by the nearest side. Never out through the floor. */
function pushOut(place, box) {
  if (!box.containsPoint(place)) return;
  const depth = ([axis, side]) => Math.abs(place[axis] - box[side][axis]);
  const [axis, side] = [...SIDES].sort((a, b) => depth(a) - depth(b))[0];
  place[axis] = box[side][axis];
}

/** Keeps a place out of cars, further out while a door is open, and out of walls, floor and ceiling. */
function keepClear(place, room = 0.5) {
  const box = new THREE.Box3();
  for (const carBox of carBoxes) {
    const { parts } = carBox.userData.car;
    const widestDoor = Math.max(0, ...parts.map((part) => part.amount));
    box.copy(carBox.geometry.boundingBox).expandByScalar(room + 0.7 * widestDoor);
    carBox.worldToLocal(place);
    pushOut(place, box);
    carBox.localToWorld(place);
  }
  return box.copy(hall).expandByPoint(eyeOf(usual)).clampPoint(place, place);
}

/** Where something is in the way, the camera slides along it. */
function slideClear() {
  const eye = eyeOf(goalView());
  const moved = keepClear(eye.clone()).sub(eye);
  goal.target.add(moved);
  grip.add(moved);
}

/** For the picture that comes next: the way there may lead through a car. */
export function keepCameraClear() {
  if (strength) keepClear(camera.position, isZoomed ? 0.25 : 0.5);
}

// ---------- fingers, wheel and trackpad ----------

const touches = new Map();
let isPinching = false;

/** The middle between the first two fingers, and how far they are apart. */
function measurePinch() {
  const [a, b = a] = touches.values();
  return {
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
    apart: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
  };
}

function onDown(event) {
  if (event.isPrimary) {
    // The first finger of a new touch: any other still on the list was lifted unseen.
    touches.clear();
    isPinching = false;
  }
  touches.set(event.pointerId, event);
  const [first, second] = touches.values();
  // One of the two may lie on a button or on the card.
  if (!second || (first.target !== canvas && second.target !== canvas)) return;
  event.stopImmediatePropagation();
  needsGrip = true;
  if (isPinching) return;
  // Whatever the first finger began is off.
  canvas.dispatchEvent(new PointerEvent('pointercancel', first));
  touches.clear();
  touches.set(first.pointerId, first).set(event.pointerId, event);
  isPinching = true;
}

function onMove(event) {
  if (!touches.has(event.pointerId)) return;
  const before = measurePinch();
  touches.set(event.pointerId, event);
  if (!isPinching) return;
  event.stopImmediatePropagation();
  const { x, y, apart } = measurePinch();
  const factor = before.apart > 20 ? apart / before.apart : 1;
  zoomBy(factor, before.x, before.y, x - before.x, y - before.y);
}

function onUp(event) {
  if (!touches.delete(event.pointerId) || !isPinching) return;
  event.stopImmediatePropagation();
  needsGrip = true;
  isPinching = touches.size > 0;
}

let lastWheel = { timeStamp: 0, clientX: 0, clientY: 0 };

/** A trackpad pinch comes as a wheel with the Ctrl key ... */
function onWheel(event) {
  if (event.target !== canvas && !event.ctrlKey) return;
  event.preventDefault();
  const { clientX, clientY, timeStamp } = event;
  const moved = Math.hypot(clientX - lastWheel.clientX, clientY - lastWheel.clientY);
  if (timeStamp - lastWheel.timeStamp > 300 || moved > 4) needsGrip = true;
  lastWheel = event;
  const perStep = event.deltaMode ? 0.05 : 0.002; // lines or dots
  zoomBy(2 ** (-event.deltaY * perStep * (event.ctrlKey ? 10 : 1)), clientX, clientY);
}

let lastScale = 1;

/** ... or, in Safari, as a gesture. */
function onGesture(event) {
  event.preventDefault();
  if (event.type === 'gesturestart') needsGrip = true;
  else if (!touches.size) zoomBy(event.scale / lastScale, event.clientX, event.clientY);
  lastScale = event.scale;
}

export function listenForPinches() {
  addEventListener('pointerdown', onDown, true);
  addEventListener('pointermove', onMove, true);
  addEventListener('pointerup', onUp, true);
  addEventListener('pointercancel', onUp, true);
  addEventListener('wheel', onWheel, { passive: false });
  addEventListener('gesturestart', onGesture);
  addEventListener('gesturechange', onGesture);
}
