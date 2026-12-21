// Small moving things: sparkles, falling leaves and petals, gifts that fly out of a tree.
// All sparkles of one shape are drawn in one go, and old ones are used again, so phones stay fast.
import * as THREE from '../vendor/three.module.min.js';

export class Particles {
  constructor(scene, camera, texture, most, order, square) {
    this.mesh = new THREE.InstancedMesh(square, new THREE.MeshBasicMaterial({
      map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide }), most);
    this.mesh.renderOrder = order;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.facing = camera;
    this.most = most;
    this.live = [];
    this.matrix = new THREE.Matrix4();
    this.spin = new THREE.Quaternion();
    this.turn = new THREE.Quaternion();
    this.size = new THREE.Vector3();
    this.spot = new THREE.Vector3();
    this.ahead = new THREE.Vector3(0, 0, 1);
  }

  // life in seconds; speed is a Vector3; fall pulls down; sway moves from side to side; grow makes it swell and shrink.
  add({ at, speed, life = 1, size = .2, color, fall = 0, sway = 0, spin = 0 }) {
    if (this.live.length >= this.most) this.live.shift();
    this.live.push({ at: at.clone(), speed: speed?.clone() ?? new THREE.Vector3(), life, age: 0, size, color, fall, sway, spin,
      phase: Math.random() * Math.PI * 2 });
  }

  clear() { this.live.length = 0; this.mesh.count = 0; }

  update(step) {
    const { mesh } = this;
    let n = 0;
    this.live = this.live.filter(p => (p.age += step) < p.life);
    for (const p of this.live) {
      p.speed.y -= p.fall * step;
      p.at.addScaledVector(p.speed, step);
      const t = p.age / p.life, side = p.sway * Math.sin(p.age * 2.2 + p.phase);
      this.spot.copy(p.at);
      this.spot.x += side * .7;
      this.spot.z += side * .7;
      // Comes in quickly and goes out slowly.
      const size = p.size * Math.min(1, t * 6) * Math.min(1, (1 - t) * 2.2);
      this.turn.copy(this.facing).multiply(this.spin.setFromAxisAngle(this.ahead, p.phase + p.age * p.spin));
      mesh.setMatrixAt(n, this.matrix.compose(this.spot, this.turn, this.size.setScalar(Math.max(.001, size))));
      mesh.setColorAt(n++, p.color);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}

// Presents that jump out of a tree when a wish is finished.
export class GiftBurst {
  constructor(scene, models, material) {
    this.pool = Array.from({ length: 24 }, (_, i) => {
      const mesh = new THREE.Mesh(models[['gift_red', 'gift_blue', 'gift_gold', 'gift_mint'][i % 4]].geometry, material);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, speed: new THREE.Vector3(), age: 9, turn: 0 };
    });
    this.next = 0;
  }

  burst(home, count = 8) {
    for (let i = 0; i < count; i++) {
      const gift = this.pool[this.next = (this.next + 1) % this.pool.length];
      const angle = i / count * Math.PI * 2 + Math.random() * .5, out = 2 + Math.random() * 1.6;
      gift.mesh.position.set(home.x, 2.4, home.z);
      gift.speed.set(Math.cos(angle) * out, 3.6 + Math.random() * 2.2, Math.sin(angle) * out);
      gift.age = 0;
      gift.turn = (Math.random() - .5) * 9;
      gift.mesh.visible = true;
    }
  }

  clear() { for (const gift of this.pool) { gift.mesh.visible = false; gift.age = 9; } }

  update(step) {
    for (const gift of this.pool) {
      if (!gift.mesh.visible) continue;
      gift.age += step;
      gift.speed.y -= 11 * step;
      gift.mesh.position.addScaledVector(gift.speed, step);
      // One small bounce on the ground, then they fade away by shrinking.
      if (gift.mesh.position.y < .1 && gift.speed.y < 0) {
        gift.mesh.position.y = .1;
        gift.speed.set(gift.speed.x * .45, -gift.speed.y * .35, gift.speed.z * .45);
        gift.turn *= .4;
      }
      gift.mesh.rotation.y += gift.turn * step;
      gift.mesh.rotation.z = gift.mesh.position.y > .15 ? gift.mesh.rotation.z + gift.turn * step * .5 : 0;
      gift.mesh.scale.setScalar(1.25 * Math.min(1, gift.age * 6) * Math.max(0, Math.min(1, (2.1 - gift.age) * 2.5)));
      if (gift.age > 2.1) gift.mesh.visible = false;
    }
  }
}
