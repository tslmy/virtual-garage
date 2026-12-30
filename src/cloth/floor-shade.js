// The soft dark round the hem, on the floor. It is made from the points of the cloth, so it moves with them.
import * as THREE from 'three';
import { untouchable } from '../scene.js';
import { cloth } from './state.js';

/** A small picture of the floor: so many dots, each this large in metres, from this corner. */
const WIDTH = 112;
const HEIGHT = 80;
const DOT = 0.1;
const CORNER = -4;

let darkness = new Float32Array(WIDTH * HEIGHT);
let blurred = new Float32Array(WIDTH * HEIGHT);
const picture = new THREE.DataTexture(new Uint8Array(WIDTH * HEIGHT * 4), WIDTH, HEIGHT);
picture.minFilter = picture.magFilter = THREE.LinearFilter;

const shade = new THREE.Mesh(
  new THREE.PlaneGeometry(WIDTH * DOT, HEIGHT * DOT).rotateX(Math.PI / 2),
  new THREE.MeshBasicMaterial({
    color: 0x000000,
    map: picture,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
);
shade.position.set(CORNER + (WIDTH * DOT) / 2, 0.007, CORNER + (HEIGHT * DOT) / 2);
shade.renderOrder = 1;
shade.raycast = untouchable;

export function createFloorShade() {
  cloth.group.add(shade);
}

export function showFloorShade(amount) {
  shade.visible = amount > 0.01;
  shade.material.opacity = amount;
}

function darken(dot, amount) {
  darkness[dot] = Math.max(darkness[dot], Math.min(1, amount));
}

function blur() {
  for (let y = 1; y < HEIGHT - 1; y++) {
    for (let x = 1; x < WIDTH - 1; x++) {
      const dot = y * WIDTH + x;
      const around =
        darkness[dot - 1] + darkness[dot + 1] + darkness[dot - WIDTH] + darkness[dot + WIDTH];
      blurred[dot] = (darkness[dot] * 2 + around) / 6;
    }
  }
  [darkness, blurred] = [blurred, darkness];
}

export function drawFloorShade() {
  const { px, py, pz } = cloth.physics.shown;
  darkness.fill(0);
  for (let k = 0; k < px.length; k++) {
    const u = (px[k] - CORNER) / DOT;
    const v = (pz[k] - CORNER) / DOT;
    if (u < 1 || v < 1 || u >= WIDTH - 1 || v >= HEIGHT - 1) continue;
    // Shared between four dots, so that the shade glides with the cloth instead of jumping from dot to dot.
    const x = u - Math.floor(u);
    const y = v - Math.floor(v);
    const dot = Math.floor(v) * WIDTH + Math.floor(u);
    const strength = 1.6 / (1 + py[k] * 2.2); // weaker, the higher the point is
    darken(dot, strength * (1 - x) * (1 - y));
    darken(dot + 1, strength * x * (1 - y));
    darken(dot + WIDTH, strength * (1 - x) * y);
    darken(dot + WIDTH + 1, strength * x * y);
  }
  blur();
  blur();
  const { data } = picture.image;
  for (let dot = 0; dot < WIDTH * HEIGHT; dot++)
    data[dot * 4 + 3] = Math.min(225, 275 * darkness[dot]);
  picture.needsUpdate = true;
}
