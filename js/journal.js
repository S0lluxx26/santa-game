import { S, T } from './settings.js';
import { CHAPTERS, PATHS, MILESTONES } from './campaign.js';

// Shortcuts always point at the same paused journal. Prioritise time-limited events.
export function entry(c) {
  const f = c.forecast;
  if (c.finale) return ['bookStory', S('eve') + ' ' + c.packed.length + '/6 · ' +
    (c.complete ? '✓' : S('eveDays', c.daysLeft))];
  if (f && c.world.dayOfYear >= 181)
    return ['bookTrade', S(f.active ? 'leanNow' : 'leanSoon', T(c.specialty(f.branch)))];
  if (c.canChoose) return ['bookStory', S('newPromise')];
  if (c.points) return ['bookSkills', S('journal') + ' · ★ ' + c.points];
  return ['bookStory', S('journal')];
}

export function journal(sheet, world, tab, { el, icon, close, visit, save, celebrate, found, openPlan }) {
  const c = world.campaign, islands = world.branches.filter(b => b.unlocked);
  let giver = islands.find(b => c.surplus(b)) ?? islands[0];
  let receiver = islands.find(b => b !== giver);
  const forecast = c.forecast;
  if (forecast && forecast.branch !== giver) receiver = forecast.branch;
  const text = str => el('p', {}, str);
  const action = (label, css, onclick, enabled = true) =>
    el('button.' + css, { disabled: !enabled, onclick }, label);
  const pane = el('.book-pane');
  const tabs = el('nav.book-tabs', { ariaLabel: S('journal') });
  const banner = el('.book-banner', {},
    el('img', { src:'assets/people/guide.webp', alt:'' }),
    el('div', {}, el('strong', {}, S('journal')), el('small', {}, S('from_year', world.year) + '   ·   ' + T('일시정지'))),
    action(T('닫기'), 'book-close', close));
  sheet.replaceChildren(banner, tabs, pane);
  const message = el('p.book-message', { role:'status' });
  const redraw = (feedback = '') => {
    const scroll = pane.scrollTop;
    save();
    draw();
    message.textContent = feedback;
    pane.scrollTop = scroll;
  };
  const art = (image, ...content) => el('.book-intro', {}, el('img', { src:'assets/ui/' + image, alt:'' }), el('div', {}, ...content));
  const warning = f => el('p.book-forecast', {}, '❄  ', el('strong', {}, T(f.branch.name) + ' · '),
    S('forecastText', T(c.specialty(f.branch)), f.discount));

  function stock(b, packing) {
    const i = b.stage - 1, item = c.specialty(b), spare = c.surplus(b);
    const sent = packing && c.packed.includes(i);
    const pending = world.orders.some(o => o.source === b && o.destination === b && o.item === item);
    const collect = action(pending ? S('incoming') : S('gather_item', T(item)), 'green.book-gather', () => {
      const reason = world.gatherByHand(b, item);
      if (!reason) visit(i);
      else {
        message.textContent = reason === 'full' ? S('tradeFull') : S('lightWait');
        pane.scrollTop = 0;
      }
    }, !pending && c.active);
    const pack = action(S('evePack'), 'gold.book-pack', () => {
      if (world.pack(b)) { celebrate(b, c.complete); redraw(); }
    });
    return el('.book-stock' + (sent ? '.sent' : ''), {}, icon(item),
      el('div', {}, el('b', {}, T(b.name) + ' · ' + T(item)), el('small', {}, S('bookStock', b.stock(item), spare))),
      sent ? el('strong', {}, '✓') : packing && spare ? pack : collect);
  }

  function eve() {
    const active = c.finale && !c.complete;
    const finished = world.year === world.finalYear && !c.daysLeft;
    const status = c.complete ? S('eveSuccess') + ' +300 G' : finished ? S('eveLate') : active ? S('eveDays', c.daysLeft) : '';
    const node = el('section.eve', {}, art('wish-gift.png', el('h3', {}, S('eve') + '  ·  ' + c.packed.length + '/6'),
      status ? el('b', {}, status) : null, text(S('eveHelp'))));
    if (world.year === world.finalYear) {
      node.append(el('.eve-lights', {}, ...islands.map(b => el('div' + (c.packed.includes(b.stage-1) ? '.lit' : ''),
        { title:T(b.name) }, icon(c.specialty(b))))));
    }
    if (active) {
      const ready = islands.filter(b => !c.packed.includes(b.stage - 1) && c.surplus(b));
      if (ready.length > 1) node.append(action(S('eveAll') + ' · ' + ready.length, 'gold.pack-all', () => {
        for (const b of ready) if (world.pack(b)) celebrate(b, c.complete);
        redraw();
      }));
      const missing = islands.filter(b => !c.packed.includes(b.stage - 1) && !c.surplus(b) &&
        b.free > 0 && world.hasSpace(b, c.specialty(b)) &&
        !world.orders.some(o => o.source === b && o.destination === b && o.item === c.specialty(b)));
      if (missing.length > 1) node.append(action(S('eveGather') + ' · ' + missing.length, 'green.gather-all', () => {
        for (const b of missing) world.gatherByHand(b, c.specialty(b));
        close();
      }));
      node.append(el('.book-grid', {}, ...islands.map(b => stock(b, true))));
    }
    return node;
  }

  function story() {
    const panel = el('section.promises');
    if (!c.choices.length && !c.canChoose) panel.append(text(S('bookIntro')));
    for (const [i, { year, options }] of CHAPTERS.entries()) {
      const chosen = c.choices[i];
      const line = el('.promise', {}, el('b', {}, S('from_year', year)));
      if (chosen) line.append(text('✓ ' + S('pick_' + chosen)));
      else if (i === c.choices.length && c.canChoose) {
        line.append(text(S(i === 0 ? 'firstFork' : 'fork_' + c.choices[0])),
          el('small', {}, S('chooseOnce')), el('.promise-options', {}, ...options.map(id =>
            action(S('pick_' + id), 'green.pick-' + id, () => {
              if (c.choose(id)) redraw();
            }))));
      } else line.append(text('☆  ' + S('newPromise')));
      panel.append(line);
    }
    const sections = [panel, eve()];
    if (world.year === world.finalYear) sections.reverse();
    return sections;
  }

  function market() {
    const exchange = el('section.exchange', {}, art('elf-store.svg', el('h3', {}, S('tradeLeft', c.remaining)), text(S('marketHelp'))));
    if (c.forecast) exchange.append(warning(c.forecast));
    if (!receiver) exchange.append(text(S('tradeLocked')));
    else if (c.remaining && c.active) {
      const choose = (name, value, options, change) => el('label', {}, S(name),
        el('select.' + name, { onchange: e => change(islands[Number(e.target.value)]) }, ...options.map(b =>
          el('option', { selected: b === value, value: islands.indexOf(b) }, T(b.name) + ' · ' + T(c.specialty(b)) + ' ×' + c.surplus(b)))));
      const form = el('.book-pair', {},
        choose('tradeGive', giver, islands, b => {
          if (b === receiver) receiver = giver;
          giver = b;
          draw();
        }),
        choose('tradeGet', receiver, islands.filter(b => b !== giver), b => { receiver = b; draw(); }));
      const can = c.canTrade(giver, receiver);
      exchange.append(form, action(can ? S('bookTrade') + (c.tradeBonus ? '  +' + c.tradeBonus + ' G' : '') :
        S(!c.surplus(giver) ? 'tradeNeed' : 'tradeFull'), 'green.book-exchange', () => {
        if (!world.trade(giver, receiver)) return;
        celebrate(receiver);
        redraw('✓  ' + T(giver.name) + ' −1 ' + T(c.specialty(giver)) + '  →  ' + T(receiver.name) + ' +1 ' + T(c.specialty(receiver)));
      }, can));
    }
    return [exchange, el('.book-grid', {}, ...islands.map(b => stock(b, false)))];
  }

  function skills() {
    const n = world.lifetimeCompleted, next = MILESTONES.find(x => x > n);
    const tree = el('section.skill-tree', {}, art('star.svg', el('h3', {}, S('learnPoints', c.points)),
      text(next ? S('learnNext', n, next) : S('learnMax')), el('small', {}, S('chooseOnce'))));
    if (!c.skills.length) tree.append(el('p.book-forecast', {}, S('skillTip')));
    for (const [i, path] of PATHS.entries()) {
      const nodes = path.map(id => {
        const owned = c.skills.includes(id);
        return action((owned ? '✓ ' : '') + S('skill_' + id), 'skill-' + id + (owned ? '.learned' : '.green'), () => {
          if (c.learn(id)) redraw();
        }, c.active && c.canLearn(id));
      });
      tree.append(el('.skill-path', {}, el('img', { src:'assets/ui/' + ['up-gather.svg','up-fly.svg','coin.webp'][i], alt:'' }),
        nodes[0], el('b', {}, '→'), nodes[1]));
    }
    if (c.skills.length && world.year === 1 && world.letters.length) {
      tree.append(el('.skill-next', {}, text(S('skillNext')), action(S('plan_short'), 'green.skill-plan', openPlan)));
    }
    return [tree];
  }

  function letters() {
    const order = world.branches.map((b, i) => i);
    if (found !== undefined) order.unshift(...order.splice(order.indexOf(found), 1));
    return [art('elf-ask.svg', el('h3', {}, S('bookPages') + ' · ' + c.pages.length + '/6'), text(S('pageHint'))),
      el('.book-grid', {}, ...order.map(i => {
        const b = world.branches[i], read = c.pages.includes(i);
        return el('article.book-letter' + (read ? '.read' : ''), {},
          el('b', {}, (read ? '✉ ' : '☆ ') + (i + 1) + ' · ' + T(b.name)),
          read ? text(S('page' + i)) : b.unlocked ? action((c.canFind(i) ? '✉ ' : '') + S('visitIsland'), 'green', () => visit(i)) :
            el('small', {}, i === 1 ? S('tradeLocked') : S('from_year', world.unlockYear(b))));
      }))];
  }

  function draw() {
    const sections = { bookStory: story, bookTrade: market, bookSkills: skills, bookPages: letters };
    tabs.replaceChildren(...Object.keys(sections).map(key => {
      const badge = key === 'bookSkills' && c.points ? ' +' + c.points : key === 'bookStory' && c.canChoose ? ' •' : '';
      const node = action(S(key) + badge, key, () => { tab = key; draw(); pane.scrollTop = 0; });
      node.setAttribute('aria-pressed', String(tab === key));
      return node;
    }));
    message.textContent = '';
    pane.replaceChildren(message, ...sections[tab]());
  }
  draw();
}
