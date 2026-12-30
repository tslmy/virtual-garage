// The glass of the two door mirrors and of the one in the middle.
//
// From outside it shows a sharp picture of the garage all round, put right for where the mirror stands in the room.
// From a seat each mirror gets a true picture of what is behind: drawn once for that seat, and again only when
// something in it has moved.
import * as THREE from 'three';
import { renderer, scene, untouchable } from '../scene.js';
import { state } from '../state.js';
import { ROOM } from '../room-size.js';
import { showWholeRoom, tubeBrightness } from '../room.js';
import { floorMirror } from '../floor-mirror.js';
import { roomAllRound } from '../reflections.js';
import { lightsVersion } from '../ceiling-lights.js';
import { TO_SCREEN, float } from '../glsl.js';
import { bakeTransforms } from '../models.js';
import { inside, seatedCar } from '../inside/state.js';
import { cars } from './cars.js';
import { eyeOfSeat } from './seats.js';

const UP = THREE.Object3D.DEFAULT_UP;

/** round: 0 for flat glass, more for glass that is bent and shows more. */
function createGlass(round) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      allRound: { value: roomAllRound.renderTarget.texture },
      allRoundFrom: { value: roomAllRound.position },
      picture: { value: null },
      pictureView: { value: new THREE.Matrix4() }, // from the room to a place in the picture
      hasPicture: { value: 0 },
      middle: { value: new THREE.Vector3() },
      facing: { value: new THREE.Vector3(-1, 0, 0) },
      round: { value: round },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld, vFacing;
      uniform vec3 middle, facing;
      uniform float round;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vFacing = mat3(modelMatrix) * (facing + (position - middle) * round);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld, vFacing;
      uniform samplerCube allRound;
      uniform vec3 allRoundFrom;
      uniform sampler2D picture;
      uniform mat4 pictureView;
      uniform float hasPicture;

      // Follows the ray to the wall it meets, and looks that spot up in the picture taken from the middle of the garage.
      vec3 reflectedRoom() {
        vec3 view = normalize(vWorld - cameraPosition), normal = normalize(vFacing);
        vec3 ray = reflect(view, dot(view, normal) > 0.0 ? -normal : normal);
        vec3 perMetre = 1.0 / (ray + vec3(1e-5));
        vec3 roomMin = vec3(${float(ROOM.left)}, 0.0, ${float(ROOM.back)});
        vec3 roomMax = vec3(${float(ROOM.right)}, ${float(ROOM.ceiling)}, ${float(ROOM.front)});
        vec3 walls = max((roomMin - vWorld) * perMetre, (roomMax - vWorld) * perMetre);
        return textureCube(allRound, vWorld + ray * min(walls.x, min(walls.y, walls.z)) - allRoundFrom).rgb;
      }

      vec3 picturedView() {
        vec4 place = pictureView * vec4(vWorld, 1.0);
        return texture2D(picture, clamp(place.xy / place.w * 0.5 + 0.5, 0.002, 0.998)).rgb;
      }

      void main() {
        vec3 color = hasPicture > 0.5 ? picturedView() : reflectedRoom();
        gl_FragColor = vec4(color * vec3(0.80, 0.83, 0.84), 1.0);
        ${TO_SCREEN}
      }`,
  });
}

/** Which way the glass faces, all its triangles together. It is taken to face the rear. */
function facingOf(geometry) {
  const { position } = geometry.attributes;
  const triangle = new THREE.Triangle();
  const normal = new THREE.Vector3();
  const sum = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 3) {
    triangle.setFromAttributeAndIndices(position, i, i + 1, i + 2);
    triangle.getNormal(normal);
    sum.addScaledVector(normal, normal.x > 0 ? -triangle.getArea() : triangle.getArea());
  }
  return sum.normalize();
}

/** door: the part of the car this mirror sits on. Without one it is the mirror in the middle. */
export function addMirror(car, mesh, door = null) {
  mesh.geometry = bakeTransforms(mesh).geometry.toNonIndexed();
  mesh.geometry.computeBoundingBox();
  mesh.material = createGlass(door ? 0.75 : 0);
  mesh.raycast = untouchable;
  const { middle, facing } = mesh.material.uniforms;
  mesh.geometry.boundingBox.getCenter(middle.value);
  facing.value.copy(facingOf(mesh.geometry));
  const size = door ? [448, 352] : [640, 168];
  car.mirrors.push({ mesh, door, size, target: null, shows: null, isUseful: false });
}

// ---------- a true picture for one mirror ----------

const lens = new THREE.PerspectiveCamera();
const toCar = new THREE.Matrix4();
const toLens = new THREE.Matrix4();
const point = new THREE.Vector3();

/** Which way the driver has set the glass, so that it shows what is behind the car. */
function aimGlass({ door }, glass, driver, rearWindow) {
  const behind = door
    ? new THREE.Vector3(-1, -0.045, Math.sign(glass.z) * 0.125)
    : new THREE.Vector3(rearWindow.x - glass.x, rearWindow.y - glass.y, 0);
  const normal = glass.clone().sub(driver).normalize().negate().add(behind.normalize()).normalize();
  if (door && door.amount > 0.01)
    normal.applyAxisAngle(UP, door.side * door.amount * door.maxAngle);
  return normal;
}

/** Fits the lens round the glass, so that no part of the picture is wasted. */
function frameGlass(mesh) {
  const { position } = mesh.geometry.attributes;
  const frame = new THREE.Box2();
  let farthest = 0;
  toLens.copy(lens.matrixWorld).invert().multiply(mesh.matrixWorld);
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(toLens);
    const distance = -point.z;
    frame.expandByPoint(new THREE.Vector2(point.x / distance, point.y / distance));
    farthest = Math.max(farthest, distance);
  }
  const near = farthest + 0.015; // nothing of the glass itself in the picture
  const { min, max } = frame;
  lens.projectionMatrix.makePerspective(
    min.x * near,
    max.x * near,
    max.y * near,
    min.y * near,
    near,
    60,
    renderer.coordinateSystem,
  );
  lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
}

/** Returns false when the eye can't see into this mirror. */
function drawMirrorPicture(car, mirror, eye, driver) {
  const { mesh, door, size } = mirror;
  const { uniforms } = mesh.material;
  const toRoom = car.model.matrixWorld;
  toCar.copy(toRoom).invert();
  const glass = uniforms.middle.value.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(toCar);
  const normal = aimGlass(mirror, glass, driver, car.seats.rearWindow);

  // The eye, mirrored in the glass, looks through it at what is behind. Bent glass shows more, as if the eye were nearer.
  const mirroredEye = eye.clone().sub(glass);
  const inFront = mirroredEye.dot(normal);
  if (inFront < 0.05) return false;
  mirroredEye
    .addScaledVector(normal, -2 * inFront)
    .multiplyScalar(door ? 0.48 : 0.92)
    .add(glass);
  lens.position.copy(mirroredEye).applyMatrix4(toRoom);
  lens.lookAt(glass.applyMatrix4(toRoom));
  lens.updateMatrixWorld();
  frameGlass(mesh);

  mirror.target ??= new THREE.WebGLRenderTarget(...size, { type: THREE.HalfFloatType, samples: 4 });
  const { mirrorStrength } = floorMirror.uniforms;
  const strengthBefore = mirrorStrength.value;
  mirrorStrength.value = 0;
  tubeBrightness.value = 10;
  showWholeRoom();
  for (const other of car.mirrors) other.mesh.visible = false;
  renderer.setRenderTarget(mirror.target);
  renderer.render(scene, lens);
  renderer.setRenderTarget(null);
  for (const other of car.mirrors) other.mesh.visible = true;
  tubeBrightness.value = 7;
  mirrorStrength.value = strengthBefore;

  uniforms.picture.value = mirror.target.texture;
  uniforms.pictureView.value.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse);
  return true;
}

// ---------- which mirrors need a new picture ----------

/** Changes whenever something that a mirror shows has moved. */
function describeScene() {
  const things = [inside.seat, state.dark, Math.round(lightsVersion() * 100)];
  for (const car of cars) {
    things.push(Math.round(car.holder.position.z * 50), Math.round(car.holder.rotation.y * 50));
    for (const brightness of Object.values(car.lamps ?? {}))
      things.push(Math.round(brightness * 4));
    for (const part of car.parts) things.push(Math.round(part.amount * 40));
  }
  return things.join();
}

const showPicture = (mirror, on) => (mirror.mesh.material.uniforms.hasPicture.value = on ? 1 : 0);

/** Counts the pictures still to come, so that the page goes on drawing until the last one is there. */
let waiting = 0;
export const mirrorsWaiting = () => waiting;

/** Draws the picture of one mirror at most for each picture on the screen, so that nothing stutters. */
export function updateMirrors() {
  const car = seatedCar();
  // On the way in and out the windows are still dark glass.
  const looksOut = car && car.eyeInside.value >= 0.98;
  for (const other of cars) {
    if (other !== car || !looksOut) for (const mirror of other.mirrors) showPicture(mirror, false);
  }
  if (!looksOut) return;

  const shows = describeScene();
  const eye = eyeOfSeat(car, inside.seat);
  const driver = eyeOfSeat(car, 0);
  let drawn = false;
  for (const mirror of car.mirrors) {
    if (mirror.shows !== shows) {
      if (drawn) {
        waiting++;
        continue;
      }
      mirror.isUseful = drawMirrorPicture(car, mirror, eye, driver);
      mirror.shows = shows;
      drawn = true;
    }
    showPicture(mirror, mirror.isUseful);
  }
}

/** After the graphics chip has lost its memory. */
export function forgetMirrorPictures() {
  for (const car of cars) for (const mirror of car.mirrors) mirror.shows = null;
}
