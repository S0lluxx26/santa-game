// Draws the island map with three.js. It only shows the world; the rules live in world.js.
// Unity counts z the other way round, so every z from the rules is negated here.
import * as THREE from '../vendor/three.module.min.js';
import * as data from './data.js';
import { ROLES } from './world.js';
import { LOOKS, layout, loadModels, merge, solid } from './scenery.js';
import { GiftBurst, Particles } from './effects.js';

const SITES = [[3.6,2.8],[4.5,3.2],[4.5,2.1],[-3.5,2.8],[3.35,3.3],[3.6,2.7]];
const BEACONS = [[5.25,1.85],[3.45,.5],[5.5,.35],[-5.2,1.6],[4.8,2.35],[5.4,1.65]];
const TRIMS = [[],[0x73dcff,0xf1fcff],[0xff72c4,0x92ff89]].map(pair => pair.map(c => new THREE.Color(c)));
const COATS = [0xffffff,0x158eea,0x913bd5].map(hex => new THREE.Color(hex));

export const ITEM_KEYS = ['herbs', 'pinecone', 'hide', 'snow', 'yam', 'ice', 'acorn', 'chestnut', 'pumpkin', 'maple', 'straw',
  'fish', 'clams', 'pearl', 'salt', 'melon', 'lily', 'down', 'wood', 'water', 'sand', 'coconut', 'glass', 'cactus'];
export const ITEMS = data.branches.flatMap(branch => branch.items.map(item => item.name));

const RIGHT = new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2);
const BACK = new THREE.Vector3(-1, 1, 1).normalize();          // from the map towards the camera
const UP = new THREE.Vector3().crossVectors(BACK, RIGHT);
const NORTH = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2); // screen-up along the ground
const SKY = new THREE.Vector3(0, 1, 0);
const FACING = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(RIGHT, UP, BACK));
const FLAT = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(RIGHT, NORTH, SKY));
const PITCH = Math.sqrt(1 / 3);

const color = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
const WHITE = color(1, 1, 1), LOCKED = color(.46, .52, .62), ASLEEP = color(.18, .2, .24), DIM = color(.09, .11, .16);
const NEEDED = color(1, .85, .45), CHOSEN = color(1.5, 1.4, .8), SHADE = color(.3, .34, .46);
const HEART = new THREE.Color(0xf05c6e), STAR = new THREE.Color(0xffcd50);
const SPARKS = [0xffd35e, 0xfff6d8, 0xffffff, 0xff8fa3, 0x9fdcff].map(hex => new THREE.Color(hex));
const LEAVES = [0xe8722f, 0xd5452f, 0xf2b33c].map(hex => new THREE.Color(hex));
const PETALS = [0xffd9e4, 0xffffff, 0xfff0a8].map(hex => new THREE.Color(hex));
const TRAIL = [0xffc22e, 0xff6f8c, 0x58b8ff].map(hex => new THREE.Color(hex));   // strong enough to show on snow
const DUST = [0xfff0c4, 0xffdf9a].map(hex => new THREE.Color(hex));
// Where the little boats, ice and buoys float, in map places (x, z) that have open sea around them.
const AFLOAT = [['boat', 6.5, -20, 1.15], ['boat', -13, -.5, 1], ['boat', 10, 8, 1.2], ['iceberg', 7, -34, 1.5], ['iceberg', -14, -38, 1.1],
  ['iceberg', -30, -20, 1.3], ['buoy', 9, -9, 1], ['buoy', -12, -15, 1], ['buoy', -16, 5, 1]];
const CLOUDS = 7;

// The part of each picture that is not transparent, and the point that sits on the tree.
const ISLANDS = {
  winter1: {}, winter2: {},
  autumn: { visible: [1, 1093 / 1747] },
  summer: { visible: [1994 / 2048, 1827 / 2048] },
  desert: { visible: [3811 / 4224, 1], pivot: [.57, .46], wide: true },
  coast: { visible: [3196 / 4224, 1], pivot: [.663, .746], wide: true }
};
const CELEBRATION = 1.1, MARKS = 5, LIGHTS = 30;
const BULBS = [0xffcd50, 0xf05c6e, 0xfff4d6, 0x8fd0ff, 0x7fe0a8].map(hex => new THREE.Color(hex));
const ROUTE_STEP = 1.15, MOST_DOTS = 1500;
const CLOUD = color(.93, .97, 1), CARGO = color(1, .86, .42), MESSAGE = color(.72, .95, 1), AURORA = color(.45, 1, .72);

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.renderer.setClearColor(0x19465f);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 400);
    this.camera.quaternion.copy(FACING);
    this.focus = new THREE.Vector3();
    this.zoom = 9.2;
    this.side = .34;         // moves the map left to leave room for the wish list
    this.width = this.height = 1;
    this.saved = null;
    this.contacting = null;
    this.time = 0;
    this.loader = new THREE.TextureLoader();
    this.textures = new Map();
    this.square = new THREE.PlaneGeometry(1, 1);
    this.glow = this.#draw((x, y) => (1 - Math.hypot(x, y)) * 1.4);
    this.heart = this.#draw((x, y) => {
      x *= 1.25;
      y = y * 1.25 + .12;
      const a = x * x + y * y - 1;
      return .5 + (x * x * y * y * y - a * a * a) * 12;
    });
    this.star = this.#draw((x, y) => {
      const turn = Math.PI * .4, angle = ((Math.atan2(x, y) % turn) + turn) % turn - turn / 2;
      return (.42 + .53 * Math.abs(angle) / (turn / 2) - Math.hypot(x, y)) * 14;
    });
    // Warm sun and cool shade, like a clear winter day.
    this.scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x8f86b4, 1.85));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.0);
    sun.position.set(-.25, .72, .62);
    this.scene.add(sun);
    // A soft shadow under things, and a leaf shape for the falling leaves and petals.
    this.soft = this.#draw((x, y) => (1 - Math.hypot(x, y)) * 1.8);
    // A tree light: a bright small ball with a soft ring around it.
    this.bulb = this.#draw((x, y) => { const d = Math.hypot(x, y); return d < .36 ? 1 : (1 - d) * .75; });
    this.leaf = this.#draw((x, y) => (1 - Math.hypot(x * 1.9, y) - Math.abs(x) * .3) * 9);
    this.sparks = new Particles(this.scene, FACING, this.star, 220, 12, this.square);
    this.motes = new Particles(this.scene, FACING, this.leaf, 140, 11, this.square);
    this.puffs = new Particles(this.scene, FACING, this.glow, 120, 2, this.square);
    this.glints = new Particles(this.scene, FACING, this.star, 70, -18, this.square);
    this.due = 0;
    this.#ocean();
    this.places = data.branches.map(spec => this.#island(spec));
    this.quietRoutes = this.#dots(-15, .55);
    this.busyRoutes = this.#dots(-14, 1);
    this.ring = this.#picture(this.#draw((x, y) => (1 - Math.abs(Math.hypot(x, y) - .82) / .16) * 2), -4);
    this.ring.quaternion.copy(FLAT);
    this.ring.material.color.copy(CARGO);
    this.ring.visible = false;
    this.chosen = null;      // the worker the player selected
    this.sent = null;        // the worker who gets the next direct order
    this.flakes = this.#dots(12, .85);
    this.seeds = Array.from({ length: 90 }, () => [Math.random(), Math.random(), Math.random()]);
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.calm = this.reduced;
    this.ready = this.#models();
  }

  // Calm mode, or a device that asks for less motion: fewer moving things.
  setCalm(on) { this.calm = this.reduced || on; }

  texture(file) {
    if (!this.textures.has(file)) {
      const texture = this.loader.load('assets/' + file);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      this.textures.set(file, texture);
    }
    return this.textures.get(file);
  }

  // Small shapes are drawn here, so no extra picture files are needed.
  #draw(alpha) {
    const size = 64, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d'), image = context.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const value = alpha((x + .5) / size * 2 - 1, 1 - (y + .5) / size * 2);
        image.data.set([255, 255, 255, 255 * Math.min(1, Math.max(0, value))], (y * size + x) * 4);
      }
    context.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  #picture(texture, order, parent = this.scene) {
    const mesh = new THREE.Mesh(this.square, new THREE.MeshBasicMaterial({
      map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide}));
    mesh.renderOrder = order;
    parent.add(mesh);
    return mesh;
  }

  #ocean() {
    const base = new THREE.Mesh(this.square, new THREE.MeshBasicMaterial({ color: 0x19465f }));
    base.quaternion.copy(FLAT);
    base.position.y = -.99;
    base.scale.set(400, 400, 1);
    this.scene.add(base);
    const sea = this.#picture(this.texture('islands/ocean.webp'), -20);
    sea.quaternion.copy(FLAT);
    sea.position.y = -.76;
    this.#whenLoaded('islands/ocean.webp', image => sea.scale.set(250, 250 * image.height / image.width / PITCH, 1));
  }

  #whenLoaded(file, action) {
    const texture = this.texture(file);
    const check = () => {
      const image = texture.image;
      if (image?.width) action(image);
      else setTimeout(check, 60);
    };
    check();
  }

  #shadow(parent, x, z, width, depth, strength) {
    const shadow = this.#picture(this.soft, -5, parent);
    shadow.quaternion.copy(FLAT);
    shadow.position.set(x, .01, z);
    shadow.scale.set(width, depth, 1);
    shadow.material.color.setRGB(.13, .2, .36, THREE.SRGBColorSpace);
    shadow.material.opacity = strength;
    return shadow;
  }

  #island(spec) {
    const place = { spec, home: new THREE.Vector3(spec.x, 0, -spec.z), nodes: [], crew: [], flyers: [], marks: [], party: CELEBRATION };
    const root = place.root = new THREE.Group();
    root.position.copy(place.home);
    this.scene.add(root);

    const { visible = [1, 1], pivot = [.5, .5], wide = false } = ISLANDS[spec.id];
    const file = `islands/${spec.id}.webp`;
    place.picture = this.#picture(this.texture(file), -10, root);
    place.picture.quaternion.copy(FLAT);
    place.picture.visible = false;
    this.#whenLoaded(file, image => {
      const aspect = image.height / image.width, scale = 1.6 / visible[0];
      const width = 12.5 * scale;
      const height = 12.5 * aspect * (wide ? scale / PITCH : 1.6 * (1223 / 2048 * 1.5) / (visible[1] * aspect));
      place.picture.scale.set(width, height, 1);
      place.picture.position.set(0, -.12, 0).addScaledVector(RIGHT, (.5 - pivot[0]) * width).addScaledVector(NORTH, (.5 - pivot[1]) * height);
      place.picture.visible = true;
    });
    for (const item of spec.items) {
      const spot = new THREE.Vector3().addScaledVector(RIGHT, item.offset[0]).addScaledVector(NORTH, item.offset[1]);
      const key = ITEM_KEYS[ITEMS.indexOf(item.name)], art = `items/${key}.webp`;
      const mesh = this.#picture(this.texture(art), 0, root);
      // These tiles have their ground edge on the right of the picture.
      const sideways = ['coconut', 'glass', 'cactus'].includes(key);
      mesh.quaternion.copy(FACING);
      if (sideways) mesh.rotateZ(-Math.PI / 2);
      mesh.visible = false;
      // A soft shadow so the picture sits on the ground.
      this.#shadow(root, spot.x, spot.z, 2.5, 1.7, .26);
      this.#whenLoaded(art, image => {
        const unit = 2.3 / Math.max(image.width, image.height);
        mesh.scale.set(image.width * unit, image.height * unit * (key === 'acorn' ? 1.18 : 1), 1);
        mesh.position.copy(spot).addScaledVector(UP, (sideways ? mesh.scale.x : mesh.scale.y) / 2);
        mesh.position.y += .04;
        mesh.visible = true;
      });
      place.nodes.push({ item: item.name, mesh, point: spot.clone().add(place.home) });
    }
    for (let i = 0; i < MARKS; i++) {
      const mark = this.#picture(i % 2 ? this.star : this.heart, 10);
      mark.quaternion.copy(FACING);
      mark.visible = false;
      place.marks.push(mark);
    }
    this.#shadow(root, 0, 0, 4.6, 4.6, .34);
    place.tree = new THREE.Group();
    root.add(place.tree);
    return place;
  }

  async #models() {
    const models = this.models = await loadModels('assets/models.bin');
    for (const [index,place] of this.places.entries()) {
      const look = place.look = LOOKS[place.spec.id];
      // The plot's original pines and lamps disappear only when the lodge is built.
      const [x,y] = SITES[index];
      const onPlot = ([,u,v]) => Math.abs(u-x)<2.25 && Math.abs(v-y)<1.86;
      const scenery = merge(models, layout({...look,props:look.props.filter(p=>!onPlot(p))}, place.spec.items));
      place.scenery = new THREE.Mesh(scenery.geometry, solid());
      place.scenery.rotation.y = -Math.PI / 4;
      place.root.add(place.scenery);
      place.lamps = (scenery.anchors.glow ?? []).map(spot => this.#glowAt(place.root, spot.applyAxisAngle(SKY, -Math.PI / 4), 1.25, 0xffd56b));
      const props = look.props.filter(onPlot);
      if (props.length) {
        const plot = merge(models,layout({...look,props},[]).slice(1));
        place.plot = new THREE.Mesh(plot.geometry,place.scenery.material);
        place.plot.rotation.y = -Math.PI / 4;
        place.root.add(place.plot);
        for (const spot of plot.anchors.glow ?? []) {
          const lamp = this.#glowAt(place.root,spot.applyAxisAngle(SKY,-Math.PI/4),1.25,0xffd56b);
          lamp.userData.plot = true;
          place.lamps.push(lamp);
        }
      }

      const tree = models[look.tree];
      place.treeMesh = new THREE.Mesh(tree.geometry, solid());
      place.treeMesh.position.y = .1;
      place.treeMesh.rotation.y = -Math.PI / 4;
      place.tree.add(place.treeMesh);
      const onTree = spot => new THREE.Vector3(...spot).applyAxisAngle(SKY, -Math.PI / 4).setY(spot[1] + .1);
      place.lights = this.#lights(place, tree.anchors.lights.map(onTree));
      place.topGlow = tree.anchors.top.map(spot => this.#glowAt(place.tree, onTree(spot).add(new THREE.Vector3(0, -.15, 0)), 2, 0xffe08a))[0];
    }
    this.gifts = new GiftBurst(this.scene, models, solid());
    this.#seaThings();
    try {
      const parts = await loadModels('assets/village.bin');
      this.villageMaterial = solid();
      this.deer = parts.deer.geometry;
      this.hats = [null, parts.frost.geometry, parts.royal.geometry];
      this.places.forEach((place, i) => {
        const [x, y] = SITES[i];
        const site = place.site = new THREE.Group();
        site.position.copy(RIGHT).multiplyScalar(x).addScaledVector(NORTH,y);
        site.rotation.y = -Math.PI / 4 + .24;
        place.root.add(site);
        if (parts.beacon) {
          const beacon = place.beacon = new THREE.Mesh(parts.beacon.geometry,this.villageMaterial);
          const [east,north] = BEACONS[i];
          beacon.position.copy(RIGHT).multiplyScalar(east).addScaledVector(NORTH,north);
          beacon.rotation.y = -Math.PI/4;
          beacon.scale.setScalar(.8);
          place.root.add(beacon);
          place.signal = this.#glowAt(place.root,beacon.position.clone().setY(1.42),1.55,0xffbd3b);
        }
        for (const key of ['lodge','wing','tower']) site.add(new THREE.Mesh(parts[key].geometry,this.villageMaterial));
        const locations = [];
        for (const x of [-2.6,2.6,-3.6,3.6,-4.6,4.6,-5.6,5.6]) {
          const y = -5.1 + .066*x*x;
          if (place.spec.items.some(({offset:[u,v]}) => Math.hypot(x-u,y-v)<1.55)) continue;
          locations.push(RIGHT.clone().multiplyScalar(x).addScaledVector(NORTH,y));
        }
        place.lanterns = new THREE.InstancedMesh(parts.lantern.geometry,this.villageMaterial,locations.length);
        locations.forEach((spot,j) => place.lanterns.setMatrixAt(j,new THREE.Matrix4().makeScale(.75,.75,.75).setPosition(spot)));
        place.root.add(place.lanterns);
      });
    } catch (error) { console.warn('Optional village models unavailable',error); }
  }

  #village(branch, place) {
    if (!place.site) return;
    const tier = branch.village;
    if (place.plot) place.plot.visible = !tier;
    place.site.visible = branch.unlocked && tier > 0 && !this.contacting;
    place.site.children[1].visible = tier >= 2;
    place.site.children[2].visible = tier >= 3;
    place.site.scale.setScalar(.65 + Math.min(branch.builds, 12)*.012);
    if (place.beacon) {
      place.beacon.visible = place.signal.visible = !this.contacting && this.litIslands.has(branch);
      place.signal.material.opacity = this.calm ? .62 : .6 + .18*Math.sin(this.time*3);
    }
    place.lanterns.count = Math.min(place.lanterns.instanceMatrix.count, branch.builds);
    place.lanterns.visible = place.site.visible;
  }

  #glowAt(parent, spot, size, hex) {
    const glow = this.#picture(this.glow, 4, parent);
    glow.quaternion.copy(FACING);
    glow.position.copy(spot).addScaledVector(BACK, .3);
    glow.scale.setScalar(size);
    glow.material.color.setHex(hex);
    glow.material.opacity = .5;
    glow.userData.size = size;
    return glow;
  }

  // Boats, ice and buoys on the sea, and small clouds drifting under the islands.
  #seaThings() {
    const material = solid();
    this.floating = AFLOAT.map(([name, x, z, size], i) => {
      const mesh = new THREE.Mesh(this.models[name].geometry, material);
      mesh.position.set(x, -.72, z);
      mesh.scale.setScalar(size);
      mesh.rotation.y = -Math.PI / 4 + Math.sin(i * 3) * .4;
      const wake = this.#picture(this.glow, -19);
      wake.quaternion.copy(FLAT);
      wake.position.set(x, -.74, z);
      wake.scale.set(3.4 * size, 2.4 * size, 1);
      wake.material.opacity = .45;
      this.scene.add(mesh);
      return { mesh, wake, x, z, phase: i * 1.7, sails: name === 'boat' };
    });
    const puffs = [1, 2].map(n => this.texture(`scenes/cloud${n}.webp`));   // soft clouds made in Blender
    this.clouds = Array.from({ length: CLOUDS }, (_, i) => {
      const mesh = this.#picture(puffs[i % 2], -18);
      mesh.quaternion.copy(FLAT);
      mesh.scale.set((i % 2 ? -1 : 1) * (9 + i % 3 * 2), (9 + i % 3 * 2) * .8, 1);
      mesh.material.opacity = .82;
      return { mesh, across: (i * .618) % 1, depth: (i * .754) % 1, speed: .25 + (i % 3) * .08 };
    });
  }


  // Each finished wish of a branch adds one light to its tree. Lights are never taken away.
  #lights(place, spots) {
    return spots.slice(0, LIGHTS).map((spot, i) => {
      const light = this.#picture(this.bulb, 3, place.tree);
      light.quaternion.copy(FACING);
      light.position.copy(spot);
      light.material.color.copy(BULBS[i % BULBS.length]);
      // The lights sit on the front of the tree, so they may always be drawn on top of it.
      light.material.depthTest = false;
      light.visible = false;
      light.userData.grow = 0;
      return light;
    });
  }
  #animateLights(branch, place, step) {
    if (!place.lights) return;
    const lit = branch.unlocked ? Math.min(LIGHTS, branch.lifetimeCompleted + (branch.trim ? 8 : 0)) : 0;
    place.lights.forEach((light, i) => {
      light.visible = i < lit && !this.contacting;
      if (!light.visible) return;
      light.material.color.copy(branch.trim ? TRIMS[branch.trim][i%2] : BULBS[i%BULBS.length]);
      // A new light grows in softly; then all lights glow gently.
      light.userData.grow = Math.min(1, light.userData.grow + 1 / 40);   // also while the game waits
      const glow = this.calm ? 1 : .82 + .18 * Math.sin(this.time * 1.1 + i * 2.3);
      light.scale.setScalar(.34 * light.userData.grow * (this.calm ? 1 : .94 + .06 * glow));
      light.material.opacity = glow;
    });
    // The star on top and the lamps glow softly; the star grows brighter with every finished wish.
    const beat = this.calm ? 1 : .9 + .1 * Math.sin(this.time * 2 + branch.stage);
    place.topGlow.visible = branch.unlocked && !this.contacting;
    place.topGlow.material.opacity = (.3 + .45 * lit / LIGHTS) * beat;
    place.topGlow.scale.setScalar(place.topGlow.userData.size * (.8 + .5 * lit / LIGHTS) * beat);
    for (const lamp of place.lamps) {
      lamp.visible = branch.unlocked && !this.contacting && (!lamp.userData.plot || place.plot.visible);
      lamp.material.opacity = .42 * beat;
    }
  }

  // Sparkles, falling leaves, petals and glints on the sea ------------------------

  #ambient(step) {
    const moving = step > 0 && !this.calm && !this.contacting;
    if (moving) this.due += step;
    // About nine times a second something new appears somewhere near the middle of the screen.
    for (; this.due > .14; this.due -= .14) {
      const wide = this.zoom * this.aspect;
      this.glints.add({
        at: this.focus.clone().addScaledVector(RIGHT, (Math.random() * 2 - 1) * wide + this.zoom * this.side)
          .addScaledVector(NORTH, (Math.random() * 2 - 1) * this.zoom * 1.7).setY(-.7),
        life: 1.6, size: .12 + Math.random() * .2, color: SPARKS[2] });
      this.world.branches.forEach((branch, i) => {
        const place = this.places[i], kind = place.look?.ambient;
        if (!branch.unlocked || Math.random() > .3 || this.home(i, 0).x < -300 || this.home(i, 0).x > this.width + 300) return;
        const at = place.home.clone().addScaledVector(RIGHT, (Math.random() - .5) * 9).addScaledVector(NORTH, (Math.random() - .5) * 7);
        const down = new THREE.Vector3(.25, -.55, .1);
        if (kind === 'leaf') this.motes.add({ at: at.setY(4), speed: down, life: 6, size: .34, color: LEAVES[Math.random() * 3 | 0], sway: .5, spin: 1.8 });
        else if (kind === 'petal') this.motes.add({ at: at.setY(3.5), speed: down, life: 6, size: .22, color: PETALS[Math.random() * 3 | 0], sway: .45, spin: 1.2 });
        else if (kind === 'dust') this.sparks.add({ at: at.setY(.3 + Math.random()), speed: new THREE.Vector3(.35, .12, .1), life: 3, size: .2, color: DUST[Math.random() * 2 | 0], sway: .2 });
        else if (kind === 'glint') this.sparks.add({ at: at.setY(.25 + Math.random() * .5), life: 1.2, size: .34, color: SPARKS[4] });
        // A twinkle on one of the things to gather.
        if (Math.random() < .3) {
          const node = place.nodes[Math.random() * place.nodes.length | 0];
          this.sparks.add({ at: node.point.clone().addScaledVector(RIGHT, Math.random() - .5).addScaledVector(UP, .4 + Math.random()).addScaledVector(BACK, 1),
            life: .9, size: .42, color: SPARKS[1], spin: 1.5 });
        }
      });
    }
    this.sparks.update(step);
    this.motes.update(step);
    this.puffs.update(step);
    this.glints.update(step);
    this.gifts?.update(step);
    if (!this.floating) return;
    const still = this.calm;
    for (const thing of this.floating) {
      const bob = still ? 0 : Math.sin(this.time * 1.3 + thing.phase) * .06;
      thing.mesh.position.y = -.72 + bob;
      thing.mesh.rotation.z = bob * .6;
      if (thing.sails && !still) {
        thing.mesh.position.x = thing.x + Math.sin(this.time * .09 + thing.phase) * 1.6;
        thing.mesh.position.z = thing.z + Math.cos(this.time * .09 + thing.phase) * 1.1;
        thing.wake.position.set(thing.mesh.position.x, -.74, thing.mesh.position.z);
      }
      thing.mesh.visible = thing.wake.visible = !this.contacting;
    }
    for (const cloud of this.clouds) {
      const across = (cloud.across + (still ? 0 : this.time * cloud.speed / 90)) % 1;
      // Clouds sail over the whole map from left to right, below the islands.
      cloud.mesh.position.set(0, 0, 0).addScaledVector(RIGHT, across * 100 - 50).addScaledVector(NORTH, cloud.depth * 80 - 40).setY(-.7);
      cloud.mesh.visible = !this.contacting;
    }
  }

  // Routes between branches ------------------------------------------------

  #dots(order, opacity) {
    const mesh = new THREE.InstancedMesh(this.square, new THREE.MeshBasicMaterial({
      map: this.glow, transparent: true, depthWrite: false, opacity }), MOST_DOTS);
    mesh.renderOrder = order;     // above the sea, below the islands
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.scene.add(mesh);
    return mesh;
  }

  // shift moves the dots from a to b: 0 and 1 look the same.
  #line(mesh, a, b, size, shift, tint) {
    const steps = Math.floor(a.distanceTo(b) / ROUTE_STEP), matrix = new THREE.Matrix4();
    for (let i = 0; i < steps && mesh.count < MOST_DOTS; i++) {
      const spot = a.clone().lerp(b, (i + shift) / steps).setY(-.12);
      mesh.setMatrixAt(mesh.count, matrix.compose(spot, FLAT, new THREE.Vector3(size, size * 1.2, 1)));
      mesh.setColorAt(mesh.count++, tint);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  #animateRoutes() {
    this.litIslands ??= new Set();
    this.litIslands.clear();
    for (const i of this.world.campaign?.packed ?? []) this.litIslands.add(this.world.branches[i]);
    const { branches } = this.world, open = branches.map((_, i) => i).filter(i => branches[i].unlocked);
    const home = i => this.places[i].home, key = open.join();
    if (key !== this.routeKey) {
      this.routeKey = key;
      this.quietRoutes.count = 0;
      // Join two branches only when no other open branch lies between them. Every open branch stays connected.
      const gap = (a, b) => home(a).distanceToSquared(home(b));
      for (const a of open) for (const b of open)
        if (a < b && !open.some(c => c !== a && c !== b && gap(a, c) + gap(b, c) < gap(a, b)))
          this.#line(this.quietRoutes, home(a), home(b), .75, .5, CLOUD);
    }
    this.quietRoutes.material.color.copy(this.contacting ? ASLEEP : WHITE);
    // A route in use is bright, and its dots move the same way as the sleigh.
    this.busyRoutes.visible = !this.contacting;
    this.busyRoutes.count = 0;
    this.world.links.forEach((choice, year) => {
      if (!choice) return;
      const route = this.world.routeAt(year);
      if (!route) return;
      const {from,to} = route;
      this.litIslands.add(from);
      this.litIslands.add(to);
      if (year !== this.world.rotation) return;
      const a = home(from.stage-1), b = home(to.stage-1);
      this.#line(this.busyRoutes, a, b, 1.12, this.calm ? .5 : this.time % 1, STAR);
    });
    const drawn = new Set(), shift = this.time * 1.6 % 1;
    for (const branch of branches) for (const job of branch.jobs) {
      if (job.role === ROLES.gathering) continue;
      const radio = job.role === ROLES.radio, out = radio ? job.outbound : job.carrying;
      const here = branch.stage - 1, there = radio ? job.signal.supplier.stage - 1 : this.#branchAt(job.target);
      const [a, b] = out ? [here, there] : [there, here], tint = radio ? MESSAGE : out ? CARGO : CLOUD, id = [a, b, radio].join();
      if (drawn.has(id)) continue;
      drawn.add(id);
      this.#line(this.busyRoutes, home(a), home(b), .95, shift, tint);
    }
  }
  #branchAt(place) { return this.world.branches.findIndex(b => b.place.x === place.x && b.place.z === place.z); }

  // Weather ---------------------------------------------------------------

  #animateWeather() {
    const mesh = this.flakes, { world, time } = this, matrix = new THREE.Matrix4(), spot = new THREE.Vector3(), size = new THREE.Vector3();
    mesh.count = 0;
    mesh.visible = !this.contacting;
    if (!mesh.visible) return;
    const put = (big, tint) => {
      mesh.setMatrixAt(mesh.count, matrix.compose(spot, FACING, size.setScalar(big)));
      mesh.setColorAt(mesh.count++, tint);
    };
    for (const [i, place] of this.places.entries()) {
      const branch = world.branches[i], storm = world.eventAt(branch, 'storm'), festival = world.eventAt(branch, 'festival');
      if (!storm && !festival && !world.eventAt(branch, 'aurora')) continue;
      this.seeds.forEach(([a, b, c], n) => {
        if ((!storm || this.calm) && n > 44) return;
        const t = (time * (storm ? .55 : .16) + c) % 1, height = storm ? (1 - t) * 6 : t * 5;
        spot.copy(place.home).addScaledVector(RIGHT, (a - .5) * 14 + (storm ? (.5 - t) * 6 : Math.sin(time + n) * .3)).addScaledVector(NORTH, (b - .5) * 10).addScaledVector(BACK, 8);
        spot.y += height;
        put(storm ? .26 : .3 * Math.sin(t * Math.PI), storm ? WHITE : festival ? (n % 2 ? CARGO : HEART) : AURORA);
      });
    }
    // Light snow everywhere in winter.
    if (!this.calm && [11, 12, 1, 2].includes(world.date.month))
      this.seeds.forEach(([a, b, c], n) => {
        const t = (time * (.05 + c * .04) + b) % 1;
        spot.copy(this.focus).addScaledVector(RIGHT, (a * 2 - 1) * this.zoom * this.aspect + this.zoom * this.side + Math.sin(time * .6 + n) * .3)
          .addScaledVector(UP, (1 - t * 2) * this.zoom * 1.05).addScaledVector(BACK, 30);
        put(this.zoom * (.012 + c * .014), WHITE);
      });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // Camera ---------------------------------------------------------------

  resize(width, height, side) {
    const before = this.usualZoom;
    this.width = width;
    this.height = height;
    // Turning a phone keeps about the same part of the map visible.
    this.zoom = Math.min(30, this.zoom * this.usualZoom / before);
    this.side = side;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(width, height, false);
    this.place();
  }
  get usualZoom() { return Math.max(9.2, 8.5 / this.aspect); }
  get aspect() { return this.width / this.height; }
  get pixels() { return this.height / (2 * this.zoom); }   // screen pixels for one unit of the map

  resetView(index) {
    this.saved = null;
    this.zoom = this.usualZoom;
    this.focusOn(index);
  }
  focusOn(index) {
    this.focus.copy(this.places[index].home);
    this.place();
  }
  zoomBy(factor) {
    this.zoom = Math.min(30, Math.max(3.8, this.zoom * factor));
    this.place();
  }
  pan(dx, dy) {   // pixels
    this.focus.addScaledVector(RIGHT, -dx / this.pixels).addScaledVector(NORTH, dy / this.pixels / PITCH);
    this.place();
  }
  place() {
    const limit = (axis, most) => Math.min(most, Math.max(-most, this.focus.dot(axis)));
    const x = limit(RIGHT, 44), y = limit(NORTH, 42);
    this.focus.set(0, 0, 0).addScaledVector(RIGHT, x).addScaledVector(NORTH, y);
    this.camera.position.copy(this.focus).addScaledVector(BACK, 120).addScaledVector(RIGHT, this.zoom * this.side);
    Object.assign(this.camera, { top: this.zoom, bottom: -this.zoom, right: this.zoom * this.aspect, left: -this.zoom * this.aspect });
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.moved = true;
  }

  // Zooms out until every branch is visible.
  showAll() {
    this.saved ??= { focus: this.focus.clone(), zoom: this.zoom };
    const xs = this.places.map(p => p.home.dot(RIGHT)), ys = this.places.map(p => p.home.dot(UP));
    const middle = list => (Math.min(...list) + Math.max(...list)) / 2, half = list => (Math.max(...list) - Math.min(...list)) / 2;
    this.zoom = Math.max(half(ys) + 12, (half(xs) + (this.side ? 12 : 7)) / this.aspect);
    this.focus.set(0, 0, 0).addScaledVector(RIGHT, middle(xs) - this.zoom * this.side).addScaledVector(NORTH, middle(ys) / NORTH.dot(UP));
    this.place();
  }
  restoreView() {
    if (!this.saved) return;
    this.focus.copy(this.saved.focus);
    this.zoom = this.saved.zoom;
    this.saved = null;
    this.place();
  }

  // Where a point above a branch or a resource appears on the page.
  project(point, height = 0) {
    const x = point.x - this.camera.position.x, y = point.y + height - this.camera.position.y, z = point.z - this.camera.position.z;
    return {
      x: this.width / 2 + (x * RIGHT.x + z * RIGHT.z) * this.pixels,
      y: this.height / 2 - (x * UP.x + y * UP.y + z * UP.z) * this.pixels
    };
  }
  home(index, height) { return this.project(this.places[index].home, height); }

  // The branch whose tree is under the cursor, or -1.
  pick(x, y) {
    let best = -1, nearest = 2.2 * this.pixels;
    this.places.forEach((place, i) => {
      const low = this.home(i, 1.9), high = this.home(i, 2.7);
      const away = Math.hypot(x - low.x, y - Math.min(low.y, Math.max(high.y, y)));
      if (away < nearest) { nearest = away; best = i; }
    });
    return best;
  }

  // The worker under the cursor: { index, figure }, or null.
  pickWorker(x, y, touch) {
    let best = null, nearest = Math.max(touch ? 24 : 12, .8 * this.pixels);
    this.places.forEach((place, index) => {
      for (const figure of place.crew) {
        if (!figure.body.visible) continue;
        const point = this.project(figure.body.position, .75), away = Math.hypot(x - point.x, y - point.y);
        if (away < nearest) { nearest = away; best = { index, figure }; }
      }
    });
    return best;
  }
  // The material of one branch under the cursor, or null.
  pickItem(index, x, y) {
    let best = null, nearest = Math.max(26, 1.5 * this.pixels);
    for (const node of this.places[index].nodes) {
      const point = this.project(node.point, .8), away = Math.hypot(x - point.x, y - point.y);
      if (away < nearest) { nearest = away; best = node.item; }
    }
    return best;
  }
  // The island under the cursor, or -1.
  pickIsland(x, y) {
    const away = this.places.map((_, i) => { const p = this.home(i, 0); return Math.hypot(x - p.x, (y - p.y) / PITCH) / this.pixels; });
    const nearest = Math.min(...away);
    return nearest < 7.5 ? away.indexOf(nearest) : -1;
  }
  // A worker of this branch who is standing still.
  idle(index, except = null) {
    return this.places[index].crew.find(f => f !== except && !f.trip && f.body.visible) ?? null;
  }

  // World -----------------------------------------------------------------

  setWorld(world) {
    this.world = world;
    this.launchTime = 0;
    if (this.express) this.#show(this.express, false);
    this.contacting = this.chosen = this.sent = null;
    for (const effect of [this.sparks, this.motes, this.puffs, this.glints, this.gifts]) effect?.clear();
    for (const place of this.places) {
      for (const worker of [...place.crew, ...place.flyers]) {
        this.scene.remove(worker.body, worker.shadow);
        for (const mesh of [worker.person, worker.sleigh, worker.cargo, worker.shadow]) mesh.material.dispose();
      }
      place.crew = [];
      place.flyers = [];
      place.party = CELEBRATION;
      for (const light of place.lights ?? []) light.userData.grow = 0;
    }
  }
  celebrate(branch) {
    const place = this.places[branch.stage - 1];
    // When wishes finish close together, let the current celebration end first.
    if (place.party < CELEBRATION) return;
    place.party = 0;
    if (this.calm) return;
    this.gifts?.burst(place.home);
    for (let i = 0; i < 34; i++) {
      const angle = Math.random() * Math.PI * 2, out = 1 + Math.random() * 3.5;
      this.sparks.add({ at: place.home.clone().setY(2.6), speed: new THREE.Vector3(Math.cos(angle) * out, 1.5 + Math.random() * 4, Math.sin(angle) * out),
        life: 1 + Math.random() * .8, size: .35 + Math.random() * .35, color: SPARKS[i % 5], fall: 5, spin: 3 });
    }
  }

  #tints() {
    const sender = this.contacting;
    this.world.branches.forEach((branch, i) => {
      const place = this.places[i], asleep = branch.unlocked ? WHITE : LOCKED;
      place.picture.material.color.copy(asleep);
      const target = sender && branch !== sender && branch.unlocked;
      place.treeMesh?.material.color.copy(sender ? (target ? CHOSEN : DIM) : asleep);
      for (const { item, mesh } of place.nodes)
        mesh.material.color.copy(!sender ? asleep : target && this.world.missingForRequest(sender, item) > 0 ? NEEDED : ASLEEP);
      place.scenery?.material.color.copy(sender ? (target ? WHITE : SHADE) : asleep);
    });
  }

  #hire(place) {
    const body = new THREE.Group();
    body.position.copy(place.home);
    this.scene.add(body);
    const worker = { body, seed: Math.random(), step: 0, offset: new THREE.Vector3(), trip: null, last: 0, right: false };
    worker.shadow = this.#picture(this.glow, -5);
    worker.shadow.quaternion.copy(FLAT);
    worker.person = this.#picture(this.texture(`people/santa${1 + Math.floor(Math.random() * 4)}.webp`), 0, body);
    // Dye only saturated red fabric, leaving faces and snow trim untouched.
    worker.coat = { value: COATS[0] };
    worker.person.material.onBeforeCompile = shader => {
      shader.uniforms.coat = worker.coat;
      shader.fragmentShader = 'uniform vec3 coat;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        if (coat.g < 0.99 && vMapUv.y < 0.61) {
          vec3 c = sampledDiffuseColor.rgb;
          float fabric = smoothstep(0.12, 0.36, c.r - max(c.g,c.b));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * coat * c.r, fabric);
        }`);
    };
    worker.sleigh = this.#picture(this.texture('people/sleigh.webp'), 1, body);
    worker.sleigh.visible = false;
    worker.cargo = this.#picture(this.texture('items/acorn.webp'), 4, body);
    worker.cargo.visible = false;
    worker.cargo.quaternion.copy(FACING);
    worker.cargo.position.y = 1.75;
    return worker;
  }

  #pose(worker, ground, height, stretch, lean) {
    const flip = worker.right ? -1 : 1;
    worker.body.position.copy(ground);
    worker.body.position.y += height;
    worker.body.scale.set(2 - stretch, stretch, 2 - stretch);
    const outfit = this.world.outfit;
    worker.coat.value = COATS[outfit];
    if (this.hats && outfit && !worker.hat) {
      worker.hat = new THREE.Mesh(this.hats[outfit], this.villageMaterial);
      worker.hat.scale.setScalar(.8);
      worker.hat.position.copy(UP).multiplyScalar(.48).addScaledVector(BACK,.18);
      worker.hat.position.y += .75;
      worker.body.add(worker.hat);
    }
    if (worker.hat) {
      worker.hat.visible = !!outfit;
      if (outfit) worker.hat.geometry = this.hats[outfit];
    }
    if (worker.sleigh.visible && this.deer && !worker.deer) {
      worker.deer = new THREE.Mesh(this.deer, this.villageMaterial);
      worker.body.add(worker.deer);
    }
    if (worker.deer) {
      worker.deer.visible = worker.sleigh.visible && !this.contacting;
      const stride = this.calm ? 0 : Math.sin(worker.step * 1.8);
      worker.deer.position.copy(RIGHT).multiplyScalar(-flip*1.38);
      worker.deer.position.y = .18 + stride*.09;
      worker.deer.rotation.set(0, -Math.PI/4 + (worker.right ? 0 : Math.PI), stride*.12);
      worker.deer.scale.setScalar(.88);
    }
    for (const [mesh, width, tall, drop] of [[worker.person, 1.08, 1.44, 0], [worker.sleigh, 1.5, 1.5, .42]]) {
      mesh.quaternion.copy(FACING);
      mesh.rotateZ(lean * Math.PI / 180);
      mesh.position.set(0, .75, 0).addScaledVector(UP, -drop);
      mesh.scale.set(width * flip, tall, 1);
    }
    // The shadow stays on the ground and becomes smaller as the worker rises.
    const size = 1 - Math.min(.45, height * .6);
    worker.shadow.position.copy(ground);
    worker.shadow.position.y += .13;
    worker.shadow.scale.set(1.05 * size, .75 * size, 1);
    worker.shadow.material.color.setRGB(.1, .16, .28, THREE.SRGBColorSpace);
    worker.shadow.material.opacity = .42 * size;
  }

  #show(worker, visible) {
    worker.body.visible = worker.shadow.visible = visible;
  }

  // Fly across the current view once when the player closes a full sleigh.
  // The special courier is decorative and never occupies a branch's worker slot.
  launchSleigh() {
    if (this.calm) return;
    const worker = this.express ??= this.#hire(this.places[0]);
    worker.sleigh.visible = worker.right = true;
    worker.person.renderOrder = 2;
    this.launchTime = 4;
  }
  #flySleigh(step) {
    if (!this.launchTime) return;
    const worker = this.express;
    this.launchTime = this.calm ? 0 : Math.max(0, this.launchTime - step);
    this.#show(worker, this.launchTime > 0 && !this.contacting);
    if (!worker.body.visible) return;
    const t = 1 - this.launchTime / 4, arc = Math.sin(t * Math.PI);
    const ground = this.focus.clone().addScaledVector(RIGHT, this.zoom * (this.side + this.aspect * (2.4 * t - 1.2)));
    worker.step += step * 5;
    this.#pose(worker, ground, this.zoom * (.24 + .31 * arc), 1, 9 * Math.cos(t * Math.PI));
    worker.body.scale.setScalar(Math.max(1.3, this.zoom * .16));
    if (step > 0) this.sparks.add({ at: worker.body.position.clone(), life: .85, size: .48, color: STAR, spin: 3, fall: 2 });
  }

  #animateCrew(branch, place, step) {
    const wanted = branch.unlocked ? branch.workers : 0;
    while (place.crew.length < wanted) place.crew.push(this.#hire(place));
    if (wanted && place.crew[0].leader !== branch.leader) {
      place.crew[0].leader = branch.leader;
      place.crew[0].person.material.map = this.texture(`people/santa${branch.leader+1}.webp`);
    }
    const radios = branch.jobs.filter(job => job.role === ROLES.radio), trips = branch.jobs.filter(job => job.role !== ROLES.radio);
    for (const worker of place.crew) if (worker.trip && !trips.includes(worker.trip)) {
      worker.trip = null;
      worker.sleigh.visible = false;
    }
    for (const trip of trips) {
      if (place.crew.some(worker => worker.trip === trip)) continue;
      const ordered = trip.byHand && place.crew.includes(this.sent) && !this.sent.trip ? this.sent : null;
      const free = ordered ?? place.crew.findLast(worker => !worker.trip && worker !== this.chosen) ?? place.crew.findLast(worker => !worker.trip);
      if (!free) continue;
      if (ordered) this.sent = null;
      free.trip = trip;
      free.last = trip.progress;
      free.offset.copy(free.body.position).sub(this.#ground(trip.position));
      free.offset.y = 0;
      free.sleigh.visible = trip.role === ROLES.delivery;
      free.person.renderOrder = free.sleigh.visible ? 2 : 0;
      const art = `items/${ITEM_KEYS[ITEMS.indexOf(trip.item)]}.webp`;
      free.cargo.material.map = this.texture(art);
      this.#whenLoaded(art, image => {
        const unit = .72 / Math.max(image.width, image.height);
        free.cargo.scale.set(image.width * unit, image.height * unit, 1);
      });
    }
    let talking = radios.length;
    for (let i = place.crew.length - 1; i >= 0; i--) {
      const worker = place.crew[i];
      let visible = i < wanted;
      // A worker who visits another branch is drawn below.
      if (visible && !worker.trip && talking > 0) { talking--; visible = false; }
      this.#show(worker, visible);
      if (!visible) continue;
      if (worker.trip) this.#travel(worker, step);
      else this.#rest(worker, place, i, step);
      const tint = this.contacting ? ASLEEP : WHITE;
      worker.person.material.color.copy(tint);
      worker.sleigh.material.color.copy(tint);
    }
    while (place.flyers.length < radios.length) place.flyers.push(this.#hire(place));
    place.flyers.forEach((worker, i) => {
      this.#show(worker, i < radios.length);
      if (i >= radios.length) return;
      const radio = radios[i], ground = this.#ground(radio.position);
      const side = ground.clone().sub(worker.body.position).dot(RIGHT);
      if (Math.abs(side) > .0001) worker.right = side > 0;
      worker.sleigh.visible = true;
      worker.person.renderOrder = 2;
      worker.step += step * 4;
      this.#pose(worker, ground, radio.height, 1, Math.sin(worker.step) * 3);
      // Messengers leave the same trail while they fly.
      if (!this.calm && !this.contacting && step > 0 && radio.height > .05 && Math.random() < step * 14)
        this.sparks.add({ at: worker.body.position.clone().addScaledVector(RIGHT, worker.right ? -.7 : .7).addScaledVector(UP, .3),
          life: 1.1, size: .34, color: TRAIL[Math.random() * 3 | 0], spin: 2 });
    });
  }

  #ground(position) { return new THREE.Vector3(position.x, 0, -position.z); }

  // Steps follow the distance walked, so workers stand still whenever the game waits.
  #travel(worker, step) {
    const { trip } = worker, moving = trip.progress !== worker.last;
    worker.last = trip.progress;
    worker.offset.multiplyScalar(Math.exp(-8 * step));
    const ground = this.#ground(trip.position).add(worker.offset), travelled = ground.clone().sub(worker.body.position);
    travelled.y = 0;
    if (moving) worker.step += Math.min(trip.gathering ? 9 * step : travelled.length() * 4.2, 15 * step);
    const side = travelled.dot(RIGHT);
    if (Math.abs(side) > .0001) worker.right = side > 0;
    const wave = Math.sin(worker.step + worker.seed * 6), hop = Math.abs(wave);
    if (trip.role === ROLES.delivery) this.#pose(worker, ground, .4 + 2.1*Math.abs(Math.sin(trip.progress*2*Math.PI)) + (this.calm ? 0 : wave*.08), 1, this.calm ? 0 : wave*3);
    else if (trip.gathering) this.#pose(worker, ground, 0, .9 + hop * .16, 0);
    else this.#pose(worker, ground, hop * .16, .93 + Math.min(1, hop * 2.5) * .09, wave * 6);
    worker.cargo.visible = trip.carrying && !this.contacting;
    if (this.calm || this.contacting || !moving || step <= 0) return;
    if (trip.role === ROLES.delivery) {
      if (Math.random() < step * 16)
        this.sparks.add({ at: worker.body.position.clone().addScaledVector(RIGHT, worker.right ? -.7 : .7).addScaledVector(UP, .25 + Math.random() * .35),
          speed: new THREE.Vector3(0, .25, 0), life: 1.1, size: .34 + Math.random() * .24, color: TRAIL[Math.random() * 3 | 0], spin: 2 });
    } else if (trip.gathering && Math.random() < step * 5) {
      this.puffs.add({ at: ground.clone().addScaledVector(RIGHT, (Math.random() - .5) * 1.1).setY(.25),
        speed: new THREE.Vector3(0, .9, 0), life: .7, size: .5, color: CLOUD });
    }
  }

  #rest(worker, place, index, step) {
    // Stand on both sides of the tree, slightly in front of it.
    const pair = Math.floor(index / 2), distance = 2.25 + pair * .95;
    const home = place.home.clone().addScaledVector(RIGHT, index % 2 ? distance : -distance).addScaledVector(NORTH, pair % 2 ? -1.15 : -.5);
    worker.offset.copy(worker.body.position).sub(home);
    worker.offset.y = 0;
    worker.offset.multiplyScalar(Math.exp(-7 * step));
    worker.cargo.visible = false;
    worker.person.renderOrder = 0;
    worker.right = index % 2 === 0;
    const time = this.time + worker.seed * 40, sway = Math.sin(time * 1.7);
    const pause = 5 + worker.seed * 4, moment = (time % pause) / .45, party = place.party / CELEBRATION;
    let height = moment < 1 ? Math.sin(moment * Math.PI) * .22 : 0;
    if (party < 1) height = Math.abs(Math.sin(party * Math.PI * 3 + worker.seed * .6)) * .55 * (1 - party);
    this.#pose(worker, home.add(worker.offset), height, 1 + sway * .015, sway * 2.5);
  }

  #animateParty(place, step) {
    place.party = Math.min(CELEBRATION, place.party + step);
    const t = place.party / CELEBRATION, show = t < 1 && !this.contacting;
    const bounce = show ? Math.sin(t * Math.PI * 4) * .09 * (1 - t) : 0;
    place.tree.scale.set(1 - bounce * .6, 1 + bounce, 1 - bounce * .6);
    place.marks.forEach((mark, i) => {
      mark.visible = show;
      if (!show) return;
      const side = i - (MARKS - 1) / 2;
      mark.position.copy(place.home).addScaledVector(RIGHT, side * (.55 + t * .45)).addScaledVector(BACK, 4);
      mark.position.y += 2.4 + t * (2.2 + .5 * (i % 3));
      mark.scale.setScalar(.62 * Math.min(1, t * 6));
      mark.material.color.copy(i % 2 ? STAR : HEART);
      mark.material.opacity = Math.min(1, (1 - t) * 2.5);
    });
  }

  // step is the time that passed, or 0 while the game waits.
  render(step) {
    this.time += step;
    this.#flySleigh(step);
    this.#tints();
    this.#animateRoutes();
    this.#animateWeather();
    this.#ambient(step);
    this.places.forEach((place, i) => {
      this.#village(this.world.branches[i], place);
      this.#animateParty(place, step);
      this.#animateLights(this.world.branches[i], place, step);
      this.#animateCrew(this.world.branches[i], place, step);
    });
    this.ring.visible = !!this.chosen?.body.visible && !this.contacting;
    if (this.ring.visible) {
      this.ring.position.copy(this.chosen.shadow.position);
      this.ring.scale.setScalar(1.75 + Math.sin(performance.now() / 180) * .08);
    }
    this.renderer.render(this.scene, this.camera);
  }
}
