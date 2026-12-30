// The turntable in the lane. It grows out of the floor under the car that somebody chose.
import * as THREE from 'three';
import { scene, untouchable } from './scene.js';
import { approach } from './page.js';
import { TURNTABLE_Z } from './room-size.js';
import { catchLampLight } from './lamplight.js';
import { state } from './state.js';

const PICTURE = 512;
const PATTERN = 16;

const turntable = new THREE.Group();
turntable.visible = false;
scene.add(turntable);

/** Chequer plate, like the turntables in tight garages. */
function drawPlate() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PICTURE;
  const context = canvas.getContext('2d');
  const drop = (y, height, color) => {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(0, y, 6, height, 0, 0, 2 * Math.PI);
    context.fill();
  };
  context.fillStyle = '#8b8f90';
  context.fillRect(0, 0, PICTURE, PICTURE);
  for (let row = 0; row < PICTURE / PATTERN; row++) {
    for (let column = 0; column < PICTURE / PATTERN; column++) {
      context.save();
      context.translate((column + 0.5) * PATTERN, (row + 0.5) * PATTERN);
      context.rotate((row + column) % 2 ? 0.785 : -0.785);
      drop(0, 1.7, '#b4b8b8');
      drop(1.8, 1, 'rgba(30,32,33,.35)');
      context.restore();
    }
  }
  context.strokeStyle = '#2c2f30';
  context.lineWidth = 3;
  context.beginPath();
  context.arc(PICTURE / 2, PICTURE / 2, 244, 0, 2 * Math.PI);
  context.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

{
  const plate = new THREE.MeshStandardMaterial({
    map: drawPlate(),
    metalness: 0.75,
    roughness: 0.42,
    envMapIntensity: 0.9,
  });
  const rim = new THREE.MeshStandardMaterial({ color: 0x24282a, metalness: 0.6, roughness: 0.5 });
  catchLampLight(plate, 0.12);
  catchLampLight(rim, 0.12);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.012, 0.03, 96), [rim, plate, rim]);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.006, 8, 160).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffc46b }),
  );
  for (const mesh of [disc, ring]) {
    mesh.position.y = 0.012;
    mesh.raycast = untouchable;
    turntable.add(mesh);
  }
}

/** How far it has grown, from 0 to 1. */
let grown = 0;
let carLength = 4;

export const turntableGrown = () => grown;

export function updateTurntable(dt, cars) {
  const car = cars[state.selected];
  grown += (Number(Boolean(car)) - grown) * approach(7, dt);
  if (!car && grown < 0.004) grown = 0;
  if (car) {
    turntable.position.set(car.bay, 0, TURNTABLE_Z);
    carLength = car.length;
  }
  const radius = carLength * 0.57 * Math.max(0.001, grown);
  turntable.scale.set(radius, 1, radius);
  turntable.visible = grown > 0.01;
}
