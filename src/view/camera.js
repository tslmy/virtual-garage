// Where the camera stands: before the whole garage, or before the car on the turntable, and on the way between the two.
import * as THREE from 'three';
import { byId, approach } from '../page.js';
import { camera, renderer, shiftPicture } from '../scene.js';
import { bayCount } from '../garage-file.js';
import { BAYS_HALF_WIDTH, BAYS_MIDDLE, TURNTABLE_Z } from '../room-size.js';
import { state, sway, turning } from '../state.js';
import { openingDistance } from '../ceiling-lights.js';
import { cars } from '../car/cars.js';
import { aimAtCloth } from '../cloth/cloth.js';
import { aimAtSeats } from '../inside/seat-chooser.js';
import { blendView, copyView, createView, eyeOf } from './view.js';
import { endZoom, flyToFingers, keepCameraClear, zoomAmount } from './zoom.js';

const { degToRad, lerp, radToDeg, smoothstep } = THREE.MathUtils;
const card = byId('card');

/** The whole garage. */
export const home = createView();
/** The car on the turntable: where the view should be, and where it is. */
const onCarGoal = createView();
const onCar = createView();
/** The view of the picture that comes next. The cloth, the seats and two fingers change it before it is used. */
export const view = createView();

/** 0 before the whole garage, 1 before the car on the turntable. */
let nearCar = 0;

export const isWide = () => innerWidth >= innerHeight;

// ---------- the whole garage ----------

/** From the lane, at the height of someone standing there. */
function aimFromLane(aspect) {
  const isLong = bayCount > 4; // more than four bays don't fit from inside: one looks in from above
  home.fov = Math.min(44, 2 * radToDeg(Math.atan(Math.tan(degToRad(27.5)) / aspect)));
  home.azimuth = isLong ? -0.1 : -0.3;
  home.elevation = isLong ? 0.62 : 0.075;
  home.half = Math.max(BAYS_HALF_WIDTH / aspect, isLong ? 5.6 : 0);
  home.target.set(BAYS_MIDDLE - 0.25, aspect > 1.7 ? 0.95 : 1.15, -1);
  home.lift = 0;
}

/** Upright screens look in from above, with the ceiling taken off. */
function aimFromAbove(aspect) {
  const squat = smoothstep(aspect, 0.5, 0.72);
  home.fov = 17;
  home.azimuth = 0;
  home.elevation = 0.96 - 0.16 * squat;
  home.half = Math.max(BAYS_HALF_WIDTH / aspect, 6.3);
  home.target.set(BAYS_MIDDLE, 0.3, 1.9 - 2 * squat);
  home.lift = 0.03 * (1 - squat);
}

/** The title sign hangs under the buttons at the top, or beside them where there is room. */
function keepTitleClear() {
  camera.clearViewOffset();
  camera.fov = home.fov;
  camera.position.copy(eyeOf(home));
  camera.lookAt(home.target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const corner =
    isWide() && bayCount === 4
      ? new THREE.Vector3(1.25, 2.78, 2.37)
      : new THREE.Vector3(BAYS_MIDDLE + 2.75, 3.43, -8.08);
  corner.project(camera);
  const switches = byId('switches');
  const right = ((1 + corner.x) / 2) * innerWidth;
  const isUnderSwitches = right > innerWidth - switches.offsetWidth - 26;
  const top = isUnderSwitches ? switches.offsetTop + switches.offsetHeight + 8 : 14;
  home.lift = Math.min(home.lift, (1 - corner.y) / 2 - top / innerHeight);
}

/** For the size that the window has now. */
export function fitView() {
  const aspect = innerWidth / innerHeight;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = aspect;
  if (isWide()) aimFromLane(aspect);
  else aimFromAbove(aspect);
  endZoom();
  keepTitleClear();
  if (state.selected >= 0) aimAtCar(true);
}

// ---------- the car on the turntable ----------

/** The view stays clear of the card. jump: no soft movement from where it was. */
function aimAtCar(jump) {
  const car = cars[state.selected];
  const aspect = innerWidth / innerHeight;
  const isBeside = !card.hidden && aspect >= 1.15 && card.offsetWidth < innerWidth * 0.55;
  const top = Math.min(0.2, 90 / innerHeight);
  let bottom = top;
  if (isBeside) bottom = 0.04;
  else if (!card.hidden) bottom = Math.min(0.62, (card.offsetHeight + 20) / innerHeight);
  const freeHeight = Math.max(0.22, 1 - top - bottom);
  const freeWidth = isBeside ? 1 - (card.offsetWidth + 20) / innerWidth : 1;

  onCarGoal.target.set(car.bay, car.height * 0.46, TURNTABLE_Z);
  onCarGoal.azimuth = isWide() ? -0.32 : 0.1;
  onCarGoal.elevation = turning.tilt;
  onCarGoal.half = Math.max((car.length * 0.6) / (aspect * freeWidth), 1.5 / freeHeight);
  onCarGoal.fov = isWide() ? 36 : 30;
  onCarGoal.side = (1 - freeWidth) / 2;
  onCarGoal.lift = (bottom - top) / 2;
  if (jump) copyView(onCarGoal, onCar);
}

function followCar(dt) {
  // How far the card has been scrolled: its sign folds back by as much (style/boards-in-motion.css).
  const [sign] = card.children;
  card.style.setProperty('--fold', card.scrollTop / (sign.offsetHeight + 5));
  aimAtCar(nearCar < 0.02);
  const soft = approach(5, dt);
  onCar.target.lerp(onCarGoal.target, soft);
  for (const name of ['azimuth', 'half', 'fov', 'lift', 'side']) {
    onCar[name] = lerp(onCar[name], onCarGoal[name], soft);
  }
  onCar.elevation = lerp(onCar.elevation, onCarGoal.elevation, approach(12, dt));
}

// ---------- each picture ----------

function updateSway(dt) {
  const soft = approach(4, dt);
  sway.x += (sway.targetX - sway.x) * soft;
  sway.y += (sway.targetY - sway.y) * soft;
}

/** Slides from one value to another, and stops there instead of coming ever closer. */
export function settle(value, goal, soft) {
  const next = value + (goal - value) * soft;
  return Math.abs(goal - next) < 0.0005 ? goal : next;
}

const easeInOut = (t) => t * t * (3 - 2 * t);

export function updateCamera(dt) {
  const hasCar = state.selected >= 0;
  if (hasCar) followCar(dt);
  nearCar = settle(nearCar, hasCar ? 1 : 0, approach(3.4, dt));
  updateSway(dt);

  const amount = easeInOut(nearCar);
  copyView(home, view);
  view.half *= openingDistance();
  blendView(view, onCar, amount);
  view.azimuth += sway.x * (1 - amount);
  view.elevation = Math.max(0.012, view.elevation + sway.y * (1 - amount));

  aimAtCloth(view, dt);
  aimAtSeats(view, dt);
  flyToFingers(view, dt);

  camera.position.copy(eyeOf(view));
  camera.position.y = Math.max(0.12, camera.position.y);
  camera.lookAt(view.target);
  camera.fov = view.fov;
  camera.near = 0.5 - 0.3 * zoomAmount();
  keepCameraClear();
  shiftPicture(camera, view.side, view.lift);
}
