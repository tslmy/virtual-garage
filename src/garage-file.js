// garage.json names the car folders, and each folder describes its own car (skills/make-car/FORMAT.md).
import { byId } from './page.js';
import { loadBakedModel, loadModel } from './models.js';

const MOST_BAYS = 8;
const FEWEST_BAYS = 4;

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return response.json();
}

/** The room, on its way while the cars load. */
export const roomModel = loadBakedModel('tex/garage.glb');

const garage = await fetchJson('garage.json').catch((error) => {
  byId('message').textContent = 'garage.json 读不出来，请检查里面的逗号和引号。';
  throw error;
});

const folderNames = garage.cars.slice(0, MOST_BAYS); // an empty name leaves its bay empty
const carCount = folderNames.filter(Boolean).length;

export const title = garage.title;
export const bayCount = Math.max(FEWEST_BAYS, folderNames.length);

let loadedCount = 0;

async function loadCar(name, i) {
  if (!name) return null;
  const folder = `cars/${name}/`;
  try {
    const [info, model] = await Promise.all([
      fetchJson(folder + 'car.json'),
      loadModel(folder + 'car.glb'),
    ]);
    loadedCount++;
    byId('message').textContent = `车子正在开进来… ${loadedCount}/${carCount}`;
    return { ...info, short: info.short || info.name, folder, model, bayNumber: i + 1 };
  } catch (error) {
    console.error(error);
    return null;
  }
}

/** What each car's car.json says, with its folder, its 3D model and the number of its bay. */
const loaded = await Promise.all(folderNames.map(loadCar));
export const carInfos = loaded.filter(Boolean);

/** Folders that could not be read. */
export const brokenFolders = folderNames.filter((name, i) => name && !loaded[i]);

document.title = document.querySelector('h1').textContent = title;
if (!carInfos.some((info) => info.cloth)) {
  document.querySelectorAll('.about-cloth').forEach((element) => element.remove());
}
