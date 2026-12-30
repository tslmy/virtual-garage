// Two fingers, or a mouse wheel: what they hold stays under them, and the camera stays out of cars and walls.
import { PHONE, TABLET, expect, test } from './garage.js';

const readView = () => {
  const { camera, isZooming } = window.garage;
  return {
    place: camera.position.toArray(),
    matrix: camera.matrixWorld.elements.slice(),
    isZooming: isZooming(),
  };
};

/** How far the camera is from the nearest car, wall and floor, in metres. Below 0 it is inside. */
const measureRoom = () => {
  const { THREE, camera, carBoxes } = window.garage;
  const { x, y, z } = camera.position;
  const distances = [x + 18.3, 6.7 - x, z + 5.75, y];
  for (const box of carBoxes) {
    const place = box.worldToLocal(camera.position.clone());
    const { min, max } = box.geometry.boundingBox;
    const isIn = new THREE.Box3(min, max).containsPoint(place);
    distances.push(isIn ? -1 : box.geometry.boundingBox.distanceToPoint(place));
  }
  return Math.min(...distances);
};

for (const [name, size] of Object.entries({ 平板: TABLET, 手机: PHONE })) {
  test(`两指张开走近，捏合回到原处（${name}）`, async ({ garage }) => {
    await garage.open(['box', '', 'box', 'box'], { size });
    const before = await garage.look(readView);
    const held = [2.11, 0.55, 0.3]; // the nose of the first box, a little to its right
    const start = await garage.onScreen(0, held);

    await garage.pinch(start, [40, 150]);
    await garage.wait(0.5);
    const near = await garage.look(readView);
    expect(near.isZooming, '两指张开，却没有走近：看 src/view/zoom.js').toBe(true);
    const now = await garage.onScreen(0, held);
    const slipped = Math.hypot(now.x - start.x, now.y - start.y);
    expect(slipped, '捏住的地方从手指下面滑走了：看 src/view/zoom.js').toBeLessThan(12);

    for (let i = 0; i < 5; i++) {
      await garage.pinch(start, [40, 200], 6);
      expect(await garage.look(measureRoom), '镜头钻进了车里或者墙里').toBeGreaterThan(0.05);
    }

    for (let i = 0; i < 8; i++) await garage.pinch(start, [200, 30], 6);
    await garage.wait(3);
    const after = await garage.look(readView);
    expect(after.isZooming, '捏到底也没有退回原处').toBe(false);
    after.matrix.forEach((number, i) => expect(number).toBeCloseTo(before.matrix[i], 1));
  });
}

test('鼠标滚轮也能走近', async ({ garage, page }) => {
  await garage.open(['', 'box']);
  const before = await garage.look(readView);
  const { x, y } = await garage.onScreen(0, [2, 0.6, 0]);
  await page.mouse.move(x, y);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -120);
    await garage.wait(0.2);
  }
  const after = await garage.look(readView);
  const moved = Math.hypot(...after.place.map((value, i) => value - before.place[i]));
  expect(moved, '滚轮没有让镜头走近').toBeGreaterThan(1);
});
