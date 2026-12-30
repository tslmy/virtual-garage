// Finds the points of the cloth that lie close to each other although they are not neighbours in the net: that is
// where cloth lies on cloth.

/** Points nearer than this are a pair, in metres. */
const REACH = 0.06;
const BUCKETS = 16384; // a power of two

const FACTOR_X = 73856093;
const FACTOR_Y = 19349663;
const FACTOR_Z = 83492791;

/** Space is cut into boxes as large as REACH. This is what a step to another box changes in its number. */
const HALF_OF_THE_BOXES_AROUND = [];
for (let x = -1; x <= 1; x++) {
  for (let y = -1; y <= 1; y++) {
    for (let z = -1; z <= 1; z++) {
      const isFirstHalf = x > 0 || (x === 0 && (y > 0 || (y === 0 && z > 0)));
      if (!isFirstHalf) continue; // so that every pair is met once
      HALF_OF_THE_BOXES_AROUND.push([
        Math.imul(x, FACTOR_X),
        Math.imul(y, FACTOR_Y),
        Math.imul(z, FACTOR_Z),
      ]);
    }
  }
}

export function createPairFinder({ columns, count }) {
  // Each bucket is a chain: its first point, and for each point the next one.
  const first = new Int32Array(BUCKETS);
  const next = new Int32Array(count);

  /** Pairs as point, point, point, point ... Returns how many pairs there are. */
  const pairs = [];

  function find(px, py, pz, held) {
    const boxX = (point) => Math.imul(Math.floor(px[point] / REACH), FACTOR_X);
    const boxY = (point) => Math.imul(Math.floor(py[point] / REACH), FACTOR_Y);
    const boxZ = (point) => Math.imul(Math.floor(pz[point] / REACH), FACTOR_Z);

    first.fill(-1);
    for (let point = 0; point < count; point++) {
      const bucket = (boxX(point) ^ boxY(point) ^ boxZ(point)) & (BUCKETS - 1);
      next[point] = first[bucket];
      first[bucket] = point;
    }

    let found = 0;
    const lookThrough = (a, chain) => {
      for (let b = chain; b >= 0; b = next[b]) {
        const dx = px[b] - px[a];
        const dy = py[b] - py[a];
        const dz = pz[b] - pz[a];
        if (dx * dx + dy * dy + dz * dz >= REACH * REACH) continue;
        const columnsApart = (b % columns) - (a % columns);
        const rowsApart = ((b / columns) | 0) - ((a / columns) | 0);
        const areNeighbours = columnsApart * columnsApart + rowsApart * rowsApart <= 2;
        if (areNeighbours || (held[a] && held[b])) continue;
        pairs[found++] = a;
        pairs[found++] = b;
      }
    };
    for (let a = 0; a < count; a++) {
      const x = boxX(a);
      const y = boxY(a);
      const z = boxZ(a);
      lookThrough(a, next[a]);
      for (const [dx, dy, dz] of HALF_OF_THE_BOXES_AROUND) {
        lookThrough(a, first[((x + dx) ^ (y + dy) ^ (z + dz)) & (BUCKETS - 1)]);
      }
    }
    return found / 2;
  }

  return { pairs, find };
}
