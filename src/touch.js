// What lies under a finger or the mouse.
import * as THREE from 'three';
import { camera } from './scene.js';
import { canvas } from './page.js';
import { carBoxes } from './car/cars.js';

const raycaster = new THREE.Raycaster();
const onScreen = new THREE.Vector2();

/** Whether two places on the screen are close enough for a tap. */
export const isTap = (from, to) =>
  Math.hypot(to.clientX - from.clientX, to.clientY - from.clientY) < 9;

/** From the eye through the finger into the room. Good until the next call. */
export function rayAt({ clientX, clientY }, cam = camera) {
  const frame = canvas.getBoundingClientRect();
  onScreen.set(
    ((clientX - frame.left) / frame.width) * 2 - 1,
    1 - ((clientY - frame.top) / frame.height) * 2,
  );
  raycaster.setFromCamera(onScreen, cam);
  return raycaster.ray;
}

/** What the ray meets first on these meshes. */
export const firstHit = (meshes) => raycaster.intersectObjects(meshes, false)[0];
export const allHits = (meshes) => raycaster.intersectObjects(meshes, false);

/** The cars whose boxes the ray goes through, the nearest first. */
export function carsOnRay() {
  return [...new Set(allHits(carBoxes).map((hit) => hit.object.userData.car))];
}

/** The car under a finger, or undefined. Where two boxes overlap on the screen, the cars themselves decide. */
export function findCar(event) {
  rayAt(event);
  const candidates = carsOnRay();
  if (candidates.length < 2) return candidates[0];
  return candidates.find((car) => firstHit(car.surfaces)) ?? candidates[0];
}

/** Quicker, and good enough for the shape of the mouse pointer. */
export function isOverCar(event) {
  rayAt(event);
  return carsOnRay().length > 0;
}

/** The door, bonnet or boot of this car under a finger, or undefined. */
export function findPart(event, car) {
  rayAt(event);
  return firstHit(car.surfaces)?.object.userData.part;
}
