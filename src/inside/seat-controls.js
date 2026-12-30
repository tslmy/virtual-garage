// The buttons and signs that belong to somebody in a seat.
import { blinkSwitch, byId, setLabel } from '../page.js';
import { play, wakeSound } from '../sound.js';
import { honk, showButtonsFor, togglePart } from '../car/actions.js';
import { rowOfSeat, seatNames } from '../car/seats.js';
import { inside } from './state.js';
import { offerTilt } from './tilt.js';

const controls = byId('seat-controls');
const plan = byId('seat-plan');
const tip = byId('seat-tip');
const doorButton = byId('seat-door');
const lampButton = byId('seat-lights');

/** Fills a box with one button for each seat. Even seats are on the left, the driver's has a wheel. */
export function fillSeatPlan(element, car, { withNames, onChoose }) {
  const buttons = seatNames(car.seats.rows.length).map((name, seat) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.seat = seat;
    button.classList.toggle('driver', seat === 0);
    button.setAttribute('aria-label', name);
    button.setAttribute('aria-pressed', false);
    if (withNames)
      button.append(Object.assign(document.createElement('span'), { textContent: name }));
    button.addEventListener('click', () => {
      wakeSound();
      onChoose(seat);
    });
    return button;
  });
  element.replaceChildren(...buttons);
}

export function markSeat() {
  [...plan.children].forEach((button, seat) =>
    button.setAttribute('aria-pressed', seat === inside.seat),
  );
  showSeatDoor();
}

/** The door that belongs to a seat. The back of a two-door car is reached by the front door. */
export function doorOfSeat(car, seat) {
  const side = seat % 2 ? 'r' : 'l';
  const find = (row) => car.parts.find((part) => part.name === `door_${row}${side}`);
  return (rowOfSeat(seat) > 0 && find('r')) || find('f');
}

export function showSeatDoor() {
  const isOpen = Boolean(inside.car && doorOfSeat(inside.car, inside.seat)?.open);
  setLabel(doorButton, isOpen ? '关门' : '开门');
  doorButton.setAttribute('aria-pressed', isOpen);
}

/** open: 1 or 0. */
export function setDoor(door, open) {
  if (!door || door.open === open) return;
  togglePart(inside.car, door);
  showSeatDoor();
}

export function flashFromSeat() {
  inside.car.flash = 1;
  blinkSwitch(lampButton);
  play('tick', { volume: 0.6, rate: 0.8, wet: 0.04 });
}

// ---------- the small sign at the top ----------

let tipTime = 0;

export function showTip(text, seconds) {
  tip.textContent = text;
  tip.hidden = false;
  tipTime = seconds;
}

export function updateTip(dt) {
  if (tipTime <= 0) return;
  tipTime -= dt;
  if (tipTime <= 0) tip.hidden = true;
}

// ---------- all of them ----------

export function showSeatControls(onChangeSeat) {
  const { car } = inside;
  document.body.classList.add('inside');
  controls.hidden = byId('get-out').hidden = false;
  showButtonsFor({
    'seat-door': car.parts.some((part) => part.kind === 'door'),
    'seat-horn': car.info.sounds?.horn,
    'seat-lights': car.lamps,
  });
  fillSeatPlan(plan, car, { onChoose: onChangeSeat });
  markSeat();
  offerTilt();
  showTip('拖动四处看。点方向盘按喇叭，点车门开关门。', 7);
}

export function hideSeatControls() {
  document.body.classList.remove('inside');
  controls.hidden = byId('get-out').hidden = tip.hidden = true;
}

byId('seat-horn').addEventListener('click', () => honk(inside.car));
lampButton.addEventListener('click', flashFromSeat);
doorButton.addEventListener('click', () => {
  const door = doorOfSeat(inside.car, inside.seat);
  if (door) setDoor(door, door.open ? 0 : 1);
});
