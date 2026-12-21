// A small map of all the islands: what is open, where wishes wait and which part is on screen.
// A press (or drag) moves the view there.
const R = Math.SQRT1_2, PITCH = Math.sin(35.26439 * Math.PI / 180);
// Flat map places as the camera sees them: right on screen, and up on screen along the ground.
const across = p => (p.x + p.z) * R, up = p => (p.x - p.z) * R;
const COLORS = [['겨울', '#f4f8ff'], ['가을', '#f0952e'], ['여름', '#63b84b'], ['해안', '#59c9d6'], ['사막', '#e6c36a']];

export function miniMap(view, world) {
  const canvas = document.createElement('canvas');
  canvas.className = 'mini-map';
  canvas.width = 320;
  canvas.height = 220;
  const paint = canvas.getContext('2d');
  let scale = 1, middle = [0, 0];
  const spot = p => [160 + (across(p) - middle[0]) * scale, 110 - (up(p) - middle[1]) * scale * PITCH];

  const go = event => {
    const box = canvas.getBoundingClientRect();
    const a = ((event.clientX - box.left) / box.width * 320 - 160) / scale + middle[0] - view.zoom * view.side;
    const b = -((event.clientY - box.top) / box.height * 220 - 110) / (scale * PITCH) + middle[1];
    view.focus.set((a + b) * R, 0, (a - b) * R);
  };
  canvas.addEventListener('pointerdown', event => { event.stopPropagation(); canvas.setPointerCapture(event.pointerId); go(event); });
  canvas.addEventListener('pointermove', event => { if (event.buttons) go(event); });

  canvas.draw = () => {
    const places = view.places, data = world();
    if (!places?.length || !data) return;
    const xs = places.map(place => across(place.home)), ys = places.map(place => up(place.home));
    middle = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    scale = Math.min(250 / Math.max(1, Math.max(...xs) - Math.min(...xs)), 160 / Math.max(1, (Math.max(...ys) - Math.min(...ys)) * PITCH));
    paint.clearRect(0, 0, 320, 220);
    places.forEach((place, i) => {
      const branch = data.branches[i];
      if (!branch) return;
      const [x, y] = spot(place.home);
      paint.globalAlpha = branch.unlocked ? 1 : .55;
      paint.fillStyle = COLORS.find(([word]) => branch.name.includes(word))?.[1] ?? '#ffffff';
      paint.beginPath();
      paint.ellipse(x, y, 27, 17, 0, 0, Math.PI * 2);
      paint.fill();
      paint.fillStyle = '#2f8f4e';
      paint.beginPath();
      paint.moveTo(x, y - 14);
      paint.lineTo(x + 8, y + 5);
      paint.lineTo(x - 8, y + 5);
      paint.fill();
      if (branch.unlocked && (branch.waiting > 0 || branch.acceptedCount > 0)) {
        paint.fillStyle = branch.waiting > 0 ? '#e0303f' : '#ffd23a';
        paint.strokeStyle = '#fff';
        paint.lineWidth = 3;
        paint.beginPath();
        paint.arc(x + 20, y - 12, 8, 0, Math.PI * 2);
        paint.fill();
        paint.stroke();
      }
    });
    // The part of the map on screen.
    paint.globalAlpha = 1;
    const [x, y] = spot(view.focus);
    const shift = view.zoom * view.side * scale, wide = view.zoom * view.aspect * scale, high = view.zoom * scale;
    paint.strokeStyle = '#ffe27a';
    paint.lineWidth = 4;
    paint.strokeRect(x + shift - wide, y - high, wide * 2, high * 2);
  };
  return canvas;
}
