// The numbers of the upgrades. They start from the Unity project (data.js).
// Change them here to try a new balance in the web version first.
import { levels as unityLevels } from './data.js';

// Faster sleighs make flight speed worth buying. Unity: 9, 10.5, 12, 13.5, 15 and so on.
const flightSpeed = [9, 12, 15.5, 19.5, 24, 30];
export const levels = unityLevels.map((level, i) => ({ ...level, flightSpeed: flightSpeed[i] }));

// Rules that Unity does not have yet. There they would be 0, 1 and false.
export const rules = {
  trustForPerfectYear: 1,    // trust gained at Christmas when no wish was missed (never above 5)
  bonusPay: 2,               // bonus wishes pay this many times the normal gold
  bonusByChoice: true,       // normal wishes are accepted first, bonus wishes one at a time
  autoAssign: true,          // a new worker gets a job at once
  // Any free worker does any job, so there is no staff screen. Gathering by itself always leaves one
  // worker free, so a request or a delivery never has to wait for the gatherers.
  anyJob: true,
  // A missed normal wish costs trust whether it was accepted or not, so accepting it is no real choice.
  // Normal wishes are taken as soon as there is room; only bonus wishes (×2) wait for the player.
  autoAccept: true,
  cards: true,               // choose one of three gift cards every New Year
  events: true,              // storms, festivals and northern lights
  streaks: true,             // wishes finished close together pay more
  plan: true,                // the next letters are known, islands keep a stock, early wishes pay more
  helpers: true              // elves that take over the clicks, one kind after the other
};

// Planning ahead. A wish finished within its days (see readyDays) is "ready in time".
export const plan = {
  letters: 3,                // how many letters the player sees before they arrive
  pay: .5,                   // extra gold for a wish that is ready in time
  days: 12, daysPerIsland: 4, // time for a wish, and for each other island it needs
  easy: 1.3, quick: 1.3,     // more time on Easy, and in the short games, which grow faster
  faster: .09,               // every year the time gets shorter by this share, because the team gets better
  targets: [0, 3, 6],        // an island keeps this many of a material
  stars: [.4, .65]           // the share of wishes ready in time for two and three stars
};

// Elves. Each kind comes in its own year. The first of each kind is free, the next ones cost gold.
export const helpers = {
  deliver: { year: 2, quick: 2 },   // sends everything that is ready from this island
  ask: { year: 3, quick: 2 },       // asks other islands for what this island needs
  store: { year: 4, quick: 3 }      // keeps a stock of every material, not only of one
};
export const helperPrices = [0, 60, 90, 120, 150, 180];
export const HELPER_SECONDS = 2;     // how often an elf looks around

// A story lasts 8 years. A short game and the daily challenge last 4.
export const modes = {
  story: { years: 8, wishes: [7, 12, 15, 17, 18, 21, 26, 32] },
  short: { years: 4, wishes: [8, 13, 18, 25], quick: true },
  daily: { years: 4, wishes: [8, 13, 18, 25], quick: true }
};

// How many wishes arrive on Easy, Normal and Hard, compared with the lists above.
// Hard was 1.2. Auto accept saves the player time, so Hard needs a few more wishes to stay hard.
export const wishRate = [.65, 1, 1.3];

// perks: multiply (speeds, gold, prices) or add (workers, wishes).
export const cards = {
  hands: { workers: 1 }, desk: { wishCapacity: 1 }, wind: { flight: 1.4 }, boots: { ground: 1.35 }, tools: { gather: .5 },
  coins: { gold: 1.25 }, sale: { price: .7 }, bold: { bonusPay: 1 }, chain: { streakTime: 2, gold: 1.1 }, calm: { calm: 1, flight: 1.2 }, helper: { autoSend: 1 },
  heart: {}                  // gives back 2 trust at once; only offered when trust is low
};
const noPerks = { workers: 0, wishCapacity: 0, flight: 1, ground: 1, gather: 1, gold: 1, price: 1, bonusPay: 0, streakTime: 1, calm: 0, autoSend: 0 };
export function perksOf(picked) {
  const perks = { ...noPerks };
  for (const id of picked) for (const [key, value] of Object.entries(cards[id])) perks[key] = noPerks[key] === 1 ? perks[key] * value : perks[key] + value;
  return perks;
}

export const events = {
  storm: { days: 45, speed: .4 },       // flights to and from this branch are slow
  festival: { days: 45, pay: 1.5 },     // wishes of this branch pay more
  aurora: { days: 45, time: .35 }       // gathering here is much faster
};
export const streak = { days: 9, step: .1, most: .5 };

// Gold for levels 1 to 5.
const doubling = first => [1, 2, 4, 8, 16].map(step => first * step);
export const costs = {
  harvestSeconds: doubling(25), groundSpeed: doubling(25), flightSpeed: doubling(25), wishCapacity: doubling(25),
  storage: doubling(30),     // not sold in the game
  // Unity starts at 50. At that price, buying only workers won every Normal test game.
  workers: doubling(100)
};
