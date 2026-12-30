// A car's lamps are its materials with these names. They shine by themselves, and from where their middle sits
// light goes out into the garage.
import * as THREE from 'three';
import { camera, untouchable } from '../scene.js';
import { reducedMotion } from '../page.js';
import { NOWHERE, lampLight } from '../lamplight.js';
import { state } from '../state.js';
import { cars } from './cars.js';

const { smoothstep } = THREE.MathUtils;

/** Colours for lamps whose material has none, as red, green and blue. */
const LAMP_COLORS = {
  lamp_head: [1, 0.86, 0.66],
  lamp_tail: [1, 0.03, 0.012],
  lamp_brake: [1, 0.03, 0.012],
  lamp_reverse: [1, 0.95, 0.85],
};

/** If this material is a lamp, gets it ready to shine. */
export function prepareLamp(car, material, originalName) {
  const kind = Object.keys(LAMP_COLORS).find((name) => originalName.startsWith(name));
  if (!kind) return;
  material.userData.lamp = kind;
  if (!material.emissive.getHex()) material.emissive.setRGB(...LAMP_COLORS[kind]);
  material.emissiveIntensity = 0;
  car.lampMaterials.push(material);
}

const hasLamp = (car, kind) =>
  car.lampMaterials.some((material) => material.userData.lamp === kind);

/** The middle of the lamps of this kind on the car's right side, or null. The left side is taken as the same. */
function middleOfLamps(car, kind) {
  const middle = new THREE.Vector3();
  const point = new THREE.Vector3();
  let count = 0;
  for (const { geometry, material, matrix } of car.surfaces) {
    if (!material.name.startsWith(kind)) continue;
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      if (point.fromBufferAttribute(position, i).applyMatrix4(matrix).z <= 0) continue;
      middle.add(point);
      count++;
    }
  }
  return count ? middle.divideScalar(count) : null;
}

const glareTexture = createGlareTexture();

function createGlareTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const glow = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.25, 'rgba(255,255,255,.6)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/** A small glare in the eye of whoever looks into the lamp. side: 1 right, -1 left. */
function createGlare(place, side, isTail, color) {
  const material = new THREE.SpriteMaterial({
    map: glareTexture,
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  // Drawn as if a hand's width nearer, so the curve of the car's own corner doesn't slice it.
  material.onBeforeCompile = (shader) => {
    const placed = 'gl_Position = projectionMatrix * mvPosition;';
    shader.vertexShader = shader.vertexShader.replace(
      placed,
      `${placed}
      vec4 nearer = projectionMatrix * (mvPosition + vec4(0.0, 0.0, 0.22, 0.0));
      gl_Position.z = nearer.z / nearer.w * gl_Position.w;`,
    );
  };
  material.customProgramCacheKey = () => 'glare';
  const sprite = new THREE.Sprite(material);
  sprite.position.set(place.x, place.y, place.z * side);
  sprite.visible = false;
  sprite.raycast = untouchable;
  const facing = new THREE.Vector3(Math.cos(0.38) * (isTail ? -1 : 1), 0, Math.sin(0.38) * side);
  return { sprite, isTail, facing };
}

/** Once all surfaces of the car are known. */
export function fitLamps(car) {
  const head = middleOfLamps(car, 'lamp_head');
  const tail = middleOfLamps(car, 'lamp_tail') ?? middleOfLamps(car, 'lamp_brake');
  if (!head && !tail) return;
  const headMaterial = car.lampMaterials.find((material) => material.userData.lamp === 'lamp_head');
  car.lamps = { highBeam: 0, head: 0, tail: 0, brake: 0, reverse: 0 };
  car.lampPlaces = { head, tail };
  car.lampColor = headMaterial?.emissive.clone() ?? new THREE.Color(...LAMP_COLORS.lamp_head);
  car.glares = [];
  for (const side of [-1, 1]) {
    if (head) car.glares.push(createGlare(head, side, false, car.lampColor));
    if (tail) car.glares.push(createGlare(tail, side, true, new THREE.Color(1, 0.05, 0.02)));
  }
  for (const { sprite } of car.glares) car.model.add(sprite);
}

/** True at the moments of a flash when the lamps are bright. */
function isBrightInFlash(car) {
  if (car.flash <= 0) return false;
  if (!state.dark) return Math.sin(car.flash * 30) > -0.2;
  // In the dark the lamps are on already, so a flash is two calm pulls of the main beam, as in a real car.
  // One is enough for whoever wants less motion.
  const time = (1 - car.flash) / 1.1;
  if (reducedMotion) return time < 0.6;
  return time < 0.22 || (time > 0.44 && time < 0.74);
}

/** Lamps take a moment to warm up and to fade. */
export function updateLamps(car, dt) {
  if (!car.lamps) return;
  const bright = isBrightInFlash(car);
  const low = state.dark ? 1 : bright ? Math.min(1, car.flash * 1.6) : 0;
  const wanted = {
    highBeam: state.dark && bright ? 1 : 0,
    head: low,
    tail: low,
    brake: car.braking,
    reverse: car.reversing ? 1 : 0,
  };
  const warmUp = 1 - Math.exp(-dt / 0.04);
  for (const lamp in car.lamps) {
    const goal = car.covered ? 0 : wanted[lamp];
    car.lamps[lamp] += (goal - car.lamps[lamp]) * warmUp;
    if (car.lamps[lamp] < 0.002) car.lamps[lamp] = 0;
  }
}

function brightenMaterials(car) {
  const { highBeam, head, tail, brake, reverse } = car.lamps;
  const day = state.dark ? 1 : 2.4; // in daylight a lamp has to outshine the room to look lit
  const pull = 1 + 4 * highBeam;
  const tailBrakes = hasLamp(car, 'lamp_brake') ? 0 : brake * 1.6;
  const level = {
    lamp_head: head * day * pull,
    lamp_tail: (tail * 0.8 + tailBrakes) * day,
    lamp_brake: brake * 2 * day,
    lamp_reverse: reverse * 1.4 * day,
  };
  for (const material of car.lampMaterials)
    material.emissiveIntensity = level[material.userData.lamp];
}

const eye = new THREE.Vector3();
const place = new THREE.Vector3();

/** The nearest car in front of this one that stands in its light, and where it is. */
function findCarInBeam(car, toCar) {
  let nearest = { distance: 14, other: null };
  for (const other of cars) {
    if (other === car || !other.ready) continue;
    place.setFromMatrixPosition(other.body.matrixWorld).applyMatrix4(toCar);
    const inBeam = place.x > 1.5 && Math.abs(place.z) < 1.2 + place.x * 0.6;
    if (inBeam && place.x < nearest.distance)
      nearest = { distance: place.x, other, at: place.clone() };
  }
  return nearest;
}

function shineIntoRoom(car, i) {
  const { highBeam, head, tail, brake } = car.lamps;
  const toCar = lampLight.lampSpace.value[i];
  toCar.copy(car.model.matrixWorld).invert();
  const { lampPlaces } = car;
  if (lampPlaces.head) lampLight.lampHead.value[i].set(...lampPlaces.head, head * 15);
  if (lampPlaces.tail) {
    lampLight.lampTail.value[i].set(
      ...lampPlaces.tail,
      tail * 0.3 * (1 + 4 * highBeam) + brake * 0.9,
    );
  }
  lampLight.lampHighBeam.value[i] = highBeam;
  lampLight.lampColor.value[i].copy(car.lampColor);

  const boxMin = lampLight.lampBoxMin.value[i];
  const boxMax = lampLight.lampBoxMax.value[i];
  const { other, at } = findCarInBeam(car, toCar);
  if (other) {
    other.litBy.value = i;
    boxMin.set(at.x - other.length * 0.485, 0.16, at.z - other.width * 0.42);
    boxMax.set(at.x + other.length * 0.485, other.height * 0.8, at.z + other.width * 0.42);
  } else {
    boxMin.copy(NOWHERE);
    boxMax.copy(NOWHERE);
  }
}

function updateGlares(car, i) {
  const { highBeam, head, tail, brake } = car.lamps;
  eye.copy(camera.position).applyMatrix4(lampLight.lampSpace.value[i]);
  for (const { sprite, isTail, facing } of car.glares) {
    // Only when the lamp itself faces the eye.
    const faces = place.copy(eye).sub(sprite.position).normalize().dot(facing);
    const seen = smoothstep(faces, 0.12 - 0.35 * highBeam, 0.85 - 0.25 * highBeam);
    const strength = isTail ? tail * 0.1 + brake * 0.3 : head * (state.dark ? 0.28 : 0.45);
    const opacity = strength * seen * (1 + 2.4 * highBeam);
    sprite.scale.setScalar(0.42 * (1 + 2.6 * highBeam));
    sprite.material.opacity = opacity;
    sprite.visible = opacity > 0.004;
  }
}

/** Hands the lamps of all cars to the shaders. */
export function updateLampLight() {
  let brightest = 0;
  for (const car of cars) car.litBy.value = -1;
  cars.forEach((car, i) => {
    if (!car.lamps) return;
    car.model.updateWorldMatrix(true, false);
    brightenMaterials(car);
    shineIntoRoom(car, i);
    updateGlares(car, i);
    brightest = Math.max(brightest, car.lamps.head, car.lamps.tail, car.lamps.brake);
  });
  lampLight.lampsOn.value = brightest > 0.002 ? 1 : 0;
}
