// Looking round by turning the tablet.
//
// Each new reading is compared with the last one: how far the tablet turned about the upright axis turns the head, how
// far it tipped about the screen's own sideways axis nods it. So it works lying in the lap as well as held up, and a
// finger still adds to it.
import * as THREE from 'three';
import { byId, setLabel } from '../page.js';
import { inside } from './state.js';
import { showTip } from './seat-controls.js';

const { degToRad } = THREE.MathUtils;
const button = byId('seat-tilt');
const Sensor = window.DeviceOrientationEvent;
/** On an iPad and an iPhone only a tap may ask for the sensor. */
const mustAsk = typeof Sensor?.requestPermission === 'function';
const FORWARD = new THREE.Vector3(0, 0, 1);
/** The browser counts from a tablet that lies flat, three.js from one that stands up. */
const STAND_UP = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);

let isOn = false;
/** False once this device or this page has turned out to have no sensor. */
let isPossible = true;
let previous = null;
let onFirstReading = null;

function toRotation({ alpha, beta, gamma }, screenAngle) {
  const angles = new THREE.Euler(degToRad(beta), degToRad(alpha), -degToRad(gamma), 'YXZ');
  const screenTurn = new THREE.Quaternion().setFromAxisAngle(FORWARD, -degToRad(screenAngle));
  return new THREE.Quaternion().setFromEuler(angles).multiply(STAND_UP).multiply(screenTurn);
}

function turnBy(current) {
  const change = previous.clone().invert().premultiply(current);
  if (change.w < 0) change.set(-change.x, -change.y, -change.z, -change.w);
  const angle = 2 * Math.acos(Math.min(1, change.w));
  if (angle >= 0.8) return; // the screen has flipped round
  const scale = angle / Math.sqrt(Math.max(1e-12, 1 - change.w * change.w));
  const axis = new THREE.Vector3(change.x, change.y, change.z).multiplyScalar(scale);
  const sideways = new THREE.Vector3(1, 0, 0).applyQuaternion(current);
  inside.yaw += axis.y;
  inside.pitch += axis.dot(sideways);
}

function onReading(event) {
  if (event.alpha === null || event.beta === null) return;
  onFirstReading?.();
  if (!isOn) return;
  const current = toRotation(event, screen.orientation?.angle ?? window.orientation ?? 0);
  if (previous && inside.seated && !inside.journey) turnBy(current);
  previous = current;
}

const listen = () => addEventListener('deviceorientation', onReading);
const stopListening = () => removeEventListener('deviceorientation', onReading);

/** Whether the sensor says anything within this time. */
function hasReading(milliseconds) {
  return new Promise((resolve) => {
    const finish = (answer) => {
      clearTimeout(timer);
      onFirstReading = null;
      resolve(answer);
    };
    const timer = setTimeout(finish, milliseconds, false);
    onFirstReading = () => finish(true);
  });
}

/** Shows the button only where it may work. */
export async function offerTilt() {
  if (!Sensor || !isPossible || !matchMedia('(pointer: coarse)').matches) return;
  const policy = document.permissionsPolicy ?? document.featurePolicy;
  if (policy?.allowsFeature && !policy.allowsFeature('gyroscope')) {
    isPossible = false;
    return;
  }
  if (!mustAsk) {
    listen();
    isPossible = await hasReading(1200);
    if (!isPossible) stopListening();
  }
  button.hidden = !isPossible;
}

export function stopTilt() {
  isOn = false;
  button.setAttribute('aria-pressed', false);
  setLabel(button, '转动看');
  if (mustAsk) stopListening();
}

function giveUp() {
  button.hidden = true;
  stopListening();
  showTip('这里不能转动平板来看，用手指拖动就好。', 4);
}

async function startTilt() {
  if (mustAsk) {
    const answer = await Sensor.requestPermission().catch(() => null);
    if (answer !== null && answer !== 'granted') {
      giveUp(); // but the button may come back in the next car
      return;
    }
    listen();
    isPossible = answer === 'granted' && (await hasReading(1500));
    if (!isPossible) {
      giveUp();
      return;
    }
  }
  isOn = true;
  previous = null;
  button.setAttribute('aria-pressed', true);
  setLabel(button, '停止');
  showTip('转动手里的平板，就能四处看。', 4);
}

button.addEventListener('click', () => (isOn ? stopTilt() : startTilt()));
