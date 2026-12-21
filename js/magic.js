// Fairy-tale sparkles for the title screen: twinkling glints, a magic wand that sweeps across now and then,
// and a trail that follows the mouse or finger. It stops by itself when the title screen is closed.
const COLORS = ['#fff6c2', '#ffd75e', '#ffffff', '#ff9fb2', '#9fe3ff'];

export function magic() {
  const canvas = document.createElement('canvas');
  canvas.className = 'magic';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return canvas;
  const paint = canvas.getContext('2d'), stars = [];
  let last = 0, age = 0, twinkleIn = 0, wandIn = .8, wand = null, width = 0, height = 0, seen = false;

  const pick = () => COLORS[Math.random() * COLORS.length | 0];
  const add = (x, y, size, life, vx = 0, vy = 0, color = pick()) => {
    if (stars.length < 260) stars.push({ x, y, size, life, age: 0, vx, vy, color, turn: Math.random() * 1.6 });
  };
  // A four-pointed glint with a soft ring around it.
  const glint = (x, y, size, color, alpha, turn) => {
    paint.save();
    paint.translate(x, y);
    paint.rotate(turn);
    paint.globalAlpha = alpha * .3;
    paint.fillStyle = color;
    paint.beginPath();
    paint.arc(0, 0, size * .55, 0, Math.PI * 2);
    paint.fill();
    paint.globalAlpha = alpha;
    paint.beginPath();
    paint.moveTo(0, -size);
    for (let i = 1; i <= 4; i++) {
      const a = i * Math.PI / 2 - Math.PI / 2, mid = a - Math.PI / 4;
      paint.quadraticCurveTo(Math.cos(mid) * size * .12, Math.sin(mid) * size * .12, Math.cos(a) * size, Math.sin(a) * size);
    }
    paint.fill();
    paint.restore();
  };

  const move = event => {
    const box = canvas.getBoundingClientRect();
    for (let i = 0; i < 2; i++)
      add(event.clientX - box.left + (Math.random() - .5) * 18, event.clientY - box.top + (Math.random() - .5) * 18,
        4 + Math.random() * 7, .7 + Math.random() * .5, (Math.random() - .5) * 30, 20 + Math.random() * 40);
  };

  const frame = now => {
    if (canvas.isConnected) seen = true;
    else if (seen) return removeEventListener('pointermove', move);
    requestAnimationFrame(frame);
    const step = Math.min(.05, (now - last) / 1000 || 0);
    last = now;
    age += step;
    const ratio = Math.min(2, devicePixelRatio || 1);
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
    }
    paint.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint.clearRect(0, 0, width, height);
    paint.globalCompositeOperation = 'lighter';

    if ((twinkleIn -= step) <= 0) {
      twinkleIn = .14;
      add(Math.random() * width, Math.random() * height, 5 + Math.random() * 11, 1 + Math.random() * 1.2);
    }
    // The wand: a bright point on a wavy arc that drops stars behind it.
    if (!wand && (wandIn -= step) <= 0) {
      const fromLeft = Math.random() < .5;
      wand = { t: 0, from: fromLeft ? -40 : width + 40, to: fromLeft ? width + 40 : -40, y: height * (.18 + Math.random() * .35) };
    }
    if (wand) {
      wand.t += step / 2.2;
      const x = wand.from + (wand.to - wand.from) * wand.t;
      const y = wand.y - Math.sin(wand.t * Math.PI) * height * .14 + Math.sin(wand.t * 14) * 16;
      for (let i = 0; i < 3; i++)
        add(x + (Math.random() - .5) * 16, y + (Math.random() - .5) * 16, 4 + Math.random() * 9, .6 + Math.random() * .9,
          (Math.random() - .5) * 26, 14 + Math.random() * 46);
      glint(x, y, 24 + Math.sin(age * 18) * 4, '#fff3b0', 1, age * 2);
      if (wand.t >= 1) { wand = null; wandIn = 3 + Math.random() * 3; }
    }
    for (let i = stars.length - 1; i >= 0; i--) {
      const star = stars[i];
      if ((star.age += step) >= star.life) { stars.splice(i, 1); continue; }
      star.x += star.vx * step;
      star.y += star.vy * step;
      const glow = Math.sin(star.age / star.life * Math.PI);
      glint(star.x, star.y, star.size * (.4 + .6 * glow), star.color, glow, star.turn);
    }
  };
  addEventListener('pointermove', move);
  requestAnimationFrame(frame);
  return canvas;
}
