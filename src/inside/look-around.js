// Looking round from a seat: a finger turns the head, a tap touches what is under it.
import * as THREE from 'three';
import { canvas, capture, claim } from '../page.js';
import { wakeSound } from '../sound.js';
import { allHits, isTap, rayAt } from '../touch.js';
import { togglePart, honk } from '../car/actions.js';
import { inside, stopHead } from './state.js';
import { flashFromSeat, showSeatDoor } from './seat-controls.js';
import { leaveCar } from './inside.js';
import { closeChooser } from './seat-chooser.js';

const { clamp, degToRad } = THREE.MathUtils;

/** Turns the view with a finger, as if one pulled the car round. Returns how far one dot turns it. */
export function turnHead(dx, dy, zoomFactor = 1) {
  const perDot = (degToRad(inside.camera.fov) / innerHeight) * 1.15;
  inside.yaw += dx * perDot;
  inside.pitch += dy * perDot;
  inside.zoom = clamp(inside.zoom * zoomFactor, 0.85, 2.2);
  return perDot;
}

// ---------- a tap ----------

/** The wheel for the horn, the dials for the lamps, and any door. */
function touchCabin(event) {
  const { car, seat, camera } = inside;
  camera.updateMatrixWorld();
  const ray = rayAt(event, camera);
  // Through a window one touches what is behind it, unless the window sits in a door.
  const hit = allHits(car.surfaces).find(
    ({ object }) => !object.material.transparent || object.userData.part,
  );
  if (!hit) return;
  const { part } = hit.object.userData;
  const { center, radius } = car.seats.wheel;
  const place = car.model.worldToLocal(hit.point.clone());
  const isWheel = place.distanceTo(center) < radius + 0.03 && place.x < center.x + 0.1;
  const isDials =
    Math.abs(place.z - center.z) < 0.22 &&
    place.x > center.x + 0.08 &&
    place.x < center.x + 0.5 &&
    place.y > center.y + 0.05;
  // The driver may also hit a gap between the spokes.
  const isGap = seat === 0 && ray.distanceToPoint(car.model.localToWorld(center.clone())) < radius;

  if (!isWheel && isDials && !part) {
    flashFromSeat();
  } else if (isWheel || isGap) {
    honk(car);
  } else if (part) {
    togglePart(car, part);
    showSeatDoor();
  }
}

// ---------- fingers ----------

const fingers = new Map();
/** Where a touch began that may still become a tap. However long the finger rests: a horn is held down, too. */
let tap = null;

export const isTouching = () => fingers.size > 0;

function forgetFingers() {
  fingers.clear();
  stopHead();
}

function onDown(event) {
  if (event.target !== canvas || !inside.seated) return;
  claim(event);
  wakeSound();
  if (event.isPrimary) fingers.clear(); // any other still on the list was lifted unseen
  capture(event);
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, time: performance.now() });
  stopHead();
  tap = fingers.size === 1 ? event : null;
}

function onMove(event) {
  if (!inside.seated) return;
  if (event.target === canvas) claim(event);
  const finger = fingers.get(event.pointerId);
  if (!finger) return;
  if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
    // The button was let go outside the page.
    forgetFingers();
    tap = null;
    return;
  }
  if (tap && !isTap(tap, event)) tap = null;
  const dx = event.clientX - finger.x;
  const dy = event.clientY - finger.y;
  const time = performance.now();
  const seconds = Math.max(0.008, (time - finger.time) / 1000);
  Object.assign(finger, { x: event.clientX, y: event.clientY, time });
  const perDot = turnHead(dx, dy);
  inside.yawSpeed = (inside.yawSpeed + (dx * perDot) / seconds) / 2;
  inside.pitchSpeed = (inside.pitchSpeed + (dy * perDot) / seconds) / 2;
}

function onUp(event) {
  const finger = fingers.get(event.pointerId);
  if (!finger) {
    if (inside.seated && event.target === canvas) claim(event);
    return;
  }
  fingers.delete(event.pointerId);
  claim(event);
  if (performance.now() - finger.time > 80) stopHead();
  inside.yawSpeed = clamp(inside.yawSpeed, -5, 5);
  inside.pitchSpeed = clamp(inside.pitchSpeed, -3, 3);
  if (tap && event.type === 'pointerup' && !inside.journey) {
    stopHead();
    touchCabin(event);
  }
  tap = null;
}

// ---------- keys ----------

const LOOK_KEYS = {
  ArrowLeft: [0.12, 0],
  ArrowRight: [-0.12, 0],
  ArrowUp: [0, 0.09],
  ArrowDown: [0, -0.09],
};

function onKey(event) {
  if (!inside.seated) {
    if (event.key !== 'Escape' || !inside.choosing) return;
    closeChooser();
  } else if (event.key in LOOK_KEYS) {
    const [left, up] = LOOK_KEYS[event.key];
    inside.yaw += left;
    inside.pitch += up;
    event.preventDefault();
  } else if (event.key === 'Escape') {
    leaveCar();
  } else if (event.key.toLowerCase() === 'b') {
    honk(inside.car);
  } else {
    return;
  }
  event.stopImmediatePropagation();
}

export function listenInCar() {
  addEventListener('pointerdown', onDown, true);
  addEventListener('pointermove', onMove, true);
  addEventListener('pointerup', onUp, true);
  addEventListener('pointercancel', onUp, true);
  addEventListener('blur', forgetFingers);
  addEventListener('keydown', onKey, true);
}
