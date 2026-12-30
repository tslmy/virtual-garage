// A device that can't keep up gets a slightly coarser picture instead of a jerky one.
//
// If even the coarsest is no faster, the brake is somewhere else, and the sharp picture comes back: browsers hold a page
// inside another page at 30 pictures a second until it is touched, and a phone that saves power does the same.
import { renderer } from './scene.js';
import { floorMirror } from './floor-mirror.js';

const COARSEST = 1.15;

/** Milliseconds between the last pictures. */
let gaps = [];
/** Slower than this is too slow. */
let limit = 40;
/** How sharp and how slow it was before the first step down. */
let sharpest = null;

/** Once somebody has touched the page, it should run smoothly. */
export function listenForFirstTouch() {
  addEventListener('pointerdown', () => (limit = 24), { capture: true, once: true });
}

/** Call it just before a picture is drawn, because a new size empties the canvas. gap: milliseconds since the last one. */
export function keepPace(gap) {
  if (gap > 200) return;
  gaps.push(gap);
  if (gaps.length < 45) return;
  const middle = gaps.sort((a, b) => a - b)[22];
  gaps = [];
  if (middle <= limit) return;

  const sharpness = renderer.getPixelRatio();
  if (sharpness > 1.2) {
    sharpest ??= { sharpness, gap: middle };
    renderer.setPixelRatio(Math.max(COARSEST, sharpness * 0.82));
  } else if (sharpest && middle > sharpest.gap * 0.85) {
    renderer.setPixelRatio(sharpest.sharpness);
    limit = middle * 1.3;
    sharpest = null;
  } else {
    floorMirror.scale = 0.3;
  }
}
