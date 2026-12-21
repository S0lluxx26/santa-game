import test from 'node:test';
import assert from 'node:assert/strict';
import { World, seeded } from '../js/world.js';

const restore = world => World.restore(JSON.parse(JSON.stringify(world.capture())));

test('one shared route per year trades real stock for faster flights or a heart', () => {
  for (const kind of ['shield','flight']) {
    let w = new World(1, seeded(10));
    assert.equal(w.invitation, null);
    w.advance(100);
    const {from,to,item} = w.invitation;
    from.stocked.clear();
    from.deposit(item, 1);
    assert.equal(w.lightRoute(kind), false);
    from.deposit(item, 1);
    assert.ok(w.lightRoute(kind));
    assert.equal(from.stock(item), 0);
    assert.equal(w.flightBoost, kind === 'flight' ? 1.35 : 1);
    w = restore(w);
    assert.equal(w.invitation.choice, kind);
    assert.equal(w.lightRoute('shield'), false);
    w.elapsed = w.yearSeconds*359/365-.01;
    w.nextVacation = w.yearSeconds;
    w.nextArrival = Infinity;
    for (const b of w.branches) b.missions = [];
    w.branches[0].missions.push({...from.missions[0],complete:false,accepted:true});
    w.advance(.02);
    assert.equal(w.lastFailed,1);
    assert.equal(w.trust,kind === 'shield' ? 5 : 4);
    assert.equal(w.flightBoost,1);
    assert.equal(w.invitation,null);
    w.advance(5);
    assert.equal(w.invitation.from.id,to.id);
    assert.equal(w.invitation.choice,undefined);
    for (const [year, pair] of [[2,[1,3]], [3,[3,4]], [4,[2,5]], [5,[4,6]], [6,[6,1]], [7,[5,2]]]) {
      for (const b of w.branches) b.unlocked = b.stage <= year+1;
      const route = w.routeAt(year);
      assert.deepEqual([route.from.stage,route.to.stage],pair);
      assert.ok(route.from.makes(route.item));
    }
  }
  assert.equal(new World(1, seeded(3), 'daily').invitation,null);
});

test('upgrades build the village, captain stats agree with previews and old saves still work', () => {
  const w = new World(1, seeded(5)), b = w.branches[0];
  w.gold = 3000;
  const base = b.harvestSeconds;
  b.leader = 1;
  assert.equal(b.harvestSeconds, base * .8);
  const next = w.upgradeValues(b, 0)[1];
  for (const [i, type] of [0, 4, 5, 0, 4, 5].entries()) {
    assert.ok(w.upgrade(b, type));
    if (!i) assert.equal(b.harvestSeconds, next);
    assert.equal(b.village, [1,1,2,2,2,3][i]);
  }
  const flight = b.flightSpeed;
  b.leader = 2;
  b.trim = w.outfit = 2;
  const resumed = restore(w);
  assert.equal(resumed.branches[0].flightSpeed, flight * 1.2);
  assert.equal(resumed.branches[0].trim, 2);
  assert.equal(resumed.outfit, 2);
  const old = w.capture();
  delete old.branches[0].leader;
  delete old.branches[0].trim;
  delete old.web.outfit;
  assert.equal(World.restore(old).branches[0].village, 3);
});

test('storm requires supplies, closes once and cannot be reclaimed after reload', () => {
  const w = new World(), b = w.branches[0];
  w.events = [{ kind:'storm', branch:0, from:0, to:20, told:2 }];
  assert.equal(w.rescue(), false);
  b.deposit(b.items[0], 1);
  assert.ok(w.rescue());
  assert.equal(w.gold, 35);
  assert.equal(b.stock(b.items[0]), 0);
  const resumed = restore(w);
  resumed.branches[0].deposit(b.items[0], 1);
  assert.equal(resumed.rescue(), false);
  assert.equal(resumed.eventAt(resumed.branches[0], 'storm'), false);
});

test('daily goal pays once and the forecast golden letter doubles its base reward', () => {
  let w = new World(1, seeded(8), 'daily');
  w.day = 20260101;
  const prizes = [];
  let golden = 0;
  for (let i=0; i<6; i++) {
    if (i) {
      const predicted = w.letters[0];
      if (w.inVacation) w.advanceVacation(30);
      for (let step = 0; step < 3 && w.now < predicted.at; step++) {
        w.advance(predicted.at - w.now);
        w.advanceVacation(30);
      }
      assert.equal(w.now, predicted.at);
      assert.equal(predicted.branch.missions.at(-1).golden, predicted.golden);
    }
    w = restore(w);
    w.on('prize', (name, value) => prizes.push([name,value]));
    const b = w.branches.find(x=>x.offered), wish = b.offered;
    if (wish.golden) {
      golden++;
      assert.equal(w.reward(b,wish), 2*w.reward(b,{...wish,golden:false}));
    }
    for (const item of wish.spec.required) b.deposit(item,w.producers.get(item).stage);
    assert.ok(w.acceptOne(b,wish));
  }
  assert.equal(golden, 1);
  assert.deepEqual(prizes, [['dailyPrize',50]]);
});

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
