// Who looks out of which car. The other files in this folder share it.
import * as THREE from 'three';

export const inside = {
  /** The car somebody picks a seat in, sits in, or has just left. */
  car: null,
  /** True while the roof is off and one looks down on the seats. */
  choosing: false,
  /** True from the way in until the end of the way out. */
  seated: false,
  leaving: false,
  /** 0 driver, 1 passenger, 2 and 3 the next row, 4 and 5 the last. Even seats are on the left. */
  seat: 0,
  /** Where one looks: to the left and up, in radians, and how fast that changes. */
  yaw: 0,
  pitch: 0,
  yawSpeed: 0,
  pitchSpeed: 0,
  /** What two fingers do to the view: 1 is as usual. */
  zoom: 1,
  /** The way from one place to another (see journey.js), or null. */
  journey: null,
  /** Where the eye is, in the car's own metres. Null until somebody has sat down. */
  eye: null,
  camera: new THREE.PerspectiveCamera(60, 1, 0.03, 300),
};

export const seatedCar = () => (inside.seated ? inside.car : null);

export function stopHead() {
  inside.yawSpeed = inside.pitchSpeed = 0;
}
