// A view says where the camera stands without naming the place itself:
//   target    what it looks at
//   azimuth   from which side, 0 is from the lane
//   elevation how steeply from above
//   half      how many metres fit above the middle of the picture
//   fov       the lens, in degrees from the bottom to the top of the picture
//   side,lift how far the picture is pushed to the left and up, as parts of its width and height
import * as THREE from 'three';

const { lerp } = THREE.MathUtils;

export const createView = () => ({
  target: new THREE.Vector3(),
  azimuth: 0,
  elevation: 0,
  half: 1,
  fov: 30,
  side: 0,
  lift: 0,
});

export function copyView(from, to) {
  Object.assign(to, from, { target: to.target.copy(from.target) });
}

/** Half the height of the picture, one metre away from the camera. */
export const lensHeight = (view) => Math.tan(THREE.MathUtils.degToRad(view.fov / 2));

/** The camera's own directions: to the right, up, and back towards the viewer. */
export function axesOf({ azimuth, elevation }) {
  const flat = Math.cos(elevation);
  const back = new THREE.Vector3(
    Math.sin(azimuth) * flat,
    Math.sin(elevation),
    Math.cos(azimuth) * flat,
  );
  const right = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
  return { right, up: back.clone().cross(right), back };
}

/** Where the camera stands for this view. */
export function eyeOf(view) {
  return axesOf(view)
    .back.multiplyScalar(view.half / lensHeight(view))
    .add(view.target);
}

/** Moves a view part of the way to another one. Leaves out what the other one doesn't mention. */
export function blendView(view, goal, amount) {
  if (goal.target) view.target.lerp(goal.target, amount);
  for (const name of ['azimuth', 'elevation', 'fov', 'side', 'lift']) {
    if (name in goal) view[name] = lerp(view[name], goal[name], amount);
  }
  // Sizes change evenly to the eye when each step is the same part of the whole.
  if ('half' in goal) view.half *= (goal.half / view.half) ** amount;
}
