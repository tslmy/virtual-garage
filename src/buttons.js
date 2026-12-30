// The buttons of the page and their keys.
import { announce, blinkSwitch, byId, canvas } from './page.js';
import { state } from './state.js';
import { brokenFolders } from './garage-file.js';
import { playTick, wakeSound } from './sound.js';
import { cars } from './car/cars.js';
import { honk, setAllParts } from './car/actions.js';
import { endZoom } from './view/zoom.js';
import { selectCar, selectNeighbour } from './selection.js';

const selected = () => cars[state.selected];

function onClick(id, action) {
  byId(id).addEventListener('click', action);
}

// ---------- at the bottom: one button for each car ----------

const carButtons = byId('car-buttons');
const tidyButton = byId('tidy');

for (const car of cars) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sign car-button';
  button.classList.toggle('electric', Boolean(car.info.ev));
  button.dataset.car = car.index;
  const number = Object.assign(document.createElement('b'), {
    className: 'number',
    textContent: car.info.bayNumber,
  });
  button.append(number, car.info.short);
  button.addEventListener('click', () => {
    wakeSound();
    selectCar(car.index);
  });
  carButtons.insertBefore(button, tidyButton);
}
tidyButton.hidden = !cars.length;

if (brokenFolders.length) {
  byId('notice').textContent =
    `${brokenFolders.join('、')} 没能开进来。先用检查工具看看这个文件夹缺了什么。`;
} else if (!cars.length) {
  byId('notice').textContent =
    '车位都空着。把开过的车做成文件夹放进 cars，再把名字写进 garage.json，它就停进来了。';
}

tidyButton.addEventListener('click', () => {
  wakeSound();
  endZoom();
  if (selected()) selectCar(-1);
  for (const car of cars) {
    car.parking = true;
    car.speed = 0;
  }
  announce('车子排好了。');
});

// ---------- help ----------

export function showHelp(visible) {
  byId('help').hidden = !visible;
  byId('help-button').setAttribute('aria-expanded', visible);
}

onClick('help-button', () => showHelp(byId('help').hidden));
canvas.addEventListener('pointerdown', () => showHelp(false));

// ---------- on the card ----------

function toggleAllParts() {
  const car = selected();
  if (!car) return;
  const open = car.parts.some((part) => part.open) ? 0 : 1;
  setAllParts(car, open);
  announce(open ? '车门、前盖和后备箱都打开了。' : '都关上了。');
}

onClick('close', () => selectCar(-1));
onClick('previous', () => selectNeighbour(-1));
onClick('next', () => selectNeighbour(1));
onClick('doors', toggleAllParts);
onClick('horn', () => selected() && honk(selected()));
onClick('flash-lights', () => {
  const car = selected();
  if (!car) return;
  car.flash = 1;
  blinkSwitch(byId('flash-lights'));
  playTick(car, { volume: 0.6, rate: 0.8 });
});
onClick('push', () => {
  const car = selected();
  if (!car) return;
  selectCar(-1);
  car.pushAfterReturn = 5;
});

const CARD_KEYS = {
  escape: () => selectCar(-1),
  arrowright: () => selectNeighbour(1),
  arrowleft: () => selectNeighbour(-1),
  b: () => honk(selected()),
  o: toggleAllParts,
};

addEventListener('keydown', (event) => {
  if (selected()) CARD_KEYS[event.key.toLowerCase()]?.();
});
