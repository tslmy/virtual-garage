// Doors, bonnet and boot swing about their hinges, outwards, and shut again.
import { GARAGES, expect, test } from './garage.js';

/** Where the middle of each part is, in the car's own metres, and how far its hinge edge has moved. */
function measureParts() {
  const { THREE, state, cars } = window.garage;
  const car = cars[state.selected];
  const toCar = car.model.matrixWorld.clone().invert();
  return car.parts.map((part) => {
    const box = new THREE.Box3();
    let nearest = Infinity;
    const corner = new THREE.Vector3();
    part.hinge.updateWorldMatrix(true, true);
    part.hinge.traverse((node) => {
      const position = node.userData.part === part && node.geometry.attributes.position;
      for (let i = 0; position && i < position.count; i++) {
        corner.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld).applyMatrix4(toCar);
        box.expandByPoint(corner);
        // How far the hinge line is from the nearest edge of the part.
        const { x, y, z } = corner.clone().sub(part.hinge.position);
        const across = part.kind === 'door' ? Math.hypot(x, z) : Math.hypot(x, y);
        nearest = Math.min(nearest, across);
      }
    });
    const middle = box.getCenter(new THREE.Vector3());
    return {
      name: part.name,
      kind: part.kind,
      amount: part.amount,
      nearest,
      x: middle.x,
      y: middle.y,
      z: middle.z,
    };
  });
}

for (const [name, folders] of Object.entries(GARAGES)) {
  test(`车门、前盖和后备箱朝外开，关得上：${name}`, async ({ garage, page }) => {
    await garage.open(folders, { withoutCloth: true });
    const names = await garage.look(() => window.garage.cars.map((car) => car.info.name));
    await garage.bringOut(0);
    for (const [i, car] of names.entries()) {
      const shut = await garage.look(measureParts);
      if (shut.length) {
        await garage.press('doors', 3);
        const open = await garage.look(measureParts);
        await expect(page.locator('#doors')).toHaveText('关门');
        for (const [k, before] of shut.entries()) {
          const after = open[k];
          const part = `${car}的 ${before.name}`;
          expect(after.amount, `${part} 没有打开`).toBeCloseTo(1, 1);
          expect(before.nearest, `${part} 不是绕着铰链转：看 car.glb 里它的原点`).toBeLessThan(0.3);
          if (before.kind === 'door') {
            const outwards = Math.abs(after.z) - Math.abs(before.z);
            expect(
              outwards,
              `${part} 朝里开了：左右反了，或者看 src/car/motion.js`,
            ).toBeGreaterThan(0.1);
          } else {
            const upwards = after.y - before.y;
            expect(upwards, `${part} 朝下开了：看 car.glb 里它的原点`).toBeGreaterThan(0.05);
          }
        }
        await garage.press('doors', 3);
        for (const part of await garage.look(measureParts)) {
          expect(part.amount, `${car}的 ${part.name} 关不上`).toBeCloseTo(0, 2);
        }
      } else {
        await expect(page.locator('#doors'), `${car}没有能开的地方，就不该有这个按钮`).toBeHidden();
      }
      if (i < names.length - 1) await garage.press('next', 6);
    }
  });
}
