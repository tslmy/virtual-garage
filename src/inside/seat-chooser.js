// Which seat? The roof slides back, and one looks down on the seats with a sign on each.
import * as THREE from 'three';
import { announce, byId, reducedMotion } from '../page.js';
import { camera } from '../scene.js';
import { state, turning } from '../state.js';
import { turnTo } from '../car/motion.js';
import { cars } from '../car/cars.js';
import { setAllParts } from '../car/actions.js';
import { cabinLight } from '../car/fit-car.js';
import { roofOpening, setRoofOpen } from '../car/open-roof.js';
import { rowOfSeat, isRightSeat } from '../car/seats.js';
import { blendView } from '../view/view.js';
import { endZoom } from '../view/zoom.js';
import { view } from '../view/camera.js';
import { inside } from './state.js';
import { fillSeatPlan } from './seat-controls.js';
import { sitDown } from './inside.js';

const { clamp, smoothstep } = THREE.MathUtils;
const card = byId('card');
const chooser = byId('seat-chooser');
const signs = byId('seat-signs');

/** On the turntable the car's nose turns up the screen. */
const NOSE_UP = Math.PI / 2;

/** How far the view has gone up and the roof back, from 0 to 1. */
let opened = 0;
/** The height of the board with the question, which stays the same while it goes away. */
let boardSpace = 0;

export function openChooser() {
  const car = cars[state.selected];
  if (!car?.ready) return;
  if (opened && car !== inside.car) {
    setTimeout(openChooser, 80); // another car is still getting its roof back
    return;
  }
  inside.car = car;
  inside.choosing = true;
  setAllParts(car, 0);
  endZoom();
  fillSeatPlan(signs, car, { withNames: true, onChoose: chooseSeat });
  card.hidden = true;
  chooser.hidden = signs.hidden = false;
  signs.firstChild.focus({ preventScroll: true });
  announce('想坐哪个位子？');
}

function hideChooser() {
  inside.choosing = false;
  endZoom();
  chooser.hidden = signs.hidden = true;
}

/** Back to the card. */
export function closeChooser() {
  hideChooser();
  card.hidden = false;
  byId('sit').focus({ preventScroll: true });
}

function chooseSeat(seat) {
  if (!inside.choosing) return;
  hideChooser();
  sitDown(seat);
}

byId('sit').addEventListener('click', openChooser);
byId('cancel-seat').addEventListener('click', closeChooser);

/** The sign under a finger. Fingers go through the signs to the picture, so that dragging and pinching work there too. */
export function findSeatSign({ clientX, clientY }) {
  return [...signs.children].find((sign) => {
    const { left, right, top, bottom } = sign.getBoundingClientRect();
    return clientX > left && clientX < right && clientY > top && clientY < bottom;
  });
}

/** Keeps the signs on the seats. */
function placeSigns() {
  const { rows } = inside.car.seats;
  const metre = innerHeight / (2 * view.half);
  signs.style.setProperty('--metre', `${metre}px`);
  [...signs.children].forEach((sign, seat) => {
    const row = rowOfSeat(seat);
    const side = rows[0].z * (row === 2 ? 0.68 : 1); // a third row sits closer together
    const place = new THREE.Vector3(rows[row].x + 0.1, 0.8, isRightSeat(seat) ? side : -side);
    inside.car.model.localToWorld(place).project(camera);
    const x = ((place.x + 1) / 2) * innerWidth;
    const y = ((1 - place.y) / 2) * innerHeight;
    sign.style.translate = `calc(${x}px - 50%) calc(${y}px - 50%)`;
  });
}

export function updateChooser() {
  if (inside.choosing) placeSigns();
}

/** The view from above, between the switches at the top and the board at the bottom. */
function viewFromAbove(car) {
  const { roof } = car.seats;
  const aspect = innerWidth / innerHeight;
  let top = 12;
  let bottom = 12;
  if (aspect < 1) {
    const switches = byId('switches');
    top = switches.offsetTop + switches.offsetHeight + 8;
    if (!chooser.hidden) boardSpace = innerHeight - chooser.offsetTop + 8;
    bottom = boardSpace;
  }
  const roofLength = roof.front - roof.rear;
  const middle = new THREE.Vector3((roof.front + roof.rear) / 2, 0.9, 0);
  return {
    target: car.model.localToWorld(middle),
    azimuth: NOSE_UP - Math.PI / 2,
    elevation: 1.5705, // a hair less than straight down, so that up stays up
    fov: 30,
    side: 0,
    lift: (bottom - top) / 2 / innerHeight,
    half: Math.max(
      ((roofLength / 2) * innerHeight) / (innerHeight - top - bottom),
      (car.width * 0.54) / aspect,
    ),
  };
}

/** Changes the view that the page is about to use, while somebody picks a seat and on the way there and back. */
export function aimAtSeats(current, dt) {
  const { car, choosing, seated } = inside;
  if (!car) return;
  const wasOpen = opened > 0;
  const step = reducedMotion ? 1 : dt / 1.3;
  opened = clamp(opened + (choosing ? step : -step), 0, 1);
  const amount = smoothstep(opened, 0, 1);
  if (opened > 0 !== wasOpen) setRoofOpen(car, opened > 0);
  roofOpening.roofOpen.value = smoothstep(opened, 0.3, 0.9);

  const eyeGetsUsedTo = seated ? (state.dark ? 0.6 : 1.12) : 1;
  cabinLight.value = 1.25 * (eyeGetsUsedTo + amount * (state.dark ? 4 : 1.6));
  if (!seated) car.eyeInside.value = amount;
  if (choosing || seated) {
    turning.angle = turnTo(car.holder.rotation.y, NOSE_UP);
    turning.automatic = false;
    turning.speed = 0;
  }
  if (!opened) return;

  const { roof, cutHeight } = car.seats;
  car.model.updateWorldMatrix(true, false);
  roofOpening.roofSpace.value.copy(car.model.matrixWorld).invert();
  roofOpening.roofFrame.value.set(roof.front, roof.rear, roof.halfWidthFront, roof.halfWidthRear);
  roofOpening.roofLine.value.set(cutHeight.middle, cutHeight.front, cutHeight.rear, 0);
  blendView(current, viewFromAbove(car), amount);
}
