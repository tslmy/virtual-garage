// The picture that the varnished floor mirrors: the garage once more, small, as seen from under the floor.
import * as THREE from 'three';
import { FLOOR_MIRROR_LAYER, renderer, scene } from './scene.js';
import { showWholeRoom } from './room.js';

export const floorMirror = {
  /** The camera under the floor. */
  camera: new THREE.PerspectiveCamera(),
  /** The size of the picture against the screen. */
  scale: 0.5,
  uniforms: {
    mirrorPicture: { value: null },
    mirrorView: { value: new THREE.Matrix4() }, // from the room to a place in that picture
    mirrorStrength: { value: 1 },
  },
  /** The picture as it is drawn, and the clean one that the floor reads. */
  raw: null,
  clean: null,
};

// A car's paint now and then gives a dot that is not a number. Blurred, one such dot would become a white blot,
// so they are wiped out first.
const cleaner = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { picture: { value: null } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D picture;
      void main() {
        vec3 color = texture2D(picture, vUv).rgb;
        if (any(isnan(color)) || any(isinf(color))) color = vec3(0.0);
        gl_FragColor = vec4(min(color, vec3(20.0)), 1.0);
      }`,
  }),
);
cleaner.frustumCulled = false;
cleaner.layers.enable(FLOOR_MIRROR_LAYER);
const cleaning = new THREE.Scene().add(cleaner);

function resize() {
  const width = Math.min(1100, Math.round(renderer.domElement.width * floorMirror.scale * 0.6));
  const height = Math.round((width * innerHeight) / innerWidth);
  if (floorMirror.clean?.width === width && floorMirror.clean.height === height) return;
  floorMirror.raw?.dispose();
  floorMirror.clean?.dispose();
  floorMirror.raw = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType });
  floorMirror.clean = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    depthBuffer: false,
  });
  floorMirror.uniforms.mirrorPicture.value = floorMirror.clean.texture;
}

const rotation = new THREE.Matrix4();
const position = new THREE.Vector3();
const target = new THREE.Vector3();
/** From -1..1 on the screen to 0..1 in a picture. */
const toPicture = new THREE.Matrix4().set(
  0.5,
  0,
  0,
  0.5,
  0,
  0.5,
  0,
  0.5,
  0,
  0,
  0.5,
  0.5,
  0,
  0,
  0,
  1,
);

/** Turns the view of a camera upside down, as the floor does. The picture comes out the wrong way round, too. */
function placeUnderFloor(cam) {
  const under = floorMirror.camera;
  rotation.extractRotation(cam.matrixWorld);
  target.set(0, 0, -1).applyMatrix4(rotation).add(position);
  under.up.set(0, 1, 0).applyMatrix4(rotation);
  under.position.copy(position);
  for (const vector of [target, under.up, under.position]) vector.y *= -1;
  under.lookAt(target);
  under.updateMatrixWorld();
  under.projectionMatrix.copy(cam.projectionMatrix);
  under.projectionMatrix.elements[8] *= -1; // a view zoomed in to the right is one to the left down here
  under.projectionMatrixInverse.copy(under.projectionMatrix).invert();
  under.layers.set(FLOOR_MIRROR_LAYER);
  floorMirror.uniforms.mirrorView.value
    .copy(toPicture)
    .multiply(under.projectionMatrix)
    .multiply(under.matrixWorldInverse);
}

/** Draws what the floor mirrors for this camera. */
export function drawFloorMirror(cam) {
  resize();
  cam.updateMatrixWorld();
  position.setFromMatrixPosition(cam.matrixWorld);
  if (position.y < 0.02) return;
  placeUnderFloor(cam);
  showWholeRoom();
  renderer.setRenderTarget(floorMirror.raw);
  renderer.render(scene, floorMirror.camera);
  cleaner.material.uniforms.picture.value = floorMirror.raw.texture;
  renderer.setRenderTarget(floorMirror.clean);
  renderer.render(cleaning, floorMirror.camera);
  renderer.setRenderTarget(null);
}
