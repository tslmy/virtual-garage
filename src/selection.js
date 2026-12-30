// Choosing a car: it drives out onto the turntable, and its card comes down.
import { announce, byId, reducedMotion } from './page.js';
import { endSway, state, turning } from './state.js';
import { NOSE_OUT } from './room-size.js';
import { playUnlock } from './sound.js';
import { endOpening } from './ceiling-lights.js';
import { cars } from './car/cars.js';
import { setAllParts, showDoorsButton } from './car/actions.js';
import { fillCard, turnCard } from './card.js';
import { clothTakesOver } from './cloth/cloth.js';
import { endZoom } from './view/zoom.js';
import { isWide } from './view/camera.js';

const card = byId('card');
const tray = byId('tray');

function sendHome(car) {
  car.returning = true;
  car.speed = 0;
  setAllParts(car, 0);
}

function bringOut(car, previous) {
  Object.assign(car, { returning: false, parking: false, speed: 0, onTurntable: false });
  // The lane has to be free.
  for (const other of cars) {
    if (other !== car && !other.returning && Math.abs(other.travel) > 0.05) other.parking = true;
  }
  turning.angle = NOSE_OUT;
  turning.tilt = isWide() ? 0.16 : 0.42;
  turning.automatic = !reducedMotion;
  turning.speed = 0;

  if (card.hidden || reducedMotion) {
    fillCard(car);
  } else {
    turnCard((car.index - previous + cars.length) % cars.length === cars.length - 1);
  }
  if (card.hidden) {
    card.hidden = false;
    card.scrollTop = 0;
  }
  tray.hidden = true;
  showDoorsButton();
  playUnlock(car);
  announce(`${car.info.name}开出来了。`);
  byId('close').focus({ preventScroll: true });
}

function closeCard(previous) {
  const hadFocus = card.contains(document.activeElement);
  card.hidden = true;
  tray.hidden = false;
  if (hadFocus && previous >= 0) {
    document.querySelector(`[data-car="${previous}"]`)?.focus({ preventScroll: true });
  }
}

/** index: the number of the car, or -1 to put back the one on the turntable. */
export function selectCar(index) {
  endZoom();
  if (index === state.selected || clothTakesOver(index)) return;
  endOpening();
  const previous = state.selected;
  if (previous >= 0) sendHome(cars[previous]);
  state.selected = index;
  endSway();
  if (index >= 0) bringOut(cars[index], previous);
  else closeCard(previous);
}

/** step: 1 for the next car, -1 for the one before. */
export function selectNeighbour(step) {
  selectCar((state.selected + step + cars.length) % cars.length);
}
