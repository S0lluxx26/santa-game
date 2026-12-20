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
  bonusByChoice: true        // normal wishes are accepted first, bonus wishes one at a time
};

// Gold for levels 1 to 5.
const doubling = first => [1, 2, 4, 8, 16].map(step => first * step);
export const costs = {
  harvestSeconds: doubling(25), groundSpeed: doubling(25), flightSpeed: doubling(25), wishCapacity: doubling(25),
  storage: doubling(30),     // not sold in the game
  // Unity starts at 50. At that price, buying only workers won every Normal test game.
  workers: doubling(100)
};
