// The ceiling lights: groups of tubes that come on one after the other.
import * as THREE from 'three';
import { byId, announce, reducedMotion, approach } from './page.js';
import { FLOOR_MIRROR_LAYER, renderer, scene } from './scene.js';
import { bayCount } from './garage-file.js';
import { ceilingLight } from './room.js';
import { cutMaterial } from './surroundings.js';
import { updateReflections } from './reflections.js';
import { isSoundAwake, play } from './sound.js';
import { state } from './state.js';
import { cars } from './car/cars.js';
import { updateLampLight } from './car/lamps.js';

const { lerp } = THREE.MathUtils;
const lampSwitch = byId('ceiling-lights');

/** From the far left to the last bay. The sixth, over the lift, is always lit. */
const groups = Array.from({ length: 5 }, () => ({
  on: false,
  startsAt: 0,
  light: 0,
  clicked: false,
}));
const lastGroup = groups.at(-1);
const titleSign = { light: 0, startsAt: 0 };

let time = 0;
/** The room no longer looks like the picture that the cars reflect. */
let reflectionsOld = true;
let reflectionsTime = null;
/** Settles at 1 while a car is on the turntable: in the dark that car is lit a little more. */
let attention = 0;

/** Only for the cars: the room carries its own light, and the rest comes from the picture they reflect. */
const skyLight = new THREE.HemisphereLight(0xffffff, 0x5a615f, 0.25);
skyLight.layers.enable(FLOOR_MIRROR_LAYER);
scene.add(skyLight);

export function showSwitch() {
  document.body.classList.toggle('dark', state.dark);
  lampSwitch.setAttribute('aria-pressed', !state.dark);
}

/** gap: seconds from one group to the next. */
export function switchLights(on, gap) {
  state.dark = !on;
  groups.forEach((group, i) => {
    const turn = on ? i : groups.length - 1 - i;
    group.on = on;
    group.startsAt = time + (reducedMotion ? 0 : turn * gap);
  });
  titleSign.startsAt = time + (reducedMotion ? 0 : 4 * gap + 0.25);
  showSwitch();
}

/** A tube starts at a good half, sags for a blink and then comes up: no hard flashing. */
function warmingTube(light, seconds) {
  if (seconds < 0.07) return light + ((0.62 - light) * seconds) / 0.07;
  if (seconds < 0.16) return 0.62 - (0.12 * (seconds - 0.07)) / 0.09;
  return Math.min(1, 0.5 + ((seconds - 0.16) / 0.28) * 0.5);
}

/** Returns true while the group still changes. */
function updateGroup(group, i, dt) {
  const seconds = time - group.startsAt;
  if (seconds < 0) return true;
  const goal = group.on ? 1 : 0;
  if (group.light === goal) return false;
  if (group.on && seconds < 0.1 && !group.clicked) {
    group.clicked = true;
    if (isSoundAwake()) play('tick', { volume: 0.4, rate: 0.86 + i * 0.035, wet: 0.6 });
  }
  if (reducedMotion) group.light = goal;
  else
    group.light = group.on
      ? warmingTube(group.light, seconds)
      : Math.max(0, group.light - dt / 0.1);
  if (group.light >= 1 || !group.on) group.clicked = false;
  reflectionsOld = true;
  return group.light !== goal;
}

function updateTitle(dt) {
  let goal = titleSign.light;
  if (lastGroup.on && time > titleSign.startsAt) goal = 1;
  else if (state.dark) goal = 0.22;
  titleSign.light += (goal - titleSign.light) * (reducedMotion ? 1 : Math.min(1, dt * 7));
}

export function updateCeilingLights(dt) {
  time += dt;
  const changing = groups.filter((group, i) => updateGroup(group, i, dt)).length > 0;
  updateTitle(dt);

  // Like the sensor lamps in real garages, the tubes never go out: they rest at a faint glow.
  const [a, b, c, d, e] = groups.map((group) => lerp(0.085, 1, group.light));
  ceilingLight.lampsLeft.value.set(a, b, c, d);
  ceilingLight.lampsRight.value.set(e, 1);
  ceilingLight.titleLight.value = titleSign.light;

  const longAgo = reflectionsTime === null || time - reflectionsTime > 0.12;
  if (reflectionsOld && (!changing || longAgo)) {
    updateReflections(!changing);
    reflectionsTime = time;
    reflectionsOld = changing;
  }
  updateLampLight();

  attention += (Number(state.selected >= 0) - attention) * approach(5, dt);
  const overBays = groups.slice(1).reduce((sum, group) => sum + group.light, 0) / 4;
  skyLight.intensity = 0.06 + 0.28 * overBays;
  cutMaterial.color.setScalar(0.08 + 0.5 * overBays);
  scene.environmentIntensity = 1 + (1 - overBays) * (0.7 + 2 * attention);
  renderer.toneMappingExposure = 1 + 0.25 * (1 - overBays);
}

/** How bright it is over the last two bays, from 0 to 1. */
export const lightOverLastBays = () => (groups[3].light + groups[4].light) / 2;

/** Changes with every new picture of the lit room. */
export const lightsVersion = () => reflectionsTime ?? 0;

/** Numbers that change whenever the light does. */
export const lightValues = () => [
  skyLight.intensity,
  scene.environmentIntensity,
  titleSign.light,
  lightsVersion(),
];

/** After the graphics chip has lost its memory. */
export function forgetReflections() {
  reflectionsOld = true;
}

// ---------- the opening ----------

const OPENING_GAP = 0.42;
let opening = null;

/** The camera stands this much further back while the garage opens. 1 is its usual place. */
let distance = 1;
export const openingDistance = () => distance;

/** Dim at first. Then the lights come on one by one towards the lift, and each car blinks as if its key had been pressed. */
export function startOpening() {
  if (reducedMotion) {
    switchLights(true, 0);
    return;
  }
  opening = { startsAt: time + 0.55, steps: 0 };
  distance = 1.1;
}

/** Whoever touches something does not have to wait. */
export function endOpening() {
  if (!opening) return;
  const { steps } = opening;
  opening = null;
  if (steps === 0) {
    switchLights(true, 0.03);
    return;
  }
  for (const group of groups) if (!group.light) group.startsAt = Math.min(group.startsAt, time);
  titleSign.startsAt = Math.min(titleSign.startsAt, time + 0.1);
}

export function updateOpening(dt) {
  distance += (1 - distance) * approach(1.3, dt);
  if (distance < 1.0005) distance = 1;
  if (!opening) return;
  const seconds = time - opening.startsAt;
  if (seconds < 0) return;
  if (opening.steps === 0) {
    switchLights(true, OPENING_GAP);
    opening.steps = 1;
  }
  while (opening.steps < 5 && seconds > opening.steps * OPENING_GAP + 0.22) {
    for (const car of cars) {
      const lamp = Math.max(1, car.info.bayNumber - bayCount + 4);
      if (lamp === opening.steps) car.flash = 1;
    }
    opening.steps++;
  }
  if (seconds > 2.6) opening = null;
}

// ---------- the switch ----------

let lastPress = 0;
lampSwitch.addEventListener('click', () => {
  const now = performance.now();
  if (now - lastPress < 250) return;
  lastPress = now;
  endOpening();
  play('switch', { volume: 0.65, wet: 0.45 });
  switchLights(state.dark, state.dark ? 0.16 : 0.1);
  announce(state.dark ? '顶灯关了，车灯亮着。' : '顶灯亮了。');
});
