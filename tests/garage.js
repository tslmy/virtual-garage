// Opens the garage for a test, moves its clock, and touches it the way a person does.
//
// Nothing is really drawn, or each picture would take seconds without a graphics chip. The page doesn't notice.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect } from '@playwright/test';
import { TEST_CARS } from './build-test-cars.js';

const REPOSITORY = fileURLToPath(new URL('..', import.meta.url));
const ADDRESS = 'http://garage.test/';

export const TABLET = { width: 1024, height: 768 };
export const PHONE = { width: 390, height: 844 };

/** The garages that the tests run in. The last one is what garage.json names, if it names any car. */
const yours = JSON.parse(fs.readFileSync(path.join(REPOSITORY, 'garage.json'), 'utf8')).cars;
export const GARAGES = {
  一辆方盒子: ['', 'box'],
  '三辆车，一辆只有外壳': ['box', 'only-a-shell', '', 'box'],
  ...(yours.some(Boolean) && { '你的 garage.json': yours }),
};

/** Where a file of the page is on the disk. Cars that the tests made come before yours. */
function findFile(address) {
  const file = decodeURIComponent(new URL(address).pathname).slice(1) || 'index.html';
  const places = [path.join(TEST_CARS, file.replace(/^cars\//, '')), path.join(REPOSITORY, file)];
  return places.find((place) => fs.existsSync(place));
}

/** Runs in the page before anything else: counts what the graphics chip is asked for, and leaves the drawing out. */
function countGraphics() {
  window.graphics = { programs: 0, draws: 0 };
  const chip = WebGL2RenderingContext.prototype;
  const { linkProgram } = chip;
  chip.linkProgram = function (program) {
    window.graphics.programs++;
    linkProgram.call(this, program);
  };
  for (const name of ['drawElements', 'drawArrays']) {
    chip[name] = () => window.graphics.draws++;
  }
}

/** Runs in the page once it is there: puts its own modules where the tests can look into them. */
async function lookInside() {
  const load = (name) => import(`/src/${name}.js`);
  const [THREE, scene, state, cars, inside, cloth, view, zoom] = await Promise.all([
    import('three'),
    load('scene'),
    load('state'),
    load('car/cars'),
    load('inside/state'),
    load('cloth/state'),
    load('view/camera'),
    load('view/zoom'),
  ]);
  window.garage = { THREE, ...scene, ...state, ...cars, ...inside, ...cloth, ...view, ...zoom };
}

class Garage {
  constructor(page) {
    this.page = page;
    /** Everything that went wrong in the page. */
    this.problems = [];
    page.on('pageerror', (error) => this.problems.push(error.stack));
    page.on('console', (message) => {
      if (message.type() === 'error') this.problems.push(message.text());
    });
  }

  /** cars: what garage.json would say. withoutCloth leaves the cloth of your own car off. */
  async open(cars, { size = TABLET, withoutCloth = false, lessMotion = false } = {}) {
    const { page } = this;
    await page.setViewportSize(size);
    if (lessMotion) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/*', async (route) => {
      const address = route.request().url();
      const file = address.startsWith(ADDRESS) && findFile(address);
      if (address === `${ADDRESS}garage.json`) {
        await route.fulfill({ json: { title: '测试车库', cars } });
      } else if (!file) {
        if (!address.startsWith(ADDRESS)) this.problems.push(`网页去别的网站取东西：${address}`);
        await route.fulfill({ status: 404 });
      } else if (withoutCloth && file.endsWith('car.json')) {
        await route.fulfill({
          json: { ...JSON.parse(fs.readFileSync(file, 'utf8')), cloth: false },
        });
      } else {
        await route.fulfill({ path: file });
      }
    });
    await page.addInitScript(countGraphics);
    await page.clock.install({ time: 0 });
    await page.goto(ADDRESS);
    await page.waitForFunction(() => {
      const message = document.getElementById('message');
      return message.hidden || /没能|读不出/.test(message.textContent);
    });
    const isOpen = await page.locator('#message').isHidden();
    expect(isOpen, `车库没有打开：${this.problems.join('\n')}`).toBe(true);
    await page.evaluate(lookInside);
    await page.clock.pauseAt(1e6); // from now on time passes only in wait()
    await this.wait(4); // until the lights are on
  }

  /** Lets the garage run for this long. */
  async wait(seconds) {
    await this.page.clock.runFor(seconds * 1000);
    // Boards that swing on their hinges use the browser's own clock.
    await this.page.evaluate(() =>
      document.getAnimations().forEach((animation) => animation.finish()),
    );
  }

  /** Runs a function in the page. There `garage` holds the page's own state, cars and camera. */
  look(ask, ...rest) {
    return this.page.evaluate(ask, ...rest);
  }

  /** Where a place in a car's own metres is on the screen. */
  onScreen(carIndex, [x, y, z]) {
    return this.look(
      ([index, ...place]) => {
        const { THREE, cars, camera, inside, seatedCar } = window.garage;
        const { model } = cars[index];
        model.updateWorldMatrix(true, false);
        const spot = new THREE.Vector3(...place).applyMatrix4(model.matrixWorld);
        spot.project(seatedCar() ? inside.camera : camera);
        return { x: ((1 + spot.x) / 2) * innerWidth, y: ((1 - spot.y) / 2) * innerHeight };
      },
      [carIndex, x, y, z],
    );
  }

  async tap({ x, y }) {
    await this.page.mouse.click(x, y);
  }

  /** Presses a button of the page and waits. */
  async press(id, seconds = 0.1) {
    await this.page.locator(`#${id}`).click();
    await this.wait(seconds);
  }

  /** Brings a car out onto the turntable. */
  async bringOut(carIndex) {
    await this.page.locator(`[data-car="${carIndex}"]`).click();
    await this.wait(5);
  }

  /** Pulls one finger over the picture. */
  async drag(from, to, { seconds = 0.4, steps = 12, onStep = async () => {} } = {}) {
    const { mouse } = this.page;
    await mouse.move(from.x, from.y);
    await mouse.down();
    for (let i = 1; i <= steps; i++) {
      const share = i / steps;
      await mouse.move(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share);
      await this.wait(seconds / steps);
      await onStep();
    }
    await mouse.up();
  }

  /** Two fingers that move apart, or together: `apart` is how far they are from the middle, first and last. */
  async pinch({ x, y }, [first, last], steps = 12) {
    const send = (type, distance) =>
      this.look(
        ([type, x, y, distance]) => {
          for (const [id, side] of [
            [11, -1],
            [12, 1],
          ]) {
            const finger = {
              pointerId: id,
              pointerType: 'touch',
              isPrimary: id === 11,
              buttons: 1,
            };
            const event = { ...finger, clientX: x + side * distance, clientY: y, bubbles: true };
            document
              .getElementById('garage')
              .dispatchEvent(new PointerEvent(type, { ...event, cancelable: true }));
          }
        },
        [type, x, y, distance],
      );
    await send('pointerdown', first);
    for (let i = 1; i <= steps; i++) {
      await send('pointermove', first + ((last - first) * i) / steps);
      await this.wait(0.05);
    }
    await send('pointerup', last);
  }
}

export const test = base.extend({
  garage: async ({ page }, use) => {
    const garage = new Garage(page);
    await use(garage);
    expect(garage.problems, '网页报了错').toEqual([]);
  },
});

export { expect };
