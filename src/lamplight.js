// The light that the cars' own lamps throw on the room and on each other.
import * as THREE from 'three';
import { carInfos } from './garage-file.js';
import { repeat } from './glsl.js';

const COUNT = Math.max(1, carInfos.length);
const forEachCar = (make) => ({ value: Array.from({ length: COUNT }, make) });

/** Stands for "no car in the beam": a box far away. */
export const NOWHERE = new THREE.Vector3(1e3, 1e3, 1e3);

/** One entry for each car. Places are in that car's own metres: x to its nose, y up, z to its right. */
export const lampLight = {
  lampSpace: forEachCar(() => new THREE.Matrix4()), // from the room to the car
  lampHead: forEachCar(() => new THREE.Vector4()), // where a headlamp is, and its strength
  lampTail: forEachCar(() => new THREE.Vector4()),
  lampColor: forEachCar(() => new THREE.Color()),
  lampBoxMin: forEachCar(() => NOWHERE.clone()), // the car that stands in the beam, as a box
  lampBoxMax: forEachCar(() => NOWHERE.clone()),
  lampHighBeam: { value: new Float32Array(COUNT) }, // main beam on top of the dipped one, 0 to 1
  lampsOn: { value: 0 },
};

export const LAMP_LIGHT = /* glsl */ `
varying vec3 vWorld;
uniform mat4 lampSpace[${COUNT}];
uniform vec4 lampHead[${COUNT}];
uniform vec4 lampTail[${COUNT}];
uniform vec3 lampColor[${COUNT}];
uniform vec3 lampBoxMin[${COUNT}];
uniform vec3 lampBoxMax[${COUNT}];
uniform float lampHighBeam[${COUNT}];
uniform float lampsOn;

// 1 where nothing stands between the lamp and the spot, 0 behind the box.
float seesLamp(vec3 lamp, vec3 toSpot, vec3 boxMin, vec3 boxMax) {
  vec3 ray = toSpot + vec3(1e-4);
  vec3 a = (boxMin - lamp) / ray, b = (boxMax - lamp) / ray;
  vec3 near = min(a, b), far = max(a, b);
  float enters = max(max(near.x, near.y), max(near.z, 0.0));
  float leaves = min(min(far.x, far.y), min(far.z, 1.0));
  return 1.0 - smoothstep(0.0, 0.3, (leaves - enters) * length(toSpot));
}

// Adds what one car's lamps throw on a spot. isCar: the spot is on a car. shine: how much it gleams.
void addLampLight(int car, vec3 world, vec3 worldNormal, vec3 toEye, bool isCar, float shine,
                  inout vec3 light, inout vec3 gleam) {
  vec4 head = lampHead[car], tail = lampTail[car];
  if (head.w + tail.w < 0.002) return;
  vec3 spot = (lampSpace[car] * vec4(world, 1.0)).xyz;
  vec3 normal = mat3(lampSpace[car]) * worldNormal;
  // Left lamp and right lamp. The wall is far off and takes both as one in the middle.
  float firstSide = shine > 0.0 ? -1.0 : 0.0, lamps = shine > 0.0 ? 1.0 : 2.0;

  if (spot.x > head.x && head.w > 0.002) for (float side = firstSide; side < 1.5; side += 2.0) {
    vec3 lamp = vec3(head.xy, side * head.z), toSpot = spot - lamp;
    float range2 = dot(toSpot, toSpot), range = sqrt(range2);
    vec3 way = toSpot / range;
    // Dipped beam: wide, bright just under the horizon, cut off above it, with a little stray light all round.
    float strength = (1.0 - smoothstep(-0.015, 0.05, way.y)) * (0.42 + 1.5 * exp(way.y * 7.0))
      * exp(-way.z * way.z * 3.2) + 0.035;
    // Main beam: straight ahead, and no cut-off.
    if (lampHighBeam[car] > 0.0)
      strength += lampHighBeam[car] * (0.45 + 9.0 * exp(-way.y * way.y * 22.0 - way.z * way.z * 4.0));
    strength *= max(-dot(normal, way), 0.0) * smoothstep(0.0, 0.4, way.x)
      * head.w * lamps / (range2 + 0.10);
    if (strength < 0.003) continue;
    if (!isCar) strength *= seesLamp(lamp, toSpot, lampBoxMin[car], lampBoxMax[car]);
    light += lampColor[car] * strength;
    if (shine > 0.0) {
      vec3 between = normalize(mat3(lampSpace[car]) * toEye - way);
      gleam += lampColor[car] * strength * pow(max(dot(normal, between), 0.0), 60.0);
    }
  }

  if (spot.x < tail.x && tail.w > 0.002) for (float side = firstSide; side < 1.5; side += 2.0) {
    vec3 toSpot = spot - vec3(tail.xy, side * tail.z);
    float range2 = dot(toSpot, toSpot), range = sqrt(range2);
    light += vec3(1.0, 0.035, 0.015) * lamps * smoothstep(0.0, 0.7, -toSpot.x / range)
      * tail.w * max(-dot(normal, toSpot), 0.0) / (range * (range2 + 0.12));
  }
}
`;

/** Shader code that runs once for each car, only while any lamp is lit. */
export const withEachLitCar = (line) => `if (lampsOn > 0.0) {\n${repeat(COUNT, line)}\n}`;

/**
 * Lets one of three.js' own materials be lit by the lamps.
 * litBy: a uniform with the number of the car whose lamps count, -1 for none. Without it, all cars' lamps count.
 */
export function catchLampLight(material, gloss, litBy = null) {
  const compileBefore = material.onBeforeCompile;
  const keyBefore = material.customProgramCacheKey();
  const add = (car) =>
    `addLampLight(${car}, vWorld, worldNormal, toEye, ${Boolean(litBy)}, lampGloss, light, gleam);`;

  material.onBeforeCompile = (shader, renderer) => {
    compileBefore.call(material, shader, renderer);
    Object.assign(shader.uniforms, lampLight, { lampGloss: { value: gloss } });
    if (litBy) shader.uniforms.litBy = litBy;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vWorld;\nvoid main() {')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `${LAMP_LIGHT}\nuniform float lampGloss;\nuniform int litBy;\nvoid main() {`,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        {
          vec3 light = vec3(0.0), gleam = vec3(0.0);
          vec3 worldNormal = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
          vec3 toEye = normalize(cameraPosition - vWorld);
          ${litBy ? `if (lampsOn > 0.0 && litBy >= 0) ${add('litBy')}` : withEachLitCar(add)}
          // Brushed metal gets a dull share of it.
          reflectedLight.directDiffuse += light * RECIPROCAL_PI * mix(diffuseColor.rgb, diffuseColor.rgb * 0.5, metalness);
          reflectedLight.directSpecular += gleam * lampGloss;
        }`,
      );
  };
  material.customProgramCacheKey = () => `${keyBefore}|lamps ${Boolean(litBy)}`;
  material.needsUpdate = true;
}
