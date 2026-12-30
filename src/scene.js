// The picture: what draws it, what is in it, and the camera that looks at it.
import * as THREE from 'three';
import { byId, canvas } from './page.js';

function createRenderer() {
  try {
    return new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    // No 3D in this browser: show a photograph of the garage instead.
    byId('message').hidden = true;
    canvas.hidden = true;
    byId('poster').hidden = false;
    byId('help-intro').textContent = '这个浏览器关闭了 3D 图形（WebGL），先放一张车库的照片。';
    byId('help').hidden = false;
    document.querySelector('#help dl').hidden = true;
    throw error;
  }
}

export const isPhone = Math.min(innerWidth, innerHeight) < 600;

export const renderer = createRenderer();
renderer.setPixelRatio(Math.min(devicePixelRatio, isPhone ? 1.75 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 400);

/** Things on this layer also show in the wet-looking floor. */
export const FLOOR_MIRROR_LAYER = 2;

/** For things that a finger goes straight through. */
export const untouchable = () => {};

/** Moves the picture on the screen: to the left by `side` and up by `lift`, as parts of its width and height. */
export function shiftPicture(cam, side, lift) {
  cam.setViewOffset(
    innerWidth,
    innerHeight,
    side * innerWidth,
    lift * innerHeight,
    innerWidth,
    innerHeight,
  );
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}
