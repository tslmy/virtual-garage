// Reads a car folder the way the page does: nose to +x, wheels on the floor, as long as car.json says.
import fs from 'node:fs'; import path from 'node:path'; import { NodeIO, getBounds } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready; export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
export const NAMES = /^(body|cabin|door_[fr][lr]|hood|hatch|wheel_[fr][lr]|eye_[123])$/;
export async function readCar(dir) {
  const info = JSON.parse(fs.readFileSync(path.join(dir, 'car.json'), 'utf8')), root = (await io.read(path.join(dir, 'car.glb'))).getRoot(), scene = root.getDefaultScene() || root.listScenes()[0];
  const { min, max } = getBounds(scene), raw = max[2] - min[2], k = info.length ? info.length / raw : 1, at = {}, meshes = [];
  const turn = ([x, y, z]) => [(z - (min[2] + max[2]) / 2) * k, (y - min[1]) * k, ((min[0] + max[0]) / 2 - x) * k]; // from glTF's axes to the page's
  scene.traverse(node => {
    let o = node; while (o && !NAMES.test(o.getName())) o = o.getParentNode(); const part = o ? o.getName() : 'body';
    if (o === node) at[part] ??= turn(node.getWorldTranslation());
    const m = node.getWorldMatrix(), go = ([x, y, z]) => turn([0, 1, 2].map(i => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12]));
    for (const p of node.getMesh()?.listPrimitives() || []) { const a = p.getAttribute('POSITION'), ix = p.getIndices(); meshes.push({ part, material: p.getMaterial()?.getName() || '', count: (ix || a).getCount(), points: () => { const e = [], q = Array.from({ length: a.getCount() }, (_, i) => go(a.getElement(i, e))); return ix ? Array.from(ix.getArray(), i => q[i]) : q; } }); }
  });
  return { info, root, scene, at, meshes, raw, wide: max[0] - min[0], L: raw * k, W: (max[0] - min[0]) * k, H: (max[1] - min[1]) * k };
}
