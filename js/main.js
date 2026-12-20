// Starts the game: connects the rules (world.js), the map (view.js) and the screens (ui.js).
import { World } from './world.js';
import { View } from './view.js';
import { Screens } from './ui.js';
import { T, showLanguage } from './settings.js';

showLanguage();
const canvas = document.getElementById('map');
let view = null;
try {
  view = new View(canvas);
} catch (error) {
  console.error(error);
  const note = document.createElement('p');
  note.className = 'problem';
  note.textContent = T('이 브라우저에서는 게임을 표시할 수 없어요. WebGL을 켜거나 다른 브라우저를 사용해 주세요.');
  document.body.append(note);
}

if (view) {
  const screens = new Screens(document.getElementById('game'), canvas, view);
  screens.open(new World());
  // For trying things out in the browser console.
  window.santa = screens;

  let last = performance.now();
  const frame = now => {
    const step = Math.min(.33, Math.max(0, (now - last) / 1000));
    last = now;
    screens.frame(step);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
