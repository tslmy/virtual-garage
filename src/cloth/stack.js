// The cloth folded up beside the car: five soft slabs on top of each other.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOOR_MIRROR_LAYER, scene, untouchable } from '../scene.js';
import { softPatch } from '../car/shadows.js';
import { rayAt } from '../touch.js';
import { createVelvet } from './velvet.js';

const { clamp } = THREE.MathUtils;
const LAYERS = 5;
const ROUNDING = 0.026;
const TOUCH_BOX = new THREE.Box3(
  new THREE.Vector3(-0.5, 0, -0.42),
  new THREE.Vector3(0.5, 0.42, 0.42),
);

export const stackAmount = { value: 0 };

const stack = new THREE.Group();
stack.position.set(5.8, 0, 0.02);
stack.rotation.y = 0.22;
stack.visible = false;

const shade = new THREE.Mesh(
  new THREE.PlaneGeometry(1.15, 0.95).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({
    color: 0x000000,
    map: softPatch,
    transparent: true,
    depthWrite: false,
  }),
);
shade.position.y = 0.008;
shade.renderOrder = 1;
shade.raycast = untouchable;

/** A box with rounded edges that sags a little, like cloth folded several times. No two layers are quite alike. */
function createLayer(layer) {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 26, 6, 20);
  const { position, uv } = geometry.attributes;
  const halfLength = 0.36 - 0.006 * layer + 0.01 * Math.sin(layer * 2.1);
  const halfWidth = 0.27 - 0.004 * layer + 0.008 * Math.cos(layer * 1.7);
  const height = 0.03 + layer * 0.052;
  const turn = 0.02 * Math.sin(layer * 1.3);
  const isTop = layer === LAYERS - 1;
  const light = [];
  const outwards = new THREE.Vector3();

  for (let i = 0; i < position.count; i++) {
    const level = position.getY(i); // from -0.5 to 0.5
    const x = position.getX(i) * 2 * halfLength;
    const y = level * 0.04;
    const z = position.getZ(i) * 2 * halfWidth;
    const innerX = clamp(x, ROUNDING - halfLength, halfLength - ROUNDING);
    const innerZ = clamp(z, ROUNDING - halfWidth, halfWidth - ROUNDING);
    const isFlat = Math.abs(x - innerX) + Math.abs(z - innerZ) < 1e-6;
    outwards.set(x - innerX, y * 1.3, z - innerZ);
    if (isFlat) outwards.set(0, Math.sign(y), 0);
    outwards.setLength(ROUNDING);

    const waves = 0.012 * Math.sin(x * 9 + layer) * Math.sin(z * 11 + layer * 2);
    const sag = ((waves - 0.02 * (x * x + z * z)) * (layer + 1)) / LAYERS;
    const placeX = innerX + outwards.x;
    const placeZ = innerZ + outwards.z;
    position.setXYZ(
      i,
      placeX * Math.cos(turn) - placeZ * Math.sin(turn),
      height + outwards.y + sag,
      placeX * Math.sin(turn) + placeZ * Math.cos(turn),
    );
    uv.setXY(i, position.getX(i) + layer, position.getZ(i) + level * 0.1);

    // Dark between the layers, and lighter further up.
    const isOnTop = isTop && level > 0.49;
    light.push(
      isOnTop ? 1 : 0.35 + 0.6 * (1 - 2 * Math.abs(level)) * (0.5 + (0.5 * layer) / LAYERS),
    );
  }
  geometry.setAttribute('light', new THREE.Float32BufferAttribute(light, 1));
  geometry.computeVertexNormals();
  return geometry;
}

export function createStack() {
  const layers = Array.from({ length: LAYERS }, (_, layer) => createLayer(layer));
  const material = createVelvet({
    amount: stackAmount,
    side: THREE.FrontSide,
    declarations: 'attribute float light;',
    normal: /* glsl */ `#include <beginnormal_vertex>
      onCloth = uv;
      foldDepth = (1.0 - light) * 1.6;
      heightAboveFloor = fromHem = 9.0;`,
    position: '#include <begin_vertex>',
  });
  const mesh = new THREE.Mesh(mergeGeometries(layers), material);
  mesh.layers.enable(FLOOR_MIRROR_LAYER);
  mesh.raycast = untouchable;
  stack.add(mesh, shade);
  scene.add(stack);
}

export function showStack() {
  stack.visible = stackAmount.value > 0.01;
  shade.material.opacity = 0.75 * stackAmount.value;
}

export function isOverStack(event) {
  if (!stack.visible || stackAmount.value < 0.5) return false;
  const ray = rayAt(event).clone().applyMatrix4(stack.matrixWorld.clone().invert());
  return ray.intersectsBox(TOUCH_BOX);
}
