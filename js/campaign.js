// Story-only decisions and milestones. The clock and stock always belong to World.
// Reading the journal never consumes a random draw or changes the next wish.
export const CHAPTERS = [
  { year: 2, options: ['pantry', 'bazaar'] },
  { year: 4, options: ['lantern', 'feast'] }
];
export const PATHS = [['tools', 'boots'], ['sails', 'compass'], ['coins', 'ribbon']];
export const MILESTONES = [1, 8, 24, 55];
const SPECIALTIES = [1, 0, 0, 2, 0, 2]; // pine cone, snow, acorn, pearl, melon, glass
const AUGUST = 212, OCTOBER = 273, CHRISTMAS = 358; // zero-based day of year
const unique = list => Array.isArray(list) ? [...new Set(list)] : [];

export class Campaign {
  constructor(world) {
    this.world = world;
    this.choices = [];
    this.skills = [];
    this.pages = [];
    this.trades = [];
    this.packed = [];
    this.introSeen = false;
  }
  get active() {
    const w = this.world;
    return !w.over && !w.cardOffer && !w.yearPending && w.deadlinesProcessed < w.finalYear;
  }
  get nextChapter() { return CHAPTERS[this.choices.length]; }
  get canChoose() { return this.active && this.nextChapter?.year <= this.world.year; }
  choose(id) {
    if (!this.canChoose || !this.nextChapter.options.includes(id)) return false;
    this.choices.push(id);
    return true;
  }
  get points() {
    const done = this.world.lifetimeCompleted;
    return MILESTONES.filter(n => done >= n).length - this.skills.length;
  }
  canLearn(id) {
    return this.points > 0 && !this.skills.includes(id) &&
      PATHS.some(([a,b]) => a === id || (b === id && this.skills.includes(a)));
  }
  learn(id) {
    if (!this.active || !this.canLearn(id)) return false;
    this.skills.push(id);
    return true;
  }
  get flight() {
    return (this.choices.includes('lantern') ? 1.15 : 1) * (this.skills.includes('sails') ? 1.2 : 1);
  }
  get pay() { return (this.choices.includes('feast') ? 1.15 : 1) * (this.skills.includes('coins') ? 1.1 : 1); }
  get walk() { return this.skills.includes('boots') ? 1.25 : 1; }
  get gather() { return this.skills.includes('tools') ? .85 : 1; }

  specialty(b) { return b.items[SPECIALTIES[b.stage - 1]]; }
  get forecast() {
    const w = this.world;
    if (w.year < 2 || w.yearPending || this.choices.includes('pantry')) return null;
    const branch = w.branches[(w.year - 2) % w.branches.length];
    const day = w.now % w.yearSeconds * 365 / w.yearSeconds + 1e-6;
    if (!branch.unlocked || day >= OCTOBER) return null;
    return { branch, active: day >= AUGUST, discount: [10, 5, 0][w.difficulty] };
  }
  harvest(b, item) {
    if (this.specialty(b) !== item) return this.gather;
    const f = this.forecast;
    // A lean season reduces just the specialty bonus, never base gathering.
    return this.gather * (f?.active && f.branch === b ? 1 - f.discount / 100 : .8);
  }
  // Keep enough for local wishes and for radio calls even while en route.
  surplus(b) {
    const item = this.specialty(b);
    const reserved = this.world.orders.filter(o => o.source === b && o.item === item && o.signal && !o.queued && !o.inTransit).length;
    return Math.max(0, b.stock(item) - b.required(item) - reserved);
  }
  get limit() { return this.choices.includes('pantry') ? 3 : 2; }
  get remaining() { return this.limit - (this.trades[this.world.year - 1] ?? 0); }
  get tradeBonus() { return this.choices.includes('bazaar') ? 30 : 0; }
  canTrade(from, to) {
    const islands = this.world.branches;
    return this.active && this.remaining > 0 && from !== to && islands.includes(from) && islands.includes(to) &&
      from.unlocked && to.unlocked && this.surplus(from) > 0 && this.world.hasSpace(to, this.specialty(to));
  }

  hasClue(i) {
    const b = this.world.branches[i];
    return Number.isInteger(i) && !!b?.unlocked && (b.lifetimeCompleted > 0 || b.builds > 0);
  }
  canFind(i) { return this.active && this.hasClue(i) && !this.pages.includes(i); }
  discover(i) {
    if (!this.canFind(i)) return false;
    this.pages.push(i);
    return true;
  }

  get finale() {
    const w = this.world;
    return this.active && w.year === w.finalYear && w.dayOfYear >= OCTOBER && w.dayOfYear < CHRISTMAS;
  }
  get daysLeft() { return Math.max(0, CHRISTMAS - this.world.dayOfYear); }
  get complete() { return this.packed.length === this.world.branches.length; }
  get ending() {
    if (this.complete && this.pages.length === this.world.branches.length) return 'end_secret';
    if (this.choices.length === 2) return 'end_' + this.choices.join('_');
    return this.complete ? 'end_sleigh' : 'end_win';
  }
  capture() {
    return { choices: [...this.choices], skills: [...this.skills], pages: [...this.pages],
      trades: [...this.trades], packed: [...this.packed], introSeen: this.introSeen };
  }
  restore(save) {
    if (!save) return;
    const w = this.world;
    for (const id of unique(save.choices)) {
      if (!(this.nextChapter?.year <= w.year && this.nextChapter.options.includes(id))) break;
      this.choices.push(id);
    }
    for (const id of unique(save.skills)) if (this.canLearn(id)) this.skills.push(id);
    this.pages = unique(save.pages).filter(i => this.hasClue(i));
    if (Array.isArray(save.trades)) this.trades = save.trades.slice(0, w.year).map(n =>
      Number.isInteger(n) && n >= 0 ? Math.min(this.limit, n) : 0);
    if (w.year === w.finalYear && w.dayOfYear >= OCTOBER) {
      this.packed = unique(save.packed).filter(i => Number.isInteger(i) && w.branches[i]?.unlocked);
      this.introSeen = save.introSeen === true;
    }
  }
}
