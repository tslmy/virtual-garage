// Makes an exported GLB small enough for a phone.   npm run pack export.glb cars/<name>/car.glb
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { PART_NAMES, io } from './car.mjs';

const [from, to] = process.argv.slice(2);
if (!to) {
  console.error('用法：npm run pack 导出的.glb cars/车的文件夹/car.glb');
  process.exit(2);
}

const document = await io.read(from);

// meshopt moves the origins of the nodes that hold shapes, and with them the hinges. So the shape of each named part
// first goes into a node of its own. (That is why gltf-transform's own command does not do.)
for (const node of document.getRoot().listNodes()) {
  if (!PART_NAMES.test(node.getName()) || !node.getMesh()) continue;
  node.addChild(document.createNode().setMesh(node.getMesh()));
  node.setMesh(null);
}

await document.transform(
  dedup(),
  weld(),
  prune({ keepLeaves: true, keepExtras: true }),
  meshopt({ encoder: MeshoptEncoder }),
);
await io.write(to, document);
