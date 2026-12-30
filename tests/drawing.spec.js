// What keeps phones cool and movements smooth.
import { expect, test } from './garage.js';

const countDraws = () => window.graphics.draws;
const countPrograms = () => window.graphics.programs;

test('什么都不动的时候，不画新的画面', async ({ garage }) => {
  await garage.open(['box', '', '', 'covered']);
  await garage.wait(3);
  const before = await garage.look(countDraws);
  await garage.wait(3);
  const after = await garage.look(countDraws);
  expect(after - before, '静止时还在画，费电：看 src/picture.js 里的 describePicture').toBe(0);
});

// A phone needs up to a second to build new drawing code, and the picture stands still meanwhile. So everything is
// built before the garage opens.
test('开门以后，不再编译新的着色器', async ({ garage, page }) => {
  await garage.open(['box', '', 'only-a-shell', 'covered']);
  const atOpening = await garage.look(countPrograms);
  const check = async (what) => {
    const added = (await garage.look(countPrograms)) - atOpening;
    expect(added, `${what}的时候才编译，手机会卡住：把它加进 src/picture.js 里的 rehearse`).toBe(0);
  };
  await garage.press('ceiling-lights', 2);
  await check('关灯');
  await garage.bringOut(0);
  await garage.press('doors', 2);
  await check('车开到转盘上');
  await garage.press('sit', 3);
  await check('打开车顶');
  await page.locator('#seat-signs [data-seat="0"]').evaluate((sign) => sign.click());
  await garage.wait(4);
  await check('坐进车里');
  await garage.press('get-out', 5);
  await garage.press('close', 6);
  const cloth = page.locator('[data-car="2"]');
  await cloth.click();
  await garage.wait(2);
  await cloth.click();
  await garage.wait(5);
  await check('揭开绒布');
});
