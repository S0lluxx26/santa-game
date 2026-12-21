import test from 'node:test';
import assert from 'node:assert/strict';
import { World, seeded } from '../js/world.js';

const restore = world => World.restore(JSON.parse(JSON.stringify(world.capture())));

test('wish card uses the spare worker once and respects pending trips on reload', () => {
  const game = new World(1, seeded(17));
  const branch = game.branches[0], wish = branch.missions[0];
  assert.equal(game.gatherChoice(branch, wish), null);
  game.advance(.1);
  assert.equal(branch.free, 1);
  const item = game.gatherChoice(branch, wish);
  assert.ok(item);
  assert.equal(game.gatherByHand(branch, item), '');
  assert.equal(game.gatherChoice(branch, wish), null);
  const resumed = restore(game);
  const island = resumed.branches[0];
  assert.equal(resumed.gatherChoice(island, island.missions[0]), null);
  resumed.advance(10);
  assert.equal(resumed.lifetimeCompleted, 1);
  assert.equal(island.stock(item), 0);
});

for (const mode of ['story', 'short', 'daily']) {
  test(mode + ' unlocks playable islands and survives each New Year reload', () => {
    let w = new World(1, seeded(123), mode);
    const years = mode === 'story' ? [1, 1, 3, 4, 5, 6] : [1, 1, 2, 3, 4];
    const opened = [1];
    for (let tick = 0; !w.over && tick < 2200; tick++) {
      if (w.cardOffer) {
        const offer = [...w.cardOffer];
        w = restore(w);
        assert.deepEqual(w.cardOffer, offer);
        assert.ok(w.pickCard(offer[0]));
      }
      w.advanceVacation(30);
      // Supply all materials to isolate the calendar from player speed.
      for (const b of w.branches) {
        if (b.unlocked && b.stage > opened.length) opened.push(w.year);
        for (const wish of b.missions) {
          if (wish.complete || wish.expired || wish.accepted) continue;
          for (const item of wish.spec.required) {
            const maker = w.producers.get(item);
            assert.ok(maker.unlocked);
            b.deposit(item, maker.stage);
          }
          assert.ok(w.acceptOne(b, wish));
        }
      }
      w.advance(1);
    }
    assert.ok(w.cleared);
    assert.deepEqual(opened, years);
    assert.equal(w.branches.filter(b => b.unlocked).length, years.length);
    assert.equal(w.perfectYears, w.finalYear);
    assert.equal(w.timed, w.lifetimeCompleted);
    assert.equal(w.stars, 3);
  });
}

test('Christmas closes normal and bonus wishes, including after reload', () => {
  const w = new World(1, seeded(42));
  const b = w.branches[0];
  const wish = b.missions[0];
  b.missions.push({ ...wish, extra: true });
  w.nextArrival = Infinity;
  w.nextUnlock = Infinity;
  w.nextVacation = w.yearSeconds;
  w.elapsed = w.yearSeconds * 359 / 365 - .01;
  w.advance(.02);
  assert.equal(w.report.failed, 1);
  for (const game of [w, restore(w)]) {
    const branch = game.branches[0];
    assert.equal(branch.waiting, 0);
    assert.equal(branch.acceptedCount, 0);
    assert.equal(game.acceptOne(branch, branch.missions[1]), false);
    for (const item of wish.spec.required) branch.deposit(item, 1);
    game.advance(3);
    assert.equal(game.totalEarned, 0);
    assert.equal(game.timed, 1);
    assert.equal(game.lifetimeCompleted, 0);
  }
});

test('two requests cannot ship the same unit, even with no courier free', () => {
  for (const busy of [true, false]) {
    const w = new World(1, seeded(2));
    const [source, dest] = w.branches;
    dest.unlocked = true;
    const item = source.items[0];
    source.deposit(item, 1);
    for (let i = 0; i < 2; i++) {
      dest.missions.push({ spec: { required: [item] }, accepted: true });
      assert.ok(w.request(dest, source));
      w.orders[i].signal.received = true;
    }
    if (busy) for (const material of source.items) assert.equal(w.gatherByHand(source, material), '');
    assert.equal(w.bringAll(dest), 1);
    assert.equal(w.orders.filter(o => o.queued || o.inTransit).length, 1);
    assert.equal(w.bringAll(dest), 0);
    source.deposit(item, 1);
    assert.equal(w.bringAll(dest), 1);
    assert.equal(source.stock(item), 0);
  }
});
