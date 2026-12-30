// The cars, with everything about them that changes.
import * as THREE from 'three';
import { carInfos } from '../garage-file.js';
import { scene, untouchable } from '../scene.js';

function createCar(info, index) {
  const car = {
    info,
    index,

    // The holder stands on the floor. The body rocks on its springs, and holds the model.
    holder: new THREE.Group(),
    body: new THREE.Group(),
    model: null,
    shadow: createShadow(),

    // In metres. Known once the model has been fitted (fit-car.js).
    length: 4,
    width: 1.8,
    height: 1.6,
    ready: false,
    /** Doors, bonnet and boot. */
    parts: [],
    wheels: [],
    /** What a finger can touch. */
    surfaces: [],
    mirrors: [],
    /** Where one can sit, or null. */
    seats: null,
    lampMaterials: [],
    /** The brightness of each kind of lamp, or null for a car without lamps. */
    lamps: null,

    // Rolling out of its bay: metres from its place, metres a second.
    travel: 0,
    speed: 0,
    acceleration: 0,
    /** A finger holds it. */
    held: false,
    /** It drives itself back to its place. */
    parking: false,
    stopping: false,
    reversing: false,

    // To the turntable and back.
    onTurntable: false,
    returning: false,
    glideSpeed: 0,
    spinEase: 0,
    /** Set off with this speed when it is back in its bay. */
    pushAfterReturn: 0,

    // Rocking on its springs, in radians.
    pitch: 0,
    pitchSpeed: 0,
    lean: 0,
    leanSpeed: 0,

    braking: 0,
    /** Counts down from 1 while the lamps flash. */
    flash: 0,
    /** The cloth hides its lamps. */
    covered: false,

    // Uniforms of its materials.
    litBy: { value: -1 }, // the car behind it, whose lamps shine on it
    eyeInside: { value: 0 }, // 1 while somebody looks out of it
  };
  car.holder.add(car.body);
  scene.add(car.holder);
  return car;
}

function createShadow() {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  shadow.raycast = untouchable;
  shadow.renderOrder = 1;
  scene.add(shadow);
  return shadow;
}

export const cars = carInfos.map(createCar);

/** A box round each car, for finding out quickly which one is under a finger. userData.car is the car. */
export const carBoxes = [];
