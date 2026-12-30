// What the cloth is doing. The other files in this folder share it.
import * as THREE from 'three';
import { bayCount } from '../garage-file.js';
import { cars } from '../car/cars.js';

const carInBay = (bayNumber) => cars.find((car) => car.info.bayNumber === bayNumber);

/** Only the car in the last bay can have a cloth. There is room beside it to fold the cloth up. */
const lastCar = carInBay(bayCount);

export const cloth = {
  /** The car it belongs to, if any car has a cloth. */
  car: lastCar?.info.cloth ? lastCar : undefined,
  /** The car in the bay beside it, if there is one. */
  neighbour: carInBay(bayCount - 1),
  /** Its points and how they move (physics.js). Null until its file has been read. */
  physics: null,
  /** The room in the covered car's own metres. */
  group: new THREE.Group(),

  /**
   * 'covering'  lies still on the car
   * 'loose'     moves, or lies half pulled off
   * 'fallen'    lies on the floor
   * 'folded'    lies folded up beside the car
   * 'returning' comes down on the car again
   */
  stage: 'folded',
  /** How much of the car it covers, from 0 to 1. */
  cover: 1,
  /** False while nothing about it moves. */
  isAwake: false,
  /** Seconds since a hand let go. */
  idleTime: 0,
  /** It comes back as soon as the car is home. */
  isWaiting: false,
  /** One stands close to it. */
  isNear: false,
  /** The way it goes when it slides down: the last hand gave it. */
  direction: { x: 1, z: 0 },
  /** True once somebody has pulled it, and needs no tip any more. */
  isUnderstood: false,
  /** Counts how often its picture has changed. */
  version: 0,
};

export const isOnCar = () =>
  cloth.stage === 'covering' || cloth.stage === 'loose' || cloth.stage === 'returning';

/** The car that may not move or open, because the cloth is on it or on its way. */
export function carUnderCloth() {
  return cloth.physics && (isOnCar() || cloth.isWaiting) ? cloth.car : null;
}

/** The place in the covered car's own metres. Changes the vector it is given. */
export const toCarMetres = (place) => cloth.group.worldToLocal(place);
