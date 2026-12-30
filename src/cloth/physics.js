// How the cloth moves: a net of points, held together by threads that may not stretch, resting on the car's true
// shape. No drawing in here, so skills/make-car/cloth.mjs can use it in Node, too.
//
// Everything is in the covered car's own metres: x towards the nose, y up, z towards the next car.
import { isNearShape, measureDistance, nearest } from './car-shape.js';
import { createPairFinder } from './close-points.js';
import { cutPattern } from './pattern.js';

/** Time goes in even beats, whatever the screen does. */
const BEAT = 1 / 60;
/** So often the threads are pulled straight in each beat. With fewer they hold less well, and the cloth shivers. */
const ROUNDS = 8;

/** How far the threads stay off the paint. */
const OFF_THE_PAINT = 0.028;
/** A little more round the door mirrors, once the cloth moves: their corners are sharper than the net is fine. */
const OFF_THE_MIRRORS = 0.02;
const OFF_THE_FLOOR = 0.014;

/** Cloth on cloth: layers keep this distance. */
const THICKNESS = 0.05;
/** A crumpled heap opens this fast, in metres a second. Faster, and it jumps. Slower, and the threads pull it into a ball. */
const HEAP_OPENS = 0.2;
const LAYERS_RUB = 0.1;

/** Velvet is thick and dull: each point takes on this much of the speed of the four around it. */
const DULLNESS = 0.25;

/** How well a cloth that lies still, or is held still, grips the paint. */
const GRIP_AT_REST = 0.5;

const smoothstep = (from, to, value) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function createCloth(size) {
  const pattern = cutPattern(size);
  const { columns, rows, count, along, across } = pattern;
  const numbers = () => new Float64Array(count);

  // For each point: where it is, where it was a moment ago, its speed, and which way the cloth faces there.
  const [px, py, pz] = [numbers(), numbers(), numbers()];
  const [qx, qy, qz] = [numbers(), numbers(), numbers()];
  const [vx, vy, vz] = [numbers(), numbers(), numbers()];
  const [nx, ny, nz] = [numbers(), numbers(), numbers()];
  const place = { px, py, pz };

  /** 1: the point lies on a car, 2: on the floor, 3: on both. */
  const touches = new Uint8Array(count);
  /** One bit for each car that the point may reach in this beat. */
  const mayTouch = new Uint8Array(count);

  /** The cars, the covered one first: { n, c, x0, half, d } from cloth.glb, x and z where it stands, on: false when gone. */
  const cars = [];
  /** The pillar is [from x, to x, from z, to z]. */
  const walls = { back: -9, right: -99, pillar: null };

  /** What changes with the way the cloth is handled. */
  const feel = {
    gripOnPaint: 0.32,
    gripOnFloor: 0.5,
    /** How quickly the air takes its speed, and how much it billows. */
    drag: 0.25,
    billow: 3.2,
    /** A steady pull on what still lies on the car, once the cloth is on its way down. */
    pull: { x: 0, y: 0, z: 0 },
  };

  // ---------- hands ----------

  const hands = [];
  const held = new Uint8Array(count);

  /** A hand takes hold of the cloth around this point. */
  function grab(point, radius = 0.17) {
    const spot = () => ({ x: px[point], y: py[point], z: pz[point] });
    const hand = {
      point,
      at: spot(),
      goal: spot(),
      speed: { x: 0, y: 0, z: 0 },
      patch: [],
      onScreen: null,
    };
    for (let i = 0; i < count; i++) {
      const distance = Math.hypot(along[i] - along[point], across[i] - across[point]);
      if (distance >= radius) continue;
      const offset = { x: px[i] - px[point], y: py[i] - py[point], z: pz[i] - pz[point] };
      hand.patch.push({ point: i, offset, distance: distance / radius });
      held[i] = 1;
    }
    hands.push(hand);
    return hand;
  }

  function letGo(hand) {
    const index = hands.indexOf(hand);
    if (index < 0) return;
    hands.splice(index, 1);
    held.fill(0);
    for (const other of hands) for (const { point } of other.patch) held[point] = 1;
    for (const { point } of hand.patch) {
      vx[point] = hand.speed.x * 0.9;
      vy[point] = hand.speed.y * 0.9;
      vz[point] = hand.speed.z * 0.9;
    }
  }

  function moveHand({ at, goal, speed }, dt) {
    const dx = goal.x - at.x;
    const dy = goal.y - at.y;
    const dz = goal.z - at.z;
    const distance = Math.hypot(dx, dy, dz);
    const most = 9 * dt;
    let share = Math.min(1, 60 * dt);
    if (distance * share > most) share *= most / (distance * share);
    at.x += dx * share;
    at.y += dy * share;
    at.z += dz * share;
    speed.x += ((dx * share) / dt - speed.x) * 0.1;
    speed.y += ((dy * share) / dt - speed.y) * 0.1;
    speed.z += ((dz * share) / dt - speed.z) * 0.1;
  }

  /** The cloth is gathered a little, as in a fist. */
  function holdPatch({ at, patch }) {
    const gathered = 0.55;
    for (const { point, offset, distance } of patch) {
      px[point] = at.x + offset.x * gathered;
      py[point] = at.y + offset.y * gathered - distance * 0.02;
      pz[point] = at.z + offset.z * gathered;
    }
  }

  /** No point may be further from the hand than the cloth between them is long, or a pull would look like rubber. */
  function followHand({ point }) {
    const x = px[point];
    const y = py[point];
    const z = pz[point];
    for (let k = 0; k < count; k++) {
      if (held[k]) continue;
      const s = along[k] - along[point];
      const t = across[k] - across[point];
      const dx = px[k] - x;
      const dy = py[k] - y;
      const dz = pz[k] - z;
      const most = (s * s + t * t) * 1.12;
      const distance = dx * dx + dy * dy + dz * dz;
      if (distance <= most) continue;
      const share = Math.sqrt(most / distance);
      px[k] = x + dx * share;
      py[k] = y + dy * share;
      pz[k] = z + dz * share;
    }
  }

  // ---------- threads ----------

  /**
   * Pulls every thread of one kind back to its length.
   * It is judged by its square: near enough for threads that hardly stretch, and there is no root to take.
   */
  function straighten(threads, backwards) {
    const { step, columnCount, firstRow, endRow, lengthSquared, onlyPushes } = threads;
    const { againstStretching, againstCrumpling } = threads;
    const isHeld = hands.length > 0;
    const total = (endRow - firstRow) * columnCount;
    const direction = backwards ? -1 : 1;
    for (let n = 0; n < total; n += columnCount) {
      const row = backwards ? endRow - 1 - n / columnCount : firstRow + n / columnCount;
      let a = row * columns + (backwards ? columnCount - 1 : 0);
      for (let m = 0; m < columnCount; m++, a += direction) {
        const b = a + step;
        const dx = px[b] - px[a];
        const dy = py[b] - py[a];
        const dz = pz[b] - pz[a];
        const now = dx * dx + dy * dy + dz * dz;
        const wanted = lengthSquared[a];
        const tooLong = now - wanted;
        if (onlyPushes && tooLong > 0) continue;
        const strength = tooLong > 0 ? againstStretching : againstCrumpling;
        let moveA = (tooLong / (now + wanted + 1e-9)) * strength;
        let moveB = moveA;
        if (isHeld) {
          if (held[a] && held[b]) continue;
          if (held[a]) {
            moveB += moveA;
            moveA = 0;
          } else if (held[b]) {
            moveA += moveB;
            moveB = 0;
          }
        }
        px[a] += dx * moveA;
        py[a] += dy * moveA;
        pz[a] += dz * moveA;
        px[b] -= dx * moveB;
        py[b] -= dy * moveB;
        pz[b] -= dz * moveB;
      }
    }
  }

  // ---------- cloth on cloth ----------
  // Who is close to whom is looked up once a beat. The pushing happens a little in every round, together with the
  // threads: in one blow after the last round it would give the threads speed, and the cloth would tremble.

  const { pairs, find: findPairs } = createPairFinder(pattern);
  let pairCount = 0;

  function pushLayersApart(dt) {
    const most = HEAP_OPENS * dt;
    for (let i = 0; i < pairCount; i++) {
      const a = pairs[2 * i];
      const b = pairs[2 * i + 1];
      const dx = px[b] - px[a];
      const dy = py[b] - py[a];
      const dz = pz[b] - pz[a];
      const squared = dx * dx + dy * dy + dz * dz;
      if (squared >= THICKNESS * THICKNESS || squared < 1e-10) continue;
      const distance = Math.sqrt(squared);
      const share = Math.min((THICKNESS - distance) * 0.25, most) / distance;
      // Layers that touch also rub off each other's speed.
      const rubX = (px[b] - qx[b] - px[a] + qx[a]) * LAYERS_RUB;
      const rubY = (py[b] - qy[b] - py[a] + qy[a]) * LAYERS_RUB;
      const rubZ = (pz[b] - qz[b] - pz[a] + qz[a]) * LAYERS_RUB;
      if (!held[a]) {
        px[a] -= dx * share;
        py[a] -= dy * share;
        pz[a] -= dz * share;
        qx[a] -= rubX;
        qy[a] -= rubY;
        qz[a] -= rubZ;
      }
      if (!held[b]) {
        px[b] += dx * share;
        py[b] += dy * share;
        pz[b] += dz * share;
        qx[b] += rubX;
        qy[b] += rubY;
        qz[b] += rubZ;
      }
    }
  }

  // ---------- cloth on cars, floor and walls ----------

  /** Once a beat: which points are too far from a car to reach it before the next one. */
  function findPointsNearCars(dt) {
    let handSpeed = 0;
    for (const { goal, at } of hands) {
      const speed = 60 * Math.hypot(goal.x - at.x, goal.y - at.y, goal.z - at.z);
      handSpeed = Math.max(handSpeed, Math.min(9, speed));
    }
    for (let k = 0; k < count; k++) {
      const speed = Math.sqrt(vx[k] * vx[k] + vy[k] * vy[k] + vz[k] * vz[k]);
      const margin = 0.12 + Math.max(handSpeed, speed) * dt * 1.3;
      mayTouch[k] = 0;
      cars.forEach((car, index) => {
        if (!car.on || !isNearShape(car, px[k], py[k], pz[k], margin)) return;
        const isFar =
          margin < 0.23 && measureDistance(car, px[k], py[k], pz[k]) && nearest.distance > margin;
        if (!isFar) mayTouch[k] |= 1 << index;
      });
    }
  }

  /** Puts a point outside a surface, and lets the surface hold back its step as far as the pressure allows. */
  function rub(k, x, y, z, outX, outY, outZ, pressure, grip) {
    let dx = x - qx[k];
    let dy = y - qy[k];
    let dz = z - qz[k];
    const outwards = dx * outX + dy * outY + dz * outZ;
    dx -= outwards * outX;
    dy -= outwards * outY;
    dz -= outwards * outZ;
    const slid = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const holds = grip * pressure;
    const share = slid <= holds ? 1 : holds / slid;
    px[k] = x - dx * share;
    py[k] = y - dy * share;
    pz[k] = z - dz * share;
    if (outwards > 0) {
      // Being pushed out of a surface is no speed. Without this the points would hop on the paint.
      qx[k] += outwards * outX;
      qy[k] += outwards * outY;
      qz[k] += outwards * outZ;
    }
  }

  let offTheMirrors = 0;

  function isAtDoorMirror(car, x, y, z) {
    const ahead = x - car.x;
    const aside = Math.abs(z - car.z);
    return ahead > 0.62 && ahead < 1.12 && aside > 0.88 && aside < 1.3 && y > 0.75;
  }

  function keepOutOfCar(k, index) {
    const car = cars[index];
    const [x, y, z] = [px[k], py[k], pz[k]];
    if (!measureDistance(car, x, y, z)) return;
    let depth = OFF_THE_PAINT - nearest.distance;
    if (index === 0 && isAtDoorMirror(car, x, y, z)) depth += offTheMirrors;
    if (depth <= 0) return;
    touches[k] = 1;
    const { x: outX, y: outY, z: outZ } = nearest;
    rub(
      k,
      x + outX * depth,
      y + outY * depth,
      z + outZ * depth,
      outX,
      outY,
      outZ,
      depth,
      feel.gripOnPaint,
    );
  }

  function keepOutOfEverything() {
    const { back, right, pillar } = walls;
    for (let k = 0; k < count; k++) {
      touches[k] = 0;
      if (mayTouch[k]) {
        for (let index = 0; index < cars.length; index++) {
          if ((mayTouch[k] >> index) & 1) keepOutOfCar(k, index);
        }
      }
      if (py[k] < OFF_THE_FLOOR) {
        touches[k] |= 2;
        rub(k, px[k], OFF_THE_FLOOR, pz[k], 0, 1, 0, OFF_THE_FLOOR - py[k], feel.gripOnFloor);
      }
      const x = px[k];
      const z = pz[k];
      if (x < back) px[k] = back;
      if (z < right) pz[k] = right;
      if (pillar && x < pillar[1] && z > pillar[2] && z < pillar[3]) {
        // Out on the side away from the next car.
        if (pillar[1] - x < pillar[3] - z) px[k] = pillar[1];
        else pz[k] = pillar[3];
      }
    }
  }

  // ---------- a beat ----------

  /** Which way the cloth faces at each point: up on a cloth that lies flat. */
  function findNormals({ px, py, pz } = place) {
    for (let k = 0; k < count; k++) {
      const column = k % columns;
      const left = column ? k - 1 : k;
      const right = column < columns - 1 ? k + 1 : k;
      const above = k >= columns ? k - columns : k;
      const below = k < count - columns ? k + columns : k;
      const ux = px[right] - px[left];
      const uy = py[right] - py[left];
      const uz = pz[right] - pz[left];
      const wx = px[below] - px[above];
      const wy = py[below] - py[above];
      const wz = pz[below] - pz[above];
      const x = wy * uz - wz * uy;
      const y = wz * ux - wx * uz;
      const z = wx * uy - wy * ux;
      const long = Math.sqrt(x * x + y * y + z * z) || 1;
      nx[k] = x / long;
      ny[k] = y / long;
      nz[k] = z / long;
    }
  }

  /** Weight, air and pull: everything that moves the points before the threads hold them back. */
  function fall(dt) {
    const { drag, billow, pull } = feel;
    const slower = Math.exp(-drag * dt);
    const billows = 1 - Math.exp(-billow * dt);
    const isPulled = pull.x || pull.y || pull.z;
    for (let k = 0; k < count; k++) {
      let x = vx[k] * slower;
      let y = vy[k] * slower - 9.81 * dt;
      let z = vz[k] * slower;
      // The air stands against the flat side.
      const against = (x * nx[k] + y * ny[k] + z * nz[k]) * billows;
      x -= against * nx[k];
      y -= against * ny[k];
      z -= against * nz[k];
      if (isPulled && touches[k] & 1) {
        x += pull.x * dt;
        y += pull.y * dt;
        z += pull.z * dt;
      }
      const squared = x * x + y * y + z * z;
      if (squared > 144) {
        const share = 12 / Math.sqrt(squared);
        x *= share;
        y *= share;
        z *= share;
      }
      qx[k] = px[k];
      qy[k] = py[k];
      qz[k] = pz[k];
      px[k] += x * dt;
      py[k] += y * dt;
      pz[k] += z * dt;
    }
  }

  /** Short shivers die out, while the cloth as a whole moves freely. */
  function dullSpeeds() {
    for (const speeds of [vx, vy, vz]) {
      for (let row = 1; row < rows - 1; row++) {
        const end = (row + 1) * columns - 1;
        for (let k = row * columns + 1; k < end; k++) {
          const around = speeds[k - 1] + speeds[k + 1] + speeds[k - columns] + speeds[k + columns];
          speeds[k] += (around * 0.25 - speeds[k]) * DULLNESS;
        }
      }
    }
  }

  function moveAllPoints(dt, backwards) {
    fall(dt);
    for (const hand of hands) {
      moveHand(hand, dt);
      holdPatch(hand);
      followHand(hand);
    }
    const kinds = pattern.threads;
    if (backwards) for (let i = kinds.length - 1; i >= 0; i--) straighten(kinds[i], true);
    else for (const threads of kinds) straighten(threads, false);
    pushLayersApart(dt);
    keepOutOfEverything();
    const perSecond = 1 / dt;
    for (let k = 0; k < count; k++) {
      vx[k] = (px[k] - qx[k]) * perSecond;
      vy[k] = (py[k] - qy[k]) * perSecond;
      vz[k] = (pz[k] - qz[k]) * perSecond;
    }
  }

  /** Every other round goes through the net backwards, so that no side of the cloth comes first. */
  let backwards = false;

  function step(dt, rounds = ROUNDS) {
    offTheMirrors = Math.min(OFF_THE_MIRRORS, offTheMirrors + dt * 0.06);
    findNormals();
    findPointsNearCars(dt);
    pairCount = findPairs(px, py, pz, held);
    for (let i = 0; i < rounds; i++) {
      moveAllPoints(dt / rounds, backwards);
      dullSpeeds();
      backwards = !backwards;
    }
  }

  // ---------- from beat to beat ----------
  // What is shown lies between the last two beats. So pictures that come early, late or not at all change nothing in
  // how the cloth moves.

  const [wasX, wasY, wasZ] = [numbers(), numbers(), numbers()];
  const shown = { px: numbers(), py: numbers(), pz: numbers() };
  const axes = [
    { now: px, was: wasX, shown: shown.px, speed: vx },
    { now: py, was: wasY, shown: shown.py, speed: vy },
    { now: pz, was: wasZ, shown: shown.pz, speed: vz },
  ];
  /** How far the last beat lies ahead of the picture, in seconds, as a negative number. */
  let ahead = 0;
  /** How fast the cloth really gets on, in metres a second. */
  let pace = 0;

  function measurePace() {
    let sum = 0;
    for (let k = 0; k < count; k += 3) {
      const x = px[k] - wasX[k];
      const y = py[k] - wasY[k];
      const z = pz[k] - wasZ[k];
      sum += x * x + y * y + z * z;
    }
    pace = Math.sqrt(sum / (count / 3)) / BEAT;
  }

  // A finger that rests: once the cloth has swung out, it grips the paint like a cloth that lies still, and comes to a
  // dead stop. Moving on wakes it. No finger is quite still, so it counts as resting while it stays within 4 dots of
  // where it was on average.
  /** 1 while the cloth moves freely, 0 once it stands still. */
  let freedom = 1;
  let restingTime = 0;

  function isResting(hand) {
    if (!hand.onScreen) return false;
    const { x, y } = hand.onScreen;
    hand.average ??= { x, y };
    const { average } = hand;
    const off = Math.hypot(x - average.x, y - average.y) / 4;
    const share = off > 1 ? 1 - 0.7 / off : BEAT;
    average.x += (x - average.x) * share;
    average.y += (y - average.y) * share;
    return off <= 1;
  }

  function watchHands() {
    const resting = hands.map(isResting); // every hand has to be looked at, so no every(isResting)
    if (!hands.length) restingTime = 0;
    else if (resting.includes(false)) restingTime = Math.max(0, restingTime - BEAT * 6);
    else restingTime = Math.min(0.8, restingTime + (pace < 0.3 ? BEAT : BEAT * 0.5));
    freedom = 1 - smoothstep(0.12, 0.8, restingTime);
  }

  function beat() {
    for (const axis of axes) axis.was.set(axis.now);
    watchHands();
    if (freedom === 0) return false;
    const grip = feel.gripOnPaint;
    feel.gripOnPaint += (Math.max(GRIP_AT_REST, grip) - grip) * (1 - freedom);
    step(BEAT);
    feel.gripOnPaint = grip;
    measurePace();
    if (freedom < 1) slowDown(freedom);
    return true;
  }

  /** The last beat goes only this part of its way, from 0 to 1. */
  function slowDown(share) {
    for (const { now, was, speed } of axes) {
      for (let k = 0; k < count; k++) {
        now[k] = was[k] + (now[k] - was[k]) * share;
        speed[k] *= share;
      }
    }
  }

  /** Moves the cloth on to the next picture. afterBeat is called after each beat in which it moved. */
  function advance(dt, afterBeat) {
    ahead += dt;
    const goals = hands.map(({ goal }) => ({ ...goal }));
    for (const hand of hands) hand.lastGoal ??= { ...hand.at };
    for (let beats = 0; ahead >= 0 && beats < 2; beats++) {
      ahead -= BEAT;
      // Where the finger was at the moment of this beat, between the last two times it was seen.
      const share = Math.max(0, Math.min(1, 1 - (BEAT + ahead) / dt));
      hands.forEach(({ goal, lastGoal }, i) => {
        for (const axis in goal)
          goal[axis] = lastGoal[axis] + (goals[i][axis] - lastGoal[axis]) * share;
      });
      if (beat()) afterBeat?.(BEAT);
    }
    ahead = Math.min(0, ahead);
    hands.forEach((hand, i) => {
      Object.assign(hand.goal, goals[i]);
      hand.lastGoal = goals[i];
    });
    const share = 1 + ahead / BEAT;
    for (const { now, was, shown: between } of axes) {
      for (let k = 0; k < count; k++) between[k] = was[k] + (now[k] - was[k]) * share;
    }
  }

  function stopSpeeds() {
    for (const { speed } of axes) speed.fill(0);
  }

  /** Lies still where its points have just been put. */
  function restHere() {
    stopSpeeds();
    ahead = offTheMirrors = restingTime = pace = 0;
    freedom = 1;
    for (const axis of axes) {
      axis.was.set(axis.now);
      axis.shown.set(axis.now);
    }
  }

  return {
    pattern,
    px,
    py,
    pz,
    vx,
    vy,
    vz,
    nx,
    ny,
    nz,
    /** Where the points are in this picture. */
    shown,
    cars,
    walls,
    feel,
    hands,
    grab,
    letGo,
    step,
    advance,
    slowDown,
    restHere,
    stopSpeeds,
    findNormals,
    getPace: () => pace,
    getFreedom: () => freedom,
  };
}
