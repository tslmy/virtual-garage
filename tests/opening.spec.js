// The garage opens, whatever garage.json names, and every car stands well in its bay.
import { GARAGES, PHONE, TABLET, expect, test } from './garage.js';

const ALL_GARAGES = { ...GARAGES, 八辆方盒子: Array(8).fill('box') };
const SIZES = { 平板: TABLET, 手机: PHONE };

for (const [sizeName, size] of Object.entries(SIZES)) {
  test(`空着的车库打得开（${sizeName}）`, async ({ garage, page }) => {
    await garage.open([], { size });
    await expect(page.locator('#notice')).toContainText('车位都空着');
    await expect(page.locator('.car-button')).toHaveCount(0);
  });

  for (const [name, cars] of Object.entries(ALL_GARAGES)) {
    test(`车都停好了：${name}（${sizeName}）`, async ({ garage, page }) => {
      await garage.open(cars, { size });
      await expect(page.locator('.car-button')).toHaveCount(cars.filter(Boolean).length);

      const parked = await garage.look(() => {
        const { THREE, cars } = window.garage;
        return cars.map((car) => {
          const box = new THREE.Box3();
          // true: measured corner by corner, or a turned wheel would count as larger than it is.
          for (const surface of car.surfaces) box.expandByObject(surface, true);
          const { min, max } = box;
          const { x } = car.holder.position;
          return {
            name: car.info.name,
            floor: min.y,
            aside: Math.max(x - min.x, max.x - x),
            rear: min.z,
            nose: max.z,
          };
        });
      });
      for (const { name: car, floor, aside, rear, nose } of parked) {
        expect(floor, `${car}没有贴着地面：看 src/car/fit-car.js`).toBeCloseTo(0, 2);
        expect(aside, `${car}压到旁边的车位了：看 car.json 里的 length`).toBeLessThan(1.3);
        expect(rear, `${car}的车尾进了墙：看 src/car/parking.js`).toBeGreaterThan(-5.75);
        expect(nose, `${car}的车头伸进了车道：看 src/car/parking.js`).toBeLessThan(0.5);
      }
    });
  }
}

test('读不出来的车，车库会说是哪一辆，别的车照样停', async ({ garage, page }) => {
  await garage.open(['box', 'broken', 'not-there']);
  await expect(page.locator('#notice')).toContainText('broken、not-there');
  await expect(page.locator('.car-button')).toHaveCount(1);
  expect(garage.problems.length, '控制台里应该写着原因').toBeGreaterThan(0);
  garage.problems.length = 0;
});

test('挂着的牌子不被按钮挡住', async ({ garage, page }) => {
  await garage.open([]);
  const sizes = [
    [320, 568],
    [390, 844],
    [430, 932],
    [744, 1133],
    [844, 390],
    [1024, 768],
    [1366, 1024],
    [1920, 1080],
  ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => window.garage.camera.aspect === innerWidth / innerHeight);
    await garage.wait(1);
    const gap = await garage.look(() => {
      const { THREE, camera } = window.garage;
      const isInside = innerWidth >= innerHeight;
      const corner = isInside ? [1.25, 2.78, 2.37] : [2.75, 3.43, -8.08]; // the sign's upper right corner
      const { x, y } = new THREE.Vector3(...corner).project(camera);
      const right = ((1 + x) / 2) * innerWidth;
      const top = ((1 - y) / 2) * innerHeight;
      const buttons = document.getElementById('switches').getBoundingClientRect();
      return Math.max(top - buttons.bottom, buttons.left - right);
    });
    expect(gap, `${width}x${height}：看 src/view/camera.js 里的 keepTitleClear`).toBeGreaterThan(0);
  }
});
