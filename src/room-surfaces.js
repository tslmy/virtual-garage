// Fine detail of walls, ceiling and floor, from photographs of real materials (Poly Haven, CC0).
import * as THREE from 'three';

const TILE = 512;

/** Red: plaster. Green: concrete cast against boards. Blue: worn concrete floor. */
export const surfaceDetail = { value: null };

function setDetail(pixels, size) {
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  surfaceDetail.value = texture;
  return texture;
}

// Until the picture is there, or if it never comes, everything is a flat middle grey, which changes nothing.
setDetail(new Uint8Array([128, 128, 128, 255]), 1);

/** tex/detail.jpg holds the three materials side by side, in grey. */
export async function loadSurfaceDetail() {
  const image = new Image();
  image.src = 'tex/detail.jpg';
  try {
    await image.decode();
  } catch {
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = TILE * 3;
  canvas.height = TILE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const tiles = [0, 1, 2].map((i) => context.getImageData(i * TILE, 0, TILE, TILE).data);
  const pixels = new Uint8Array(TILE * TILE * 4).fill(255);
  for (let i = 0; i < pixels.length; i += 4) {
    tiles.forEach((tile, channel) => (pixels[i + channel] = tile[i]));
  }
  const texture = setDetail(pixels, TILE);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
}
