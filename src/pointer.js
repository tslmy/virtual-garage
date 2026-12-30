// One finger, or the mouse, on the picture: pushes cars along their bay, turns the one on the turntable, looks around,
// and picks things with a tap.
import * as THREE from 'three';
import { canvas, capture, reducedMotion } from './page.js';
import { camera } from './scene.js';
import { endSway, state, sway, turning } from './state.js';
import { wakeSound } from './sound.js';
import { endOpening } from './ceiling-lights.js';
import { honk, togglePart } from './car/actions.js';
import { cars } from './car/cars.js';
import { carUnderCloth } from './cloth/cloth.js';
import { inside } from './inside/state.js';
import { closeChooser, findSeatSign } from './inside/seat-chooser.js';
import { selectCar } from './selection.js';
import { findCar, findPart, isOverCar, isTap } from './touch.js';
import { isZooming, loseGrip, orbit, zoomBy } from './view/zoom.js';

const { clamp } = THREE.MathUtils;

/**
 * One metre forward for this car, as a step on the screen: a finger that moves along it takes the car with it.
 * x, y: the direction. dots: how long that metre is, but never so short that the car jumps.
 */
function forwardOnScreen(car) {
  const toScreen = (ahead) => {
    const z = car.parkedZ + car.travel + car.length / 2 + ahead;
    const place = new THREE.Vector3(car.bay, 0.5, z).project(camera);
    return new THREE.Vector2((place.x * innerWidth) / 2, (-place.y * innerHeight) / 2);
  };
  const step = toScreen(0.5).sub(toScreen(-0.5));
  const dots = step.length() || 1;
  return {
    x: step.x / dots,
    y: step.y / dots,
    dots: Math.max(dots, Math.min(innerWidth, innerHeight) * 0.11),
  };
}

// state.drag: kind is 'car', 'turntable' or 'look'. start is the event it began with, last the one before.

function onDown(event) {
  wakeSound();
  endOpening();
  capture(event);
  const car = findCar(event);
  const time = performance.now();
  const drag = {
    kind: 'look',
    start: event,
    last: event,
    startTime: time,
    lastTime: time,
    hit: car,
  };
  state.drag = drag;
  if (inside.choosing) {
    loseGrip();
  } else if (state.selected >= 0) {
    drag.kind = 'turntable';
    turning.automatic = false;
  } else if (car && !car.returning && car !== carUnderCloth()) {
    Object.assign(drag, {
      kind: 'car',
      car,
      from: car.travel,
      forward: forwardOnScreen(car),
      speed: 0,
    });
    car.held = true;
    car.parking = false;
    car.speed = 0;
  }
}

function turnTurntable(dx, dy, seconds) {
  const turn = dx * 0.009;
  turning.angle += turn;
  turning.speed = turn / Math.max(0.008, seconds);
  turning.tilt = clamp(turning.tilt + dy * 0.004, 0.02, 1.25);
}

function pullCar(drag, event, seconds) {
  const { car, forward, start } = drag;
  const dx = event.clientX - start.clientX;
  const dy = event.clientY - start.clientY;
  const metres = (dx * forward.x + dy * forward.y) / forward.dots;
  const travel = clamp(drag.from + metres, car.leastTravel, car.mostTravel);
  drag.speed = (drag.speed + (travel - car.travel) / Math.max(0.008, seconds)) / 2;
  car.travel = travel;
}

function onMove(event) {
  const { drag } = state;
  if (!drag) {
    if (event.pointerType === 'mouse') showPointerFor(event);
    return;
  }
  const time = performance.now();
  const seconds = (time - drag.lastTime) / 1000;
  const dx = event.clientX - drag.last.clientX;
  const dy = event.clientY - drag.last.clientY;
  if (drag.kind === 'turntable') {
    turnTurntable(dx, dy, seconds);
  } else if (drag.kind === 'car') {
    pullCar(drag, event, seconds);
  } else if (inside.choosing) {
    zoomBy(1, drag.last.clientX, drag.last.clientY, dx, dy);
  } else if (isZooming()) {
    orbit(dx, dy);
  } else {
    const across = (event.clientX - drag.start.clientX) / innerWidth;
    const down = (event.clientY - drag.start.clientY) / innerHeight;
    sway.targetX = clamp(-across * 0.9, -0.34, 0.34);
    sway.targetY = clamp(down * 0.6, -0.05, 0.3);
  }
  drag.last = event;
  drag.lastTime = time;
}

function showPointerFor(event) {
  if (inside.choosing) canvas.style.cursor = findSeatSign(event) ? 'pointer' : 'default';
  else canvas.style.cursor = isOverCar(event) ? 'grab' : 'default';
}

function tapTurntable(event, hit) {
  const selected = cars[state.selected];
  if (hit !== selected) {
    selectCar(hit?.index ?? -1);
    return;
  }
  const part = findPart(event, selected);
  if (part) togglePart(selected, part);
  else honk(selected);
}

function letCarGo(drag, event, wasTapped, isCancelled) {
  const { car, start } = drag;
  const moved = Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY);
  car.held = false;
  if (wasTapped || (isCancelled && moved < 40)) car.travel = drag.from;
  if (wasTapped) {
    selectCar(car.index);
  } else if (isCancelled) {
    car.speed = 0;
  } else {
    const hasRested = performance.now() - drag.lastTime > 90;
    car.speed = clamp(drag.speed, -7, 9) * (hasRested ? 0.2 : 1);
  }
}

function tapWhileLooking(event, hit) {
  if (!inside.choosing) {
    if (hit) selectCar(hit.index);
    return;
  }
  const sign = findSeatSign(event);
  if (sign) sign.click();
  else if (hit !== inside.car) closeChooser();
}

function onUp(event) {
  const { drag } = state;
  if (!drag) return;
  state.drag = null;
  const isCancelled = event.type === 'pointercancel'; // a second finger came down
  const isQuick = performance.now() - drag.startTime < 450;
  const wasTapped = !isCancelled && isQuick && isTap(drag.start, event);
  if (drag.kind === 'turntable') {
    if (wasTapped) tapTurntable(event, drag.hit);
    else if (!reducedMotion) turning.speed = isCancelled ? 0 : clamp(turning.speed, -9, 9);
  } else if (drag.kind === 'car') {
    letCarGo(drag, event, wasTapped, isCancelled);
  } else {
    endSway();
    if (wasTapped) tapWhileLooking(event, drag.hit);
  }
}

/** The view follows a mouse a little. */
function onHover(event) {
  if (event.pointerType !== 'mouse' || reducedMotion) return;
  if (state.drag || isZooming() || state.selected >= 0) return;
  followMouse(event);
}

export function followMouse(event) {
  sway.targetX = (event.clientX / innerWidth - 0.5) * 0.1;
  sway.targetY = (event.clientY / innerHeight - 0.5) * 0.03;
}

export function listenToPicture() {
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  addEventListener('pointermove', onHover);
}
