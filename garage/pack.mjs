// Makes the garage and writes tex/garage.glb:   npm run garage
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, reorder, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { io } from '../skills/make-car/car.mjs';

const pathOf = (file) => fileURLToPath(new URL(file, import.meta.url));

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'garage-'));
const plain = path.join(folder, 'garage.gltf');
execFileSync('uv', ['run', pathOf('pack.py'), plain], { stdio: 'inherit' });
const document = await io.read(plain);
fs.rmSync(folder, { recursive: true });

await document.transform(
  unpartition(),
  prune({ keepAttributes: true }),
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
);
document
  .createExtension(EXTMeshoptCompression)
  .setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(pathOf('../tex/garage.glb'), document);
