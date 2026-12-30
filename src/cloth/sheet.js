// Draws the cloth as it lies: a smooth sheet through the coarse net of points. The points travel to the graphics card
// as a small picture, one dot for each, with a frame one dot wide round it.
import * as THREE from 'three';
import { FLOOR_MIRROR_LAYER, isPhone, untouchable } from '../scene.js';
import { cloth } from './state.js';
import { createVelvet } from './velvet.js';

const { clamp } = THREE.MathUtils;

/** The points are about this far apart, in metres. */
const SPACING = 0.068;
/** The drawn net is so much finer than that of the points. */
const FINER = isPhone ? 2 : 3;

export const sheetAmount = { value: 1 };

let sheet = null;
let points = null;
/** How deep each point lies in a fold, before and after smoothing. */
let rawDepth = null;
let depth = null;

const DECLARATIONS = /* glsl */ `
uniform highp sampler2D points;
uniform vec2 netSize;

vec4 pointAt(ivec2 p) {
  return texelFetch(points, clamp(p + 1, ivec2(0), ivec2(netSize) + 1), 0);
}

// How much each of four points in a row counts between the middle two (a cubic B-spline), and how fast that changes.
vec4 weights(float t) {
  float s = 1.0 - t;
  return vec4(s * s * s, 3.0 * t * t * t - 6.0 * t * t + 4.0, -3.0 * t * t * t + 3.0 * t * t + 3.0 * t + 1.0, t * t * t) / 6.0;
}
vec4 slopes(float t) {
  float s = 1.0 - t;
  return vec4(-s * s, 3.0 * t * t - 4.0 * t, -3.0 * t * t + 2.0 * t + 1.0, t * t) * 0.5;
}
`;

const NORMAL = /* glsl */ `
ivec2 cell = ivec2(floor(position.xy));
vec2 inCell = position.xy - vec2(cell);
vec4 across = weights(inCell.x), down = weights(inCell.y);
vec4 acrossSlope = slopes(inCell.x), downSlope = slopes(inCell.y);
vec4 place = vec4(0.0);
vec3 alongRow = vec3(0.0), alongColumn = vec3(0.0);
for (int row = 0; row < 4; row++) {
  vec4 inRow = vec4(0.0);
  vec3 rowSlope = vec3(0.0);
  for (int column = 0; column < 4; column++) {
    vec4 point = pointAt(cell + ivec2(column - 1, row - 1));
    inRow += point * across[column];
    rowSlope += point.xyz * acrossSlope[column];
  }
  place += inRow * down[row];
  alongRow += rowSlope * down[row];
  alongColumn += inRow.xyz * downSlope[row];
}
vec3 objectNormal = normalize(cross(alongColumn, alongRow) + vec3(0.0, 1e-9, 0.0));
onCloth = uv;
foldDepth = place.w;
heightAboveFloor = place.y;
vec2 fromEdge = min(position.xy, netSize - 1.0 - position.xy);
fromHem = min(fromEdge.x, fromEdge.y) * ${SPACING};
`;

/** x and y count columns and rows of the net. uv is the place on the flat cloth, in metres. */
function createSheetGeometry({ columns, rows, along, across }) {
  const geometry = new THREE.PlaneGeometry(
    columns - 1,
    rows - 1,
    (columns - 1) * FINER,
    (rows - 1) * FINER,
  );
  geometry.scale(1, -1, 1).translate((columns - 1) / 2, (rows - 1) / 2, 0);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const column = Math.min(columns - 2, Math.floor(position.getX(i) + 1e-6));
    const row = Math.min(rows - 2, Math.floor(position.getY(i) + 1e-6));
    const x = position.getX(i) - column;
    const y = position.getY(i) - row;
    const point = row * columns + column;
    const between = (values) =>
      (values[point] * (1 - x) + values[point + 1] * x) * (1 - y) +
      (values[point + columns] * (1 - x) + values[point + columns + 1] * x) * y;
    uv.setXY(i, between(along), between(across));
  }
  return geometry;
}

export function createSheet() {
  const { pattern } = cloth.physics;
  const { columns, rows, count } = pattern;
  points = new THREE.DataTexture(
    new Float32Array((columns + 2) * (rows + 2) * 4),
    columns + 2,
    rows + 2,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  rawDepth = new Float32Array(count);
  depth = new Float32Array(count);
  const material = createVelvet({
    amount: sheetAmount,
    side: THREE.DoubleSide,
    uniforms: { points: { value: points }, netSize: { value: new THREE.Vector2(columns, rows) } },
    declarations: DECLARATIONS,
    normal: NORMAL,
    position: 'vec3 transformed = place.xyz;',
  });
  sheet = new THREE.Mesh(createSheetGeometry(pattern), material);
  sheet.frustumCulled = false;
  sheet.raycast = untouchable;
  sheet.layers.enable(FLOOR_MIRROR_LAYER);
  cloth.group.add(sheet);
}

export function showSheet() {
  sheet.visible = sheetAmount.value > 0.01;
}

/** A point lies in a fold where those around it stand up beside it. */
function measureFolds() {
  const { pattern, shown, nx, ny, nz } = cloth.physics;
  const { columns, rows, count } = pattern;
  const { px, py, pz } = shown;
  for (let k = 0; k < count; k++) {
    const column = k % columns;
    const row = (k / columns) | 0;
    const heightOf = (other) =>
      (px[other] - px[k]) * nx[k] + (py[other] - py[k]) * ny[k] + (pz[other] - pz[k]) * nz[k];
    const heightAround = (reach) =>
      (heightOf(k - Math.min(reach, column)) +
        heightOf(k + Math.min(reach, columns - 1 - column)) +
        heightOf(k - Math.min(reach, row) * columns) +
        heightOf(k + Math.min(reach, rows - 1 - row) * columns)) /
      (reach * SPACING);
    rawDepth[k] = clamp((heightAround(2) + 0.8 * heightAround(4)) * 0.5, -1.5, 1.6);
  }
  for (let k = 0; k < count; k++) {
    const column = k % columns;
    const left = column ? k - 1 : k;
    const right = column < columns - 1 ? k + 1 : k;
    const above = k >= columns ? k - columns : k;
    const below = k < count - columns ? k + columns : k;
    const around = rawDepth[left] + rawDepth[right] + rawDepth[above] + rawDepth[below];
    depth[k] = rawDepth[k] * 0.4 + around * 0.15;
  }
}

/** The frame round the picture goes on in a straight line, so that the hem doesn't curl. */
function fillFrame(data, width, height) {
  const extend = (outer, step) => {
    for (let i = 0; i < 4; i++) {
      data[outer * 4 + i] = 2 * data[(outer + step) * 4 + i] - data[(outer + 2 * step) * 4 + i];
    }
  };
  for (let row = 1; row < height - 1; row++) {
    extend(row * width, 1);
    extend(row * width + width - 1, -1);
  }
  for (let column = 0; column < width; column++) {
    extend(column, width);
    extend((height - 1) * width + column, -width);
  }
}

/** Hands the points to the graphics card, with how deep each lies in a fold. */
export function drawSheet() {
  const { pattern, shown } = cloth.physics;
  const { columns, count } = pattern;
  const { data, width, height } = points.image;
  cloth.physics.findNormals(shown);
  measureFolds();
  for (let k = 0; k < count; k++) {
    const dot = (((k / columns) | 0) + 1) * width + (k % columns) + 1;
    data[dot * 4] = shown.px[k];
    data[dot * 4 + 1] = shown.py[k];
    data[dot * 4 + 2] = shown.pz[k];
    data[dot * 4 + 3] = depth[k];
  }
  fillFrame(data, width, height);
  points.needsUpdate = true;
}
