// Reads 3D models.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export const loadModel = async (url) => (await loader.loadAsync(url)).scene;
export const loadBakedModel = async (url) => bakeTransforms(await loadModel(url));

/** Turns compressed whole numbers into plain ones, so that they can take any position. */
function toFloats(attribute) {
  const floats = new Float32Array(attribute.count * 3);
  for (let i = 0; i < floats.length; i++) {
    floats[i] = attribute.getComponent(Math.floor(i / 3), i % 3);
  }
  return new THREE.BufferAttribute(floats, 3);
}

/** Moves every shape to where its node puts it. Afterwards no node in the scene moves, turns or scales anything. */
export function bakeTransforms(scene) {
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!node.geometry?.attributes.position) return;
    const geometry = node.geometry.clone();
    geometry.deleteAttribute('tangent');
    for (const name of ['position', 'normal']) {
      const attribute = geometry.attributes[name];
      if (attribute) geometry.setAttribute(name, toFloats(attribute));
    }
    geometry.applyMatrix4(node.matrixWorld);
    // A mirrored node turns its triangles inside out.
    if (node.matrixWorld.determinant() < 0) geometry.index?.array.reverse();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    node.geometry = geometry;
  });
  scene.traverse((node) => {
    node.position.set(0, 0, 0);
    node.rotation.set(0, 0, 0);
    node.scale.setScalar(1);
  });
  return scene;
}
