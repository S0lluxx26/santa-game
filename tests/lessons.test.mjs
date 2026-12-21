import test from 'node:test';
import assert from 'node:assert/strict';
import { World, seeded } from '../js/world.js';
import { resumeLesson, stockLesson } from '../js/lessons.js';
import { lessonLines } from '../js/lesson-text.js';

function forecast() {
  const world = new World(1, seeded(123));
  const [a, b] = world.branches;
  const [herb, pine] = a.items;
  const snow = b.items[0];
  const letters = [];
  const letter = (...required) => ({ spec: { required } });
  Object.defineProperty(world, 'letters', { value: letters });
  return { world, a, b, herb, pine, snow, letters, letter };
}

test('looking ahead never spends gold, sets a target or advances the random sequence', () => {
  const w = new World(1, seeded(123));
  const before = w.capture();
  const tip = stockLesson(w);
  assert.ok(tip && tip.needed > 0);
  assert.deepEqual(w.capture(), before);
});

test('stock tip counts repeated items, ignores bonus wishes and excludes locked islands', () => {
  const { world, b, herb, pine, snow, letters, letter } = forecast();
  assert.equal(stockLesson(world), null);
  letters.push(letter(herb, pine, pine), letter(snow, snow, snow), { ...letter(herb, herb), extra:true });
  assert.equal(stockLesson(world).item, pine);
  assert.equal(stockLesson(world).count, 2);
  b.unlocked = true;
  assert.equal(stockLesson(world).item, snow);
});

test('stock tip deducts available and inbound stock, protecting current wishes and shipments', () => {
  const { world, a, b, herb, pine, letters, letter } = forecast();
  letters.push(letter(herb, herb, pine));
  a.deposit(herb, a.stage);
  assert.equal(world.gatherByHand(a, herb), '');
  assert.equal(stockLesson(world).item, pine);
  a.deposit(pine, a.stage);
  assert.equal(stockLesson(world), null);
  a.missions = [{ ...letter(herb), accepted:true }];
  assert.equal(stockLesson(world).needed, 1);
  world.orders.push({ source:a, destination:b, item:herb, signal:{} });
  assert.equal(stockLesson(world).needed, 2);
  world.orders.at(-1).inTransit = true;
  assert.equal(stockLesson(world).needed, 1);
});

test('a new suggestion cannot replace a chosen target or repeat one already being kept', () => {
  const { world, a, herb, pine, letters, letter } = forecast();
  letters.push(letter(herb, pine, pine));
  assert.ok(world.setTarget(a, pine, 3));
  assert.equal(stockLesson(world), null);
  a.helpers.store = true;
  assert.equal(stockLesson(world).item, herb);
  assert.equal(a.target(pine), 3);
  assert.ok(world.setTarget(a, herb, 6));
  assert.equal(stockLesson(world), null);
});

test('resume reselects the worker, preserves gathering and only replays a valid first reward', () => {
  const w = new World(1, seeded(123));
  for (const [step, expected] of [[0,0],[1,1],[2,1],[3,3],[4,-1],[-1,-1],[5,-1],['1',-1],[undefined,-1]]) {
    assert.equal(resumeLesson(w, step, false), expected);
  }
  assert.equal(resumeLesson(w, 1, true), -1);
  w.branches[0].lifetimeCompleted = 1;
  assert.equal(resumeLesson(w, 3, false), -1);
  assert.equal(resumeLesson(w, 4, false), 4);
  assert.equal(resumeLesson(w, 4, true), -1);
  w.branches[0].lifetimeCompleted = 2;
  assert.equal(resumeLesson(w, 4, false), -1);
  assert.equal(resumeLesson({ year:2 }, 1, false), -1);
  assert.equal(resumeLesson({ year:1, over:true }, 1, false), -1);
});

test('every lesson has five translations with the same substitutions', () => {
  const tokens = s => (s.match(/\{\d+\}/g) ?? []).sort();
  for (const [key, translations] of Object.entries(lessonLines)) {
    assert.equal(translations.length, 5, key);
    for (const line of translations) {
      assert.ok(line.trim(), key);
      assert.deepEqual(tokens(line), tokens(translations[0]), key);
    }
  }
});
