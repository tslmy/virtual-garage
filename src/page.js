// Small helpers for the page round the picture.

export const byId = (id) => document.getElementById(id);
export const canvas = byId('garage');

/** True for people who asked their device for less motion: everything then jumps to where it is going. */
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Writes on a button, leaving its icon alone. */
export function setLabel(button, text) {
  (button.querySelector('span') ?? button).textContent = text;
}

/** Tells a screen reader what just happened. */
export function announce(text) {
  const announcer = byId('announcer');
  announcer.textContent = '';
  setTimeout(() => (announcer.textContent = text), 30);
}

/** The part of the way that a soft movement covers in dt seconds, from 0 to 1. A higher rate is quicker. */
export const approach = (rate, dt) => (reducedMotion ? 1 : 1 - Math.exp(-rate * dt));

/** Keeps a pointer event from everything that would handle it after this. */
export function claim(event) {
  event.stopImmediatePropagation();
  if (event.cancelable && event.type !== 'pointerdown') event.preventDefault();
}

/** From now on this finger belongs to the picture, even when it slides over a button. */
export function capture(event) {
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {
    // The finger has already been lifted.
  }
}

/** Plays the short blink of the amber lamp on a car's switch. */
export function blinkSwitch(button) {
  button.classList.remove('blink');
  void button.offsetWidth; // makes the browser start the animation again
  button.classList.add('blink');
}

let lastBuzz = 0;

/** A short tremble in the hand, on phones that can. */
export function buzz(milliseconds) {
  const now = performance.now();
  if (now - lastBuzz <= 60 || !navigator.vibrate) return;
  lastBuzz = now;
  navigator.vibrate(milliseconds);
}
