// Draws what is on the floor. Red: white paint. Green: yellow paint. Blue: rubber, oil and dust.
import * as THREE from 'three';
import { isPhone, renderer } from './scene.js';
import { carInfos } from './garage-file.js';
import { BAYS, PILLARS, PILLAR_STEP, ROOM } from './room-size.js';
import { SIGN_FONT, fillPolygon } from './sign-drawing.js';

const { left, right, back, front } = ROOM;
const WIDTH = right - left;
const DEPTH = front - back;
const DOTS_PER_METRE = isPhone ? 82 : 150;
const WHITE = 'rgb(255,0,0)';
const YELLOW = 'rgb(0,255,0)';
const FULL_CIRCLE = 2 * Math.PI;

const LANE_ARROW = [
  [-1.5, -0.1],
  [0.25, -0.1],
  [0.25, -0.36],
  [1.5, 0],
  [0.25, 0.36],
  [0.25, 0.1],
  [-1.5, 0.1],
];
const LIGHTNING = [
  [0.12, -0.62],
  [-0.34, 0.1],
  [-0.04, 0.1],
  [-0.12, 0.62],
  [0.34, -0.12],
  [0.05, -0.12],
];

/** The same random numbers every time, so the floor always has the same scuffs. */
function createRandom(seed) {
  return () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) | 0;
    return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296;
  };
}

const random = createRandom(7);
const spread = (width) => (random() - 0.5) * width;

/** The middle of all eight bays between the pillars, used or not. */
const ALL_BAYS = PILLARS.slice(0, -1).flatMap((pillar) =>
  [0.5, 1.5].map((half) => pillar * PILLAR_STEP + 0.375 + half * 2.6),
);

function strokeLine(context, ...points) {
  context.beginPath();
  for (const [x, z] of points) context.lineTo(x, z);
  context.stroke();
}

/** Draws with this place as the middle. */
function drawAt(context, x, z, draw) {
  context.save();
  context.translate(x, z);
  draw();
  context.restore();
}

function paintBayLines(context) {
  context.strokeStyle = WHITE;
  context.lineWidth = 0.13;
  for (const x of ALL_BAYS) {
    for (const [wall, lane] of [
      [back + 0.2, 0],
      [front - 0.2, 6],
    ]) {
      strokeLine(context, [x - 1.3, wall], [x - 1.3, lane], [x + 1.3, lane], [x + 1.3, wall]);
    }
  }
}

function paintLane(context) {
  context.fillStyle = YELLOW;
  for (let x = left + 0.4; x < 4.6; x += 2.4) context.fillRect(x, 2.94, 1.2, 0.12);
  for (const x of [-15.2, -9.2, -2.975, 2.2]) {
    drawAt(context, x, 1.75, () => fillPolygon(context, LANE_ARROW, WHITE));
    drawAt(context, x - 0.4, 4.45, () => {
      context.scale(-1, 1);
      fillPolygon(context, LANE_ARROW, WHITE);
    });
  }
}

/** The yellow no-stopping grid in front of the lift lobby. */
function paintNoStopping(context) {
  const area = [5.15, 1.45, 1.1, 3];
  context.save();
  context.beginPath();
  context.rect(...area);
  context.clip();
  context.strokeStyle = YELLOW;
  context.lineWidth = 0.1;
  for (let z = -4; z < 9; z += 0.62) {
    strokeLine(context, [5, z], [6.4, z + 1.4]);
    strokeLine(context, [5, z + 1.4], [6.4, z]);
  }
  context.restore();
  context.strokeStyle = YELLOW;
  context.lineWidth = 0.12;
  context.strokeRect(...area);
}

function paintText(context, text, x, z, size, stretch, color) {
  drawAt(context, x, z, () => {
    context.scale(0.01, 0.01 * stretch); // fonts are drawn badly at less than one dot
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.font = `${size * 100}px ${SIGN_FONT}`;
    context.fillText(text, 0, 38.5 * size);
  });
}

function paintWords(context) {
  // The number of each bay at its mouth, to be read from the lane.
  BAYS.forEach((x, i) => paintText(context, String(i + 1), x, 0.72, 0.74, 1.45, YELLOW));
  // "Slow" in the lane, long, its foot towards the driver who comes along.
  drawAt(context, -6.5, 1.6, () => {
    context.rotate(Math.PI / 2);
    paintText(context, '慢', 0, 0, 1.35, 1.75, WHITE);
  });
  for (const info of carInfos) {
    if (info.ev)
      drawAt(context, BAYS[info.bayNumber - 1], -1.1, () => fillPolygon(context, LIGHTNING, WHITE));
  }
}

/** Takes away a little paint here and there. */
function scuffPaint(context) {
  context.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 900; i++) {
    const paint = Math.floor(120 + random() * 100);
    context.fillStyle = `rgb(${paint},${paint},255)`;
    context.beginPath();
    context.ellipse(
      left + random() * WIDTH,
      back + random() * DEPTH,
      0.02 + random() * 0.16,
      0.01 + random() * 0.04,
      random() * 3,
      0,
      FULL_CIRCLE,
    );
    context.fill();
  }
}

/** The tracks of both wheels along a curve: its start, two points that pull on it, and its end. */
function tyreTracks(context, darkness, [x0, z0], [x1, z1], [x2, z2], [x3, z3]) {
  context.strokeStyle = `rgba(0,0,255,${darkness})`;
  context.lineWidth = 0.17;
  for (const side of [-0.75, 0.75]) {
    context.beginPath();
    context.moveTo(x0 + side, z0);
    context.bezierCurveTo(x1 + side, z1, x2, z2 + side, x3, z3 + side);
    context.stroke();
  }
}

function addTyreTracks(context) {
  context.globalCompositeOperation = 'lighter';
  context.lineCap = 'round';
  for (const x of ALL_BAYS) {
    const side = random() < 0.5 ? -1 : 1;
    const lane = side > 0 ? 1.8 : 4.3;
    const end = side > 0 ? 1.7 : 4.4;
    tyreTracks(
      context,
      0.1 + random() * 0.12,
      [x, -4.2],
      [x, 0.4],
      [x + side * 1.2, lane],
      [x + side * 6, end],
    );
    tyreTracks(
      context,
      0.07 + random() * 0.08,
      [x, 10.4],
      [x, 5.4],
      [x + side, 4.3],
      [x + side * 5, 4.3],
    );
  }
  context.strokeStyle = 'rgba(0,0,255,.10)';
  context.lineWidth = 0.24;
  for (const z of [1, 2.5, 3.7, 5.2]) strokeLine(context, [left, z], [right, z + 0.05]);
}

function addOilStains(context) {
  for (let i = 0; i < 26; i++) {
    const x = ALL_BAYS[Math.floor(random() * ALL_BAYS.length)] + spread(0.8);
    const z = random() < 0.6 ? -1.6 - random() * 2 : 7 + random() * 3;
    const radius = 0.05 + random() * 0.16;
    const stain = context.createRadialGradient(x, z, 0, x, z, radius);
    stain.addColorStop(0, 'rgba(0,0,255,.5)');
    stain.addColorStop(0.7, 'rgba(0,0,255,.32)');
    stain.addColorStop(1, 'rgba(0,0,255,0)');
    context.fillStyle = stain;
    context.fillRect(x - radius, z - radius, 2 * radius, 2 * radius);
  }
}

export function createFloorPaint() {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(WIDTH * DOTS_PER_METRE);
  canvas.height = Math.round(DEPTH * DOTS_PER_METRE);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  // From here on in metres.
  context.scale(DOTS_PER_METRE, DOTS_PER_METRE);
  context.translate(-left, -back);
  context.globalCompositeOperation = 'lighter';

  paintBayLines(context);
  paintLane(context);
  paintNoStopping(context);
  paintWords(context);
  scuffPaint(context);
  addTyreTracks(context);
  addOilStains(context);

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  texture.flipY = false;
  return texture;
}
