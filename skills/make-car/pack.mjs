// Makes an exported GLB small enough for a phone.   npm run pack export.glb cars/<name>/car.glb
// (gltf-transform's own command moves the origins of the parts, and with them the hinges. So each named part's shape first goes into a node of its own.)
import { MeshoptEncoder } from 'meshoptimizer'; import { dedup, prune, weld, meshopt } from '@gltf-transform/functions'; import { io, NAMES } from './car.mjs';
const [, , from, to] = process.argv; if (!to) { console.error('用法：npm run pack 导出的.glb cars/车的文件夹/car.glb'); process.exit(2); }
const doc = await io.read(from); await MeshoptEncoder.ready; io.registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
for (const o of doc.getRoot().listNodes()) if (NAMES.test(o.getName()) && o.getMesh()) { o.addChild(doc.createNode().setMesh(o.getMesh())); o.setMesh(null); }
await doc.transform(dedup(), weld(), prune({ keepLeaves: true, keepExtras: true }), meshopt({ encoder: MeshoptEncoder })); await io.write(to, doc);
