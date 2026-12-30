// Starts the garage: reads the files, puts everything in its place, and then moves and draws it, picture by picture.
import { byId, canvas } from './page.js';
import { camera, scene } from './scene.js';
import { roomModel } from './garage-file.js';
import { signFontReady } from './sign-drawing.js';
import { loadSurfaceDetail } from './room-surfaces.js';
import { buildWalls } from './room.js';
import { hangSigns } from './signs.js';
import { buildFloor } from './floor.js';
import { buildSurroundings } from './surroundings.js';
import {
  forgetReflections,
  showSwitch,
  startOpening,
  updateCeilingLights,
  updateOpening,
} from './ceiling-lights.js';
import { keepBackgroundCode } from './reflections.js';
import { updateTurntable } from './turntable.js';
import { loadSounds } from './sound.js';
import { cars } from './car/cars.js';
import { fitCar } from './car/fit-car.js';
import { forgetMirrorPictures } from './car/mirrors.js';
import { parkCar, placeCars, stepCars } from './car/motion.js';
import { fitCloth, listenToClothButtons, loadCloth, updateCloth } from './cloth/cloth.js';
import { listenToCloth } from './cloth/fingers.js';
import { updateInside } from './inside/inside.js';
import { listenInCar } from './inside/look-around.js';
import { updateChooser } from './inside/seat-chooser.js';
import { fitView, updateCamera } from './view/camera.js';
import { listenForPinches } from './view/zoom.js';
import { listenToPicture } from './pointer.js';
import { keepPace, listenForFirstTouch } from './pace.js';
import { describePicture, drawPicture, rehearse } from './picture.js';
import './buttons.js';

/** The longest step in time for one picture, in seconds. After a pause everything goes on where it was. */
const LONGEST_STEP = 0.033;

async function buildRoom() {
  const file = await roomModel;
  await signFontReady;
  const shapes = buildWalls(file);
  hangSigns(shapes);
  buildSurroundings();
  buildFloor(file);
}

/** Moves everything on by dt seconds. Returns the camera to draw with. */
export function moveOn(dt) {
  stepCars(dt / 2);
  stepCars(dt / 2);
  updateOpening(dt);
  placeCars(dt);
  updateCloth(dt);
  updateCamera(dt);
  updateCeilingLights(dt);
  updateTurntable(dt, cars);
  updateChooser();
  return updateInside(dt) ?? camera;
}

/** What the last picture showed (picture.js). */
let shown = '';

function run() {
  let last = performance.now();
  const nextPicture = (now) => {
    requestAnimationFrame(nextPicture);
    const gap = now - last;
    last = now;
    if (gap <= 0) return; // no time has passed, so there is no speed to work out
    const cam = moveOn(Math.min(LONGEST_STEP, gap / 1000));
    const description = describePicture(cam);
    if (description === shown) return;
    shown = description;
    keepPace(gap);
    drawPicture(cam);
  };
  requestAnimationFrame(nextPicture);
}

function listen() {
  // Whoever listens first may keep an event from the others.
  listenForPinches();
  listenInCar();
  listenToCloth();
  listenToPicture();
  listenToClothButtons();
  listenForFirstTouch();
  addEventListener('resize', () => {
    fitView();
    shown = '';
  });
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    forgetReflections();
    forgetMirrorPictures();
    shown = '';
  });
}

try {
  await Promise.all([buildRoom(), loadCloth(), loadSurfaceDetail()]);
  cars.forEach(fitCar);
  cars.forEach(parkCar);
  fitView();
  showSwitch();
  scene.updateMatrixWorld(true);
  fitCloth();
  keepBackgroundCode();
  moveOn(0.016);
  rehearse();
  byId('message').hidden = true;
  byId('tray').hidden = false;
  listen();
  startOpening();
  loadSounds();
  run();
} catch (error) {
  byId('message').textContent = '车库没能加载出来，请检查网络后刷新页面。';
  console.error(error);
}
