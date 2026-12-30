// The shape of a car that the cloth lies on, as a grid of distances: half a car, the other half is mirrored.
// The grid comes from cloth.glb. Each number is the distance of one spot from the paint, in steps of 2.5 mm.

const NEAREST = -0.4; // the number 0, well inside the car
const METRES_PER_STEP = 0.0025;

/** What measureDistance found out: how far the spot is from the paint, and which way leads out of the car. */
export const nearest = { distance: 0, x: 0, y: 1, z: 0 };

/** Fills `nearest` for a spot. Returns false for a spot outside the grid. The way out is only there within 10 cm. */
export function measureDistance(shape, x, y, z) {
  const { n: size, c: cell, x0: start, d: grid } = shape;
  x -= shape.x;
  z -= shape.z;
  const side = z < 0 ? -1 : 1;
  z = Math.abs(z);
  const [columns, levels, lanes] = size;
  const u = (x - start) / cell;
  const v = y / cell;
  const w = z / cell;
  if (u < 0 || v < 0 || w < 0 || u >= columns - 1 || v >= levels - 1 || w >= lanes - 1)
    return false;

  // The eight corners of the grid's box that the spot is in, named by their x, y and z.
  const i = u | 0;
  const j = v | 0;
  const k = w | 0;
  const nextColumn = levels * lanes;
  const corner = (i * levels + j) * lanes + k;
  const d000 = grid[corner];
  const d001 = grid[corner + 1];
  const d010 = grid[corner + lanes];
  const d011 = grid[corner + lanes + 1];
  const d100 = grid[corner + nextColumn];
  const d101 = grid[corner + nextColumn + 1];
  const d110 = grid[corner + nextColumn + lanes];
  const d111 = grid[corner + nextColumn + lanes + 1];

  // Between them the distance changes evenly.
  const fx = u - i;
  const fy = v - j;
  const fz = w - k;
  const gx = 1 - fx;
  const gy = 1 - fy;
  const gz = 1 - fz;
  const d00 = d000 * gz + d001 * fz;
  const d01 = d010 * gz + d011 * fz;
  const d10 = d100 * gz + d101 * fz;
  const d11 = d110 * gz + d111 * fz;
  const d0 = d00 * gy + d01 * fy;
  const d1 = d10 * gy + d11 * fy;
  nearest.distance = (d0 * gx + d1 * fx) * METRES_PER_STEP + NEAREST;
  if (nearest.distance > 0.1) return true;

  const outX = d1 - d0;
  const outY = (d01 - d00) * gx + (d11 - d10) * fx;
  const outZ =
    ((d001 - d000) * gy + (d011 - d010) * fy) * gx + ((d101 - d100) * gy + (d111 - d110) * fy) * fx;
  const long = Math.sqrt(outX * outX + outY * outY + outZ * outZ);
  if (long < 1e-3) {
    nearest.x = nearest.z = 0;
    nearest.y = 1;
  } else {
    nearest.x = outX / long;
    nearest.y = outY / long;
    nearest.z = (outZ / long) * side;
  }
  return true;
}

/** Whether a spot is within `margin` of the grid. */
export function isNearShape(
  { n: size, c: cell, x0: start, x: shapeX, z: shapeZ },
  x,
  y,
  z,
  margin,
) {
  x -= shapeX;
  return (
    x >= start - margin &&
    x <= start + size[0] * cell + margin &&
    Math.abs(z - shapeZ) <= size[2] * cell + margin &&
    y <= size[1] * cell + margin
  );
}
