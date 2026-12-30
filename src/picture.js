// Draws the garage. Nothing is drawn while nothing changes, which saves the battery.
import * as THREE from 'three';
import { renderer, scene, camera } from './scene.js';
import {
  ceilingLight,
  roomFading,
  roomParts,
  showRoomFor,
  showWholeRoom,
  tubeBrightness,
} from './room.js';
import { lightValues } from './ceiling-lights.js';
import { drawFloorMirror, floorMirror } from './floor-mirror.js';
import { turntableGrown } from './turntable.js';
import { cars } from './car/cars.js';
import { cabinLight } from './car/fit-car.js';
import { mirrorsWaiting, updateMirrors } from './car/mirrors.js';
import { setRoofOpen } from './car/open-roof.js';
import { clothVersion } from './cloth/cloth.js';

export function drawPicture(cam) {
  scene.updateMatrixWorld();
  cam.updateMatrixWorld();
  updateMirrors();
  drawFloorMirror(cam);
  showRoomFor(cam);
  renderer.render(scene, cam);
}

/** Everything that decides how the next picture looks, as text. Two equal ones look the same. */
export function describePicture(cam) {
  cam.updateMatrixWorld();
  const numbers = [
    innerWidth,
    innerHeight,
    ...cam.matrixWorld.elements,
    ...cam.projectionMatrix.elements,
    ...lightValues(),
    ceilingLight.titleLight.value,
    tubeBrightness.value,
    roomFading(),
    turntableGrown(),
    cabinLight.value,
    mirrorsWaiting(),
    clothVersion(),
  ];
  for (const car of cars) {
    const { position, rotation } = car.holder;
    numbers.push(...position.toArray(), rotation.y, car.pitch, car.lean, car.eyeInside.value);
    numbers.push(car.wheels[0]?.axle.rotation.z ?? 0);
    numbers.push(...car.parts.map((part) => part.amount), ...Object.values(car.lamps ?? {}));
  }
  return numbers.map((number) => Math.round(number * 1e5)).join();
}

/**
 * Draws everything once before the garage opens, in every way it will be needed: the cars without their roofs, on the
 * screen and in the floor, and everything, also what is hidden now, on the screen and in a car's mirror. Otherwise a
 * phone builds that drawing code in the middle of a movement, and the picture stops.
 */
export function rehearse() {
  const carMirror = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4 });
  const drawInto = (target, cam) => {
    showWholeRoom();
    roomParts.rim.traverse((object) => (object.visible = true)); // shows only from above
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
  };

  drawFloorMirror(camera);
  const before = [];
  scene.traverse((object) => {
    const { visible, frustumCulled } = object;
    before.push({ object, visible, frustumCulled });
  });
  for (const isRoofOpen of [true, false]) {
    for (const car of cars) setRoofOpen(car, isRoofOpen);
    for (const { object } of before) Object.assign(object, { visible: true, frustumCulled: false });
    drawInto(null, camera);
    drawInto(floorMirror.raw, floorMirror.camera);
    if (!isRoofOpen) drawInto(carMirror, camera);
  }
  for (const { object, visible, frustumCulled } of before)
    Object.assign(object, { visible, frustumCulled });
  carMirror.dispose();
  renderer.setRenderTarget(null);
  drawPicture(camera);
}
