// The velvet cloth: the car under it keeps still, the cloth comes off by hand and by button, and goes back on.
import { PHONE, TABLET, expect, test } from './garage.js';

const FOLDERS = ['', '', 'box', 'covered'];
const COVERED = 1; // the number of the covered car

const readCloth = () => {
  const { cloth, cars, state } = window.garage;
  const [, car] = cars;
  return {
    stage: cloth.stage,
    cover: cloth.cover,
    travel: car.travel,
    openest: Math.max(...car.parts.map((part) => part.amount)),
    isOut: state.selected === 1 || car.returning,
  };
};

/** How deep the deepest point of the cloth is in the car's roof and bonnet, in metres. */
const measureDepth = () => {
  const { THREE, cloth } = window.garage;
  const { px, py, pz } = cloth.physics.shown;
  const down = new THREE.Vector3(0, -1, 0);
  cloth.car.model.updateWorldMatrix(true, true);
  let deepest = 0;
  for (let k = 0; k < px.length; k += 7) {
    if (py[k] < 0.8) continue; // hangs beside the car
    const place = cloth.group.localToWorld(new THREE.Vector3(px[k], 3, pz[k]));
    const [hit] = new THREE.Raycaster(place, down).intersectObjects(cloth.car.surfaces, false);
    if (hit) deepest = Math.max(deepest, hit.point.y - py[k]);
  }
  return deepest;
};

for (const [name, size] of Object.entries({ 平板: TABLET, 手机: PHONE })) {
  test(`绒布盖着的时候，车推不动也打不开（${name}）`, async ({ garage }) => {
    await garage.open(FOLDERS, { size });
    expect(await garage.look(measureDepth), '绒布陷进了车里：重新运行 npm run cloth').toBeLessThan(
      0.05,
    );
    const nose = await garage.onScreen(COVERED, [1.9, 0.7, 0]);
    const keepsStill = async () => {
      const { stage, travel, openest, isOut } = await garage.look(readCloth);
      if (stage === 'fallen') return; // from now on it may move
      expect(travel, '绒布还没揭开，车就动了：看 src/car/motion.js 里的 holdStill').toBe(0);
      expect(openest, '绒布还没揭开，车门就开了').toBe(0);
      expect(isOut, '绒布还没揭开，车就开走了：看 src/cloth/cloth.js 里的 clothTakesOver').toBe(
        false,
      );
    };
    const pulled = { x: nose.x - 40, y: nose.y + size.height * 0.2 };
    await garage.drag(nose, pulled, { seconds: 1, onStep: keepsStill });
    for (let i = 0; i < 20; i++) {
      await garage.wait(0.1);
      await keepsStill();
    }
    expect(['loose', 'fallen'], '拖了绒布，绒布却没有动').toContain(
      (await garage.look(readCloth)).stage,
    );
  });
}

test('按按钮揭开，再盖上', async ({ garage, page }) => {
  await garage.open(FOLDERS);
  const button = page.locator(`[data-car="${COVERED}"]`);
  await expect(button).toContainText('揭开看看');
  await button.click(); // the first press brings one closer
  await garage.wait(2);
  await button.click();
  await garage.wait(6);
  const { stage, cover } = await garage.look(readCloth);
  expect(stage, '按了两次，绒布还没掉下来').toBe('fallen');
  expect(cover).toBe(0);
  await expect(button).toContainText('方盒子');

  await garage.bringOut(COVERED); // the car is free, and the cloth folds itself up
  expect(await garage.look(readCloth)).toMatchObject({ stage: 'folded', isOut: true });
  await garage.press('close', 7);

  await garage.press('cover-button', 5);
  expect((await garage.look(readCloth)).stage, '绒布没有盖回去').toBe('covering');
  expect(await garage.look(measureDepth), '绒布陷进了车里').toBeLessThan(0.05);
});
