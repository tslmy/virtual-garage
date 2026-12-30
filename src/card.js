// The card about the car on the turntable: a blue sign, and under it a white board with the particulars.
import { byId, reducedMotion } from './page.js';
import { state } from './state.js';
import { cars } from './car/cars.js';
import { showButtonsFor } from './car/actions.js';

const card = byId('card');
const [sign, board] = card.children;

/** Swings a board about its hinge through these angles, in degrees. Several swings at once add up. */
function swing(element, angles, duration, sideways = 0) {
  if (reducedMotion) return;
  const transform = angles.map((angle) => `rotateX(${angle}deg) rotateZ(${angle * sideways}deg)`);
  element.animate({ transform, easing: 'ease-in-out' }, { duration, composite: 'add' });
}

/** The card hangs in the garage, so it rocks when a door slams or the horn sounds. */
export function rockCard(car, angle) {
  if (car.index !== state.selected || card.getAnimations().length >= 3) return;
  const angles = [0, 1, -0.6, 0.36, -0.2, 0.1, 0].map((share) => share * angle);
  swing(card, angles, 1100, 0.5);
}

/** Like a distance sign: the name to the left, the number to the right, what follows the point at three fifths. */
function createLengthBar(car, longest) {
  const bar = document.createElement('div');
  const [metres, centimetres] = car.length.toFixed(2).split('.');
  bar.className = 'length';
  bar.classList.toggle('current', car.index === state.selected);
  bar.innerHTML = `<span></span><i></i><em>${metres}<small>.${centimetres}</small> 米</em>`;
  bar.querySelector('span').textContent = car.info.short;
  bar.querySelector('i').style.width = `${((car.length / longest) * 100).toFixed(1)}%`;
  return bar;
}

function createText(tag, text, className = '') {
  return Object.assign(document.createElement(tag), { textContent: text, className });
}

export function fillCard(car) {
  const { info } = car;
  const hasOthers = cars.length > 1;
  showButtonsFor({
    sit: car.seats,
    doors: car.parts.length,
    horn: info.sounds?.horn,
    'flash-lights': car.lamps,
    previous: hasOthers,
    next: hasOthers,
  });
  card.classList.toggle('electric', Boolean(info.ev));
  byId('bay').replaceChildren(
    '车位',
    createText('b', info.bayNumber, 'number'),
    info.next ? '下一辆' : '',
  );
  byId('name').replaceChildren(createText('span', info.short));
  if (info.latin) byId('name').append(' ', createText('small', info.latin));
  byId('maker').textContent = info.maker ?? '';
  byId('about').textContent = info.about ?? '';

  const swatch = document.createElement('i');
  swatch.style.setProperty('--paint', info.color);
  byId('paint').replaceChildren(swatch, info.paint ?? '');
  byId('paint').hidden = byId('paint-label').hidden = !info.paint;

  const longest = Math.max(5, ...cars.map((other) => other.length));
  byId('lengths').replaceChildren(...cars.map((other) => createLengthBar(other, longest)));
}

/** The next car's card: the sign turns over, or folds right up where the card is scrolled. */
export function turnCard(backwards) {
  const isScrolled = card.scrollTop > 2;
  const turn = { '--turn': [backwards ? '360deg' : '-360deg', '0deg'] };
  sign.animate(isScrolled ? [{ '--fold': 1, offset: 0.3 }] : turn, {
    duration: 700,
    easing: 'cubic-bezier(.3,.5,.3,1.1)',
    composite: 'add',
  });
  if (!board.getAnimations().length) swing(board, [0, 0, -5, 0, -1.5, 0], 800);
  // The name changes while it can't be read.
  setTimeout(() => state.selected >= 0 && fillCard(cars[state.selected]), 165);
}
