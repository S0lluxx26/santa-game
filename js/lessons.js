// A suggestion only. Never queue a job, displace a player's stock target,
// or count an unaccepted bonus letter as guaranteed demand.
export function stockLesson(world) {
  const demand = new Map();
  for (const letter of world.letters) {
    if (letter.extra) continue;
    for (const item of letter.spec.required) {
      const b = world.producers.get(item);
      if (!b?.unlocked || b.target(item) || (!b.helpers.store && Object.values(b.targets).some(Boolean))) continue;
      demand.set(item, (demand.get(item) ?? 0) + 1);
    }
  }
  let best = null;
  for (const [item, count] of demand) {
    const branch = world.producers.get(item);
    const incoming = world.orders.filter(o => o.destination === branch && o.item === item).length;
    const committed = branch.required(item) + world.orders.filter(o =>
      o.source === branch && o.item === item && o.signal && !o.queued && !o.inTransit).length;
    const spare = Math.max(0, branch.stock(item) + incoming - committed);
    const needed = count - spare;
    if (needed > (best?.needed ?? 0)) best = { branch, item, count, needed };
  }
  return best;
}

// Recover only the opening lesson from an interrupted first session.
// A saved worker selection is transient, so restore the step before it.
export function resumeLesson(world, step, seen) {
  if (seen || world.year !== 1 || world.over || !Number.isInteger(step)) return -1;
  if (step === 4 && world.lifetimeCompleted === 1) return 4;
  if (world.lifetimeCompleted || step < 0 || step > 3) return -1;
  return step === 2 ? 1 : step;
}
