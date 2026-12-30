// Cars roll along their bay, stop in time, drive to the turntable, and come back to exactly where they were.
import { GARAGES, expect, test } from './garage.js';

const readCars = () =>
  window.garage.cars.map((car) => ({
    name: car.info.name,
    x: car.holder.position.x - car.bay,
    travel: car.travel,
    speed: car.speed,
    most: car.mostTravel,
    onTurntable: car.onTurntable,
    wheelTurn: car.wheels[0]?.axle.rotation.z ?? null,
    length: car.length,
  }));

for (const [name, folders] of Object.entries(GARAGES)) {
  test(`推得动，停得住：${name}`, async ({ garage }) => {
    await garage.open(folders, { withoutCloth: true });
    const before = await garage.look(readCars);
    for (const [i, car] of before.entries()) {
      const nose = await garage.onScreen(i, [car.length / 2 - 0.3, 0.6, 0]);
      const ahead = await garage.onScreen(i, [car.length / 2 + 0.9, 0.6, 0]);
      await garage.drag(nose, ahead);
      const pushed = (await garage.look(readCars))[i];
      expect(pushed.travel, `${car.name}推不动：看 src/pointer.js`).toBeGreaterThan(0.1);
      if (car.wheelTurn !== null) {
        const turn = pushed.wheelTurn - car.wheelTurn;
        expect(turn, `${car.name}往前走，轮子却往后转`).toBeLessThan(0);
      }

      await garage.look((i) => (window.garage.cars[i].speed = 9), i); // as hard as anybody can push
      await garage.wait(4);
      const stopped = (await garage.look(readCars))[i];
      expect(stopped.speed, `${car.name}停不下来`).toBeCloseTo(0, 1);
      expect(stopped.travel, `${car.name}冲过了车道：看 src/car/motion.js`).toBeLessThanOrEqual(
        car.most,
      );
      expect(stopped.x, `${car.name}偏出了自己的车位`).toBeCloseTo(0, 3);

      await garage.press('tidy', 6);
      const home = (await garage.look(readCars))[i];
      expect(home.travel, `${car.name}没有回到原来的地方`).toBeCloseTo(0, 3);
    }
  });

  test(`开到转盘上，再停回来：${name}`, async ({ garage, page }) => {
    await garage.open(folders, { withoutCloth: true });
    const cars = await garage.look(readCars);
    await garage.bringOut(0);
    for (const [i, car] of cars.entries()) {
      expect((await garage.look(readCars))[i].onTurntable, `${car.name}没有开到转盘上`).toBe(true);
      await expect(page.locator('#card')).toBeVisible();
      await expect(page.locator('#name')).not.toBeEmpty();
      if (i < cars.length - 1) await garage.press('next', 6);
    }
    await garage.press('close', 7);
    await expect(page.locator('#card')).toBeHidden();
    for (const car of await garage.look(readCars)) {
      expect(car.onTurntable, `${car.name}没有停回车位`).toBe(false);
      expect(car.travel, `${car.name}没有停回原来的地方`).toBeCloseTo(0, 3);
      expect(car.x, `${car.name}停歪了`).toBeCloseTo(0, 3);
    }
  });
}

test('顶灯关了，车灯亮；顶灯开了，车灯灭', async ({ garage }) => {
  await garage.open(['', 'box']);
  const readLamps = () => window.garage.cars[0].lamps;
  expect((await garage.look(readLamps)).head).toBeCloseTo(0, 1);
  await garage.press('ceiling-lights', 2);
  const inTheDark = await garage.look(readLamps);
  expect(inTheDark.head, '大灯没有亮：看 src/car/lamps.js').toBeGreaterThan(0.9);
  expect(inTheDark.tail, '尾灯没有亮：看 src/car/lamps.js').toBeGreaterThan(0.2);
  await garage.press('ceiling-lights', 2);
  expect((await garage.look(readLamps)).head).toBeCloseTo(0, 1);
});

// Some browsers round the time, against being recognised, and then two pictures in a row can have the same one.
test('浏览器的时钟走得粗，车也不会乱', async ({ garage }) => {
  await garage.open(['box']);
  await garage.look(() => {
    const nextPicture = window.requestAnimationFrame;
    window.requestAnimationFrame = (draw) =>
      nextPicture((now) => draw(Math.floor(now / 100) * 100));
  });
  await garage.wait(1);
  await garage.bringOut(0);
  const [car] = await garage.look(() =>
    window.garage.cars.map(({ pitch, travel, onTurntable }) => ({ pitch, travel, onTurntable })),
  );
  expect(car.onTurntable).toBe(true);
  expect(
    Math.abs(car.pitch),
    '两张画面之间没有过时间，车速却照样算：看 src/main.js 里的 run',
  ).toBeLessThan(0.1);
});
