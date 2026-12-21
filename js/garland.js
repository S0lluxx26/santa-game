// The Christmas frame round the title picture: a candy-cane ribbon, pine garlands with fairy lights,
// hanging baubles, snow, bows and holly. It is one drawing in the picture's own shape, so it never stretches.
const W = 1000, H = 580;
const LIGHTS = ['#ffd75e', '#ff6b6b', '#7fe0ff', '#9dff8a', '#ff9fd6'];

export function garland() {
  // A fixed pseudo-random run, so the frame looks the same every time it is drawn.
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const n = value => value.toFixed(1);
  const circle = (x, y, r, fill, extra = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${extra}/>`;

  const needles = [[], [], []], bulbs = [], extras = [];
  let count = 0;
  const bulb = (x, y) => {
    const color = LIGHTS[count % LIGHTS.length];
    bulbs.push(`<g class="bulb" style="animation-delay:-${n(count++ % 5 * .37)}s">${circle(x, y, 13, color, 'opacity=".35"')}${circle(x, y, 6, color)}${circle(x - 2, y - 2, 1.8, '#fff')}</g>`);
  };
  // A sprig of pine at one point of a branch.
  const sprig = (x, y) => {
    for (let i = 0; i < 5; i++) {
      const a = random() * Math.PI * 2, long = 11 + random() * 12;
      needles[i % 3].push(`M${n(x)} ${n(y)}l${n(Math.cos(a) * long)} ${n(Math.sin(a) * long * .8)}`);
    }
  };
  // A garland hanging between two points.
  const swag = (x1, y1, x2, y2, dip) => {
    const long = Math.hypot(x2 - x1, y2 - y1), steps = Math.round(long / 6);
    const at = t => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + dip * 4 * t * (1 - t)];
    for (let i = 0; i <= steps; i++) sprig(...at(i / steps));
    const lamps = Math.max(2, Math.round(long / 62));
    for (let i = 0; i < lamps; i++) {
      const [x, y] = at((i + .5) / lamps);
      bulb(x, y + (i % 2 ? 7 : -3));
    }
  };
  const top = [0, W / 3, W * 2 / 3, W];
  for (let i = 0; i < 3; i++) swag(top[i], 0, top[i + 1], 0, 34);
  swag(0, 0, 0, H * .46, 0);
  swag(W, 0, W, H * .46, 0);

  const bauble = (x, y, length, r, fill) => extras.push(
    `<g class="bauble"><path d="M${n(x)} ${n(y)}v${length}" stroke="#d9a62e" stroke-width="2.5"/>` +
    `<rect x="${n(x - 5)}" y="${n(y + length - 4)}" width="10" height="7" rx="2" fill="#e8b83f"/>` +
    circle(x, y + length + r, r, fill, 'stroke="#fff" stroke-opacity=".7" stroke-width="2"') +
    circle(x - r * .35, y + length + r * .65, r * .25, '#fff', 'opacity=".8"') + '</g>');
  bauble(W / 3, 6, 24, 17, '#d8323f');
  bauble(W * 2 / 3, 6, 36, 15, '#e8b83f');

  const bow = (x, y, size) => extras.push(
    `<g transform="translate(${x} ${y}) scale(${size})" fill="#d8323f" stroke="#8f1a26" stroke-width="2.5" stroke-linejoin="round">` +
    '<path d="M-4 4L-26 54L-14 50L-8 62L6 8Z"/><path d="M4 4L26 54L14 50L8 62L-6 8Z"/>' +
    '<path d="M0 0C-18 -34 -54 -28 -50 -4C-48 18 -18 14 0 0Z"/><path d="M0 0C18 -34 54 -28 50 -4C48 18 18 14 0 0Z"/>' +
    '<circle r="11" fill="#f0525f"/></g>');
  bow(4, 6, .95);
  bow(W - 4, 6, .95);

  const holly = (x, y, turn) => {
    const leaf = a => `<path transform="rotate(${a})" d="M0 0Q12 -16 24 -10Q30 -22 44 -12Q56 -16 66 0Q56 16 44 12Q30 22 24 10Q12 16 0 0Z" fill="#2f8f4e" stroke="#1d6335" stroke-width="2"/>`;
    extras.push(`<g transform="translate(${x} ${y}) rotate(${turn})">${leaf(-38)}${leaf(34)}` +
      [[2, -8], [12, 3], [-3, 8]].map(([a, b]) => circle(a, b, 9, '#d8323f', 'stroke="#8f1a26" stroke-width="2"') + circle(a - 3, b - 3, 2.5, '#fff')).join('') + '</g>');
  };
  holly(8, H - 8, -45);
  holly(W - 8, H - 8, -135);

  // Snow heaped along the bottom edge.
  let snow = `M0 ${H + 6}`;
  for (let x = 0; x < W;) {
    const wide = Math.min(W - x, 45 + random() * 55);
    snow += `q${n(wide / 2)} ${n(-14 - random() * 20)} ${n(wide)} 0`;
    x += wide;
  }

  const green = ['#1f6f42', '#2f8f4e', '#57b06a'];
  const drawing = document.createElement('div');
  drawing.className = 'garland';
  drawing.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <rect width="${W}" height="${H}" rx="14" fill="none" stroke="#fff" stroke-width="16"/>
    <rect width="${W}" height="${H}" rx="14" fill="none" stroke="#d8323f" stroke-width="16" stroke-dasharray="20 20"/>
    <rect x="9" y="9" width="${W - 18}" height="${H - 18}" rx="9" fill="none" stroke="#f2c14e" stroke-width="3"/>
    <path d="${snow}v8H0Z" fill="#fff" stroke="#cfe0f2" stroke-width="2"/>
    ${needles.map((lines, i) => `<path d="${lines.join('')}" stroke="${green[i]}" stroke-width="4" stroke-linecap="round" fill="none"/>`).join('')}
    ${bulbs.join('')}${extras.join('')}</svg>`;
  return drawing;
}
