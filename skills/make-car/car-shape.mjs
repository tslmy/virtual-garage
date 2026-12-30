// The outer shape of a car, smooth enough for a cloth to lie on: a grid of distances from the skin.
// Only half a car (z >= 0), because the page mirrors it. src/cloth/car-shape.js reads it.

/** One cell of the fine grid, in metres. The file keeps every second one. */
const CELL = 0.025;
const HALF_WIDTH = 1.45;
/** The grid starts this far under the floor, so that a car doesn't end there. */
const BOTTOM = -0.2;
const LEVELS_UNDER_FLOOR = 8;

const distanceBetween = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ---------- seen from above ----------

/** The highest place of the car over each cell of the floor. */
function measureHeights({ meshes }, halfLength, columns, lanes) {
  const heights = new Float32Array(columns * lanes);
  const addPoint = (x, y, z) => {
    const aside = Math.abs(z);
    if (aside >= HALF_WIDTH) return;
    const cell = Math.round((x + halfLength) / CELL) * lanes + Math.round(aside / CELL);
    heights[cell] = Math.max(heights[cell], y);
  };
  for (const mesh of meshes) {
    if (mesh.part === 'cabin') continue;
    const corners = mesh.readCorners();
    for (let i = 0; i < corners.length; i += 3) {
      const [a, b, c] = corners.slice(i, i + 3);
      // Points all over the triangle, a little closer together than the cells.
      const longest = Math.max(distanceBetween(a, b), distanceBetween(a, c));
      const steps = Math.min(160, Math.max(1, Math.ceil((longest / CELL) * 1.3)));
      for (let m = 0; m <= steps; m++) {
        for (let n = 0; n <= steps - m; n++) {
          const between = (axis) =>
            a[axis] + ((b[axis] - a[axis]) * m) / steps + ((c[axis] - a[axis]) * n) / steps;
          addPoint(between(0), between(1), between(2));
        }
      }
    }
  }
  return heights;
}

/** The highest (Math.max) or the lowest (Math.min) of the cells within 5 cm. */
function spread(heights, columns, lanes, pick) {
  return heights.map((height, cell) => {
    const column = Math.floor(cell / lanes);
    const lane = cell % lanes;
    for (let i = Math.max(0, column - 2); i <= Math.min(columns - 1, column + 2); i++) {
      for (let k = lane - 2; k <= lane + 2; k++) {
        const mirrored = Math.abs(k);
        if (mirrored < lanes) height = pick(height, heights[i * lanes + mirrored]);
      }
    }
    return height;
  });
}

/** Half the width of the body, without the door mirrors: there the car is at least 40% as long as in the middle. */
function measureHalfWidth(heights, columns, lanes, length) {
  let half = 0;
  for (let lane = 0; lane < lanes; lane++) {
    let cells = 0;
    for (let column = 0; column < columns; column++)
      if (heights[column * lanes + lane] > 0.5) cells++;
    if (cells * CELL > length * 0.4) half = lane * CELL;
  }
  return half;
}

// ---------- distances ----------

/**
 * How far each cell is from the nearest one where isTarget is 1, in cells. Exact, and done in three passes, one for each
 * direction (Felzenszwalb and Huttenlocher, Distance Transforms of Sampled Functions).
 */
function measureDistances(isTarget, sizes, steps) {
  const squared = Float32Array.from(isTarget, (target) => (target ? 0 : 1e6));
  for (const axis of [2, 1, 0]) {
    const count = sizes[axis];
    const step = steps[axis];
    const line = new Float64Array(count);
    /** The lowest parabolas along this line, and from where on each is the lowest. */
    const lowest = new Int32Array(count);
    const from = new Float64Array(count + 1);
    const meetAt = (i, j) => (line[i] + i * i - line[j] - j * j) / (2 * i - 2 * j);
    for (let start = 0; start < squared.length; start++) {
      if (Math.floor(start / step) % count) continue; // not the start of a line
      for (let i = 0; i < count; i++) line[i] = squared[start + i * step];
      let last = 0;
      lowest[0] = 0;
      from[0] = -Infinity;
      from[1] = Infinity;
      for (let i = 1; i < count; i++) {
        let meets = meetAt(i, lowest[last]);
        while (meets <= from[last]) {
          last--;
          meets = meetAt(i, lowest[last]);
        }
        last++;
        lowest[last] = i;
        from[last] = meets;
        from[last + 1] = Infinity;
      }
      for (let i = 0, j = 0; i < count; i++) {
        while (from[j + 1] < i) j++;
        squared[start + i * step] = (i - lowest[j]) ** 2 + line[lowest[j]];
      }
    }
  }
  return squared.map(Math.sqrt);
}

/** Softened by about 2 cm, in one direction after the other. */
function soften(distances, sizes, steps) {
  for (const axis of [0, 1, 2]) {
    const step = steps[axis];
    distances = distances.map((distance, cell) => {
      const i = Math.floor(cell / step) % sizes[axis];
      const isMiddleOfCar = axis === 2 && i === 0; // there the other half goes on, mirrored
      const before = isMiddleOfCar ? 1 : Math.max(0, i - 1);
      const after = Math.min(sizes[axis] - 1, i + 1);
      const around = distances[cell + (before - i) * step] + distances[cell + (after - i) * step];
      return 0.24 * around + 0.52 * distance;
    });
  }
  return distances;
}

export function measureShape(car) {
  const halfLength = Math.max(2.95, car.length / 2 + 0.45);
  const top = Math.max(2.1, car.height + 0.4);
  const columns = Math.floor((2 * halfLength) / CELL) + 1;
  const levels = Math.floor((top - BOTTOM) / CELL) + 1;
  const lanes = Math.floor(HALF_WIDTH / CELL) + 1;
  const sizes = [columns, levels, lanes];
  const steps = [levels * lanes, lanes, 1];

  let heights = measureHeights(car, halfLength, columns, lanes);
  heights = spread(heights, columns, lanes, Math.max); // closes small gaps
  heights = spread(heights, columns, lanes, Math.min);

  const isCar = new Uint8Array(columns * levels * lanes);
  for (let cell = 0; cell < isCar.length; cell++) {
    const column = Math.floor(cell / steps[0]);
    const level = Math.floor(cell / lanes) % levels;
    const lane = cell % lanes;
    isCar[cell] = Number(heights[column * lanes + lane] > Math.max(0.02, level * CELL + BOTTOM));
  }
  const outside = measureDistances(isCar, sizes, steps);
  const inside = measureDistances(
    isCar.map((is) => 1 - is),
    sizes,
    steps,
  );
  const distances = soften(
    outside.map((distance, cell) => (distance - inside[cell]) * CELL),
    sizes,
    steps,
  );

  const kept = [
    Math.ceil(columns / 2),
    Math.ceil((levels - LEVELS_UNDER_FLOOR) / 2),
    Math.ceil(lanes / 2),
  ];
  const stored = [];
  for (let i = 0; i < kept[0]; i++) {
    for (let j = 0; j < kept[1]; j++) {
      for (let k = 0; k < kept[2]; k++) {
        const cell = 2 * i * steps[0] + (2 * j + LEVELS_UNDER_FLOOR) * steps[1] + 2 * k;
        stored.push(Math.max(0, Math.min(255, Math.round((distances[cell] + 0.4) / 0.0025))));
      }
    }
  }
  return {
    n: kept,
    c: CELL * 2,
    x0: -halfLength,
    half: measureHalfWidth(heights, columns, lanes, car.length),
    d: Uint8Array.from(stored),
  };
}
