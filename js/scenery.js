// The 3D models (made with tools/blender) and where they stand on each island.
import * as THREE from '../vendor/three.module.min.js';

export async function loadModels(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  const buffer = await answer.arrayBuffer();
  const length = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const start = 4 + length, tint = new THREE.Color(), models = {};
  for (const [name, { v, i, at, anchors = {} }] of Object.entries(header)) {
    const points = new Int16Array(buffer, start + at, v * 3), bytes = new Uint8Array(buffer, start + at + v * 6, v * 3);
    const position = new Float32Array(v * 3), color = new Float32Array(v * 3);
    for (let n = 0; n < v * 3; n++) position[n] = points[n] / 1000;
    for (let n = 0; n < v; n++)
      tint.setRGB(bytes[n * 3] / 255, bytes[n * 3 + 1] / 255, bytes[n * 3 + 2] / 255, THREE.SRGBColorSpace).toArray(color, n * 3);
    const index = new Uint16Array(buffer, start + at + Math.ceil(v * 9 / 2) * 2, i).slice();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    models[name] = { geometry, anchors };
  }
  return models;
}

// The faces are flat, so the light follows each face and no normals are needed.
export const solid = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

// Puts many models into one shape, so a whole island is drawn in one go.
export function merge(models, placed) {
  let vertices = 0, indices = 0;
  for (const [name] of placed) {
    vertices += models[name].geometry.attributes.position.count;
    indices += models[name].geometry.index.count;
  }
  const position = new Float32Array(vertices * 3), color = new Float32Array(vertices * 3), index = new Uint32Array(indices);
  const anchors = {}, point = new THREE.Vector3(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  let v = 0, i = 0;
  for (const [name, x, y, z, size = 1, yaw = 0] of placed) {
    const { geometry, anchors: own } = models[name], from = geometry.attributes.position;
    matrix.compose(new THREE.Vector3(x, y, z), turn.setFromAxisAngle(UP, yaw), new THREE.Vector3(size, size, size));
    for (let n = 0; n < from.count; n++)
      point.fromBufferAttribute(from, n).applyMatrix4(matrix).toArray(position, (v + n) * 3);
    color.set(geometry.attributes.color.array, v * 3);
    for (const value of geometry.index.array) index[i++] = v + value;
    for (const [key, points] of Object.entries(own))
      for (const spot of points) (anchors[key] ??= []).push(new THREE.Vector3(...spot).applyMatrix4(matrix));
    v += from.count;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return { geometry, anchors };
}

// Each island: its tree, the base under it, the stepping stones and small things around.
// A prop is [model, right, north, size, turn]; right and north are seen from the camera, like the item places.
export const LOOKS = {
  winter1: {
    tree: 'tree_winter', base: 'plaza_snow', stone: 'snow', ambient: null,
    props: [
      ['pine_small', 3.0, 2.9, 1.15], ['pine_small', 4.0, 2.3, .8], ['pine_lit', -5.9, 1.5, 1.1], ['pine_small', -6.7, .8, .75],
      ['snowman', 3.3, -2.7, 1.05, -.3], ['sled', -1.4, -4.3, 1.05, .25], ['lamp_post', -2.4, -2.5], ['lamp_post', 2.3, 2.3],
      ['rock_snow', -3.4, -4.2], ['rock_snow', 5.6, -2.4, .8, 1], ['candy_cane', -5.9, -.7, .9], ['mailbox', 4.7, -.8, .9, -.2],
      ['fence', -3.6, 1.9, .9, .1], ['gift_red', 3.9, -3.2, .9, .5], ['rock_snow', -1.2, 5.0, .7]
    ]
  },
  winter2: {
    tree: 'tree_winter2', base: 'plaza_snow', stone: 'snow', ambient: null,
    props: [
      ['pine_small', -3.9, 3.0, 1.2], ['pine_small', -4.9, 2.4, .8], ['pine_small', 4.4, 3.2, 1], ['pine_lit', 5.6, -.4, 1],
      ['snowman', -3.0, -2.8, 1, .35], ['lamp_post', 2.4, -2.6], ['lamp_post', -2.4, 2.2], ['rock_snow', 3.8, -3.3, 1, 2],
      ['rock_snow', -6.4, -2.0, .75], ['signpost', 4.7, -.6, 1], ['sled', 1.6, -4.1, 1, -.4], ['gift_blue', -2.0, -3.9, .9, -.4],
      ['gift_mint', -1.5, -4.2, .75, .7], ['candy_cane', 3.0, 2.4, .85]
    ]
  },
  autumn: {
    tree: 'tree_autumn', base: 'plaza_autumn', stone: 'autumn', ambient: 'leaf',
    props: [
      ['bush_autumn', 3.4, 2.4, 1.1], ['bush_autumn', -6.0, 1.1, .85, 1], ['pumpkin_prop', 3.5, -3.1, 1.3], ['pumpkin_prop', 4.1, -3.4, .9, 1],
      ['pumpkin_prop', -3.3, -3.9, .8, 2], ['mushroom', -1.8, 3.5, 1.05], ['mushroom_brown', 5.3, -2.7, 1], ['stump', -2.9, -3.2, 1],
      ['leaf_pile', -2.1, -4.6, 1.1], ['leaf_pile', 4.9, 1.8, .9, 2], ['lamp_wood', -2.4, -2.3], ['lamp_wood', 2.5, -2.3],
      ['fence', -2.3, 4.2, .95, -.25], ['bush_berry', 2.2, -3.8, .75], ['sled', 5.0, 2.9, .9, -.5]
    ]
  },
  coast: {
    tree: 'tree_coast', base: 'plaza_coast', stone: 'coast', ambient: 'glint',
    props: [
      ['parasol', 3.9, -1.3, 1.05], ['sandcastle', 1.9, -3.2, 1.05, -.2], ['beachball', 3.0, -2.5, .95, .5], ['starfish', -4.6, -.8, 1.1],
      ['starfish', 1.2, -4.9, .85, 2], ['shell', -4.3, 1.5, 1, .3], ['shell', 4.6, -3.2, .8, -1], ['rock_sand', -4.9, 2.2, .85],
      ['lamp_wood', -2.4, 1.7], ['lamp_wood', 2.4, -2.1], ['signpost', 5.6, .2, .95], ['bush_green', -3.6, 2.4, .8],
      ['gift_gold', -.6, -3.2, .85, .3], ['rock_grey', 1.0, 3.4, .7]
    ]
  },
  summer: {
    tree: 'tree_summer', base: 'plaza_summer', stone: 'summer', ambient: 'petal',
    props: [
      ['flowers_warm', -2.8, 2.7, 1.1], ['flowers_pink', 3.0, 2.9, 1.1], ['flowers_pink', -3.7, -3.4, 1], ['flowers_warm', 2.8, -3.6, 1.05],
      ['bush_green', -5.2, 1.3, 1.1], ['bush_berry', 4.5, 2.4, 1], ['bush_berry', -5.0, -4.0, .9, 1], ['mushroom_brown', -2.0, -4.3],
      ['lamp_wood', -2.4, -2.4], ['lamp_wood', 2.5, -2.3], ['stump', 4.3, -2.0], ['bush_green', -3.9, 3.8, .8, .3],
      ['rock_grey', 5.6, -1.4, .9], ['mushroom', 1.9, 4.2, .8]
    ]
  },
  desert: {
    tree: 'tree_desert', base: 'plaza_desert', stone: 'desert', ambient: 'dust',
    props: [
      ['cactus_small', -2.5, 4.0, 1.2], ['cactus_small', 4.6, 2.5, 1, 2], ['cactus_small', -2.7, -4.3, .85, -1], ['cactus_small', 5.2, -4.6, 1.1],
      ['rock_sand', 2.0, 4.3, 1.1], ['rock_sand', -6.0, -.8, .9, 1], ['rock_sand', 3.0, -4.0, .8, 2], ['clay_lantern', -2.5, -2.5],
      ['clay_lantern', 2.5, -2.5], ['gift_red', 1.0, -3.6, .9, .4], ['gift_gold', 1.5, -3.9, .7, -.3], ['signpost', -3.6, -1.6, 1],
      ['rock_sand', -4.6, 4.3, .7]
    ]
  }
};

// Stepping stones lead from the edge of the base to each item. z points away from north.
export function layout(look, items) {
  const placed = [[look.base, 0, 0, 0]];
  let step = 0;
  for (const { offset: [right, north] } of items) {
    const far = Math.hypot(right, north), from = 2.05, to = far - .9, count = Math.max(2, Math.round((to - from) / .72) + 1);
    for (let j = 0; j < count; j++, step++) {
      const t = (from + (to - from) * j / (count - 1)) / far, side = Math.sin(step * 2.3) * .09;
      placed.push([`stone_${look.stone}_${step % 3}`, right * t - north / far * side, .005, -(north * t + right / far * side), 1, step * 1.9]);
    }
  }
  for (const [name, right, north, size = 1, yaw = 0] of look.props) placed.push([name, right, -.02, -north, size * 1.38, yaw]);
  return placed;
}
