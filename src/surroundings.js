// Looking in from above, the garage is cut open: pillars show their cut faces, and round it lies the ground it was dug into.
import * as THREE from 'three';
import { PILLARS, PILLAR_STEP, ROOM } from './room-size.js';
import { roomParts } from './room.js';
import { untouchable } from './scene.js';
import { NOISE, TO_SCREEN } from './glsl.js';

/** Gets darker together with the garage. */
export const cutMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });

const groundMaterial = new THREE.ShaderMaterial({
  vertexShader: /* glsl */ `
    varying vec3 vWorld;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: /* glsl */ `
    ${NOISE}
    varying vec3 vWorld;
    void main() {
      vec2 p = vWorld.xz;
      float broad = noise(p * 0.7), lumps = noise(p * 6.0), stones = smoothstep(0.62, 0.9, noise(p * 17.0));
      vec3 earth = vec3(0.0175, 0.0195, 0.021) * (0.75 + 0.4 * broad + 0.16 * lumps);
      gl_FragColor = vec4(earth + 0.006 * stones * broad, 1.0);
      ${TO_SCREEN}
    }`,
});

function addFlat(material, width, depth, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    material,
  );
  mesh.position.set(x, y, z);
  mesh.raycast = untouchable;
  roomParts.rim.add(mesh);
}

export function buildSurroundings() {
  const wall = 0.2;
  const { back, front, right, ceiling } = ROOM;
  for (const pillar of PILLARS) {
    addFlat(cutMaterial, 0.55, 0.55, pillar * PILLAR_STEP, ceiling + 0.004, back + 0.375);
  }
  const ground = ceiling - 0.006;
  addFlat(groundMaterial, 60, 30, 0, ground, back - wall - 15);
  addFlat(
    groundMaterial,
    30,
    front - back + wall,
    right + wall + 15,
    ground,
    (front + back - wall) / 2,
  );
  addFlat(groundMaterial, 90, 30, 0, -0.02, front + 15);
}
