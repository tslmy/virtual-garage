// Burgundy velvet: deep and dark where one looks straight into the pile, and bright at a slant.
import * as THREE from 'three';
import { NOISE } from '../glsl.js';

const BURGUNDY = 0x4f0510;
const LIGHT_ON_EDGES = 0xff6f6a;

/** Brighter while the ceiling lights are off, or one would see nothing of it. */
export const velvetBrightness = { value: 1 };

/**
 * foldDepth: above 0 in the bottom of a fold, below 0 on its ridge.
 * fromHem: metres to the edge of the cloth.
 */
const VARYINGS = /* glsl */ `
varying vec2 onCloth;
varying float foldDepth, heightAboveFloor, fromHem;
`;

/** The pile never lies quite even: broad strokes where a hand went over it, and a fine grain. */
const PILE = /* glsl */ `
{
  float broadA = noise(onCloth * 3.1), broadB = noise(onCloth * 7.7 + 5.0);
  float grainA = noise(onCloth * 170.0), grainB = noise(onCloth * 170.0 + 31.0);
  float grain = 0.16 * 0.8 * smoothstep(8.0, 2.5, length(vViewPosition));
  vec3 along = normalize(cross(normal, vec3(0.0, 1.0, 0.13))), across = cross(normal, along);
  normal = normalize(normal
    + along * ((broadA - 0.5) * 0.10 + (grainA - 0.5) * grain)
    + across * ((broadB - 0.5) * 0.10 + (grainB - 0.5) * grain));
}
`;

const VELVET_LIGHT = /* glsl */ `
#ifdef USE_ENVMAP
{
  vec3 toEye = normalize(vViewPosition);
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float slant = 1.0 - saturate(dot(normal, toEye));
  float depth = foldDepth * (gl_FrontFacing ? 1.0 : -1.0);
  float open = clamp(1.05 - 0.62 * depth, 0.10, 1.15)
    * mix(0.50, 1.0, smoothstep(0.0, 0.45, heightAboveFloor)) * velvetBrightness;
  float side = gl_FrontFacing ? 1.0 : 0.62;

  // The stitched hem.
  float blur = fwidth(fromHem) + 1e-5;
  float stitches = 1.0 - smoothstep(0.0015, 0.0045 + blur, abs(fromHem - 0.026));
  open *= 1.0 - 0.30 * stitches * smoothstep(0.012, 0.004, blur);

  // The pile stands up from the cloth and leans down with it, so its sides catch the light at a slant.
  float stroke = 0.75 + 0.5 * noise(onCloth * 2.3 + 3.0);
  float rim = slant * slant * (0.35 + 0.65 * slant);
  vec3 silk = getIBLRadiance(toEye, normalize(normal + up * 0.35), 0.38);
  vec3 fromAbove = getIBLIrradiance(normalize(normal + up * 0.5)) * RECIPROCAL_PI;
  vec3 color = diffuseColor.rgb;
  reflectedLight.indirectDiffuse =
    getIBLIrradiance(normal) * RECIPROCAL_PI * color * (0.45 + 1.1 * slant) * open * side;
  reflectedLight.indirectSpecular = stroke * open * open * side * (
    fromAbove * edgeLight * (0.012 + 0.34 * rim)
    + silk * mix(color * 2.2, edgeLight, 0.22) * (0.035 + 0.26 * slant * slant));
}
#endif
`;

/**
 * amount: a uniform, 0 for faded out, 1 for all there. The rest puts shader code into three.js' own:
 * declarations before main, normal in place of beginnormal_vertex, position in place of begin_vertex.
 */
export function createVelvet({ amount, side, uniforms, declarations, normal, position }) {
  const material = new THREE.MeshPhysicalMaterial({
    color: BURGUNDY,
    roughness: 1,
    metalness: 0,
    specularIntensity: 0,
    side,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      amount,
      velvetBrightness,
      edgeLight: { value: new THREE.Color(LIGHT_ON_EDGES) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${VARYINGS}${declarations}\nvoid main() {`)
      .replace('#include <beginnormal_vertex>', normal)
      .replace('#include <begin_vertex>', position)
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        {
          // Drawn as if a little nearer, so that nothing of the car shows through between two points.
          vec4 nearer = projectionMatrix * (mvPosition + vec4(normalize(-mvPosition.xyz) * 0.035, 0.0));
          gl_Position.z = nearer.z / nearer.w * gl_Position.w;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `${NOISE}${VARYINGS}
        uniform float amount, velvetBrightness;
        uniform vec3 edgeLight;
        void main() {
          if (faded(amount)) discard;`,
      )
      .replace('#include <normal_fragment_maps>', PILE)
      .replace('#include <lights_fragment_end>', '')
      .replace('#include <aomap_fragment>', VELVET_LIGHT);
  };
  material.customProgramCacheKey = () => `velvet ${position}`;
  return material;
}
