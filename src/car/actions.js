// What one can do with a car: open and shut its parts, sound its horn, flash its lamps.
import { announce, byId, setLabel } from '../page.js';
import { state } from '../state.js';
import { playHorn, playPart } from '../sound.js';
import { rockCard } from '../card.js';
import { cars } from './cars.js';

const PART_NAMES = { door: '车门', hood: '前盖', hatch: '后备箱' };

/** Shows the buttons for what a car can do, and hides the others. has: true or false for each button's id. */
export function showButtonsFor(has) {
  for (const id in has) byId(id).hidden = !has[id];
}

/** The card's button says what it will do next. */
export function showDoorsButton() {
  const isOpen = Boolean(cars[state.selected]?.parts.some((part) => part.open));
  const button = byId('doors');
  setLabel(button, isOpen ? '关门' : '开门');
  button.setAttribute('aria-pressed', isOpen);
}

export function togglePart(car, part) {
  part.open = part.open ? 0 : 1;
  if (part.open) {
    playPart(car, part, true);
    part.speed += 1.5; // a little pop as the latch lets go
  }
  announce(`${PART_NAMES[part.kind]}${part.open ? '打开了' : '关上了'}。`);
  showDoorsButton();
}

/** open: 1 or 0. */
export function setAllParts(car, open) {
  for (const part of car.parts) {
    if (part.open === open) continue;
    part.open = open;
    if (open) {
      part.speed += 1 + Math.random();
      playPart(car, part, true);
    }
  }
  showDoorsButton();
}

export function honk(car) {
  rockCard(car, -2);
  playHorn(car);
  car.flash = 1;
  car.pitchSpeed += 0.22;
}
