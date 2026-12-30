// What paint, chrome and mirrors reflect from outside: the garage itself, as it is lit at this moment.
import * as THREE from 'three';
import { camera, renderer, scene } from './scene.js';
import { garage, showWholeRoom, tubeBrightness } from './room.js';
import { lampLight } from './lamplight.js';
import { floorMirror } from './floor-mirror.js';

const softReflections = new THREE.PMREMGenerator(renderer);
let current = null;

// The garage moves into this scene while its pictures are taken, so that the cars don't show in them.
const emptyScene = new THREE.Scene();
emptyScene.background = new THREE.Color(0x000000);
// Gives no light, but with it the garage needs the same shaders here as in the real scene.
emptyScene.add(new THREE.HemisphereLight(0, 0, 0));

/** A sharp picture of the garage all round, for the glass of the car mirrors. */
export const roomAllRound = new THREE.CubeCamera(
  0.05,
  60,
  new THREE.WebGLCubeRenderTarget(384, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  }),
);
roomAllRound.position.set(-1, 1.35, 2.9);
let hasSharpPicture = false;

/**
 * three.js makes a new material for the background of every picture of the lit room, and throws its drawing code away
 * again. Built once more here, before the first picture, the code stays.
 */
export function keepBackgroundCode() {
  const background = new THREE.MeshBasicMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
  });
  const target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType });
  renderer.setRenderTarget(target);
  renderer.compile(new THREE.Mesh(new THREE.BoxGeometry(), background), camera);
  renderer.setRenderTarget(null);
  target.dispose();
}

/** Runs `draw` without the cars' lamps and without the mirror picture in the floor. */
export function withoutLampsAndMirror(draw) {
  const { lampsOn } = lampLight;
  const { mirrorStrength } = floorMirror.uniforms;
  const before = [lampsOn.value, mirrorStrength.value];
  lampsOn.value = mirrorStrength.value = 0;
  draw();
  [lampsOn.value, mirrorStrength.value] = before;
}

/** Takes new pictures of the garage. settled: the lamps have stopped changing, so the sharp one is worth its time. */
export function updateReflections(settled) {
  withoutLampsAndMirror(() => {
    showWholeRoom();
    emptyScene.add(garage);
    garage.position.set(0, -1.15, -0.6); // so that the middle of the picture is where the cars are
    garage.updateMatrixWorld(true);
    tubeBrightness.value = 70;
    const picture = softReflections.fromScene(emptyScene, 0.012, 0.05, 60);
    garage.position.set(0, 0, 0);
    garage.updateMatrixWorld(true);
    if (settled || !hasSharpPicture) {
      tubeBrightness.value = 10;
      roomAllRound.update(renderer, emptyScene);
      hasSharpPicture = true;
    }
    tubeBrightness.value = 7;
    scene.add(garage);
    garage.updateMatrixWorld(true);
    scene.environment = picture.texture;
    current?.dispose();
    current = picture;
  });
}
