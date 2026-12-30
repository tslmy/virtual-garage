// Fingers on the cloth: pulling it, looking round it, and tapping it or the folded stack.
import * as THREE from 'three';
import { canvas, capture, claim, reducedMotion } from '../page.js';
import { camera } from '../scene.js';
import { ROOM } from '../room-size.js';
import { state } from '../state.js';
import { wakeSound } from '../sound.js';
import { endOpening } from '../ceiling-lights.js';
import { showHelp } from '../buttons.js';
import { followMouse } from '../pointer.js';
import { inside, seatedCar } from '../inside/state.js';
import { carsOnRay, findCar, firstHit, isTap, rayAt } from '../touch.js';
import { isZooming } from '../view/zoom.js';
import {
  layOnCar,
  letGoOfCloth,
  putBack,
  showTip,
  stepBack,
  stepClose,
  turnCloseView,
  wakeCloth,
} from './cloth.js';
import { sheetAmount } from './sheet.js';
import { isOverStack } from './stack.js';
import { cloth, toCarMetres } from './state.js';

const { clamp, degToRad, smoothstep } = THREE.MathUtils;

// ---------- what is under a finger ----------

/** The point of the cloth nearest to the finger, and how far away it is. Null where another car stands in front. */
function findPoint(event) {
  const { physics, stage, car } = cloth;
  if (!physics || stage === 'folded' || sheetAmount.value < 0.5) return null;
  const inRoom = rayAt(event);
  const ray = inRoom.clone().applyMatrix4(cloth.group.matrixWorld.clone().invert());
  const { columns, rows } = physics.pattern;
  const { px, py, pz } = physics.shown;
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const place = new THREE.Vector3();
  let found = null;

  const tryTriangle = (...points) => {
    corners.forEach((corner, i) => corner.set(px[points[i]], py[points[i]], pz[points[i]]));
    if (!ray.intersectTriangle(...corners, false, place)) return;
    const distance = place.distanceTo(ray.origin);
    if (distance <= 0.05 || (found && distance >= found.distance)) return;
    const fromCorners = corners.map((corner) => corner.distanceToSquared(place));
    found = { point: points[fromCorners.indexOf(Math.min(...fromCorners))], distance };
  };
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const k = row * columns + column;
      tryTriangle(k, k + columns, k + 1);
      tryTriangle(k + 1, k + columns, k + columns + 1);
    }
  }
  if (!found) return null;
  const isHidden = carsOnRay().some((other) => {
    if (other === car && !car.body.visible) return false;
    return firstHit(other.surfaces)?.distance < found.distance - 0.03;
  });
  return isHidden ? null : found;
}

export const distanceToCloth = (event) => findPoint(event)?.distance ?? Infinity;

// ---------- a finger that pulls ----------

/** Not into the wall, through a pillar's side of the lane, or into the car beside it. */
function isBlocked({ x, y, z }) {
  const { car, neighbour } = cloth;
  if (x > ROOM.right - 0.25 || z < ROOM.back + 0.12) return true;
  if (y > 2.62 && z > car.parkedZ + 9) return true;
  if (!neighbour) return false;
  const { position } = neighbour.holder;
  return (
    Math.abs(x - position.x) < neighbour.width / 2 + 0.12 &&
    Math.abs(z - position.z) < neighbour.length / 2 + 0.12 &&
    y < neighbour.height + 0.1
  );
}

/**
 * Where a held spot goes: always under the finger. Pulled down the screen it also comes nearer, along the floor in the
 * end. It never goes through a car, a wall or the floor.
 */
function leadHand(finger, event) {
  const { origin, direction } = rayAt(event);
  const { start, place, distance, metresPerDot, hand } = finger;
  const down = Math.max(0, event.clientY - start.clientY) * metresPerDot;

  // The hand moves in a plane: upright seen from the front, level seen from above.
  const level = smoothstep(-direction.y, 0.3, 0.75);
  const facing = new THREE.Vector3(-direction.x, 0, -direction.z)
    .normalize()
    .multiplyScalar(1 - level);
  facing.y = level;
  facing.normalize();
  const towardsViewer = down * 1.15 * (1 - level);
  const inPlane = place.clone();
  inPlane.y -= level * Math.min(down * 0.25, place.y * 0.5);
  const slant = facing.dot(direction);
  let reach = slant ? (inPlane.sub(origin).dot(facing) + towardsViewer) / slant : distance;
  if (direction.y < -1e-3) reach = Math.min(reach, (origin.y - 0.16) / -direction.y); // a hand above the floor
  reach = clamp(reach, 1.6, distance + 1.5);

  const isBlockedAt = (far) => isBlocked(origin.clone().addScaledVector(direction, far));
  const wanted = reach;
  for (let i = 0; i < 60 && reach > 1.6 && isBlockedAt(reach); i++) reach -= 0.12;
  if (reach < wanted) {
    // Right up to the edge: steps of 12 cm would make the hand jump.
    let tooFar = reach + 0.12;
    for (let i = 0; i < 7; i++) {
      const middle = (reach + tooFar) / 2;
      if (isBlockedAt(middle)) tooFar = middle;
      else reach = middle;
    }
  }
  const { x, y, z } = toCarMetres(origin.clone().addScaledVector(direction, reach));
  Object.assign(hand.goal, { x, y, z });
  hand.onScreen = { x: event.clientX, y: event.clientY };
}

/** Sends a wave through the cloth from this point. */
function poke(point) {
  const { physics, isNear, isUnderstood } = cloth;
  const { pattern, vx, vy, vz, nx, ny, nz } = physics;
  const { along, across } = pattern;
  wakeCloth();
  for (let k = 0; k < along.length; k++) {
    const distance = Math.hypot(along[k] - along[point], across[k] - across[point]);
    const push = 1.1 * Math.exp(-distance * distance * 14);
    vx[k] += nx[k] * push;
    vy[k] += ny[k] * push;
    vz[k] += nz[k] * push;
  }
  if (isNear && !isUnderstood) showTip(true);
}

// ---------- events ----------

/** Fingers on the cloth, up to two. hand is null until the finger has moved enough to pull. */
const fingers = new Map();
/** One finger beside the cloth: it looks round, or lies on the folded stack. */
let looking = null;

const isFree = () => state.selected < 0 && !seatedCar() && !inside.choosing;

function letGoOfEverything() {
  for (const { hand } of fingers.values()) if (hand) letGoOfCloth(hand);
  fingers.clear();
  looking = null;
}

function takeEvent(event) {
  claim(event);
  wakeSound();
  showHelp(false);
}

function onDown(event) {
  if (event.target !== canvas || !isFree() || event.button > 0) return;
  if (event.isPrimary) letGoOfEverything(); // any other still on the list was lifted unseen
  if (fingers.size >= 2 || looking) {
    claim(event);
    return;
  }
  const found = cloth.stage === 'returning' ? null : findPoint(event);
  if (found) {
    takeEvent(event);
    endOpening();
    capture(event);
    fingers.set(event.pointerId, {
      ...found,
      start: event,
      startTime: performance.now(),
      place: rayAt(event).at(found.distance, new THREE.Vector3()),
      metresPerDot: (2 * found.distance * Math.tan(degToRad(camera.fov / 2))) / innerHeight,
      hand: null,
    });
    return;
  }
  if (fingers.size) {
    claim(event);
    return;
  }
  const onStack = isOverStack(event);
  if (!onStack && (!cloth.isNear || findCar(event))) return;
  takeEvent(event);
  if (!onStack) capture(event);
  looking = {
    id: event.pointerId,
    onStack,
    start: event,
    last: event,
    startTime: performance.now(),
  };
}

function pull(finger, event) {
  if (!finger.hand) {
    const { clientX, clientY } = finger.start;
    if (Math.hypot(event.clientX - clientX, event.clientY - clientY) < 7) return;
    finger.hand = cloth.physics.grab(finger.point);
    wakeCloth();
    cloth.isUnderstood = true;
    showTip(false);
  }
  leadHand(finger, event);
}

function onMove(event) {
  const isMouse = event.pointerType === 'mouse';
  // The button was let go outside the page.
  if (isMouse && !(event.buttons & 1)) letGoOfEverything();
  const finger = fingers.get(event.pointerId);
  if (finger) {
    claim(event);
    pull(finger, event);
  } else if (looking?.id === event.pointerId) {
    claim(event);
    const across = (event.clientX - looking.last.clientX) / innerWidth;
    const down = (event.clientY - looking.last.clientY) / innerHeight;
    if (!looking.onStack) turnCloseView(across * 2.2, down * 1.6);
    looking.last = event;
  } else if (isMouse && event.target === canvas && !state.drag && isFree() && !fingers.size) {
    const isOverCloth = cloth.stage !== 'returning' && findPoint(event);
    if (!isOverCloth && !isOverStack(event)) return;
    canvas.style.cursor = 'grab';
    if (!reducedMotion && !isZooming()) followMouse(event);
    event.stopImmediatePropagation();
  }
}

function onUp(event) {
  const isCancelled = event.type === 'pointercancel';
  const wasTapped = ({ start, startTime }) =>
    !isCancelled && isTap(start, event) && performance.now() - startTime < 450;

  const finger = fingers.get(event.pointerId);
  if (finger) {
    claim(event);
    fingers.delete(event.pointerId);
    if (finger.hand) {
      letGoOfCloth(finger.hand);
      // A second finger came down for a pinch: nothing has happened.
      const { clientX, clientY } = finger.start;
      const moved = Math.hypot(event.clientX - clientX, event.clientY - clientY);
      if (isCancelled && cloth.cover > 0.985 && moved < 40) layOnCar();
    } else if (wasTapped(finger)) {
      if (cloth.isNear || cloth.stage === 'fallen') poke(finger.point);
      else stepClose();
    }
  } else if (looking?.id === event.pointerId) {
    claim(event);
    const { onStack } = looking;
    const isTapped = wasTapped(looking);
    looking = null;
    if (!isTapped) return;
    if (onStack) putBack(true);
    else stepBack();
  }
}

export function listenToCloth() {
  if (!cloth.physics) return;
  addEventListener('pointerdown', onDown, true);
  addEventListener('pointermove', onMove, true);
  addEventListener('pointerup', onUp, true);
  addEventListener('pointercancel', onUp, true);
  addEventListener('blur', letGoOfEverything);
}
