// How the cars move: rolling along their bay and out into the lane, driving to the turntable and back, and rocking on
// their springs. Doors, bonnet and boot hang on springs, too.
import * as THREE from 'three';
import { announce, approach, buzz, reducedMotion } from '../page.js';
import { state, turning } from '../state.js';
import { BAYS, NOSE_OUT, ROOM, TURNTABLE_Z } from '../room-size.js';
import { playHandbrake, playPart, playRolling, playWheelStop } from '../sound.js';
import { turntableGrown } from '../turntable.js';
import { rockCard } from '../card.js';
import { carUnderCloth } from '../cloth/cloth.js';
import { inside, seatedCar } from '../inside/state.js';
import { cars } from './cars.js';
import { findParkingPlace } from './parking.js';
import { updateLamps } from './lamps.js';

const { clamp } = THREE.MathUtils;

/** How quickly a rolling car slows down by itself, and with its brakes, in metres a second for each second. */
const FRICTION = 0.75;
const BRAKES = 7.5;

/** The nearest way from one direction to another, both in radians. */
export function turnTo(from, to) {
  const full = 2 * Math.PI;
  const turn = (to - from) % full;
  if (turn > Math.PI) return from + turn - full;
  if (turn < -Math.PI) return from + turn + full;
  return from + turn;
}

/** The speed at which one can still stop in time for a place that is this far away. */
const speedTowards = (distance, braking, fastest) =>
  Math.sign(distance) * Math.min(fastest, Math.sqrt(2 * braking * Math.abs(distance)));

// ---------- in its bay ----------

/** Parked nose out. */
export function parkCar(car) {
  const { place, atWheelStop } = findParkingPlace(
    ROOM.back,
    car.length,
    car.wheels.map(({ axle }) => axle.position.x),
  );
  car.bay = BAYS[car.info.bayNumber - 1];
  car.parkedZ = place;
  car.leastTravel = atWheelStop - place;
  car.mostTravel = 5.5 - car.length / 2 - car.parkedZ;
  car.holder.position.set(car.bay, 0, car.parkedZ);
  car.holder.rotation.set(0, NOSE_OUT, 0);
}

/** Drives itself back, slowing down as it gets there. */
function driveHome(car, dt) {
  const distance = -car.travel;
  const wanted = speedTowards(distance, 3.2, 3.4);
  car.speed += (wanted - car.speed) * Math.min(1, dt * (reducedMotion ? 60 : 7));
  car.travel += car.speed * dt;
  if (Math.abs(car.travel) >= 0.012 && !reducedMotion) return;
  car.travel = car.speed = 0;
  car.parking = false;
  if (!reducedMotion) playHandbrake(car);
}

function rollFreely(car, dt) {
  car.speed *= Math.exp(-FRICTION * dt);
  if (Math.abs(car.speed) < 0.25) car.speed *= Math.exp(-6 * dt);

  // Brakes by itself before the far side of the lane.
  const room = car.mostTravel - car.travel;
  car.stopping = car.speed > 0.2 && car.speed ** 2 / (2 * BRAKES) >= room;
  if (car.stopping) car.speed = Math.max(0, car.speed - BRAKES * 1.05 * dt);

  car.travel += car.speed * dt;
  if (car.travel > car.mostTravel) {
    car.travel = car.mostTravel;
    car.speed = Math.min(0, car.speed);
  }
  if (car.travel < car.leastTravel) {
    car.travel = car.leastTravel;
    if (car.speed < 0) hitWheelStop(car);
  }
}

function hitWheelStop(car) {
  if (car.speed < -0.25) {
    playWheelStop(car, -car.speed);
    buzz(10);
    car.pitchSpeed += car.speed * 0.1;
  }
  car.speed *= -0.18;
}

/** The car under the cloth stays in its bay. */
function holdStill(car) {
  if (state.drag?.car === car) {
    state.drag = null;
    car.held = false;
  }
  if (!car.parking) car.travel = car.speed = 0;
}

function rollAlongBay(car, dt) {
  if (car.index === state.selected || car.returning) {
    car.acceleration = 0;
    return;
  }
  if (car === carUnderCloth()) holdStill(car);
  const speedBefore = car.speed;
  if (car.parking) driveHome(car, dt);
  else if (!car.held) rollFreely(car, dt);
  car.acceleration = car.held ? 0 : (car.speed - speedBefore) / dt;
}

// ---------- springs ----------

/** The body pitches and leans on its springs. Braking dips the nose. */
function rockBody(car, dt) {
  const isOnTheMove = car.index === state.selected || car.returning;
  const pitchGoal = isOnTheMove ? 0 : clamp(car.acceleration * 0.0032, -0.03, 0.03);
  car.pitchSpeed += ((pitchGoal - car.pitch) * 160 - car.pitchSpeed * 10) * dt;
  car.pitch += car.pitchSpeed * dt;
  car.leanSpeed += (-car.lean * 300 - car.leanSpeed * 10) * dt;
  car.lean += car.leanSpeed * dt;
  if (reducedMotion) car.pitch = car.lean = 0;

  const slowsDown = car.acceleration * Math.sign(car.speed) < -1;
  const brakes = (car.stopping || car.parking) && Math.abs(car.speed) > 0.15 && slowsDown;
  car.braking += (Number(brakes) - car.braking) * Math.min(1, dt * 12);
  car.flash = Math.max(0, car.flash - dt * 1.1);
}

function slamPart(car, part) {
  if (part.speed < -0.8) {
    playPart(car, part, false, -part.speed);
    buzz(10);
    rockCard(car, 1.2);
    if (part.kind === 'door') car.leanSpeed += part.side * 0.25;
    else car.pitchSpeed += 0.4;
  }
  part.amount = 0;
  part.speed = Math.max(0, -part.speed * 0.15);
}

/** Parts overshoot a little when they open, and thud when they shut. */
function swingPart(car, part, dt) {
  if (reducedMotion) {
    if (part.amount > part.open) playPart(car, part, false);
    part.amount = part.open;
    part.speed = 0;
  } else {
    part.speed += ((part.open - part.amount) * 70 - part.speed * 7) * dt;
    part.amount += part.speed * dt;
    if (part.amount < 0) slamPart(car, part);
  }
  const angle = part.amount * part.maxAngle;
  if (part.kind === 'door') {
    part.hinge.rotation.y = part.side * angle;
    part.shadow.visible = part.amount > 0.02;
    part.shadow.material.opacity = 0.24 * Math.sin(clamp(angle, 0, Math.PI / 2));
  } else {
    part.hinge.rotation.z = part.kind === 'hood' ? angle : -angle;
  }
}

/** Wheels turn as far as the car has moved along its own length. On the turntable they stand still. */
function turnWheels(car, dt) {
  let speed = car.speed;
  if (car.index === state.selected || car.returning) {
    const forwards = Math.max(0, -Math.sin(car.holder.rotation.y));
    const isStraight = forwards > 0.5;
    // Two of these steps go into one picture, and the car has moved once for each picture.
    const moved = car.holder.position.z - (car.previousZ ?? car.holder.position.z);
    speed = isStraight ? (moved / Math.max(dt * 2, 0.001)) * forwards : 0;
  } else if (car.held) {
    speed = state.drag?.car === car ? state.drag.speed : 0;
  }
  car.reversing = speed < -0.25;
  for (const { axle, radius } of car.wheels) axle.rotation.z -= (speed / radius) * dt;
  return Math.abs(speed);
}

/** Moves everything on by a very short time, about half a picture. */
export function stepCars(dt) {
  for (const car of cars) rollAlongBay(car, dt);
  let rolling = 0;
  for (const car of cars) {
    rockBody(car, dt);
    for (const part of car.parts) swingPart(car, part, dt);
    rolling += turnWheels(car, dt);
  }
  playRolling(rolling);
}

// ---------- to the turntable and back ----------

/** Speeds up, then slows down as it gets close. */
function glideTo(car, goal, dt) {
  const { position } = car.holder;
  const distance = goal - position.z;
  car.glideSpeed += (speedTowards(distance, 5, 5.2) - car.glideSpeed) * approach(6, dt);
  const step = car.glideSpeed * dt;
  position.z += reducedMotion || Math.abs(step) > Math.abs(distance) ? distance : step;
  if (Math.abs(goal - position.z) < 0.004) {
    position.z = goal;
    car.glideSpeed = 0;
  }
}

const isInLane = (car) => (car.returning ? car.holder.position.z > 0.4 : car.travel > 2);

function driveToTurntable(car, dt) {
  const { position, rotation } = car.holder;
  rotation.y += (turnTo(rotation.y, NOSE_OUT) - rotation.y) * approach(9, dt);
  const mustWait = cars.some((other) => other !== car && isInLane(other));
  if (!mustWait) glideTo(car, TURNTABLE_Z, dt);
  if (position.z <= TURNTABLE_Z - 0.05) return;
  car.onTurntable = true;
  turning.angle = rotation.y;
}

function turnOnTurntable(car, dt) {
  const { rotation } = car.holder;
  const isFree = !state.drag;
  // By itself it starts turning softly.
  car.spinEase = turning.automatic && isFree ? Math.min(1, car.spinEase + dt) : 0;
  turning.angle += dt * 0.42 * car.spinEase;
  if (isFree && !turning.automatic && Math.abs(turning.speed) > 0.01) {
    turning.angle += turning.speed * dt;
    turning.speed *= Math.exp(-dt * 2.5);
  }
  glideTo(car, TURNTABLE_Z, dt);
  const isAboutSeats = inside.choosing || seatedCar();
  rotation.y += (turning.angle - rotation.y) * approach(isAboutSeats ? 2.6 : 14, dt);
}

/** First turns straight, then goes back into its bay. */
function driveBack(car, dt) {
  const { position, rotation } = car.holder;
  const goal = turnTo(rotation.y, NOSE_OUT);
  const off = Math.abs(goal - rotation.y);
  const step = Math.min(4.2, 1.2 + off * 3.2) * dt;
  if (reducedMotion || off < step) rotation.y = goal;
  else rotation.y += Math.sign(goal - rotation.y) * step;

  if (off < 0.22 || position.z < car.parkedZ + 0.5) glideTo(car, car.parkedZ, dt);
  if (off >= 0.001 || position.z !== car.parkedZ) return;
  rotation.y = NOSE_OUT;
  position.y = 0;
  car.returning = car.onTurntable = false;
  car.travel = 0;
  car.speed = car.pushAfterReturn;
  car.pushAfterReturn = 0;
  playHandbrake(car);
  announce(`${car.info.name}停回车位了。`);
}

/** Puts each car where it is in this picture. */
export function placeCars(dt) {
  for (const car of cars) {
    const { position, rotation } = car.holder;
    car.previousZ = position.z;
    position.x = car.bay;
    position.y = 0.027 * turntableGrown();
    if (car.index === state.selected) {
      if (car.onTurntable) turnOnTurntable(car, dt);
      else driveToTurntable(car, dt);
      car.travel = 0; // it goes back to its place in the bay
    } else if (car.returning) {
      driveBack(car, dt);
    } else {
      position.set(car.bay, 0, car.parkedZ + car.travel);
      rotation.y = NOSE_OUT;
    }
    car.body.rotation.set(car.lean, 0, car.pitch);
    car.shadow.position.set(position.x, position.y + 0.006, position.z);
    car.shadow.rotation.y = rotation.y;
    updateLamps(car, dt);
  }
}
