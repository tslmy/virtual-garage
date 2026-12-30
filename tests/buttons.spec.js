// Buttons are large enough for a finger, lie on the screen and not on each other, and nothing shifts when one is pressed.
import { PHONE, TABLET, expect, test } from './garage.js';

const SIZES = {
  平板横放: TABLET,
  平板竖放: { width: 768, height: 1024 },
  手机竖放: PHONE,
  小手机竖放: { width: 320, height: 568 },
  手机横放: { width: 844, height: 390 },
};

/** Every button that shows, with where it is. */
const readButtons = () =>
  [...document.querySelectorAll('button')]
    .filter((button) => button.checkVisibility() && !button.closest('[hidden], #seat-signs'))
    .map((button) => {
      const { x, y, width, height } = button.getBoundingClientRect();
      const scrolls = button.closest('#card')?.scrollHeight > button.closest('#card')?.clientHeight;
      return { id: button.id || button.textContent.trim(), scrolls, x, y, width, height };
    });

async function checkButtons(garage, where) {
  const { width, height } = garage.page.viewportSize();
  const buttons = await garage.look(readButtons);
  for (const button of buttons) {
    const name = `${where}，${width}x${height}，按钮 ${button.id}`;
    expect(
      Math.min(button.width, button.height),
      `${name} 太小，手指点不准`,
    ).toBeGreaterThanOrEqual(40);
    expect(button.x, `${name} 伸出了屏幕左边`).toBeGreaterThanOrEqual(0);
    expect(button.x + button.width, `${name} 伸出了屏幕右边`).toBeLessThanOrEqual(width);
    if (button.scrolls) continue; // the card may be longer than the screen
    expect(button.y, `${name} 伸出了屏幕上边`).toBeGreaterThanOrEqual(0);
    expect(button.y + button.height, `${name} 伸出了屏幕下边`).toBeLessThanOrEqual(height);
    for (const other of buttons) {
      if (other === button || other.scrolls) continue;
      const overlapX =
        Math.min(button.x + button.width, other.x + other.width) - Math.max(button.x, other.x);
      const overlapY =
        Math.min(button.y + button.height, other.y + other.height) - Math.max(button.y, other.y);
      expect(Math.min(overlapX, overlapY), `${name} 和 ${other.id} 叠在一起`).toBeLessThanOrEqual(
        1,
      );
    }
  }
  return buttons;
}

/** Where everything on the page is, as [name, x, y, width, height]. */
const measurePage = () =>
  [...document.querySelectorAll('body *')]
    .filter((element) => element.checkVisibility() && !element.closest('svg'))
    .map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [element.id || element.className || element.tagName, x, y, width, height];
    });

/** Holds each button down, looks whether anything has moved or changed its size, and lets go beside it. */
async function checkPresses(garage, buttons, where) {
  const { mouse } = garage.page;
  for (const { id, x, y, width, height, scrolls } of buttons) {
    if (scrolls) continue;
    await mouse.move(x + width / 2, y + height / 2);
    const before = await garage.look(measurePage);
    await mouse.down();
    await garage.wait(0.05);
    const after = await garage.look(measurePage);
    const press = `${where}：按下 ${id}`;
    expect(after.length, `${press}，页面上多了或少了东西`).toBe(before.length);
    after.forEach(([name, ...now], i) => {
      const [left, top, wider, higher] = now.map((value, k) => Math.abs(value - before[i][k + 1]));
      // A key may sink by a dot or two.
      expect(Math.max(left, top), `${press}，${name} 动了位置：看 style/`).toBeLessThanOrEqual(3);
      expect(Math.max(wider, higher), `${press}，${name} 变了大小：看 style/`).toBeLessThan(0.5);
    });
    await mouse.move(1, garage.page.viewportSize().height / 2);
    await mouse.up();
  }
}

for (const [name, size] of Object.entries(SIZES)) {
  test(`按钮好按，不挤，不跳（${name}）`, async ({ garage, page }) => {
    await garage.open(['box', '', 'only-a-shell', 'covered'], { size });
    await checkPresses(garage, await checkButtons(garage, '一进门'), '一进门');

    await garage.bringOut(0);
    await checkPresses(garage, await checkButtons(garage, '车在转盘上'), '车在转盘上');

    await garage.press('sit', 3);
    await checkButtons(garage, '选座位');
    await page.locator('#seat-signs [data-seat="0"]').evaluate((sign) => sign.click());
    await garage.wait(12); // until the tip has gone
    await checkPresses(garage, await checkButtons(garage, '坐在车里'), '坐在车里');
  });
}
