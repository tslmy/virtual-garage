// Dark patches on the floor: one under each car, and one under each open door.
import * as THREE from 'three';
import { untouchable } from '../scene.js';

const { clamp } = THREE.MathUtils;

/** darkness(u, v): 0 to 1, for places from -1 to 1. */
function createShadowTexture(size, darkness) {
  const pixels = new Uint8Array(size * size * 4);
  const toPlace = (i) => (i / (size - 1)) * 2 - 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      pixels[(y * size + x) * 4 + 3] = 255 * darkness(toPlace(x), toPlace(y));
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** A soft patch that fades towards all four edges. */
export const softPatch = createShadowTexture(32, (u, v) => {
  const along = Math.max(0, Math.abs(u) - 0.35) / 0.65;
  return Math.max(0, 1 - along * along) ** 2 * Math.max(0, 1 - v * v) ** 2;
});

/** Soft, and a little larger than the car. */
export function fitShadow(car) {
  const margin = 0.9;
  const darkAlong = (length) => (u) => {
    const fromMiddle = Math.abs(u) * (length / 2 + margin);
    return clamp((length / 2 + 0.15 - fromMiddle) / 0.55, 0, 1);
  };
  const alongLength = darkAlong(car.length);
  const alongWidth = darkAlong(car.width);
  car.shadow.material.map = createShadowTexture(
    64,
    (u, v) => 0.843 * alongLength(u) * alongWidth(v),
  );
  car.shadow.material.needsUpdate = true;
  car.shadow.scale.set(car.length + 2 * margin, 1, car.width + 2 * margin);
}

/** An open door shades the floor beneath it a little. */
export function addDoorShadow(door) {
  const box = new THREE.Box3().setFromObject(door.hinge, true);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      map: softPatch,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    }),
  );
  const middle = (box.max.x + box.min.x) / 2;
  shadow.scale.set(box.max.x - box.min.x + 0.7, 1, 1.15);
  shadow.position.set(middle - door.hinge.position.x, 0.009, door.side * 0.12);
  shadow.renderOrder = 1;
  shadow.raycast = untouchable;
  shadow.visible = false;
  door.hinge.add(shadow);
  door.shadow = shadow;
}
