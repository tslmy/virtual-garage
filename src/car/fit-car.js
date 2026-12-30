// Turns the 3D model in a car's folder into a car, by the names in the file (skills/make-car/FORMAT.md).
// Whatever has none of these names belongs to the body. A name that is missing takes only its own feature with it.
import * as THREE from 'three';
import { FLOOR_MIRROR_LAYER } from '../scene.js';
import { catchLampLight } from '../lamplight.js';
import { fitLamps, prepareLamp } from './lamps.js';
import { addMirror } from './mirrors.js';
import { addDoorShadow, fitShadow } from './shadows.js';
import { addOpenRoof } from './open-roof.js';
import { fitSeats } from './seats.js';
import { carBoxes } from './cars.js';

/** How far each part opens, in degrees, unless car.json says otherwise. */
const OPENS_BY = { door_fl: 60, door_fr: 60, door_rl: 60, door_rr: 60, hood: 55, hatch: 66 };
const WHEELS = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
const EYES = ['eye_1', 'eye_2', 'eye_3'];
const NAMES = new Set(['cabin', ...Object.keys(OPENS_BY), ...WHEELS, ...EYES]);

/** How bright the cabin is, for the eye that gets used to it. */
export const cabinLight = { value: 1.25 };

/** The name that counts for this node: its own, or that of the nearest node above it. */
function partNameOf(node) {
  while (node && !NAMES.has(node.userData.name)) node = node.parent;
  return node?.userData.name;
}

// ---------- materials ----------

/**
 * The car's own materials stay as they are. Added are the open roof, the light of the other cars,
 * clear windows for whoever sits inside, and less light in the cabin.
 */
function finishMaterial(car, original, isCabin) {
  const material = isCabin ? original.clone() : original;
  prepareLamp(car, material, original.name);
  if (material.transmission) {
    // Glass that bends light would have the whole garage drawn twice.
    material.transmission = 0;
    material.transparent = true;
    material.opacity = Math.min(material.opacity, 0.35);
  }
  // Drawings on the doors and the dash are seen at a slant, and would blur into stains.
  for (const picture of [material.map, material.normalMap]) if (picture) picture.anisotropy = 4;
  const isGlass = material.transparent;
  if (isGlass) material.depthWrite = false;
  else material.side = THREE.DoubleSide;

  material.onBeforeCompile = (shader) => {
    addOpenRoof(shader);
    Object.assign(shader.uniforms, { eyeInside: car.eyeInside, cabinLight });
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      'uniform float eyeInside, cabinLight;\nvoid main() {',
    );
    if (isGlass) {
      // More and more a mirror at a slant, and clearer from inside.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        float slant = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 4.0);
        diffuseColor.a = mix(diffuseColor.a, max(diffuseColor.a, 0.88), slant) * (1.0 - 0.65 * eyeInside);
        #include <opaque_fragment>`,
      );
    }
    if (isCabin) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= 0.45 * cabinLight;
        reflectedLight.indirectSpecular *= 0.3;`,
      );
    }
  };
  material.customProgramCacheKey = () => `car ${isGlass} ${isCabin}`;
  catchLampLight(material, 0.35, car.litBy);
  return material;
}

// ---------- the model ----------

/** Nose to the right, wheels on the floor, as long as car.json says. */
function placeModel(car) {
  const { model, length } = car.info;
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  model.rotation.y = Math.PI / 2;
  // true: measured corner by corner, or a turned wheel would count as larger than it is.
  box.setFromObject(model, true).getSize(size);
  if (length) model.scale.setScalar(length / size.x);
  box.setFromObject(model, true).getSize(size);
  model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  model.updateMatrixWorld(true);
  [car.length, car.height, car.width] = size.toArray();
}

/** Where each named node has its origin. */
function findOrigins(model) {
  const origins = {};
  model.traverse((node) => {
    const { name } = node.userData;
    if (NAMES.has(name)) origins[name] ??= node.getWorldPosition(new THREE.Vector3());
  });
  return origins;
}

/** A group that turns about a point. What is added to its content stays where it is. */
function createHinge(car, point) {
  const hinge = new THREE.Group();
  const content = new THREE.Group();
  hinge.position.copy(point);
  content.position.copy(point).negate();
  hinge.add(content);
  car.model.add(hinge);
  return { hinge, content };
}

function createPart(car, name, hinge) {
  const [kind, corner] = name.split('_');
  const degrees = car.info.open?.[kind] || OPENS_BY[name];
  return {
    kind, // door, hood or hatch
    name,
    hinge,
    side: corner?.endsWith('l') ? -1 : 1,
    maxAngle: THREE.MathUtils.degToRad(degrees),
    /** 1 when it should be open, 0 when it should be shut. */
    open: 0,
    /** How far it is open right now, and how fast that changes. */
    amount: 0,
    speed: 0,
  };
}

function addCarBox(car) {
  const { length, height, width } = car;
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(length * 1.04, height * 1.05, width * 1.05),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  box.geometry.computeBoundingBox();
  box.position.y = height / 2;
  box.userData.car = car;
  car.body.add(box);
  carBoxes.push(box);
}

export function fitCar(car) {
  placeModel(car);
  const { model } = car.info;
  const origins = findOrigins(model);
  const meshes = [];
  model.traverse((node) => node.isMesh && meshes.push({ mesh: node, name: partNameOf(node) }));
  for (const { mesh } of meshes) {
    // Out of the file's tree and into the car's own metres. The shape stays as compact as it came,
    // and wheels that share one go on sharing it.
    mesh.removeFromParent();
    mesh.matrix.copy(mesh.matrixWorld);
    mesh.matrixAutoUpdate = false;
    mesh.geometry.deleteAttribute('tangent');
  }

  car.model = new THREE.Group();
  const contents = {};
  const addHinge = (name) => {
    const { hinge, content } = createHinge(car, origins[name]);
    contents[name] = content;
    return hinge;
  };
  const isThere = (name) => origins[name];
  car.parts = Object.keys(OPENS_BY)
    .filter(isThere)
    .map((name) => createPart(car, name, addHinge(name)));
  car.wheels = WHEELS.filter(isThere).map((name) => ({
    axle: addHinge(name),
    radius: origins[name].y,
  }));

  const finished = new Map();
  for (const { mesh, name } of meshes) {
    const part = car.parts.find((candidate) => candidate.name === name);
    mesh.userData.part = part;
    (contents[name] ?? car.model).add(mesh);
    if (mesh.material.name === 'mirror') {
      addMirror(car, mesh, part);
      continue;
    }
    const isCabin = name === 'cabin';
    const key = `${mesh.material.uuid} ${isCabin}`;
    if (!finished.has(key)) finished.set(key, finishMaterial(car, mesh.material, isCabin));
    mesh.material = finished.get(key);
    if (mesh.material.transparent) mesh.renderOrder = 3;
    if (!isCabin) mesh.layers.enable(FLOOR_MIRROR_LAYER);
    car.surfaces.push(mesh);
  }

  fitSeats(
    car,
    EYES.filter(isThere).map((name) => origins[name]),
  );
  fitLamps(car);
  fitShadow(car);
  car.parts.filter((part) => part.kind === 'door').forEach(addDoorShadow);
  car.body.add(car.model);
  addCarBox(car);
  car.ready = true;
}
