import test from 'node:test';
import assert from 'node:assert/strict';
import { World, seeded } from '../js/world.js';
import { journalLines } from '../js/journal-text.js';

const restore = w => World.restore(JSON.parse(JSON.stringify(w.capture())));
const at = (w, day) => { w.elapsed = (w.rotation + day / 365) * w.yearSeconds; };

// Place the calendar between events, without adding any artificial inventory.
function story(year, day, difficulty = 1) {
  const w = new World(difficulty, seeded(15));
  w.rotation = w.deadlinesProcessed = year - 1;
  at(w, day);
  w.nextArrival = w.nextUnlock = Infinity;
  w.nextVacation = year * w.yearSeconds;
  w.coming = [];
  for (const b of w.branches) {
    b.unlocked = b.stage <= year;
    b.missions = [];
  }
  return w;
}
function stock(w, b, n = 1) {
  for (let i = 0; i < n; i++) b.deposit(w.campaign.specialty(b), b.stage);
}

test('seasonal supply changes the specialty bonus only, even on Hard', () => {
  assert.equal(new World().campaign.forecast, null);
  for (const difficulty of [0,1,2]) {
    const w = story(2, 211, difficulty), c = w.campaign, [a,b] = w.branches;
    const item = c.specialty(a);
    assert.equal(c.forecast.active, false);
    assert.equal(c.harvest(a,item), .8);
    at(w,212);
    assert.equal(c.forecast.active,true);
    assert.equal(c.harvest(a,item), [.9,.95,1][difficulty]);
    assert.equal(c.harvest(b,c.specialty(b)),.8);
    assert.equal(c.harvest(a,a.items[0]),1);
    assert.equal(w.gatherByHand(a,item),'');
    assert.ok(a.jobs[0].work <= a.harvestSeconds + 1e-6);
    w.advance(15);
    assert.equal(a.stock(item),1);
    assert.equal(w.trust,5);
    at(w,273);
    assert.equal(c.forecast,null);
    assert.equal(c.harvest(a,item),.8);
  }
});

test('a job started before August keeps the original travel and work times on reload', () => {
  const w = story(2,211), c = w.campaign, [a] = w.branches;
  a.lifetimeCompleted = 8;
  assert.equal(w.gatherByHand(a,c.specialty(a)),'');
  const job = a.jobs[0];
  w.advance(1);
  assert.ok(c.forecast.active);
  assert.ok(c.learn('tools') && c.learn('boots'));
  const resumed = restore(w).branches[0].jobs[0];
  assert.equal(resumed.work, job.work);
  assert.equal(resumed.travel, job.travel);
  assert.ok(Math.abs(resumed.progress - job.progress) < 1e-6);
});

test('story decisions are ordered and persistent with four distinct endings', () => {
  assert.equal(new World().campaign.choose('pantry'),false);
  const endings = new Set();
  for (const first of ['bazaar','pantry']) for (const second of ['lantern','feast']) {
    const w = story(2,221), c = w.campaign;
    assert.equal(c.choose(second),false);
    assert.ok(c.choose(first));
    assert.equal(c.limit,first === 'pantry' ? 3 : 2);
    assert.equal(c.forecast === null,first === 'pantry');
    assert.equal(c.choose(second),false);
    w.rotation = w.deadlinesProcessed = 3;
    at(w,90);
    assert.ok(c.choose(second));
    const saved = restore(w).campaign;
    assert.equal(saved.choose(first),false);
    assert.equal(saved.flight,second === 'lantern' ? 1.15 : 1);
    assert.equal(saved.pay,second === 'feast' ? 1.15 : 1);
    assert.ok(journalLines[saved.ending]);
    endings.add(saved.ending);
  }
  assert.equal(endings.size,4);
});

test('trades obey storage, unlocks and yearly quotas; a trade can finish a wish', () => {
  const w = story(2, 5), c = w.campaign, [a,b,locked] = w.branches;
  c.choose('bazaar');
  stock(w,a,3);
  assert.equal(w.trade(a,locked),false);
  assert.equal(w.trade(a,a),false);
  stock(w,b,b.storage-1);
  assert.equal(w.gatherByHand(b,c.specialty(b)),'');
  assert.equal(w.trade(a,b),false);
  assert.equal(c.remaining,2);
  b.stocked.clear();
  assert.ok(w.trade(a,b));
  assert.equal(b.stock(c.specialty(b)),1);
  assert.equal(w.gold,30);
  const resumed = restore(w), [giver,recipient] = resumed.branches;
  const wish = { spec:{ id:'test', required:[c.specialty(b),c.specialty(b)] }, accepted:true };
  recipient.missions.push(wish);
  assert.ok(resumed.trade(giver,recipient));
  assert.ok(wish.complete);
  assert.equal(resumed.campaign.remaining,0);
  assert.equal(resumed.trade(giver,recipient),false);
  assert.equal(giver.stock(c.specialty(a)),1);
  assert.ok(resumed.totalEarned > 60);
  resumed.yearPending = true;
  assert.equal(resumed.trade(giver,recipient),false);
  resumed.rotation = 2;
  at(resumed,1);
  resumed.yearPending = false;
  assert.equal(resumed.campaign.remaining,2);
});

test('trade and sleigh protect active wishes and radio orders before and after dispatch', () => {
  const w = story(8, 300), c = w.campaign, [a,b] = w.branches;
  const item = c.specialty(a);
  stock(w,a,2);
  for (const branch of [a,b]) branch.missions = [{ spec:{ required:[item,a.items[0]] }, accepted:true }];
  assert.ok(w.request(b,a));
  assert.equal(c.surplus(a),0);
  assert.equal(w.trade(a,b),false);
  assert.equal(w.pack(a),false);
  for (const o of w.orders) o.signal.received = true;
  assert.equal(c.surplus(a),0);
  a.deposit(a.items[0],a.stage);
  assert.equal(w.dispatchReadyDeliveries(a),1);
  assert.equal(c.surplus(a),0);
  stock(w,a);
  assert.equal(c.surplus(a),1);
  assert.ok(w.pack(a));
  assert.equal(a.stock(item),1);
});

test('milestones and prerequisites limit Santa to four skills; timing and pay match', () => {
  const w = story(2, 50), c = w.campaign, [b] = w.branches;
  assert.equal(c.learn('tools'),false);
  b.lifetimeCompleted = 1;
  assert.equal(c.learn('boots'),false);
  assert.ok(c.learn('tools'));
  assert.equal(c.learn('coins'),false);
  b.lifetimeCompleted = 55;
  assert.equal(c.learn('tools'),false);
  for (const id of ['boots','coins','ribbon']) assert.ok(c.learn(id));
  assert.equal(c.points,0);
  assert.equal(c.learn('sails'),false);
  const resumed = restore(w), a = resumed.branches[0];
  assert.deepEqual(resumed.campaign.skills,c.skills);
  assert.equal(resumed.bonusPay,3);
  const wish = new World().branches[0].missions[0];
  assert.equal(resumed.reward(a,{...wish,extra:true}), Math.round(new World().reward(b,wish)*3*1.1));
  assert.equal(resumed.gatherByHand(a,a.items[0]),'');
  assert.equal(a.jobs[0].work, Math.fround(a.harvestSeconds*.85));
  assert.equal(resumed.upgradeValues(a,4)[0],a.groundSpeed*1.25);
});

test('compass counters a storm on a real flight and stacks with the lighthouse', () => {
  const w = story(4, 50), c = w.campaign, [a,b] = w.branches;
  w.events = [{ kind:'storm', branch:1, from:0, to:1000, told:2 }];
  c.choose('pantry');
  c.choose('lantern');
  a.lifetimeCompleted = 8;
  c.learn('sails');
  c.learn('compass');
  a.missions = [{ spec:{ required:[b.items[0]] }, accepted:true }];
  assert.ok(w.request(a,b));
  assert.equal(a.jobs[0].speed,Math.fround(a.flightSpeed*1.15*1.2));
});

test('letters require a visit after progress; sleigh lights once and persists through reload', () => {
  let w = story(8,272);
  assert.equal(w.campaign.discover(0),false);
  for (const [i,b] of w.branches.entries()) {
    if (i === 0) b.upgrades[0]++;
    else b.lifetimeCompleted++;
    assert.ok(w.campaign.discover(i));
    assert.equal(w.campaign.discover(i),false);
    stock(w,b,2);
    assert.equal(w.pack(b),false);
  }
  at(w,273);
  assert.equal(w.campaign.daysLeft,85);
  for (const b of w.branches.slice(0,4)) assert.ok(w.pack(b));
  w = restore(w);
  assert.equal(w.gold,0);
  assert.equal(w.pack(w.branches[0]),false);
  at(w,357);
  for (const b of w.branches.slice(4)) assert.ok(w.pack(b));
  w = restore(w);
  assert.equal(w.campaign.ending,'end_secret');
  assert.equal(w.totalEarned,300);
  assert.equal(w.pack(w.branches[5]),false);
  assert.equal(w.gold,300);
  assert.ok(w.branches.every(b => w.campaign.surplus(b) === 1));
});

test('missing Christmas Eve cannot consume stock, deduct trust or block the normal win', () => {
  const w = story(8,358);
  stock(w,w.branches[0]);
  assert.equal(w.pack(w.branches[0]),false);
  w.advance(10);
  assert.equal(w.trust,5);
  assert.equal(w.cleared,true);
  assert.equal(w.campaign.ending,'end_win');
});

test('older saves and malformed optional fields cannot duplicate skills, letters or gifts', () => {
  const old = new World().capture();
  delete old.web.campaign;
  assert.equal(World.restore(old).campaign.points,0);
  for (const mode of ['short','daily']) {
    const w = new World(1,seeded(8),mode);
    assert.equal(restore(w).campaign,null);
    assert.equal(w.trade(...w.branches),false);
    assert.equal(w.pack(w.branches[0]),false);
  }
  const w = story(8,300);
  w.branches[0].lifetimeCompleted = 1;
  const save = w.capture();
  save.web.campaign = {choices:['feast'],trades:[0,0,0,0,0,0,0,-3],pages:[0,1,0,11],skills:['boots','tools','tools','coins'],packed:[1,1,7]};
  const c = World.restore(save).campaign;
  assert.deepEqual(c.choices,[]);
  assert.deepEqual(c.skills,['tools']);
  assert.deepEqual(c.pages,[0]);
  assert.deepEqual(c.packed,[1]);
  assert.equal(c.remaining,2);
});

test('journal translations have all five languages and matching placeholders', () => {
  const fields = str => str.match(/\{\d\}/g)?.sort() ?? [];
  for (const [key,row] of Object.entries(journalLines)) {
    assert.equal(row.length,5,key);
    for (const value of row) {
      assert.ok(value.trim(),key);
      assert.deepEqual(fields(value),fields(row[3]),key);
    }
  }
});

test('ordinary play can ignore all seven supply forecasts and skip the finale', () => {
  const w = new World(1,seeded(3)), seasons = new Set();
  for (let tick = 0; tick < 2100 && !w.over; tick++) {
    w.advanceVacation(30);
    if (w.cardOffer) w.pickCard(w.cardOffer[0]);
    if (w.campaign.forecast?.active) seasons.add(w.year);
    for (const b of w.branches.filter(b => b.unlocked)) {
      if (tick % 6 === 0) { w.askAll(b); w.bringAll(b); }
      if (tick % 25 === 0) for (const type of [2,0,5,4,6]) if (b.level(type) < 2) w.upgrade(b,type);
    }
    w.advance(1);
  }
  assert.equal(seasons.size,7);
  assert.ok(w.cleared);
  assert.equal(w.trust,5);
  assert.equal(w.lifetimeFailed,0);
  assert.equal(w.campaign.complete,false);
});
