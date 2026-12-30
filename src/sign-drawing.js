// Draws signs the way China's road signs are set (GB 5768.2-2022).
//
// u is the height of one Chinese character. Characters are square and at least u/10 apart; digits are as tall as they
// are. Words keep u/2 from what stands beside them and 2u/5 from the border. Border and lining are u/10 each, corners
// 2u/5. Blue with white shows the way, green belongs to charging and the way out on foot, white with black gives notice,
// and a red ring forbids.

export const SIGN_COLORS = {
  blue: '#1c4f9f',
  green: '#137a40',
  white: '#f3f4f0',
  black: '#141618',
  red: '#c3211b',
  blueLit: '#17386c', // a sign lit from inside shows paler than its paint
  greenLit: '#11582f',
};

export const SIGN_FONT =
  '"Garage Sign","PingFang SC","Noto Sans SC","Microsoft YaHei","Heiti SC",sans-serif';

/** The font, or after four seconds whatever the device has instead. */
export const signFontReady = Promise.race([
  document.fonts.load('40px "Garage Sign"', '历1').catch(() => null),
  new Promise((resolve) => setTimeout(resolve, 4000)),
]);

const FONT_SCALE = 1 / 0.92; // from the height of a character to the font size
const NARROW = 0.04; // the font itself leaves 0.087 u between characters
const isLatin = (character) => /[!-~]/.test(character);

// The arrow points right and is one u tall. Its head is the standard's.
const ARROW_WIDTH = 1.69;
const ARROW = [
  [0, 0.34],
  [1.05, 0.34],
  [0.7, 0],
  [1.15, 0],
  [ARROW_WIDTH, 0.5],
  [1.15, 1],
  [0.7, 1],
  [1.05, 0.66],
  [0, 0.66],
];

// The sign for a car park under a roof, its P with serifs, as the standard draws it: 340 units tall, middle at 224, 1345.
const PARKING_ROOF = 'M88 1290 L224 1175 L360 1290 L310 1290 L224 1215 L138 1290 Z';
const PARKING_P =
  'M150 1308 L258 1308 C348 1308 348 1441 258 1441 L215 1441 L215 1490 L248 1490 L248 1515 L150 1515 ' +
  'L150 1490 L178 1490 L178 1333 L150 1333 Z M215 1333 L215 1416 L252 1416 C297 1416 297 1333 252 1333 Z';

/** Fills a shape with straight edges. */
export function fillPolygon(context, points, color) {
  context.fillStyle = color;
  context.beginPath();
  for (const [x, y] of points) context.lineTo(x, y);
  context.fill();
}

export class SignPainter {
  constructor(context) {
    this.context = context;
  }

  roundRect(x, y, width, height, radius, color) {
    this.context.fillStyle = color;
    this.context.beginPath();
    this.context.roundRect(x, y, width, height, radius);
    this.context.fill();
  }

  /** The empty board, with border and lining. */
  board(width, height, u, ground, ink) {
    this.roundRect(0, 0, width, height, 0.4 * u, ground);
    this.roundRect(0.1 * u, 0.1 * u, width - 0.2 * u, height - 0.2 * u, 0.3 * u, ink);
    this.roundRect(0.2 * u, 0.2 * u, width - 0.4 * u, height - 0.4 * u, 0.2 * u, ground);
  }

  setFont(u) {
    this.context.font = `${u * FONT_SCALE}px ${SIGN_FONT}`;
  }

  /** gap: between two Chinese characters, in u. */
  textWidth(text, u, gap = NARROW) {
    this.setFont(u);
    const characters = [...text];
    return characters.reduce((width, character, i) => {
      const isLast = i === characters.length - 1;
      const space = isLast ? 0 : (isLatin(character) ? NARROW : gap) * u;
      return width + this.context.measureText(character).width + space;
    }, 0);
  }

  /** x is the left end, y the middle. */
  text(text, x, y, u, color, gap = NARROW) {
    const { context } = this;
    this.setFont(u);
    context.fillStyle = color;
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    for (const character of text) {
      context.fillText(character, x, y + 0.385 * u * FONT_SCALE);
      x += context.measureText(character).width + (isLatin(character) ? NARROW : gap) * u;
    }
  }

  arrow(x, y, u, color, turn) {
    const { context } = this;
    context.save();
    context.translate(x + (ARROW_WIDTH / 2) * u, y);
    context.rotate(turn);
    context.scale(u, u);
    context.translate(-ARROW_WIDTH / 2, -0.5);
    fillPolygon(context, ARROW, color);
    context.restore();
  }

  /** x, y: its middle. */
  parking(x, y, height, color) {
    const { context } = this;
    context.save();
    context.translate(x, y);
    context.scale(height / 340, height / 340);
    context.translate(-224, -1345);
    context.fillStyle = color;
    context.fill(new Path2D(PARKING_ROOF));
    context.fill(new Path2D(PARKING_P), 'evenodd');
    context.restore();
  }

  /**
   * Things side by side on one line, set round the middle (x, y). Each is one of
   * { text, gap }, { oval: a number the way motorway exits carry theirs }, { tile: letters on a small square },
   * { parking: true } or { arrow: its turn in radians }. near: the space to its left, in u.
   */
  line(items, x, y, u, ink, ground) {
    const { context } = this;
    const widths = items.map((item) => this.itemWidth(item, u));
    const gaps = items.map((item, i) => (i ? (item.near ?? 0.5) * u : 0));
    const total = [...widths, ...gaps].reduce((sum, value) => sum + value);
    let left = x - total / 2;
    items.forEach((item, i) => {
      left += gaps[i];
      const width = widths[i];
      const middle = left + width / 2;
      if (item.text) {
        this.text(item.text, left, y, u, ink, item.gap);
      } else if (item.oval) {
        context.fillStyle = ink;
        context.beginPath();
        context.ellipse(middle, y, width / 2, 0.74 * u, 0, 0, 2 * Math.PI);
        context.fill();
        this.text(item.oval, middle - this.textWidth(item.oval, u) / 2, y, u, ground);
      } else if (item.tile) {
        this.roundRect(left, y - 0.62 * u, width, 1.24 * u, 0.1 * u, ink);
        this.text(item.tile, left + 0.25 * u, y, 0.82 * u, ground);
      } else if (item.parking) {
        this.parking(middle, y, 1.5 * u, ink);
      } else {
        this.arrow(left, y, u, ink, item.arrow);
      }
      left += width;
    });
  }

  itemWidth(item, u) {
    if (item.text) return this.textWidth(item.text, u, item.gap);
    if (item.oval) return Math.max(1.95 * u, this.textWidth(item.oval, u) + 0.95 * u);
    if (item.tile) return this.textWidth(item.tile, 0.82 * u) + 0.5 * u;
    return (item.parking ? 1.2 : ARROW_WIDTH) * u;
  }
}
