// npm run check finds the mistakes that are easy to make in a car's folder.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { TEST_CARS } from './build-test-cars.js';

const CHECK = fileURLToPath(new URL('../skills/make-car/check.mjs', import.meta.url));

function check(car) {
  try {
    return execFileSync(process.execPath, [CHECK, path.join(TEST_CARS, car)], { encoding: 'utf8' });
  } catch (error) {
    return error.stdout;
  }
}

const EXPECTED = {
  box: '可以停进车库了',
  covered: '可以停进车库了',
  'only-a-shell': '可以停进车库了',
  'swapped-doors': '✗ door_fr 在车的另一边',
  'wrong-hinge': '✗ door_fl 的原点离车门前沿的铰链有 90 厘米',
  broken: '✗ car.json 读不出来',
  'not-there': '✗ car.json 读不出来',
};

for (const [car, answer] of Object.entries(EXPECTED)) {
  test(`检查工具说得对：${car}`, () => {
    expect(check(car)).toContain(answer);
  });
}
