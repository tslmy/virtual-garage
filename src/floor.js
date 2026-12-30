// The floor: painted concrete with a coat of varnish, so it mirrors softly at a slant.
import * as THREE from 'three';
import { untouchable } from './scene.js';
import { carInfos } from './garage-file.js';
import { BAYS, PILLAR_STEP, ROOM } from './room-size.js';
import { LIT_COLOR, ROOM_LIGHT, ceilingLight, garage } from './room.js';
import { surfaceDetail } from './room-surfaces.js';
import { LAMP_LIGHT, lampLight, withEachLitCar } from './lamplight.js';
import { NOISE, TO_SCREEN, float } from './glsl.js';
import { floorMirror } from './floor-mirror.js';
import { createFloorPaint } from './floor-paint.js';

const { left, right, back, front } = ROOM;

const isChargingBay = carInfos
  .filter((info) => info.ev)
  .map((info) => `abs(p.x - ${float(BAYS[info.bayNumber - 1])}) < 1.3`)
  .join(' || ');

const VERTEX_SHADER = /* glsl */ `
varying vec2 vOnFloor; // stays the same when reflections.js moves the garage
varying vec3 vWorld;
varying vec4 vMirrorPlace;
uniform mat4 mirrorView;
void main() {
  vOnFloor = position.xz;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vMirrorPlace = mirrorView * world;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT_SHADER = /* glsl */ `
${NOISE}
${LAMP_LIGHT}
${ROOM_LIGHT}
${LIT_COLOR}
varying vec2 vOnFloor;
varying vec4 vMirrorPlace;
uniform sampler2D floorPaint, lightFromLeft, lightFromRight, mirrorPicture, surfaceDetail;
uniform float mirrorStrength;

// Dark in the lane, green in the bays, brighter green where a car can charge.
vec3 groundColor(vec2 p) {
  bool inBay = p.y < 0.0 || p.y > 6.0;
  float fromPillar = mod(p.x, ${float(PILLAR_STEP)});
  if (!inBay || fromPillar <= 0.375 || fromPillar >= 5.575) return vec3(0.075, 0.086, 0.094);
  bool charging = p.y < 0.0 && (${isChargingBay || 'false'});
  return charging ? vec3(0.035, 0.22, 0.115) : vec3(0.085, 0.175, 0.145);
}

// The mirror picture is small. It is read several times, further apart up and down, the way light smears on a rough varnish.
vec3 mirrored(vec2 p, vec2 roughness, float far, float up) {
  vec2 waves = (vec2(noise(p * 1.7), noise(p * 1.7 + 9.0)) - 0.5) * 0.008;
  vec2 place = vMirrorPlace.xy / vMirrorPlace.w + waves
    + (roughness - 0.5) * 0.0035 * smoothstep(16.0, 4.0, far);
  float spacing = mix(0.0050, 0.0026, up);
  float blur = mix(0.6, 2.2, up) + min(0.0, log2(float(textureSize(mirrorPicture, 0).x) / 211.0));
  float shift = dither() - 0.5; // so that no steps show in the smear
  vec3 sum = vec3(0.0);
  float weights = 0.0;
  for (int i = -4; i <= 4; i++) {
    float offset = float(i) + shift, weight = exp(-offset * offset * 0.12);
    vec2 at = place + vec2(0.0, offset * spacing);
    sum += min(textureLod(mirrorPicture, at, blur + abs(offset) * 0.3).rgb, vec3(9.0)) * weight;
    weights += weight;
  }
  return sum * mirrorStrength / weights;
}

void main() {
  vec2 p = vOnFloor;
  vec2 uv = (p - vec2(${float(left)}, ${float(back)})) / vec2(${float(right - left)}, ${float(front - back)});
  vec3 toEye = cameraPosition - vWorld;
  float far = length(toEye);
  toEye /= far;

  // Epoxy paint on concrete that has been driven on for years: scratches and rubbed patches from photographs,
  // at two sizes so that no pattern shows.
  float wear = texture2D(surfaceDetail, p / 2.3).b;
  float fine = texture2D(surfaceDetail, mat2(0.80, 0.60, -0.60, 0.80) * p / 0.71).b;
  float broad = texture2D(surfaceDetail, p / vec2(6.1, 5.3) + 0.4).r;
  float uneven = 0.6 * wear + 0.4 * broad;
  float rubbed = smoothstep(0.46, 0.20, wear) * 0.7 + smoothstep(0.42, 0.15, fine) * 0.4 * smoothstep(12.0, 3.0, far);

  vec3 paint = texture2D(floorPaint, uv).rgb; // white, yellow, dirt
  float paintShade = 0.80 + 0.30 * uneven - 0.30 * rubbed, paintLeft = 1.0 - 0.25 * rubbed;
  vec3 color = groundColor(p) * (0.74 + 0.34 * uneven + 0.18 * fine + 0.10 * broad) * (1.0 - 0.22 * rubbed);
  color = mix(color, vec3(0.74, 0.74, 0.70) * paintShade, paint.r * paintLeft);
  color = mix(color, vec3(0.80, 0.47, 0.025) * paintShade, paint.g * paintLeft);
  color *= 1.0 - 0.62 * min(paint.b, 1.0);

  vec3 light = vec3(0.0), gleam = vec3(0.0);
  ${withEachLitCar(
    (car) => `addLampLight(${car}, vWorld, vec3(0.0, 1.0, 0.0), toEye, false, 1.0, light, gleam);`,
  )}

  float up = max(toEye.y, 0.0);
  float reflects = 0.05 + 0.95 * pow(1.0 - up, 5.0);
  float gloss = (1.0 - 0.45 * paint.b) * (0.66 + 0.42 * broad) * (1.0 - 0.55 * rubbed);
  vec3 mirror = mirrorStrength > 0.0 ? mirrored(p, vec2(fine, wear), far, up) : vec3(0.0);

  vec3 room = roomLight(texture2D(lightFromLeft, uv), texture2D(lightFromRight, uv).rg);
  gl_FragColor = vec4(
    litColor(color, room, light) * (1.0 - reflects * 0.6) + mirror * reflects * gloss + gleam * 0.05, 1.0);
  ${TO_SCREEN}
}`;

/** The stored light of the floor is a picture: one dot for each corner of the grid in the file. */
function createLightTexture(attribute, [columns, rows]) {
  const texture = new THREE.DataTexture(attribute.array ?? attribute.data.array, columns, rows);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { value: texture };
}

/** file: the scene in tex/garage.glb. */
export function buildFloor(file) {
  const { geometry: stored, userData } = file.getObjectByName('floor');
  const geometry = new THREE.PlaneGeometry(right - left, front - back)
    .rotateX(-Math.PI / 2)
    .translate((left + right) / 2, 0, (back + front) / 2);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: {
      ...ceilingLight,
      ...lampLight,
      ...floorMirror.uniforms,
      surfaceDetail,
      floorPaint: { value: createFloorPaint() },
      lightFromLeft: createLightTexture(stored.attributes._lita, userData.size),
      lightFromRight: createLightTexture(stored.attributes._litb, userData.size),
    },
  });
  const floor = new THREE.Mesh(geometry, material);
  floor.raycast = untouchable;
  garage.add(floor);
}
