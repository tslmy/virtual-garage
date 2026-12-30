// Which signs hang where. All of them are drawn into one picture, and each is a small rectangle that shows its part of it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { carInfos, title } from './garage-file.js';
import { BAYS, BAYS_MIDDLE, PILLARS, PILLAR_STEP, ROOM } from './room-size.js';
import { addSolidToRoom, addToRoom, createRoomMaterial, roomParts } from './room.js';
import { SIGN_COLORS, SignPainter } from './sign-drawing.js';

const { blue, green, white, black, red, blueLit, greenLit } = SIGN_COLORS;
const PICTURE_WIDTH = 2048;
const PICTURE_HEIGHT = 1800;

/** Packs the signs into the picture, row by row. */
class SignSheet {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = PICTURE_WIDTH;
    this.canvas.height = PICTURE_HEIGHT;
    this.context = this.canvas.getContext('2d');
    this.painter = new SignPainter(this.context);
    this.signs = [];
    this.x = this.y = this.rowHeight = 0;
  }

  /**
   * place: x, y, z; width and height in metres; turn: which way it faces, 0 towards the viewer; flat: lies on the ground;
   * part: which part of the room it hangs on; selfLight: shines by itself; dots: its height in the picture.
   */
  add(place, draw) {
    const { context } = this;
    const height = place.dots;
    const width = Math.round((height * place.width) / place.height);
    if (this.x + width + 4 > PICTURE_WIDTH) {
      this.x = 0;
      this.y += this.rowHeight + 4;
      this.rowHeight = 0;
    }
    if (this.y + height > PICTURE_HEIGHT) console.error('signs: no room');
    context.save();
    context.beginPath();
    context.rect(this.x, this.y, width, height);
    context.clip();
    context.translate(this.x, this.y);
    draw(width, height);
    context.restore();
    const area = { x: this.x + 0.5, y: this.y + 0.5, width: width - 1, height: height - 1 };
    this.signs.push({ turn: 0, selfLight: 0, ...place, area });
    this.x += width + 4;
    this.rowHeight = Math.max(this.rowHeight, height);
  }

  /** A whole sign with one line on it. u: the height of its characters, in metres. */
  addSign({ u, ...place }, ground, ink, items) {
    this.add(place, (width, height) => {
      const size = (u * height) / place.height;
      this.painter.board(width, height, size, ground, ink);
      this.painter.line(items, width / 2, height / 2, size, ink, ground);
    });
  }
}

// ---------- the signs ----------

function addTitle(sheet) {
  // A longer title is set smaller.
  const isLatin = (character) => /[!-~]/.test(character);
  const length = [...title].reduce(
    (sum, character) => sum + (isLatin(character) ? 0.68 : 1.16),
    1.86,
  );
  const shrink = Math.min(1, 7.6 / length);
  const items = [{ parking: true }, { text: title, gap: 0.16 }];

  const overTheLane = { x: 0, y: 2.47, z: 2.366, width: 2.5, height: 0.62, u: 0.29 * shrink };
  sheet.addSign(
    { ...overTheLane, part: 'ceiling', selfLight: 1.5, dots: 260 },
    blueLit,
    white,
    items,
  );

  // The same on the ground outside, for the view from above. It is drawn taller, because one looks at it aslant and the
  // characters have to come out square.
  const outside = {
    x: BAYS_MIDDLE,
    y: ROOM.ceiling + 0.03,
    z: ROOM.back - 1.45,
    width: 5.5,
    height: 1.75,
  };
  const stretch = 1.42;
  sheet.add(
    { ...outside, flat: true, part: 'rim', selfLight: 1.5, dots: 380 },
    (width, fullHeight) => {
      const height = fullHeight / stretch;
      const u = height / 2.2;
      sheet.context.scale(1, stretch);
      sheet.painter.board(width, height, u, blueLit, white);
      sheet.painter.line(items, width / 2, height / 2, u * shrink, white, blueLit);
    },
  );
}

function addBaySigns(sheet) {
  BAYS.forEach((x, i) => {
    const charging = carInfos.some((info) => info.ev && info.bayNumber === i + 1);
    const place = { x, y: 2.21, z: ROOM.back + 0.012, width: 1.24, height: 0.31, u: 0.138 };
    sheet.addSign({ ...place, part: 'main', dots: 150 }, charging ? green : blue, white, [
      { text: charging ? '充电车位' : '私家车位' },
      { oval: String(i + 1), near: 0.4 },
    ]);
  });
}

function addPillarSigns(sheet) {
  for (const pillar of PILLARS) {
    const place = {
      x: pillar * PILLAR_STEP,
      y: 1.47,
      width: 0.4,
      height: 0.4,
      u: 0.165,
      dots: 128,
    };
    const number = pillar + 4;
    sheet.addSign({ ...place, z: ROOM.back + 0.655, part: 'main' }, blue, white, [
      { text: 'A' + number },
    ]);
    sheet.addSign(
      { ...place, z: ROOM.front - 0.655, turn: Math.PI, part: 'opposite' },
      blue,
      white,
      [{ text: 'B' + number }],
    );
  }
}

function addHydrant(sheet) {
  const { context, painter } = sheet;
  const place = { x: 6.31, y: 1.42, z: ROOM.back + 0.205, width: 0.5, height: 0.5 };
  sheet.add({ ...place, part: 'main', dots: 160 }, (width, height) => {
    context.fillStyle = red;
    context.fillRect(0, 0, width, height);
    context.fillStyle = 'rgba(255,255,255,.14)'; // the glass door
    context.fillRect(width * 0.06, height * 0.5, width * 0.88, height * 0.44);
    painter.line([{ text: '消火栓' }], width / 2, height * 0.27, height * 0.24, white, red);
    context.fillStyle = '#d9d9d4'; // its handle
    context.fillRect(width * 0.82, height * 0.6, width * 0.05, height * 0.2);
  });
}

/** On the wall with the lift, which one sees at the end of the lane. */
function addLiftWall(sheet) {
  const { context, painter } = sheet;
  const wall = { x: ROOM.right - 0.015, turn: -Math.PI / 2, part: 'main' };

  sheet.add(
    { ...wall, y: 2.53, z: 2.95, width: 1.24, height: 0.34, selfLight: 1.1, dots: 160 },
    (width, height) => {
      const u = height / 2.2;
      painter.board(width, height, u, blueLit, white);
      painter.line([{ text: '电梯厅' }], width * 0.62, height / 2, u, white, blueLit);
      // The sign for a lift: a triangle up and a triangle down.
      const size = 1.3 * u;
      const left = width * 0.13;
      painter.roundRect(left, (height - size) / 2, size, size, 0.1 * u, white);
      context.fillStyle = blueLit;
      for (const [direction, middle] of [
        [-1, left + size * 0.29],
        [1, left + size * 0.71],
      ]) {
        const base = height / 2 - direction * size * 0.15;
        context.beginPath();
        context.moveTo(middle - size * 0.16, base);
        context.lineTo(middle + size * 0.16, base);
        context.lineTo(middle, height / 2 + direction * size * 0.2);
        context.fill();
      }
    },
  );

  const exit = { ...wall, y: 2.62, z: 5.6, width: 0.78, height: 0.3, u: 0.134 };
  sheet.addSign({ ...exit, selfLight: 1.2, dots: 130 }, greenLit, white, [{ text: '安全出口' }]);

  // 5 km/h: 60 cm across, the ring a tenth of it, a thin white lining outside, all from the standard's table 7.
  sheet.add({ ...wall, y: 1.5, z: -2.6, width: 0.6, height: 0.6, dots: 200 }, (width, height) => {
    const disc = (radius, color) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(width / 2, height / 2, radius * width, 0, 2 * Math.PI);
      context.fill();
    };
    disc(0.497, white);
    disc(0.49, red);
    disc(0.39, white);
    const u = height * 0.47;
    painter.text('5', width / 2 - painter.textWidth('5', u) / 2, height / 2, u, black);
  });
}

/** On the wall one sees from the driver's seat. */
function addOppositeWall(sheet) {
  const wall = {
    y: 2.55,
    z: ROOM.front - 0.012,
    height: 0.5,
    u: 0.22,
    dots: 170,
    turn: Math.PI,
    part: 'opposite',
  };
  sheet.addSign({ ...wall, x: 2.975, width: 1.95 }, blue, white, [
    { text: '地下一层' },
    { tile: 'A 区' },
  ]);
  sheet.addSign({ ...wall, x: -2.975, width: 1.45, selfLight: 1.1 }, blueLit, white, [
    { arrow: Math.PI },
    { text: '出口', gap: 0.16 },
  ]);
  sheet.addSign({ ...wall, x: -8.925, width: 1.45 }, white, black, [{ text: '车辆慢行' }]);
}

// ---------- from the picture into the room ----------

/** A sign takes the light of the nearest spot on a wall that faces the same way. */
function findLight(sign, normal, shapes) {
  let nearest = Infinity;
  let light = null;
  for (const { attributes } of Object.values(shapes)) {
    const { position, normal: normals } = attributes;
    for (let i = 0; i < position.count; i++) {
      if (normals.getX(i) * normal.x + normals.getZ(i) * normal.z < 0.7) continue;
      const distance =
        (position.getX(i) - sign.x) ** 2 +
        (position.getY(i) - sign.y) ** 2 +
        (position.getZ(i) - sign.z) ** 2;
      if (distance >= nearest) continue;
      nearest = distance;
      light = { attributes, i };
    }
  }
  return light;
}

function createSignGeometry(sign, shapes) {
  const geometry = new THREE.PlaneGeometry(sign.width, sign.height)
    .rotateX(sign.flat ? -Math.PI / 2 : 0)
    .rotateY(sign.turn)
    .translate(sign.x, sign.y, sign.z);

  const { area } = sign;
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    const x = area.x + uv.getX(i) * area.width;
    const y = area.y + (1 - uv.getY(i)) * area.height;
    uv.setXY(i, x / PICTURE_WIDTH, 1 - y / PICTURE_HEIGHT);
  }

  const setEverywhere = (name, values) => {
    const array = Array.from({ length: uv.count }, () => values).flat();
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(array, values.length));
  };
  const normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, sign.turn);
  const light = findLight(sign, normal, shapes);
  const copyLight = (name) => {
    const attribute = light.attributes[name];
    const values = Array.from({ length: attribute.itemSize }, (_, k) =>
      attribute.getComponent(light.i, k),
    );
    setEverywhere(name, values);
  };
  setEverywhere('selfLight', [sign.selfLight]);
  setEverywhere('_tint', [1, 1, 1]);
  copyLight('_lita');
  copyLight('_litb');
  return geometry;
}

/** Behind the title: bare sheet metal with the same corners, two rails, and the rods it hangs from. */
function hangTitle() {
  const dark = new THREE.MeshBasicMaterial({ color: 0x15181b });
  const metal = new THREE.MeshBasicMaterial({ color: 0x3a3f42 });
  const [halfWidth, halfHeight, radius] = [1.25, 0.31, 0.116];
  const outline = new THREE.Shape();
  outline.absarc(halfWidth - radius, radius - halfHeight, radius, -Math.PI / 2, 0);
  outline.absarc(halfWidth - radius, halfHeight - radius, radius, 0, Math.PI / 2);
  outline.absarc(radius - halfWidth, halfHeight - radius, radius, Math.PI / 2, Math.PI);
  outline.absarc(radius - halfWidth, radius - halfHeight, radius, Math.PI, Math.PI * 1.5);
  const sheet = new THREE.ExtrudeGeometry(outline, {
    depth: 0.02,
    bevelEnabled: false,
    curveSegments: 6,
  });
  addSolidToRoom('ceiling', sheet, metal, 0, 2.47, 2.343);
  for (const x of [-0.85, 0.85]) {
    addSolidToRoom('ceiling', new THREE.BoxGeometry(0.05, 0.8, 0.035), dark, x, 2.56, 2.325);
    addSolidToRoom('ceiling', new THREE.BoxGeometry(0.018, 0.5, 0.018), dark, x, 3.17, 2.325);
  }
}

/** shapes: the parts of the room, whose light the signs take. */
export function hangSigns(shapes) {
  const sheet = new SignSheet();
  addTitle(sheet);
  addBaySigns(sheet);
  addPillarSigns(sheet);
  addHydrant(sheet);
  addLiftWall(sheet);
  addOppositeWall(sheet);

  const picture = new THREE.CanvasTexture(sheet.canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  for (const part in roomParts) {
    const signs = sheet.signs.filter((sign) => sign.part === part);
    if (!signs.length) continue;
    const geometry = mergeGeometries(signs.map((sign) => createSignGeometry(sign, shapes)));
    addToRoom(part, geometry, createRoomMaterial(picture));
  }
  hangTitle();
}
