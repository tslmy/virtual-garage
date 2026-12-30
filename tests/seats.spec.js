// Every seat can be chosen from above, sat in and left again, and one never looks out through the car's own body.
import { GARAGES, PHONE, TABLET, expect, test } from './garage.js';

const readSeat = () => {
  const { inside, camera, seatedCar } = window.garage;
  const car = seatedCar();
  return {
    isSeated: Boolean(car),
    seat: inside.seat,
    yaw: inside.yaw,
    eye: car && inside.eye.toArray(),
    openParts: car?.parts.filter((part) => part.amount > 0.02).map((part) => part.name),
    camera: camera.matrixWorld.elements.map((number) => Number(number.toFixed(3))),
  };
};

for (const [name, folders] of Object.entries(GARAGES)) {
  test(`每个位子都坐得进去，也下得了车：${name}`, async ({ garage, page }) => {
    test.slow(); // four cars have up to twenty seats
    await garage.open(folders, { withoutCloth: true });
    const cars = await garage.look(() =>
      window.garage.cars.map(({ info, seats, length, width, height }) => {
        return { name: info.name, rows: seats?.rows, half: [length / 2, width / 2], height };
      }),
    );
    await garage.bringOut(0);
    for (const [i, car] of cars.entries()) {
      if (!car.rows) await expect(page.locator('#sit'), `${car.name}没有座位`).toBeHidden();
      for (let seat = 0; seat < (car.rows?.length ?? 0) * 2; seat++) {
        const row = car.rows[Math.floor(seat / 2)];
        const side = seat % 2 ? 1 : -1;
        await garage.press('sit', 3);
        const onSeat = await garage.onScreen(i, [
          row.x + 0.1,
          0.8,
          row.z * side * (seat > 3 ? 0.68 : 1),
        ]);
        await garage.tap(onSeat);
        await garage.wait(4);
        const { isSeated, eye, openParts, ...inside } = await garage.look(readSeat);
        const who = `${car.name}的第 ${seat + 1} 个位子`;
        expect(isSeated, `点了${who}，却没有坐进去：看 src/inside/seat-chooser.js`).toBe(true);
        expect(inside.seat, `点了${who}，却坐到了别处`).toBe(seat);
        expect(Math.sign(eye[2]), `${who}：眼睛在车的另一边，看 car.glb 里的 eye`).toBe(side);
        expect(Math.abs(eye[0] - row.x), `${who}：眼睛不在座位上`).toBeLessThan(0.15);
        expect(eye[1], `${who}：头伸出了车顶，看 car.glb 里的 eye`).toBeLessThan(car.height);
        expect(openParts, `${who}：坐下以后车门没有关好`).toEqual([]);
        await garage.press('get-out', 5);
        expect((await garage.look(readSeat)).isSeated, `从${who}下不了车`).toBe(false);
      }
      if (i < cars.length - 1) await garage.press('next', 6);
    }
  });
}

for (const [sizeName, size] of Object.entries({ 平板: TABLET, 手机: PHONE })) {
  test(`坐在车里转头、换座位、开车门（${sizeName}）`, async ({ garage, page }) => {
    await garage.open(['', 'box'], { size });
    await garage.bringOut(0);
    await garage.press('sit', 3);
    await page.locator('#seat-signs [data-seat="0"]').evaluate((sign) => sign.click());
    await garage.wait(4);

    const middle = { x: size.width / 2, y: size.height * 0.4 };
    await garage.drag(middle, { x: middle.x - 120, y: middle.y });
    const turned = await garage.look(readSeat);
    expect(turned.yaw, '往左拖，应该看见右边：看 src/inside/look-around.js').toBeLessThan(-0.1);

    await garage.press('seat-door', 2);
    expect((await garage.look(readSeat)).openParts).toEqual(['door_fl']);
    await garage.press('seat-door', 2);

    await page.locator('#seat-plan [data-seat="3"]').click();
    await garage.wait(2);
    const { seat, eye } = await garage.look(readSeat);
    expect(seat).toBe(3);
    expect(eye[2], '换到后排右边，眼睛却在左边').toBeGreaterThan(0);
  });
}

test('要求少动画的人，也坐得进去', async ({ garage }) => {
  await garage.open(['', 'box'], { lessMotion: true });
  await garage.bringOut(0);
  await garage.press('sit', 1);
  await garage.tap(await garage.onScreen(0, [0.05, 0.8, -0.36]));
  await garage.wait(1);
  expect((await garage.look(readSeat)).isSeated).toBe(true);
  await garage.press('get-out', 1);
  expect((await garage.look(readSeat)).isSeated).toBe(false);
});
