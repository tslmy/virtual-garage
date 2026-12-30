// Sitting in a car: getting in, changing seats, looking round, and getting out.
import * as THREE from 'three';
import { announce, byId, reducedMotion } from '../page.js';
import { scene, shiftPicture } from '../scene.js';
import { playSeat } from '../sound.js';
import { setAllParts } from '../car/actions.js';
import { seatNames } from '../car/seats.js';
import { isWide, view } from '../view/camera.js';
import { inside, stopHead } from './state.js';
import { eyePlace, lensAngle, lookRotation, straightAhead } from './head.js';
import { outsideShare, travel, travelBetween, travelIn, travelOut } from './journey.js';
import {
  doorOfSeat,
  hideSeatControls,
  markSeat,
  setDoor,
  showSeatControls,
  updateTip,
} from './seat-controls.js';
import { stopTilt } from './tilt.js';
import { isTouching } from './look-around.js';

const { clamp, degToRad, lerp } = THREE.MathUtils;
const card = byId('card');

const nameOfSeat = () => seatNames(inside.car.seats.rows.length)[inside.seat];

// ---------- with less motion the picture goes dark instead of travelling ----------

const curtain = byId('curtain');
let dark = 0;
let darkens = false;
let whileDark = null;
/** False until the picture has gone dark for the first time since getting in. */
let hasArrived = false;

function blinkThen(action) {
  whileDark = action;
  darkens = true;
  curtain.hidden = false;
}

function updateCurtain(dt) {
  if (curtain.hidden) return;
  dark = clamp(dark + (darkens ? dt : -dt) / 0.22, 0, 1);
  curtain.style.opacity = dark;
  if (dark === 1 && darkens) {
    darkens = false;
    hasArrived = true;
    whileDark();
  } else if (dark === 0) {
    curtain.hidden = true;
  }
}

// ---------- in, across and out ----------

export function sitDown(seat) {
  const { car } = inside;
  Object.assign(inside, { seated: true, leaving: false, seat, yaw: straightAhead(seat), zoom: 1 });
  inside.pitch = isWide() ? -0.05 : -0.12;
  stopHead();
  hasArrived = false;
  showSeatControls(changeSeat);
  const door = doorOfSeat(car, seat);
  if (reducedMotion) {
    blinkThen(() => (inside.journey = null));
  } else {
    setDoor(door, 1);
    travelIn(door);
  }
  announce(`坐进了${car.info.name}，${nameOfSeat()}。`);
  byId('get-out').focus({ preventScroll: true });
}

function changeSeat(seat) {
  if (!inside.seated || inside.leaving || seat === inside.seat || inside.journey?.kind === 'in')
    return;
  const { seat: fromSeat, yaw: fromYaw } = inside;
  inside.seat = seat;
  stopHead();
  // Whoever looks a little to one side goes on doing so. Everybody else looks ahead from the new seat.
  const looksAhead = Math.abs(fromYaw - straightAhead(fromSeat)) < 0.1;
  const looksBack = Math.abs(fromYaw) > degToRad(60);
  if (looksAhead || looksBack) inside.yaw = straightAhead(seat);
  if (reducedMotion) blinkThen(() => {});
  else travelBetween(fromSeat, fromYaw);
  playSeat(inside.car, 0.8);
  markSeat();
  announce(`换到${nameOfSeat()}。`);
}

export function leaveCar() {
  if (!inside.seated || inside.leaving) return;
  const { car } = inside;
  inside.leaving = true;
  stopTilt();
  hideSeatControls();
  card.hidden = false;
  card.inert = true;
  const arrive = () => {
    inside.seated = inside.leaving = card.inert = false;
    inside.journey = null;
    car.eyeInside.value = 0;
    setAllParts(car, 0);
    byId('sit').focus({ preventScroll: true });
  };
  if (reducedMotion) {
    blinkThen(arrive);
  } else {
    setDoor(doorOfSeat(car, inside.seat), 1);
    travelOut(arrive);
  }
  announce('下车了。');
}

byId('get-out').addEventListener('click', leaveCar);

// ---------- each picture ----------

/** The look keeps gliding a little after a finger has let go. */
function updateHead(dt) {
  if (!inside.journey && !isTouching()) {
    if (!reducedMotion) {
      inside.yaw += inside.yawSpeed * dt;
      inside.pitch += inside.pitchSpeed * dt;
    }
    const slowDown = Math.exp(-dt * 6);
    inside.yawSpeed *= slowDown;
    inside.pitchSpeed *= slowDown;
  }
  // Elastic ends would feel odd in a neck: it simply stops.
  inside.yaw = clamp(inside.yaw, degToRad(-165), degToRad(165));
  inside.pitch = clamp(inside.pitch, degToRad(-62), degToRad(58));
}

function sitStill(carRotation) {
  const { car, camera, yaw, pitch } = inside;
  inside.eye.copy(eyePlace());
  camera.position.copy(inside.eye).applyMatrix4(car.model.matrixWorld);
  camera.quaternion.copy(lookRotation(yaw, pitch)).premultiply(carRotation);
  camera.fov = lensAngle();
  car.eyeInside.value = 1;
}

/** Returns the camera to draw with while somebody sits in a car, otherwise null. */
export function updateInside(dt) {
  updateCurtain(dt);
  if (!inside.seated || (reducedMotion && !hasArrived)) return null;
  updateTip(dt);
  updateHead(dt);
  scene.updateMatrixWorld(true);
  const { car, camera } = inside;
  const carRotation = new THREE.Quaternion().setFromRotationMatrix(car.model.matrixWorld);
  inside.eye ??= new THREE.Vector3();
  if (!inside.journey) sitStill(carRotation);
  else if (!travel(dt, carRotation)) return null;

  // On upright screens the buttons cover the lower edge, so the picture sits a little higher.
  const lift = innerWidth < innerHeight ? 0.07 : 0;
  const fromOutside = outsideShare();
  camera.aspect = innerWidth / innerHeight;
  shiftPicture(camera, view.side * fromOutside, lerp(lift, view.lift, fromOutside));
  return camera;
}
