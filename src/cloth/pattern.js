// The pattern the cloth is cut to: a long sheet with rounded corners, a little wider in the middle, where the roof is.
// The sheet is a net of points. Its columns run from the tail to the nose, its rows from one side of the car to the
// other, and the points are numbered row after row.

function smoothstep(from, to, value) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** size: what cloth.glb says about the cloth (skills/make-car/FORMAT.md). */
export function cutPattern({
  NX: columns,
  NZ: rows,
  LEN: length,
  WID: width,
  R: corner,
  slim,
  flare,
}) {
  const count = columns * rows;
  const columnWidth = length / (columns - 1);
  /** Where each point lies on the flat cloth, from the middle, in metres. */
  const along = new Float32Array(count);
  const across = new Float32Array(count);

  /** Half the width of the sheet: as wide as the car is high there. */
  function halfWidthAt(place) {
    const narrower = slim * (smoothstep(0.1, 2.5, place) + 0.5 * smoothstep(1.2, 3, -place));
    const half = width / 2 - narrower;
    const intoCorner = Math.abs(place) - (length / 2 - corner);
    if (intoCorner <= 0) return half;
    return half - corner + Math.sqrt(Math.max(0, corner * corner - intoCorner * intoCorner));
  }

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const place = -length / 2 + column * columnWidth;
      along[row * columns + column] = place;
      across[row * columns + column] = ((2 * row) / (rows - 1) - 1) * halfWidthAt(place);
    }
  }

  /** How long the thread between two points is. The hem is cut fuller, like a skirt, so it hangs in folds. */
  function threadLength(a, b) {
    const s = (along[a] + along[b]) / 2;
    const t = (across[a] + across[b]) / 2;
    const fullerAlong = 1 + flare * smoothstep(0.9, 1.9, Math.abs(t));
    const fullerAcross = 1 + flare * smoothstep(length / 2 - 1.1, length / 2, Math.abs(s));
    return Math.hypot((along[a] - along[b]) * fullerAlong, (across[a] - across[b]) * fullerAcross);
  }

  /** All threads that go from a point to the one this many columns and rows further on. */
  function cutThreads(columnStep, rowStep, strength) {
    const threads = {
      step: columnStep + rowStep * columns,
      columnCount: columns - columnStep,
      firstRow: Math.max(0, -rowStep),
      endRow: rows - Math.max(0, rowStep),
      /** Hard to stretch, easy to crumple. */
      againstStretching: strength * 0.5,
      againstCrumpling: strength * 0.2,
      onlyPushes: strength < 0.1,
      lengthSquared: new Float32Array(count),
    };
    for (let row = threads.firstRow; row < threads.endRow; row++) {
      for (let column = 0; column < threads.columnCount; column++) {
        const point = row * columns + column;
        const threadLong = Math.fround(threadLength(point, point + threads.step));
        threads.lengthSquared[point] = threadLong * threadLong;
      }
    }
    return threads;
  }

  return {
    columns,
    rows,
    count,
    length,
    along,
    across,
    threads: [
      cutThreads(1, 0, 1), // along
      cutThreads(0, 1, 1), // across
      cutThreads(1, 1, 0.35), // the two slants
      cutThreads(1, -1, 0.35),
      cutThreads(2, 0, 0.06), // long ones that keep it from folding too sharply
      cutThreads(0, 2, 0.06),
    ],
  };
}
