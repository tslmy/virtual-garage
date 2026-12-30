// The garage itself: walls, ceiling and lamps.
//
// Its shape and its light were worked out ahead of time, in Blender (tex/garage.glb). Every corner carries how much
// light each of six groups of lamps throws on it, bounces included. So the groups can go on and off one at a time, and
// the room still looks right at next to no cost.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOOR_MIRROR_LAYER, scene, untouchable } from './scene.js';
import { reducedMotion } from './page.js';
import { ROOM } from './room-size.js';
import { surfaceDetail } from './room-surfaces.js';
import { LAMP_LIGHT, lampLight, withEachLitCar } from './lamplight.js';
import { NOISE, TO_SCREEN, float } from './glsl.js';

const { clamp } = THREE.MathUtils;

/** How bright the six groups of ceiling lamps are, from left to right, and the title sign. */
export const ceilingLight = {
  lampsLeft: { value: new THREE.Vector4(0, 0, 0, 0) }, // the far left, and over the first three of the last four bays
  lampsRight: { value: new THREE.Vector2(0, 1) }, // over the last bay; and the lift lobby, which is always lit
  titleLight: { value: 0 },
};

/** How bright the tubes themselves are drawn. */
export const tubeBrightness = { value: 7 };

/** The light that the file's highest value stands for. */
const MOST_LIGHT = 1.4;

/** Shader code: the light of all six groups on a spot. The lift lobby's lamps are a little warmer. */
export const ROOM_LIGHT = /* glsl */ `
uniform vec4 lampsLeft;
uniform vec2 lampsRight;

vec3 roomLight(vec4 fromLeft, vec2 fromRight) {
  fromLeft *= fromLeft; // stored as square roots, which keeps the dark steps fine
  fromRight *= fromRight;
  return ${float(MOST_LIGHT)} * (
    (dot(fromLeft, lampsLeft) + fromRight.x * lampsRight.x) * vec3(0.985, 1.0, 1.0)
    + fromRight.y * lampsRight.y * vec3(1.0, 0.86, 0.66));
}
`;

/** Shader code: from the light on a surface to its brightness in the picture. */
export const LIT_COLOR = /* glsl */ `
vec3 litColor(vec3 color, vec3 room, vec3 lamps) {
  return color * (room * 1.75 + lamps * 0.3183);
}
`;

// _tint, _lita and _litb are the names in tex/garage.glb: the paint, and the light of the groups 0 to 3 and 4 to 5.
const VERTEX_SHADER = /* glsl */ `
${ROOM_LIGHT}
attribute vec3 _tint;
attribute vec4 _lita;
attribute vec2 _litb;
varying vec3 vWorld, vPosition, vNormalWorld, vTint, vRoomLight;
#ifdef SIGN
  attribute float selfLight;
  varying vec2 vSignUv;
  varying float vSelfLight;
#endif

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vPosition = position;
  vNormalWorld = normal;
  vTint = pow(_tint, vec3(2.2));
  vRoomLight = roomLight(_lita, _litb);
  #ifdef SIGN
    vSignUv = uv;
    vSelfLight = selfLight;
  #endif
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT_SHADER = /* glsl */ `
${NOISE}
${LAMP_LIGHT}
${LIT_COLOR}
varying vec3 vPosition, vNormalWorld, vTint, vRoomLight;
uniform float fade;
uniform sampler2D surfaceDetail;

#ifdef SIGN
uniform sampler2D map;
uniform float titleLight;
varying vec2 vSignUv;
varying float vSelfLight;

// Reflective sheeting sends light back to the lamp it came from, so a sign flares for whoever sits near that lamp.
vec3 sentBack(int car, vec3 world, vec3 worldNormal) {
  vec4 head = lampHead[car];
  if (head.w < 0.002) return vec3(0.0);
  vec3 spot = (lampSpace[car] * vec4(world, 1.0)).xyz;
  vec3 eye = (lampSpace[car] * vec4(cameraPosition, 1.0)).xyz;
  vec3 toSpot = spot - vec3(head.xy, 0.0);
  float range = length(toSpot);
  vec3 way = toSpot / range;
  float strength = (0.035 + 0.42 * (1.0 - smoothstep(-0.015, 0.05, way.y))) * smoothstep(0.0, 0.4, way.x)
    * max(-dot(mat3(lampSpace[car]) * worldNormal, way), 0.0) * head.w * 2.0 / (range * range + 0.10);
  return lampColor[car] * strength * pow(max(dot(-way, normalize(eye - spot)), 0.0), 240.0);
}

// The fine cells of the sheeting, which show only from close by.
float sheeting(vec2 p) {
  vec2 cell = p / 0.011;
  float dotSize = max(fwidth(cell.x), fwidth(cell.y));
  vec2 diamond = abs(fract(vec2(cell.x + cell.y, cell.x - cell.y) * 0.7071) - 0.5);
  float edge = smoothstep(0.40, 0.48, max(diamond.x, diamond.y));
  return 1.18 * (1.0 - 0.16 * edge * smoothstep(0.30, 0.10, dotSize));
}
#endif

// Painted plaster: a little uneven, scuffed and splashed low down.
float plaster(vec2 p, float height) {
  float broad = texture2D(surfaceDetail, p / vec2(3.7, 3.1)).r;
  float close = texture2D(surfaceDetail, p / 0.83 + 0.37).r;
  float wear = texture2D(surfaceDetail, p / vec2(1.9, 1.3) + 0.21).b;
  float low = smoothstep(0.75, 0.0, height);
  return (0.84 + 0.20 * broad + 0.12 * close)
    * (1.0 - 0.55 * low * smoothstep(0.72, 0.30, wear) - 0.14 * low);
}

// Concrete cast against boards: their stripes and joints, water marks here and there.
float castConcrete(vec2 p) {
  float boards = texture2D(surfaceDetail, p / vec2(2.9, 2.44)).g;
  float stains = texture2D(surfaceDetail, p / vec2(5.3, 4.1) + 0.3).r;
  return 0.62 + 0.46 * boards + 0.26 * stains;
}

void main() {
  if (faded(fade)) discard;
  vec3 normal = normalize(vNormalWorld), toEye = normalize(cameraPosition - vWorld);
  bool facesUp = abs(normal.y) > 0.5, facesSideways = abs(normal.x) > 0.5;
  vec2 onWall = facesSideways ? vPosition.zy : vPosition.xy;
  vec3 color = vTint, light = vec3(0.0), gleam = vec3(0.0);

  #ifdef SIGN
    vec4 paint = texture2D(map, vSignUv);
    if (paint.a < 0.5) discard;
    vec3 back = vec3(0.0);
    ${withEachLitCar(
      (car) => `addLampLight(${car}, vWorld, normal, toEye, false, 0.0, light, gleam);
      back += sentBack(${car}, vWorld, normal);`,
    )}
    vec3 sheet = paint.rgb * 1.2 * sheeting(facesUp && !facesSideways ? vPosition.xz : onWall);
    color = litColor(sheet, vRoomLight, light + back * 220.0);
    // Some signs are lit from inside. Above 1.4 it is the title, which comes on last.
    if (vSelfLight > 0.0) color = mix(color, sheet * vSelfLight, vSelfLight > 1.4 ? titleLight : 1.0);
  #else
    if (abs(normal.y) < 0.5) color *= plaster(onWall, vPosition.y);
    else if (normal.y < -0.5) color *= castConcrete(vPosition.xz);
    ${withEachLitCar(
      (car) => `addLampLight(${car}, vWorld, normal, toEye, false, 0.0, light, gleam);`,
    )}
    color = litColor(color, vRoomLight, light);
  #endif

  gl_FragColor = vec4(color, 1.0);
  ${TO_SCREEN}
}`;

/** A material for something with stored light. With a picture of signs as map it becomes reflective sheeting. */
export function createRoomMaterial(map = null) {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    defines: map ? { SIGN: 1 } : {},
    uniforms: {
      ...ceilingLight,
      ...lampLight,
      surfaceDetail,
      map: { value: map },
      fade: { value: 1 },
    },
  });
}

// ---------- the parts of the room ----------

/** Everything that belongs to the garage. */
export const garage = new THREE.Group();
scene.add(garage);

/**
 * main: the wall behind the cars and the one with the lift. opposite: the wall behind the viewer. left: the far end.
 * ceiling: with all that hangs from it. rim: the cut edge that one sees from above, once the ceiling has faded.
 */
export const roomParts = {};
for (const name of ['main', 'opposite', 'left', 'ceiling', 'rim']) {
  const group = new THREE.Group();
  group.userData = { fading: [], solid: [] };
  roomParts[name] = group;
  garage.add(group);
}

/** The names of those parts in tex/garage.glb. */
const NAMES_IN_FILE = { main: 'main', opposite: 'opp', left: 'left', ceiling: 'over', rim: 'rim' };

/** Adds a shape that can fade out together with its part of the room. */
export function addToRoom(part, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.layers.enable(FLOOR_MIRROR_LAYER);
  mesh.raycast = untouchable;
  roomParts[part].add(mesh);
  roomParts[part].userData.fading.push(material);
  return mesh;
}

/** Adds something that is there or not, without fading. */
export function addSolidToRoom(part, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.layers.enable(FLOOR_MIRROR_LAYER);
  mesh.raycast = untouchable;
  roomParts[part].add(mesh);
  roomParts[part].userData.solid.push(mesh);
}

export function buildWalls(file) {
  const shapes = {};
  for (const part in roomParts) {
    shapes[part] = file.getObjectByName(NAMES_IN_FILE[part]).geometry;
    addToRoom(part, shapes[part], createRoomMaterial());
  }
  buildTubes(file.getObjectByName('floor').userData.tubes);
  return shapes;
}

// ---------- the light tubes ----------

const TUBE_HEIGHT = 2.708;

const TUBE_GROUP = /* glsl */ `
attribute float group;
uniform vec4 lampsLeft;
uniform vec2 lampsRight;
varying float vLight;

float lightOfGroup() {
  return group < 3.5 ? lampsLeft[int(group + 0.5)] : lampsRight.x;
}
`;

function mergeTubes(tubes, createGeometry) {
  return mergeGeometries(
    tubes.map(([group, x, z]) => {
      const geometry = createGeometry().translate(x, TUBE_HEIGHT, z);
      const groups = new Float32Array(geometry.attributes.position.count).fill(group);
      return geometry.setAttribute('group', new THREE.BufferAttribute(groups, 1));
    }),
  );
}

/** tubes: [group of lamps, x, z] for each. */
function buildTubes(tubes) {
  const tube = new THREE.ShaderMaterial({
    uniforms: { ...ceilingLight, tubeBrightness, fade: { value: 1 } },
    vertexShader: /* glsl */ `
      ${TUBE_GROUP}
      void main() {
        vLight = lightOfGroup();
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${NOISE}
      varying float vLight;
      uniform float fade, tubeBrightness;
      void main() {
        if (faded(fade)) discard;
        vec3 lit = vec3(1.0, 0.985, 0.95) * tubeBrightness;
        gl_FragColor = vec4(mix(vec3(0.05), lit, pow(vLight, 1.35)), 1.0);
        ${TO_SCREEN}
      }`,
  });
  const boxes = mergeTubes(tubes, () => new THREE.BoxGeometry(1.2, 0.05, 0.075));
  addToRoom('ceiling', boxes, tube).layers.disable(FLOOR_MIRROR_LAYER);

  // In the floor's small mirror picture a tube is thinner than one dot, and would blink as the dots hit and miss it.
  // So the floor mirrors a line instead, whose edges fade over two dots: together the dots then catch the same light
  // wherever the line falls. It faces the eye, and is drawn a little nearer, clear of its own lamp housing.
  const line = new THREE.ShaderMaterial({
    uniforms: { ...ceilingLight, fade: { value: 1 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${TUBE_GROUP}
      varying vec2 vFromMiddle, vHalfSize;
      void main() {
        vLight = lightOfGroup();
        vFromMiddle = (uv - 0.5) * vec2(2.4, 1.2);
        vec2 slant = abs(normalize((position - cameraPosition).yz));
        vHalfSize = vec2(0.6, dot(slant, vec2(0.0375, 0.025)));
        vec3 place = (modelViewMatrix * vec4(position, 1.0)).xyz;
        place += normalize(cross(modelViewMatrix[0].xyz, place)) * vFromMiddle.y;
        gl_Position = projectionMatrix * vec4(place * 0.97, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLight;
      varying vec2 vFromMiddle, vHalfSize;
      void main() {
        vec2 dots = fwidth(vFromMiddle);
        vec2 covered = clamp((vHalfSize + dots - abs(vFromMiddle)) / (2.0 * dots), vec2(0.0), min(vHalfSize / dots, 1.0));
        gl_FragColor = vec4(vec3(10.0, 9.85, 9.5) * pow(vLight, 1.35) * covered.x * covered.y, 1.0);
      }`,
  });
  const lines = mergeTubes(tubes, () => new THREE.PlaneGeometry(2.4, 0));
  addToRoom('ceiling', lines, line).layers.set(FLOOR_MIRROR_LAYER);
}

// ---------- parts that stand in the way of the view ----------

const eye = new THREE.Vector3();
const seen = { ceiling: 1, opposite: 1, left: 1 };
let lastFade = 0;

function setPart(name, amount) {
  const { fading, solid } = roomParts[name].userData;
  roomParts[name].visible = amount > 0.01;
  for (const material of fading) material.uniforms.fade.value = amount;
  for (const mesh of solid) mesh.visible = amount > 0.5;
}

/** Shows the whole room, for pictures that are taken inside it. */
export function showWholeRoom() {
  for (const name in roomParts) setPart(name, name === 'rim' ? 0 : 1);
}

/** Leaves out what stands between this camera and the cars. It goes, and comes back, in a quarter of a second. */
export function showRoomFor(cam) {
  eye.setFromMatrixPosition(cam.matrixWorld);
  const now = performance.now();
  const step = reducedMotion ? 1 : Math.min(1, (now - lastFade) / 250);
  lastFade = now;
  const belowCeiling = eye.y < 2.68;
  const wanted = {
    ceiling: belowCeiling,
    opposite: belowCeiling && eye.z < 11.4,
    left: eye.x > ROOM.left + 0.4,
  };
  for (const name in wanted) {
    seen[name] += clamp(Number(wanted[name]) - seen[name], -step, step);
    setPart(name, seen[name]);
  }
  setPart('rim', 1 - seen.ceiling);
  setPart('main', 1);
}

/** For noticing that the picture changes. */
export const roomFading = () => seen.ceiling + seen.opposite * 3;
