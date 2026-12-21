// The game rules. They follow PrototypeWorld.cs in the Unity project step by step,
// and saved games use the same format.
import * as data from './data.js';
import { Campaign } from './campaign.js';
import { levels, costs, rules, modes, wishRate, cards, perksOf, events as eventKinds, streak as chain, plan, helpers, helperPrices, HELPER_SECONDS } from './balance.js';

export const FINAL_YEAR = 8;
// The same start number always gives the same game. state() lets a saved game go on exactly.
export function seeded(state) {
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  next.state = () => state;
  return next;
}
// The order matters: saved games store the staff of each role in this order.
export const ROLES = { radio: 0, delivery: 1, gathering: 2 };
export const UPGRADES = { speed: 0, storage: 1, workers: 2, groundSpeed: 4, flightSpeed: 5, wishCapacity: 6 };
const UPGRADE_KEYS = { 0: 'harvestSeconds', 1: 'storage', 2: 'workers', 4: 'groundSpeed', 5: 'flightSpeed', 6: 'wishCapacity' };
export const DIFFICULTY = { easy: 0, normal: 1, hard: 2 };

const WISH_CUTOFF_DAY = 273;      // October 1
// Story year → donor, recipient and donor's material slot (zero based).
const ROUTES = [[0,1,0],[1,0,1],[0,2,1],[2,3,3],[1,4,0],[3,5,2],[5,0,1],[4,1,0]];
const CHRISTMAS_END_DAY = 359;    // December 26
const WARNINGS = [[267, 3], [328, 1]];
const REGIONS_BY_YEAR = [1, 2, 3, 4, 5, 5, 6, 6, 7];
const CATEGORY_WEIGHT = { food: 25, gift: 20, animal: 15, family: 15, play: 15, special: 10 };
const SAVE_VERSION = 1, MOST_TRUST = 5;
// Unity calculates trips with 32-bit numbers. Rounding the same way keeps both versions in step.
const f32 = Math.fround;

const count = (list, test) => list.reduce((n, x) => n + (test(x) ? 1 : 0), 0);
const distance = (a, b) => {
  const x = f32(a.x - b.x), z = f32(a.z - b.z);
  return f32(Math.sqrt(f32(f32(x * x) + f32(z * z))));
};
const lerp = (a, b, t) => {
  t = f32(Math.min(1, Math.max(0, t)));
  const mix = (from, to) => f32(from + f32(f32(to - from) * t));
  return { x: mix(a.x, b.x), z: mix(a.z, b.z) };
};
const half = Math.SQRT1_2;

export function groupItems(required) {
  const groups = new Map();
  for (const name of required) groups.set(name, (groups.get(name) ?? 0) + 1);
  return [...groups];
}

// A worker walks or flies somewhere, works there, and comes back.
// Gatherers hand over at home. Couriers hand over at the destination.
export class Trip {
  constructor(home, role, item, target, work, speed, arrive) {
    this.home = home;
    this.role = role;
    this.item = item;
    this.origin = home.place;
    this.target = target;
    this.work = f32(work);
    this.arrive = arrive;
    this.travel = f32(distance(this.origin, target) / f32(speed));
    this.length = f32(f32(this.travel * 2) + this.work);
    this.elapsed = 0;
    this.position = { ...this.origin };
  }
  get gathering() {
    return this.role === ROLES.gathering && this.elapsed >= this.travel && this.elapsed < f32(this.travel + this.work);
  }
  get carrying() {
    return this.role === ROLES.delivery ? this.elapsed < this.travel : this.elapsed >= f32(this.travel + this.work);
  }
  get done() { return this.elapsed >= this.length; }
  get progress() { return f32(this.elapsed / this.length); }
  resume(progress, timing) {
    // A trip keeps the bonuses it had on departure, even across a season change.
    if (Number.isFinite(timing?.travel) && timing.travel > 0 && timing.travel < 300 &&
        Number.isFinite(timing.work) && timing.work >= 0 && timing.work < 300) {
      this.travel = f32(timing.travel);
      this.work = f32(timing.work);
      this.length = f32(f32(this.travel * 2) + this.work);
    }
    this.elapsed = f32(f32(progress) * this.length);
    this.tick(0);
  }
  tick(seconds) {
    this.elapsed = f32(this.elapsed + seconds);
    const out = f32(this.travel + this.work);
    this.position = this.elapsed <= out ? lerp(this.origin, this.target, this.elapsed / this.travel)
      : lerp(this.target, this.origin, (this.elapsed - out) / this.travel);
    if (this.role === ROLES.delivery ? this.elapsed >= this.travel : this.done) {
      const arrive = this.arrive;
      this.arrive = null;
      arrive?.();
    }
  }
}

// A worker flies to another branch to ask for materials, then flies home.
export class RadioTrip {
  constructor(signal, speed) {
    this.home = signal.requester;
    this.role = ROLES.radio;
    this.signal = signal;
    this.speed = f32(speed);
    this.position = { ...this.home.place };
    this.legStart = this.position;
    this.outbound = true;
    this.done = false;
    this.height = 0;
  }
  tick(seconds) {
    let budget = f32(this.speed * seconds);
    if (this.outbound) {
      const left = this.#move(this.signal.supplier.place, budget);
      if (budget < left) return;
      budget = f32(budget - left);
      this.legStart = this.position;
      this.outbound = false;
      this.signal.received = true;
    }
    const left = this.#move(this.home.place, budget);
    if (budget >= left) this.done = true;
  }
  #move(target, budget) {
    const left = distance(this.position, target);
    this.position = left <= budget || left === 0 ? { ...target } : lerp(this.position, target, budget / left);
    const leg = distance(this.legStart, target);
    const t = leg > 0 ? Math.min(1, Math.max(0, 1 - distance(this.position, target) / leg)) : 1;
    this.height = t > 0 && t < 1 ? Math.sin(t * Math.PI) * 2 : 0;
    return left;
  }
}

export class Branch {
  constructor(spec, stage) {
    this.spec = spec;
    this.id = spec.id;
    this.name = spec.name;
    this.theme = spec.theme;
    this.stage = stage;
    this.place = { x: f32(spec.x), z: f32(spec.z) };
    this.items = spec.items.map(item => item.name);
    this.unlocked = stage === 1;
    this.upgrades = [0, 0, 0, 0, 0, 0, 0];
    this.assigned = [1, 1, 1];
    this.jobs = [];
    this.missions = [];
    this.stocked = new Map();       // item -> list of the stages it was made in
    this.stockVersion = 0;
    this.lifetimeCompleted = 0;
    this.nextNode = 0;
    this.perks = perksOf([]);
    this.helpers = { deliver: false, ask: false, store: false };
    this.leader = 0;
    this.trim = 0;
    this.targets = {};              // material -> how many to keep in stock
  }
  helped(kind) { return this.helpers[kind] || (kind === 'deliver' && this.perks.autoSend > 0); }
  target(item) { return this.targets[item] ?? 0; }
  level(type) { return this.upgrades[type]; }
  #stats(type) { return levels[this.upgrades[type]]; }
  get workers() { return this.#stats(UPGRADES.workers).workers + this.perks.workers; }
  get storage() { return this.#stats(UPGRADES.storage).storage; }
  get builds() { return this.upgrades.reduce((sum, n) => sum + n, 0); }
  get village() { return this.builds >= 6 ? 3 : this.builds >= 3 ? 2 : this.builds ? 1 : 0; }
  get harvestSeconds() { return this.#stats(UPGRADES.speed).harvestSeconds * this.perks.gather * (this.leader === 1 ? .8 : 1); }
  get groundSpeed() { return (this.#stats(UPGRADES.groundSpeed).groundSpeed || 3) * this.perks.ground; }
  get flightSpeed() { return (this.#stats(UPGRADES.flightSpeed).flightSpeed || 9) * this.perks.flight * (this.leader === 2 ? 1.2 : 1); }
  get wishCapacity() { return (this.#stats(UPGRADES.wishCapacity).wishCapacity || 1) + this.perks.wishCapacity; }
  get totalAssigned() { return this.assigned[0] + this.assigned[1] + this.assigned[2]; }
  get completed() { return count(this.missions, w => w.complete); }
  get acceptedCount() { return count(this.missions, w => w.accepted && !w.complete && !w.expired); }
  get waiting() { return count(this.missions, w => !w.accepted && !w.expired); }
  get offered() {
    return (rules.bonusByChoice && this.missions.find(w => !w.expired && !w.accepted && !w.extra)) || this.missions.find(w => !w.expired && !w.accepted);
  }
  makes(item) { return this.items.includes(item); }
  stock(item) { return this.stocked.get(item)?.length ?? 0; }
  origin(item, index) { return this.stocked.get(item)[index] || this.stage; }
  deposit(item, stage) {
    if (!this.stocked.has(item)) this.stocked.set(item, []);
    this.stocked.get(item).push(stage);
    this.stockVersion++;
  }
  take(item) {
    if (!this.stock(item)) return;
    this.stocked.get(item).shift();
    this.stockVersion++;
  }
  required(item) {
    let total = 0;
    for (const wish of this.missions)
      if (wish.accepted && !wish.complete && !wish.expired) total += count(wish.spec.required, name => name === item);
    return total;
  }
  // Ground offsets are measured along screen-right and screen-up.
  nodePlace(item) {
    const [x, y] = this.spec.items.find(node => node.name === item).offset;
    return { x: f32(this.place.x + (x + y) * half), z: f32(this.place.z + (y - x) * half) };
  }
  // Work the player ordered directly is done by any free worker, so it does not use up a role.
  active(role) { return count(this.jobs, job => job.role === role && !job.byHand); }
  get free() { return this.workers - this.jobs.length; }
  // How many more workers could start this job now.
  spare(role) {
    const limit = !rules.anyJob ? this.assigned[role] : role === ROLES.gathering ? this.workers - 1 : this.workers;
    return Math.max(0, Math.min(this.free, limit - this.active(role)));
  }
  available(role) { return this.spare(role) > 0; }
  // New workers start where the fewest people work.
  fillJobs() {
    while (this.totalAssigned < this.workers) this.assigned[[2, 1, 0].sort((a, b) => this.assigned[a] - this.assigned[b])[0]]++;
  }
  start(job, byHand = false) {
    if (byHand ? this.free <= 0 : !this.available(job.role)) return false;
    job.byHand = byHand;
    this.jobs.push(job);
    return true;
  }
  assign(role, change) {
    if (change > 0 ? this.totalAssigned >= this.workers : this.assigned[role] === 0) return false;
    this.assigned[role] += change;
    return true;
  }
}

const missionById = new Map(data.missions.map(mission => [mission.id, mission]));
const recipe = mission => [...mission.required].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join('|');
const priceOf = branch => data.prices[branch.stage - 1];
const missionCount = year => data.years.filter(([y]) => y <= year).sort((a, b) => b[0] - a[0])[0][1];

export class World {
  #listeners = { changed: [], gold: [], warning: [], weather: [], streak: [], prize: [] };

  // random() returns a number from 0 up to 1.
  constructor(difficulty = DIFFICULTY.normal, random = Math.random, mode = 'story') {
    this.random = random;
    this.mode = mode;
    this.day = 0;                  // the date of a daily challenge
    this.dailyPaid = false;
    this.outfit = 0;
    this.rescues = 0;
    this.links = [];
    this.finalYear = modes[mode].years;
    this.picked = [];              // gift cards
    this.perks = perksOf([]);
    this.cardOffer = null;         // the game waits while the player chooses
    this.events = [];              // this year's weather: { kind, branch, from, to, told }
    this.streak = 0;
    this.bestStreak = 0;
    this.lastDone = -Infinity;
    this.perfectYears = 0;
    this.bonusDone = 0;
    this.coming = [];              // the next letters: { spec, branch }
    this.timed = 0;                // finished or missed wishes that had a "ready" date
    this.ready = 0;                // how many of them were ready in time
    this.yearReady = 0;
    this.yearDone = [];            // ids of the wishes finished this year
    this.yearEarned = 0;
    this.report = null;            // what happened up to the last Christmas
    this.branches = data.branches.map((spec, i) => new Branch(spec, i + 1));
    this.producers = new Map();
    for (const branch of this.branches) for (const item of branch.items) this.producers.set(item, branch);
    this.gold = 0;
    this.totalEarned = 0;
    this.elapsed = 0;
    this.trust = MOST_TRUST;
    this.nextVacationIsSummer = true;
    this.summerVacation = false;
    this.vacationRemaining = 0;
    this.deadlinesProcessed = 0;
    this.rotation = 0;
    this.nextUnlockIndex = 1;
    this.yearPending = false;
    this.workTime = null;
    this.orders = [];
    this.deliveryQueue = [];
    this.recentCompleted = [];
    this.recentCategories = [];
    this.lastRecipe = null;
    this.newlyUnlocked = null;
    this.tutorialWishes = 0;
    this.deferredWishes = 0;
    this.lastFailed = 0;
    this.lastTrustGain = 0;         // only for the message at Christmas
    this.lifetimeFailed = 0;
    this.wishVersion = 0;
    this.#setDifficulty(difficulty);
    this.campaign = mode === 'story' ? new Campaign(this) : null;
    this.#assignYear();
  }

  on(event, listener) { this.#listeners[event].push(listener); }
  #emit(event, ...values) { for (const listener of this.#listeners[event]) listener(...values); }

  #setDifficulty(difficulty) {
    this.difficulty = difficulty;
    this.yearSeconds = difficulty === DIFFICULTY.hard ? 210 : 240;
    this.nextVacation = this.yearSeconds * 181 / 365;
    this.nextUnlock = this.yearSeconds * 151 / 365;
  }

  unlockYear(branch) {
    return branch.stage <= 2 ? 1 : branch.stage - Number(!!modes[this.mode].quick);
  }
  get endTime() { return this.finalYear * this.yearSeconds; }
  get cleared() { return this.trust > 0 && this.elapsed >= this.endTime; }
  get over() { return this.trust === 0 || this.cleared; }
  get inVacation() { return this.vacationRemaining > 0; }
  get year() { return this.cleared ? this.finalYear : Math.trunc(this.elapsed / this.yearSeconds) + 1; }
  get dayOfYear() {
    return this.cleared ? 364 : Math.min(364, Math.trunc(this.elapsed % this.yearSeconds * 365 / this.yearSeconds + 1e-6));
  }
  get date() {
    const date = new Date(Date.UTC(2025, 0, 1 + this.dayOfYear));
    return { month: date.getUTCMonth() + 1, day: date.getUTCDate() };
  }
  get totalMissions() { return this.branches.reduce((n, b) => n + b.missions.length, 0); }
  get totalCompleted() { return this.branches.reduce((n, b) => n + b.completed, 0); }
  get lifetimeCompleted() { return this.branches.reduce((n, b) => n + b.lifetimeCompleted, 0); }

  get now() { return this.workTime ?? this.elapsed; }
  // 1 to 3 stars for winning, 0 for losing.
  // Planning well is needed for two and three stars, never for winning.
  get stars() {
    if (!this.cleared) return 0;
    const missed = this.lifetimeFailed === 0 ? 3 : this.lifetimeFailed <= this.finalYear / 2 ? 2 : 1;
    return !rules.plan ? missed : Math.min(missed, 1 + plan.stars.filter(share => this.readyShare >= share).length);
  }
  get readyShare() { return this.timed ? this.ready / this.timed : 1; }
  get score() { return this.totalEarned + this.perfectYears * 100 + this.bestStreak * 20 + (this.cleared ? this.trust * 100 : 0); }

  // Gift cards and weather ----------------------------------------------------

  #offerCards() {
    const left = Object.keys(cards).filter(id => !this.picked.includes(id) && (id !== 'heart' || this.trust <= 3) &&
      // The reindeer does the work of the delivery elves, so it is no gift for a player who has some.
      (id !== 'helper' || count(this.branches, b => b.helpers.deliver) < 3));
    this.cardOffer = [];
    while (this.cardOffer.length < 3 && left.length) this.cardOffer.push(left.splice(Math.floor(this.random() * left.length), 1)[0]);
  }
  pickCard(id) {
    if (!this.cardOffer?.includes(id)) return false;
    this.cardOffer = null;
    if (id === 'heart') this.trust = Math.min(MOST_TRUST, this.trust + 2);
    this.picked.push(id);
    this.#usePerks();
    for (const branch of this.branches) if (rules.autoAssign) branch.fillJobs();
    return true;
  }
  #usePerks() {
    this.perks = perksOf(this.picked);
    for (const branch of this.branches) branch.perks = this.perks;
  }

  #planEvents() {
    this.events = [];
    const places = this.branches.filter(b => b.unlocked).map(b => b.stage - 1), kinds = Object.keys(eventKinds);
    const amount = this.rotation === 0 ? 0 : this.rotation < this.finalYear / 2 ? 1 : 2, day = this.yearSeconds / 365;
    for (let i = 0; i < amount; i++) {
      const roll = Math.floor(this.random() * kinds.length);
      const kind = kinds.splice(this.rotation === 1 && i === 0 ? kinds.indexOf('storm') : roll, 1)[0];
      const branch = places[Math.floor(this.random() * places.length)];
      const from = this.rotation * this.yearSeconds + (45 + i * 130 + Math.floor(this.random() * 60)) * day;
      this.events.push({ kind, branch, from, to: from + eventKinds[kind].days * day, told: 0 });
    }
  }
  eventAt(branch, kind) {
    return this.events.some(e => !e.rescued && e.kind === kind && e.branch === branch.stage - 1 && this.now >= e.from && this.now < e.to);
  }
  get storm() {
    return this.events.find(e => e.kind === 'storm' && !e.rescued && this.now >= e.from && this.now < e.to);
  }
  rescue() {
    const event = this.storm;
    if (!event || this.over) return false;
    const b = this.branches[event.branch], item = b.items[0];
    if (!b.stock(item)) return false;
    b.take(item);
    event.rescued = true;
    event.told = 3;
    this.rescues++;
    this.#prize('rescued', 35);
    return true;
  }
  get dailyGoal() { return 3 + this.day % 3; }
  #prize(key, amount) {
    this.gold += amount;
    this.totalEarned += amount;
    this.#emit('prize', key, amount);
  }
  #tellEvents() {
    for (const e of this.events) {
      const step = this.elapsed >= e.to ? 3 : this.elapsed >= e.from ? 2 : this.elapsed >= e.from - 30 * this.yearSeconds / 365 ? 1 : 0;
      if (step <= e.told) continue;
      e.told = step;
      this.#emit('weather', e, step);
    }
  }
  // Each winter the islands can share supplies once. Demand and stock compete.
  routeAt(year) {
    if (!ROUTES[year]) return null;
    const [a,b,index] = ROUTES[year];
    const from = this.branches[a], to = this.branches[b];
    if (!from.unlocked || !to.unlocked) return null;
    return { from, to, item:from.items[index], cost:2, choice:this.links[year] };
  }
  get invitation() {
    if (this.mode !== 'story' || this.over || this.yearPending || this.deadlinesProcessed >= this.finalYear) return null;
    return this.routeAt(this.rotation);
  }
  lightRoute(choice) {
    const offer = this.invitation;
    if (!offer || offer.choice || this.cardOffer || !['flight','shield'].includes(choice)) return false;
    const {from,item,cost} = offer;
    if (from.stock(item) < cost) return false;
    for (let i=0;i<cost;i++) from.take(item);
    this.links[this.rotation] = choice;
    return true;
  }
  get flightBoost() { return this.links[this.rotation] === 'flight' && this.deadlinesProcessed === this.rotation ? 1.35 : 1; }
  #flight(from, to) {
    const slow = !this.perks.calm && !this.campaign?.skills.includes('compass') &&
      (this.eventAt(from, 'storm') || this.eventAt(to, 'storm'));
    return from.flightSpeed * this.flightBoost * (this.campaign?.flight ?? 1) * (slow ? eventKinds.storm.speed : 1);
  }

  // The island market exchanges one spare specialty for a local one at the
  // receiving branch. It may immediately finish an accepted wish.
  trade(from, to) {
    const c = this.campaign;
    if (!c?.canTrade(from, to)) return false;
    from.take(c.specialty(from));
    to.deposit(c.specialty(to), to.stage);
    c.trades[this.year - 1] = (c.trades[this.year - 1] ?? 0) + 1;
    if (c.tradeBonus) this.#prize('bazaarGold', c.tradeBonus);
    this.#complete(to);
    return true;
  }

  pack(branch) {
    const c = this.campaign, i = this.branches.indexOf(branch);
    if (!c?.finale || i < 0 || !branch.unlocked || c.packed.includes(i) || !c.surplus(branch)) return false;
    branch.take(c.specialty(branch));
    c.packed.push(i);
    if (c.complete) this.#prize('eveSuccess', 300);
    return true;
  }
  // Days left to continue the current combo.
  get streakLeft() {
    return this.streak ? Math.max(0, chain.days * this.perks.streakTime - (this.now - this.lastDone) * 365 / this.yearSeconds) : 0;
  }

  // Planning ahead ----------------------------------------------------------

  // The letters that arrive next, with their dates: { spec, branch, at, extra }.
  get goldenSlot() {
    const total = Math.round(modes[this.mode].wishes[this.rotation] * wishRate[this.difficulty]);
    return Math.max(this.extraArrivals, Math.floor(total / 2));
  }
  get letters() {
    if (this.nextArrival === Infinity) return [];
    return this.coming.map((letter, i) => ({ ...letter, at: this.nextArrival + i * this.arrivalInterval,
      golden: this.arrivalsRemaining - i - 1 === this.goldenSlot, extra: this.arrivalsRemaining - i <= this.extraArrivals }));
  }
  #lookAhead() {
    if (!rules.plan) return;
    while (this.coming.length < Math.min(plan.letters, this.arrivalsRemaining)) {
      const spec = this.#choose(true, true);
      if (!spec) return;
      this.coming.push({ spec, branch: this.#receiver() });
    }
  }
  // Month and day of a moment in the game.
  dateAt(time) {
    const date = new Date(Date.UTC(2025, 0, 1 + Math.min(364, Math.trunc(time % this.yearSeconds * 365 / this.yearSeconds + 1e-6))));
    return { month: date.getUTCMonth() + 1, day: date.getUTCDate() };
  }
  // Seconds in which a wish has to be finished for the extra gold.
  readySeconds(branch, spec) {
    const islands = new Set(spec.required.map(item => this.producers.get(item)).filter(maker => maker !== branch)).size;
    return (plan.days + islands * plan.daysPerIsland) * (this.difficulty === DIFFICULTY.easy ? plan.easy : 1) * (modes[this.mode].quick ? plan.quick : 1) * Math.max(.4, 1 - plan.faster * this.rotation) * this.yearSeconds / 365;
  }
  // 1 when the wish has just come, 0 when the extra gold is gone.
  readyLeft(branch, wish) {
    return wish.due === undefined ? 0 : Math.min(1, Math.max(0, (wish.due - this.now) / this.readySeconds(branch, wish.spec)));
  }
  // Without a store elf an island can keep only one material.
  setTarget(branch, item, amount) {
    if (!rules.plan || !this.#playable(branch) || !branch.makes(item) || !plan.targets.includes(amount)) return false;
    if (!branch.helpers.store) branch.targets = {};
    if (amount) branch.targets[item] = amount;
    else delete branch.targets[item];
    return true;
  }
  #keepStock(branch) {
    for (const item of branch.items) {
      const target = branch.target(item);
      if (!target) continue;
      // What wishes and other islands already wait for does not count as stock.
      const promised = branch.required(item) + count(this.orders, o => o.source === branch && o.item === item && o.signal?.received && !o.queued && !o.inTransit);
      let have = branch.stock(item) + count(this.orders, o => o.item === item && o.source === branch && o.collecting) - promised;
      while (have < target && branch.available(ROLES.gathering) && this.hasSpace(branch, item)) {
        const order = { source: branch, destination: branch, item, signal: null, origin: 0 };
        if (!this.#startGather(order)) return;
        this.orders.push(order);
        have++;
      }
    }
  }

  // Elves -------------------------------------------------------------------

  helperYear(kind) { return modes[this.mode].quick ? helpers[kind].quick : helpers[kind].year; }
  // null when this island cannot get this elf (any more, or yet).
  helperCost(branch, kind) {
    if (!rules.helpers || !branch.unlocked || branch.helped(kind) || this.year < this.helperYear(kind)) return null;
    return Math.round(helperPrices[Math.min(helperPrices.length - 1, count(this.branches, b => b.helpers[kind]))] * this.perks.price);
  }
  hire(branch, kind) {
    const cost = this.helperCost(branch, kind);
    if (!this.#playable(branch) || cost === null || this.gold < cost) return false;
    this.gold -= cost;
    branch.helpers[kind] = true;
    if (kind === 'store') for (const item of branch.items) branch.targets[item] ??= plan.targets[1];
    return true;
  }
  #help() {
    for (const branch of this.branches) {
      if (!branch.unlocked) continue;
      if (branch.helpers.deliver) this.dispatchReadyDeliveries(branch);
      if (branch.helpers.ask) for (const other of this.branches) this.request(branch, other);
    }
  }

  #canIssueAt(time) { return time % this.yearSeconds < WISH_CUTOFF_DAY * this.yearSeconds / 365; }
  #playable(branch) { return !this.over && branch?.unlocked; }

  advanceVacation(seconds) {
    if (seconds > 0 && this.inVacation) this.vacationRemaining = f32(Math.max(0, this.vacationRemaining - seconds));
  }

  // Handles arrivals, new years and deadlines in the order they happen.
  // Returns true when a Christmas deadline passed or the game was won.
  advance(seconds) {
    if (this.over || this.inVacation || this.cardOffer || !(seconds > 0)) return false;
    this.autoAccept();
    const before = this.elapsed, year = this.yearSeconds;
    const target = Math.min(this.nextVacation, this.endTime, this.elapsed + seconds);
    let resolved = false;
    while (!this.over) {
      const deadline = (this.deadlinesProcessed * 365 + CHRISTMAS_END_DAY) * year / 365;
      const newYear = this.yearPending ? this.rotation * year : Infinity;
      if (this.nextUnlock <= target && this.nextUnlock <= deadline && this.nextUnlock <= newYear && this.nextUnlock <= this.nextArrival) {
        this.#work(this.nextUnlock - this.elapsed);
        this.elapsed = this.nextUnlock;
        const branch = this.branches[this.nextUnlockIndex++];
        branch.unlocked = true;
        this.newlyUnlocked = branch;
        const next = this.branches[this.nextUnlockIndex];
        this.nextUnlock = next && this.unlockYear(next) <= this.finalYear ? (this.unlockYear(next) - 1) * year : Infinity;
        this.#emit('changed', branch, '{0}이(가) 열렸어요.', branch.name);
        continue;
      }
      if (newYear <= target && newYear < deadline && newYear <= this.nextArrival) {
        this.#work(newYear - this.elapsed);
        this.elapsed = newYear;
        this.yearPending = false;
        this.#assignYear();
        // The game stops here until the player has chosen.
        if (this.cardOffer) { seconds = 0; break; }
        continue;
      }
      if (this.nextArrival <= target && this.nextArrival < deadline && this.nextArrival < newYear) {
        this.#work(this.nextArrival - this.elapsed);
        this.elapsed = this.nextArrival;
        const extra = this.arrivalsRemaining <= this.extraArrivals;
        this.arrivalsRemaining--;
        this.nextArrival = this.arrivalsRemaining > 0 ? this.nextArrival + this.arrivalInterval : Infinity;
        this.#issue(1, extra, true);
        this.#lookAhead();
        this.#emit('changed', null, extra ? '새 추가 의뢰가 도착했어요. 보상이 {0}배예요!' : '새 의뢰가 도착했어요.', this.bonusPay);
        continue;
      }
      if (target < deadline || newYear < deadline) break;
      this.#work(deadline - this.elapsed);
      this.elapsed = deadline;
      this.deadlinesProcessed++;
      this.lastFailed = this.branches.reduce((n, b) => n + count(b.missions, w => !w.complete && (!w.extra || w.accepted)), 0);
      this.lifetimeFailed += this.lastFailed;
      this.timed += this.branches.reduce((n, b) => n + count(b.missions, w => !w.complete && w.due !== undefined && (!w.extra || w.accepted)), 0);
      this.lastTrustGain = this.lastFailed ? 0 : Math.min(MOST_TRUST - this.trust, rules.trustForPerfectYear);
      const shield = this.lastFailed && this.links[this.rotation] === 'shield' ? 1 : 0;
      this.trust = Math.max(0, this.trust - this.lastFailed + shield) + this.lastTrustGain;
      if (!this.lastFailed) this.perfectYears++;
      this.report = { year: this.rotation + 1, done: this.yearDone, failed: this.lastFailed, shield, trust: this.lastTrustGain - this.lastFailed + shield, gold: this.totalEarned - this.yearEarned, ready: this.yearReady };
      this.yearDone = [];
      this.yearReady = 0;
      this.yearEarned = this.totalEarned;
      this.#expireWishes();
      resolved = true;
      this.nextArrival = Infinity;
      if (!this.over && this.deadlinesProcessed < this.finalYear) {
        this.rotation++;
        this.yearPending = true;
      }
    }
    if (!this.over && !this.cardOffer) {
      this.#work(target - this.elapsed);
      this.elapsed = target;
    }
    this.#tellEvents();
    if (!this.over && this.elapsed >= this.nextVacation) {
      this.summerVacation = this.nextVacationIsSummer;
      this.vacationRemaining = 30;
      const start = Math.floor((this.nextVacation + .000001) / year) * year;
      this.nextVacation = this.nextVacationIsSummer ? start + year : start + year * 181 / 365;
      this.nextVacationIsSummer = !this.nextVacationIsSummer;
    }
    const last = Math.min(this.finalYear - 1, Math.trunc(this.elapsed / year));
    for (let y = Math.max(0, Math.trunc(before / year)); y <= last; y++)
      for (const [day, months] of WARNINGS) {
        const at = (y * 365 + day) * year / 365;
        if (before < at && this.elapsed >= at) this.#emit('warning', months);
      }
    return resolved || this.cleared;
  }

  // Keep the year's totals visible, but never score a missed wish a second time.
  #expireWishes() {
    for (const branch of this.branches)
      for (const wish of branch.missions) if (!wish.complete) wish.expired = true;
    this.wishVersion++;
  }

  #assignYear() {
    for (const branch of this.branches) branch.missions = [];
    this.deferredWishes = 0;
    this.coming = [];
    if (rules.events) this.#planEvents();
    if (rules.cards && this.rotation > 0) this.#offerCards();
    let total = rules.cards ? Math.round(modes[this.mode].wishes[this.rotation] * wishRate[this.difficulty]) : missionCount(this.rotation + 1);
    if (!rules.cards && this.difficulty === DIFFICULTY.easy && total > 0) total = Math.max(1, Math.floor(total * .75 + .5));
    this.arrivalsRemaining = Math.max(0, total - 1);
    this.extraArrivals = Math.min(3, this.arrivalsRemaining);
    this.arrivalInterval = total > 0 ? WISH_CUTOFF_DAY * this.yearSeconds / (365 * total) : 0;
    this.nextArrival = this.arrivalsRemaining > 0 ? this.rotation * this.yearSeconds + this.arrivalInterval : Infinity;
    if (total > 0) this.#issue(1, false);
    else this.wishVersion++;
    this.#lookAhead();
  }

  #pick(list) { return list[Math.floor(this.random() * list.length)]; }

  #issue(amount, extra, announced = false) {
    if (this.yearPending || !this.#canIssueAt(this.workTime ?? this.elapsed)) return;
    this.wishVersion++;
    for (let i = 0; i < amount; i++) {
      const letter = announced ? this.coming.shift() : null, spec = letter?.spec ?? this.#choose(extra);
      if (!spec) {
        if (spec === null) this.deferredWishes++;
        continue;
      }
      const branch = letter?.branch ?? this.#receiver(), wish = { spec, extra, accepted: false, complete: false };
      // One special letter per year. Keep the seeded draw sequence unchanged.
      wish.golden = announced && this.arrivalsRemaining === this.goldenSlot;
      if (rules.plan) wish.due = this.now + this.readySeconds(branch, spec);
      branch.missions.push(wish);
    }
  }
  // The branch with the fewest wishes gets the next one.
  #receiver() {
    const receivers = this.branches.filter(b => b.unlocked), load = b => b.missions.length + count(this.coming, letter => letter.branch === b);
    const least = Math.min(...receivers.map(load));
    return this.#pick(receivers.filter(b => load(b) === least));
  }

  // Chooses the next wish. null: there is none now, try later. undefined: leave it out.
  #choose(extra, ahead = false) {
    const receivers = this.branches.filter(b => b.unlocked);
    // Later years also ask for items of branches that are still locked.
    const region = REGIONS_BY_YEAR[Math.min(this.rotation, REGIONS_BY_YEAR.length - 1)];
    const stage = Math.min(this.branches.length, Math.max(region, ...receivers.map(b => b.stage)));
    const active = new Set([...this.branches.flatMap(b => b.missions).filter(w => !w.complete), ...this.coming].map(w => w.spec.id));
    let available = data.missions.filter(m => m.stage === stage && !active.has(m.id));
    if (!available.length && rules.bonusByChoice) {
      // Refused bonus wishes must not hold back normal ones: one gives up its place.
      if (ahead) return null;
      if (extra) return undefined;
      const open = w => w.extra && !w.accepted && w.spec.stage === stage;
      const holder = this.branches.find(b => b.missions.some(open));
      if (holder) available = [holder.missions.splice(holder.missions.findIndex(open), 1)[0].spec];
    }
    if (!available.length) return null;
    const prefer = list => { if (list.length) available = list; return list.length > 0; };

    let selected = null;
    if (stage === 1 && this.tutorialWishes < 3) {
      selected = available.find(m => m.id === 'wish-0' + (this.tutorialWishes + 1)) ?? null;
      if (selected) this.tutorialWishes++;
    }
    if (!selected) {
      if (!prefer(available.filter(m => !this.recentCompleted.includes(m.id)))) {
        // Only recently finished wishes are left: allow the oldest one again.
        const oldest = this.recentCompleted.find(id => available.some(m => m.id === id));
        if (oldest) available = available.filter(m => m.id === oldest);
      }
      if (this.newlyUnlocked && prefer(available.filter(m => m.required.some(name => this.newlyUnlocked.makes(name)))))
        this.newlyUnlocked = null;
      prefer(available.filter(m => recipe(m) !== this.lastRecipe));
      if (this.recentCategories.length === 2 && this.recentCategories[0] === this.recentCategories[1])
        prefer(available.filter(m => m.category !== this.recentCategories[0]));
      const distinct = this.random() < (stage >= 4 && stage <= 5 ? .7 : .4) ? (stage === 4 ? 4 : 5) : (stage === 4 ? 5 : 6);
      if (stage >= 4) prefer(available.filter(m => new Set(m.required).size === distinct));
      const categories = [...new Set(available.map(m => m.category))];
      let roll = Math.floor(this.random() * categories.reduce((n, c) => n + CATEGORY_WEIGHT[c], 0));
      let category = categories[0];
      for (const c of categories) {
        roll -= CATEGORY_WEIGHT[c];
        if (roll < 0) { category = c; break; }
      }
      selected = this.#pick(available.filter(m => m.category === category));
    }
    this.lastRecipe = recipe(selected);
    this.recentCategories.push(selected.category);
    if (this.recentCategories.length > 2) this.recentCategories.shift();
    return selected;
  }

  accept(branch) {
    if (!this.#playable(branch) || !branch.offered || branch.acceptedCount >= branch.wishCapacity) return false;
    // A bonus wish is a risk, so it never comes along with other wishes.
    const alone = rules.bonusByChoice && branch.offered.extra;
    do {
      branch.offered.accepted = true;
      this.wishVersion++;
      this.#complete(branch);
    } while (!alone && branch.offered && !(rules.bonusByChoice && branch.offered.extra) && branch.acceptedCount < branch.wishCapacity);
    return true;
  }

  // Takes every normal wish that fits. Bonus wishes stay a choice. Returns how many were taken.
  autoAccept() {
    let taken = 0;
    if (!rules.autoAccept) return taken;
    for (const branch of this.branches)
      while (this.#playable(branch) && branch.offered && !branch.offered.extra && branch.acceptedCount < branch.wishCapacity) {
        branch.offered.accepted = true;
        taken++;
        this.wishVersion++;
        this.#complete(branch);
      }
    return taken;
  }

  acceptOne(branch, wish) {
    if (!this.#playable(branch) || wish.expired || wish.accepted || !branch.missions.includes(wish) || branch.acceptedCount >= branch.wishCapacity) return false;
    wish.accepted = true;
    this.wishVersion++;
    this.#complete(branch);
    return true;
  }

  // Requests and deliveries. An order is one item; a signal groups the items of one request.
  #waitingOrders(signal) { return this.orders.filter(o => o.signal === signal && !o.queued && !o.inTransit); }

  #readyForDelivery(signal) {
    const pending = this.#waitingOrders(signal);
    return pending.length > 0 && signal.received && pending.every(o => !o.collecting) &&
      groupItems(pending.map(o => o.item)).every(([item, n]) => pending[0].source.stock(item) >= n);
  }

  #openSignals(source) {
    return [...new Set(this.orders.filter(o => o.source === source && o.signal && !o.queued && !o.inTransit).map(o => o.signal))];
  }

  readyDeliveries(source) {
    return this.#playable(source) ? count(this.#openSignals(source), signal => this.#readyForDelivery(signal)) : 0;
  }

  #queueDelivery(signal) {
    for (const order of this.#waitingOrders(signal)) {
      order.origin = order.source.origin(order.item, 0);
      order.source.take(order.item);
      order.queued = true;
    }
    this.deliveryQueue.push(signal);
  }

  dispatchReadyDeliveries(source) {
    if (!this.#playable(source)) return 0;
    const far = signal => (signal.supplier.place.x - signal.requester.place.x) ** 2 + (signal.supplier.place.z - signal.requester.place.z) ** 2;
    let queued = 0;
    for (const signal of this.#openSignals(source).sort((a, b) => far(a) - far(b))) {
      if (!this.#readyForDelivery(signal)) continue;
      this.#queueDelivery(signal);
      queued++;
    }
    return queued;
  }

  // Direct orders -----------------------------------------------------------
  // They return '' when a worker starts, or the reason why not.

  // Offer a spare worker only for materials still missing after pending trips.
  gatherChoice(branch, wish) {
    if (!this.#playable(branch) || !branch.missions.includes(wish) || !wish.accepted ||
        wish.complete || wish.expired || branch.free <= 0) return null;
    return wish.spec.required.find(item => branch.makes(item) &&
      this.missingForRequest(branch, item) > 0 && this.hasSpace(branch, item)) ?? null;
  }

  gatherByHand(branch, item) {
    if (!this.#playable(branch) || !branch.makes(item)) return 'nothing';
    if (branch.free <= 0) return 'busy';
    if (!this.hasSpace(branch, item)) return 'full';
    const order = { source: branch, destination: branch, item, signal: null, origin: 0, byHand: true };
    this.#startGather(order);
    this.orders.push(order);
    return '';
  }

  #deliveriesTo(source, target) {
    return [...this.deliveryQueue, ...this.#openSignals(source).filter(signal => this.#readyForDelivery(signal))]
      .filter(signal => signal.supplier === source && signal.requester === target);
  }

  // What a worker of this branch could do at another one: deliver, request materials, or nothing (null).
  taskAt(branch, target) {
    if (!this.#playable(branch) || !this.#playable(target) || branch === target) return null;
    if (this.#deliveriesTo(branch, target).length) return { kind: 'deliver', amount: 0 };
    const amount = target.items.reduce((n, item) => n + this.missingForRequest(branch, item), 0);
    return amount ? { kind: 'request', amount } : null;
  }

  sendByHand(branch, target) {
    const task = this.taskAt(branch, target);
    if (!task) return 'nothing';
    if (branch.free <= 0) return 'busy';
    if (task.kind === 'request') return this.request(branch, target, true) ? '' : 'nothing';
    const signal = this.#deliveriesTo(branch, target)[0];
    if (!this.deliveryQueue.includes(signal)) this.#queueDelivery(signal);
    if (!this.#startDelivery(this.orders.filter(o => o.signal === signal && o.queued), true)) return 'busy';
    this.deliveryQueue.splice(this.deliveryQueue.indexOf(signal), 1);
    return '';
  }

  // Brings everything that is ready for this branch. Returns how many deliveries leave or wait for a courier.
  bringAll(branch) {
    let sent = 0;
    if (!this.#playable(branch)) return 0;
    for (const source of this.branches)
      for (const signal of this.#openSignals(source)) {
        // Earlier requests may have consumed the last unit of this material.
        if (signal.requester !== branch || !this.#readyForDelivery(signal)) continue;
        this.#queueDelivery(signal);
        if (source.free > 0) this.sendByHand(source, branch);
        sent++;
      }
    return sent;
  }
  canBring(branch) {
    return this.branches.some(source => source !== branch && this.#openSignals(source).some(s => s.requester === branch && this.#readyForDelivery(s)));
  }

  // Asks every branch that can help, as far as there are free workers. Returns how many left.
  askAll(branch) {
    let sent = 0;
    for (const target of this.branches)
      if (this.taskAt(branch, target)?.kind === 'request' && this.sendByHand(branch, target) === '') sent++;
    return sent;
  }
  canAsk(branch) { return this.branches.some(target => this.taskAt(branch, target)?.kind === 'request'); }

  #startQueuedDeliveries() {
    for (const signal of [...this.deliveryQueue]) {
      const batch = this.orders.filter(o => o.signal === signal && o.queued);
      const remove = () => this.deliveryQueue.splice(this.deliveryQueue.indexOf(signal), 1);
      if (!batch.length) { remove(); continue; }
      if (!this.#playable(batch[0].source) || !this.#startDelivery(batch)) continue;
      remove();
      this.#emit('changed', batch[0].source, '{0} 전달 중', batch[0].item);
    }
  }

  #startDelivery(batch, byHand = false) {
    const { source, destination, item } = batch[0];
    // Without a flight upgrade setting, couriers would fly at 7; every level has one.
    const trip = new Trip(source, ROLES.delivery, item, destination.place, 0, this.#flight(source, destination),
      () => { for (const order of batch) this.#deposit(order, order.destination, order.origin); });
    if (!source.start(trip, byHand)) return false;
    for (const order of batch) Object.assign(order, { queued: false, inTransit: true, trip, byHand });
    return true;
  }

  storageFor(branch, item) {
    const bySignal = new Map();
    for (const o of this.orders)
      if (o.source === branch && o.item === item && o.signal?.received && !o.queued && !o.inTransit)
        bySignal.set(o.signal, (bySignal.get(o.signal) ?? 0) + 1);
    return Math.max(branch.storage, 0, ...bySignal.values());
  }

  hasSpace(branch, item) {
    const used = count(this.orders, o => o.item === item && (o.destination === branch || (o.source === branch && o.collecting)));
    return this.storageFor(branch, item) - branch.stock(item) - used > 0;
  }

  #reserved(branch, item) { return count(this.orders, o => o.item === item && o.destination === branch); }

  missingForRequest(destination, item) {
    return Math.max(0, destination.required(item) - destination.stock(item) - this.#reserved(destination, item));
  }

  request(destination, source, byHand = false) {
    if (!this.#playable(source) || !this.#playable(destination) || destination === source) return false;
    const needed = source.items.flatMap(item => Array(this.missingForRequest(destination, item)).fill(item));
    if (!needed.length) return false;
    const signal = { requester: destination, supplier: source, item: needed[0], amount: needed.length, received: false };
    if (!destination.start(new RadioTrip(signal, this.#flight(destination, source)), byHand)) return false;
    for (const item of needed) this.orders.push({ source, destination, item, signal, origin: 0 });
    this.#emit('changed', destination, '{0}에 필요한 자원을 요청했어요.', source.name);
    return true;
  }

  // Workers only gather what accepted wishes need.
  #autoGather(branch) {
    if (!branch.acceptedCount) return;
    while (branch.available(ROLES.gathering)) {
      let found = false;
      for (let n = 0; n < branch.items.length && !found; n++) {
        const i = (branch.nextNode + n) % branch.items.length, item = branch.items[i];
        if (!this.hasSpace(branch, item) || branch.required(item) <= branch.stock(item) + this.#reserved(branch, item)) continue;
        const order = { source: branch, destination: branch, item, signal: null, origin: 0 };
        if (!this.#startGather(order)) return;
        this.orders.push(order);
        branch.nextNode = i + 1;
        found = true;
      }
      if (!found) return;
    }
  }

  #work(seconds) {
    this.workTime = this.elapsed;
    while (seconds > 0) {
      const step = Math.min(seconds, .1);
      this.workTime += step;
      for (const branch of this.branches)
        for (let i = 0; i < branch.jobs.length;) {
          const job = branch.jobs[i];
          const wasReceived = job.signal?.received;
          job.tick(f32(step));
          if (job.signal && !wasReceived && job.signal.received) this.#emit('changed', job.signal.supplier, '교신 수신');
          if (job.done) branch.jobs.splice(i, 1);
          else i++;
        }
      seconds -= step;
      // The reindeer looks for ready deliveries every eight seconds.
      if (this.perks.autoSend && Math.floor(this.workTime / 8) !== Math.floor((this.workTime - step) / 8)) for (const branch of this.branches) if (branch.unlocked) this.dispatchReadyDeliveries(branch);
      if (rules.helpers && Math.floor(this.workTime / HELPER_SECONDS) !== Math.floor((this.workTime - step) / HELPER_SECONDS)) this.#help();
      this.#startQueuedDeliveries();
      for (const o of [...this.orders]) {
        if (!o.signal?.received || o.collecting || o.inTransit || o.queued) continue;
        const same = this.orders.filter(x => x.source === o.source && x.item === o.item);
        const waiting = count(same, x => x.signal?.received && !x.inTransit && !x.queued);
        if (o.source.stock(o.item) + count(same, x => x.collecting) < waiting &&
            this.hasSpace(o.source, o.item) && o.source.available(ROLES.gathering)) this.#startGather(o);
      }
      for (const branch of this.branches) if (branch.unlocked) this.#autoGather(branch);
      if (rules.plan) for (const branch of this.branches) if (branch.unlocked) this.#keepStock(branch);
    }
    this.workTime = null;
  }

  #startGather(order) {
    const { source, item } = order;
    const trip = new Trip(source, ROLES.gathering, item, source.nodePlace(item),
      source.harvestSeconds * (this.campaign?.harvest(source, item) ?? 1) * (this.eventAt(source, 'aurora') ? eventKinds.aurora.time : 1),
      source.groundSpeed * (this.campaign?.walk ?? 1) / (this.eventAt(source, 'aurora') ? .7 : 1),
      () => this.#deposit(order, source, source.stage));
    if (!source.start(trip, order.byHand)) return false;
    order.collecting = true;
    order.trip = trip;
    return true;
  }

  #deposit(order, branch, origin) {
    order.collecting = false;
    if (branch === order.destination) this.orders.splice(this.orders.indexOf(order), 1);
    branch.deposit(order.item, origin);
    if (order.signal) this.#emit('changed', branch, '{0} 입고', order.item);
    this.#complete(branch);
  }

  // Returns null at the highest level.
  upgradeCost(branch, type) {
    const cost = costs[UPGRADE_KEYS[type]][branch.level(type)];
    return cost === undefined ? null : Math.round(cost * this.perks.price);
  }

  // Only valid while upgradeCost returns a price.
  upgradeValues(branch, type) {
    const key = UPGRADE_KEYS[type], level = branch.level(type);
    const { workers, wishCapacity, flight, ground, gather } = this.perks;
    const real = { workers: v => v + workers, wishCapacity: v => v + wishCapacity, flightSpeed: v => v * flight, groundSpeed: v => v * ground, harvestSeconds: v => v * gather }[key];
    const factor = type === UPGRADES.speed ? (branch.leader === 1 ? .8 : 1) * (this.campaign?.gather ?? 1) :
      type === UPGRADES.flightSpeed ? (branch.leader === 2 ? 1.2 : 1) * (this.campaign?.flight ?? 1) :
      type === UPGRADES.groundSpeed ? (this.campaign?.walk ?? 1) : 1;
    return [levels[level][key], levels[level + 1][key]].map(v => (real ? real(v) : v) * factor);
  }

  upgrade(branch, type) {
    const cost = this.upgradeCost(branch, type);
    if (!this.#playable(branch) || cost === null || this.gold < cost) return false;
    this.gold -= cost;
    branch.upgrades[type]++;
    if (rules.autoAssign) branch.fillJobs();
    return true;
  }

  get bonusPay() {
    return (rules.bonusPay + this.perks.bonusPay) * (this.campaign?.skills.includes('ribbon') ? 1.5 : 1);
  }
  // Missing items are priced at the branch that can make them.
  reward(branch, wish) {
    const mission = wish.spec, times = (wish.extra ? this.bonusPay : 1) * this.perks.gold *
      (this.eventAt(branch, 'festival') ? eventKinds.festival.pay : 1) * (wish.golden ? 2 : 1) * (this.campaign?.pay ?? 1);
    if (mission.id in data.rewards) return Math.round(data.rewards[mission.id] * times);
    let total = 0;
    for (const [item, amount] of groupItems(mission.required))
      for (let i = 0; i < amount; i++)
        total += i < branch.stock(item) ? data.prices[branch.origin(item, i) - 1]
          : priceOf(branch.makes(item) ? branch : this.producers.get(item));
    return Math.round(total * times);
  }

  #complete(branch) {
    let completed = false;
    for (const wish of branch.missions) {
      if (!wish.accepted || wish.complete || wish.expired) continue;
      if (groupItems(wish.spec.required).some(([item, n]) => branch.stock(item) < n)) continue;
      let gold = this.reward(branch, wish);
      if (rules.streaks) {
        this.streak = this.streakLeft > 0 ? this.streak + 1 : 1;
        this.lastDone = this.now;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        gold = Math.round(gold * (1 + Math.min(chain.most, (this.streak - 1) * chain.step)));
        if (this.streak > 1) this.#emit('streak', branch, this.streak);
      }
      if (wish.due !== undefined) {
        this.timed++;
        wish.ready = this.now <= wish.due;
        if (wish.ready) {
          this.ready++;
          this.yearReady++;
          gold = Math.round(gold * (1 + plan.pay));
        }
      }
      if (wish.extra) this.bonusDone++;
      this.yearDone.push(wish.spec.id);
      this.gold += gold;
      this.totalEarned += gold;
      for (const item of wish.spec.required) branch.take(item);
      wish.complete = true;
      branch.lifetimeCompleted++;
      if (this.mode === 'daily' && !this.dailyPaid && this.lifetimeCompleted >= this.dailyGoal) {
        this.dailyPaid = true;
        this.#prize('dailyPrize', 50);
      }
      completed = true;
      this.recentCompleted.push(wish.spec.id);
      if (this.recentCompleted.length > 5) this.recentCompleted.shift();
      this.wishVersion++;
      this.#emit('changed', branch, '의뢰 완료! +{0} G', String(gold));
      if (gold > 0) this.#emit('gold', branch, gold, wish.ready);
    }
    if (completed && this.deferredWishes > 0 && !this.yearPending && this.#canIssueAt(this.workTime ?? this.elapsed)) {
      const waiting = this.deferredWishes;
      this.deferredWishes = 0;
      this.#issue(waiting, !rules.bonusByChoice);
    }
  }

  // Trips keep their progress. A message that is still flying counts as received.
  capture() {
    const pack = time => (time === Infinity ? -1 : time);
    // Everything Unity does not know is kept apart, so its own fields stay the same.
    const web = !rules.cards ? {} : { web: {
      mode: this.mode, day: this.day, picked: [...this.picked], cardOffer: this.cardOffer && [...this.cardOffer], events: this.events.map(e => ({ ...e })),
      dailyPaid: this.dailyPaid, rescues: this.rescues, outfit: this.outfit,
      links: [...this.links],
      ...(this.campaign ? { campaign: this.campaign.capture() } : {}),
      streak: this.streak, bestStreak: this.bestStreak, lastDone: this.streak ? this.lastDone : -1, perfectYears: this.perfectYears, bonusDone: this.bonusDone,
      yearDone: [...this.yearDone], yearEarned: this.yearEarned, random: this.random.state?.() ?? -1,
      ...(rules.plan ? { coming: this.coming.map(l => ({ id: l.spec.id, branch: l.branch.stage - 1 })), timed: this.timed, ready: this.ready, yearReady: this.yearReady } : {}) } };
    const signals = [...new Set(this.orders.filter(o => o.signal).map(o => o.signal))];
    const allItems = this.branches.flatMap(b => b.items);
    return {
      ...web,
      version: SAVE_VERSION, difficulty: this.difficulty, elapsedSeconds: this.elapsed, nextVacation: this.nextVacation,
      nextArrival: pack(this.nextArrival), nextUnlock: pack(this.nextUnlock), arrivalInterval: this.arrivalInterval,
      nextVacationIsSummer: this.nextVacationIsSummer, summerVacation: this.summerVacation, yearPending: this.yearPending,
      vacationRemaining: this.vacationRemaining, deadlinesProcessed: this.deadlinesProcessed, gold: this.gold, totalEarned: this.totalEarned,
      rotation: this.rotation, nextUnlockIndex: this.nextUnlockIndex, arrivalsRemaining: this.arrivalsRemaining,
      extraArrivals: this.extraArrivals, tutorialWishesIssued: this.tutorialWishes, deferredWishes: this.deferredWishes,
      trust: this.trust, lastFailedMissions: this.lastFailed, lifetimeFailedMissions: this.lifetimeFailed,
      lastRecipe: this.lastRecipe ?? '', newlyUnlocked: this.newlyUnlocked?.id ?? '',
      recentCompleted: [...this.recentCompleted], recentCategories: [...this.recentCategories],
      branches: this.branches.map(b => ({
        id: b.id, unlocked: b.unlocked, lifetimeCompleted: b.lifetimeCompleted, nextNode: b.nextNode,
        leader: b.leader, trim: b.trim,
        upgrades: [...b.upgrades], assigned: [...b.assigned],
        stock: allItems.filter(item => b.stock(item)).map(item => ({ item, origins: [...b.stocked.get(item)] })),
        wishes: b.missions.map(w => ({ id: w.spec.id, extra: w.extra, golden: !!w.golden, accepted: w.accepted, complete: w.complete,
          ...(w.due === undefined ? {} : { due: w.due, ready: !!w.ready }) })),
        ...(rules.plan ? { targets: { ...b.targets } } : {}), ...(rules.helpers ? { helpers: Object.keys(b.helpers).filter(kind => b.helpers[kind]) } : {})
      })),
      requests: signals.map(s => ({ source: s.supplier.id, destination: s.requester.id, item: s.item, amount: s.amount })),
      orders: this.orders.map(o => {
        const state = o.inTransit ? 3 : o.queued ? 2 : o.collecting ? 1 : 0;
        return { source: o.source.id, destination: o.destination.id, item: o.item, request: o.signal ? signals.indexOf(o.signal) : -1,
          origin: o.origin, state, progress: state === 1 || state === 3 ? o.trip.progress : 0,
          ...(this.campaign && (state === 1 || state === 3) ? { timing: { travel: o.trip.travel, work: o.trip.work } } : {}),
          ...(o.byHand && (state === 1 || state === 3) ? { byHand: true } : {}) };
      }),
      deliveryQueue: this.deliveryQueue.map(s => signals.indexOf(s)).filter(i => i >= 0)
    };
  }

  // Returns a new world. Throws if the save does not fit this version of the game.
  static restore(save, random) {
    if (save?.version !== SAVE_VERSION || save.branches?.length !== data.branches.length || ![0, 1, 2].includes(save.difficulty))
      throw new Error('Unsupported or damaged save data.');
    const { mode = 'story', random: state = -1 } = save.web ?? {};
    if (!modes[mode]) throw new Error('Unknown mode in save data.');
    const world = new World(save.difficulty, state >= 0 ? seeded(0) : random, mode);
    world.#load(save);
    if (state >= 0) world.random = seeded(state);
    return world;
  }

  #load(save) {
    const unpack = time => (time < 0 ? Infinity : time);
    const whole = (value, least = 0, most = Infinity) => {
      if (!Number.isInteger(value) || value < least || value > most) throw new Error('Damaged save data.');
      return value;
    };
    const branchOf = id => {
      const branch = this.branches.find(b => b.id === id);
      if (!branch) throw new Error('Unknown branch in save data.');
      return branch;
    };
    const itemOf = name => {
      if (!this.producers.has(name)) throw new Error('Unknown item in save data.');
      return name;
    };
    for (const key of ['elapsedSeconds', 'nextVacation', 'nextArrival', 'nextUnlock', 'arrivalInterval', 'vacationRemaining'])
      if (!Number.isFinite(save[key])) throw new Error('Damaged save data.');
    Object.assign(this, {
      elapsed: save.elapsedSeconds, nextVacation: save.nextVacation, nextArrival: unpack(save.nextArrival),
      nextUnlock: unpack(save.nextUnlock), arrivalInterval: save.arrivalInterval,
      nextVacationIsSummer: !!save.nextVacationIsSummer, summerVacation: !!save.summerVacation, yearPending: !!save.yearPending,
      vacationRemaining: save.vacationRemaining, deadlinesProcessed: whole(save.deadlinesProcessed, 0, this.finalYear),
      gold: whole(save.gold), totalEarned: whole(save.totalEarned), rotation: whole(save.rotation, 0, this.finalYear - 1),
      nextUnlockIndex: whole(save.nextUnlockIndex, 1, this.branches.length), arrivalsRemaining: whole(save.arrivalsRemaining),
      extraArrivals: whole(save.extraArrivals), tutorialWishes: whole(save.tutorialWishesIssued), deferredWishes: whole(save.deferredWishes),
      trust: whole(save.trust, 0, 5), lastFailed: whole(save.lastFailedMissions), lifetimeFailed: whole(save.lifetimeFailedMissions),
      lastRecipe: save.lastRecipe || null, newlyUnlocked: save.newlyUnlocked ? branchOf(save.newlyUnlocked) : null,
      recentCompleted: [...save.recentCompleted], recentCategories: [...save.recentCategories]
    });
    this.cardOffer = null;
    this.events = [];
    if (save.web) {
      const { web } = save, known = list => { if (!list.every(id => cards[id])) throw new Error('Unknown card in save data.'); return [...list]; };
      this.day = whole(web.day ?? 0);
      this.dailyPaid = !!web.dailyPaid;
      if (this.mode === 'story' && Array.isArray(web.links))
        this.links = web.links.slice(0,this.rotation+1).map(x => ['flight','shield'].includes(x) ? x : null);
      this.rescues = whole(web.rescues ?? 0);
      this.outfit = whole(web.outfit ?? 0, 0, 2);
      this.picked = known(web.picked);
      this.cardOffer = web.cardOffer && known(web.cardOffer);
      this.events = web.events.map(e => { if (!eventKinds[e.kind] || !this.branches[e.branch]) throw new Error('Unknown event in save data.'); return { ...e }; });
      Object.assign(this, { streak: whole(web.streak), bestStreak: whole(web.bestStreak), lastDone: web.lastDone < 0 ? -Infinity : web.lastDone,
        perfectYears: whole(web.perfectYears), bonusDone: whole(web.bonusDone), yearDone: [...web.yearDone], yearEarned: whole(web.yearEarned),
        // Older saves have none of these.
        timed: whole(web.timed ?? 0), ready: whole(web.ready ?? 0), yearReady: whole(web.yearReady ?? 0) });
    } else this.yearEarned = this.totalEarned;
    this.#usePerks();
    for (const saved of save.branches) {
      const branch = branchOf(saved.id);
      branch.unlocked = !!saved.unlocked;
      branch.leader = whole(saved.leader ?? 0, 0, 2);
      branch.trim = whole(saved.trim ?? 0, 0, 2);
      branch.lifetimeCompleted = whole(saved.lifetimeCompleted);
      branch.nextNode = whole(saved.nextNode);
      if (saved.upgrades.length !== 7) throw new Error('Damaged save data.');
      branch.upgrades = saved.upgrades.map(level => whole(level, 0, levels.length - 1));
      branch.assigned = [0, 0, 0];
      saved.assigned.forEach((amount, role) => { for (let i = 0; i < whole(amount, 0, 99); i++) branch.assign(role, 1); });
      for (const { item, origins } of saved.stock) for (const origin of origins) branch.deposit(itemOf(item), whole(origin, 0, this.branches.length));
      for (const kind of saved.helpers ?? []) if (kind in branch.helpers) branch.helpers[kind] = true;
      branch.targets = {};
      for (const [item, amount] of Object.entries(saved.targets ?? {})) if (branch.makes(item) && plan.targets.includes(amount) && amount) branch.targets[item] = amount;
      branch.missions = saved.wishes.map(w => {
        if (!missionById.has(w.id)) throw new Error('Unknown wish in save data.');
        return { spec: missionById.get(w.id), extra: !!w.extra, golden: !!w.golden, accepted: !!w.accepted, complete: !!w.complete,
          ...(Number.isFinite(w.due) ? { due: w.due, ready: !!w.ready } : {}) };
      });
    }
    this.campaign?.restore(save.web?.campaign);
    if (this.yearPending || this.deadlinesProcessed === this.finalYear) this.#expireWishes();
    if (this.nextUnlock >= this.endTime) this.nextUnlock = Infinity;
    this.coming = (save.web?.coming ?? []).map(l => {
      if (!missionById.has(l.id) || !this.branches[l.branch]) throw new Error('Unknown letter in save data.');
      return { spec: missionById.get(l.id), branch: this.branches[l.branch] };
    });
    const signals = save.requests.map(r => ({
      requester: branchOf(r.destination), supplier: branchOf(r.source), item: itemOf(r.item), amount: whole(r.amount, 1), received: true
    }));
    const signalAt = index => {
      if (!signals[index]) throw new Error('Damaged save data.');
      return signals[index];
    };
    const deliveries = new Map();
    for (const saved of save.orders) {
      const order = { source: branchOf(saved.source), destination: branchOf(saved.destination), item: itemOf(saved.item),
        origin: saved.origin, signal: saved.request < 0 ? null : signalAt(saved.request), byHand: saved.byHand === true };
      if (saved.state === 1) {
        // This can fail if the worker got another role during the trip. A request then waits for
        // another worker, and local gathering starts again by itself.
        if (this.#startGather(order)) order.trip.resume(saved.progress, saved.timing);
        else if (!order.signal) continue;
      } else if (saved.state === 2) order.queued = true;
      else if (saved.state === 3) {
        if (!deliveries.has(order.signal)) deliveries.set(order.signal, { batch: [], progress: saved.progress, timing: saved.timing });
        deliveries.get(order.signal).batch.push(order);
      }
      this.orders.push(order);
    }
    this.deliveryQueue = save.deliveryQueue.map(signalAt);
    // Saves from before the plan do not know the next letters yet.
    if (save.web && !save.web.coming && !this.yearPending) this.#lookAhead();
    for (const [signal, { batch, progress, timing }] of deliveries) {
      if (this.#startDelivery(batch, batch[0].byHand)) batch[0].trip.resume(progress, timing);
      else {
        for (const order of batch) order.queued = true;
        this.deliveryQueue.push(signal);
      }
    }
    this.wishVersion++;
  }
}
