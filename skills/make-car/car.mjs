// Reads a car folder the way the page does. Afterwards x runs to the nose, y up and z to the car's right, in metres.
// The wheels stand on the floor, and the car is as long as car.json says.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
export const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

/** The node names that the page knows (FORMAT.md). */
export const PART_NAMES = /^(body|cabin|door_[fr][lr]|hood|hatch|wheel_[fr][lr]|eye_[123])$/;

/** The part that a node belongs to: the nearest known name, on the node itself or above it. */
function partOf(node) {
  while (node && !PART_NAMES.test(node.getName())) node = node.getParentNode();
  return node?.getName() ?? 'body';
}

/** One value for each corner of each triangle. */
function readCorners(primitive, toCar) {
  const positions = primitive.getAttribute('POSITION');
  const corners = Array.from({ length: positions.getCount() }, (_, i) =>
    toCar(positions.getElement(i, [])),
  );
  const order = primitive.getIndices()?.getArray();
  return order ? Array.from(order, (i) => corners[i]) : corners;
}

export async function readCar(folder) {
  const info = JSON.parse(fs.readFileSync(path.join(folder, 'car.json'), 'utf8'));
  const root = (await io.read(path.join(folder, 'car.glb'))).getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const { min, max } = getBounds(scene);
  const [rawWidth, rawHeight, rawLength] = max.map((value, axis) => value - min[axis]);
  const scale = info.length ? info.length / rawLength : 1;
  const middleX = (min[0] + max[0]) / 2;
  const middleZ = (min[2] + max[2]) / 2;

  /** From the axes of glTF to those of the car. */
  const turn = ([x, y, z]) => [(z - middleZ) * scale, (y - min[1]) * scale, (middleX - x) * scale];

  /** Where each named node has its origin. */
  const origins = {};
  const meshes = [];
  scene.traverse((node) => {
    const part = partOf(node);
    if (node.getName() === part) origins[part] ??= turn(node.getWorldTranslation());
    const m = node.getWorldMatrix();
    const toCar = ([x, y, z]) =>
      turn([0, 1, 2].map((row) => m[row] * x + m[row + 4] * y + m[row + 8] * z + m[row + 12]));
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      const corners = primitive.getIndices() ?? primitive.getAttribute('POSITION');
      meshes.push({
        part,
        material: primitive.getMaterial()?.getName() ?? '',
        triangleCount: corners.getCount() / 3,
        readCorners: () => readCorners(primitive, toCar),
      });
    }
  });

  return {
    info,
    root,
    scene,
    origins,
    meshes,
    rawLength,
    rawWidth,
    length: rawLength * scale,
    width: rawWidth * scale,
    height: rawHeight * scale,
  };
}
