// All screens, buttons and labels. They are normal HTML on top of the three.js map.
import { magic } from './magic.js';
import { journal, entry } from './journal.js';
import { resumeLesson, stockLesson } from './lessons.js';
import { garland } from './garland.js';
import { miniMap } from './minimap.js';
import { World, ROLES, UPGRADES, groupItems, seeded } from './world.js';
import { missions } from './data.js';
import { rules, modes, plan, streak as chain } from './balance.js';
import { ITEMS, ITEM_KEYS } from './view.js';
import { T, F, S, LANGUAGES, settings, keepSettings, showLanguage, load, store, hasSave,
  applyVolume, playMusic, pauseMusic, allowSound, tap, bell, cheer, fanfare, pop, comfort, wind, festivalBells } from './settings.js';

const PAGE = 3;
const ROLE_ROWS = [['자원 채취', ROLES.gathering], ['교신', ROLES.radio], ['자원 전달', ROLES.delivery]];
// Name, kind, picture and what it does in a few words.
const UPGRADE_ROWS = [['채취 속도', UPGRADES.speed, 'gather', '재료를 더 빨리 모아요'], ['지상 속도', UPGRADES.groundSpeed, 'walk', '걸어서 더 빨리 가요'],
  ['공중 속도', UPGRADES.flightSpeed, 'fly', '썰매가 더 빨리 날아요'], ['직원 수', UPGRADES.workers, 'team', '일하는 직원이 늘어요'],
  ['소원 수용량', UPGRADES.wishCapacity, 'wishes', '소원을 더 많이 받아요']];
const MODES = ['story', 'short', 'daily'];
// The picture on each gift card.
const CARD_ITEMS = { hands: 'yam', desk: 'wood', wind: 'down', boots: 'hide', tools: 'chestnut', coins: 'acorn', sale: 'pumpkin', bold: 'maple', chain: 'pearl', calm: 'ice', helper: 'straw', heart: 'coconut' };
const BADGES = {
  win: w => w.cleared && w.mode === 'story', perfect: w => w.stars === 3, hard: w => w.cleared && w.difficulty === 2, combo: w => w.bestStreak >= 10,
  brave: w => w.bonusDone >= 20, islands: w => w.branches.every(b => b.unlocked), daily: w => w.cleared && w.mode === 'daily', rich: w => w.totalEarned >= 15000
};
const ELVES = ['deliver', 'ask', 'store'];
const archive = () => {
  const pages = load('letters');
  return Array.isArray(pages) ? [...new Set(pages.filter(i => Number.isInteger(i) && i >= 0 && i < 6))].sort() : [];
};
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
// The Christmas Star: one ray for each year, bright after that Christmas.
function starPicture(rays, lit) {
  const point = (r, a) => `${(50 + Math.sin(a) * r).toFixed(1)},${(50 - Math.cos(a) * r).toFixed(1)}`, half = Math.PI / rays;
  const ray = i => `<polygon class="${i < lit ? 'lit' : ''}" points="50,50 ${point(21, (2 * i - 1) * half)} ${point(47, 2 * i * half)} ${point(21, (2 * i + 1) * half)}"/>`;
  return el('.big-star', { innerHTML: `<svg viewBox="0 0 100 100" aria-hidden="true">${Array.from({ length: rays }, (_, i) => ray(i)).join('')}</svg>` });
}
const DIFFICULTIES = ['쉬움', '보통', '어려움'];
// With auto-accept, the four visible steps start at worker selection.
const ACCEPT_WISH = '소원이 도착했어요! 나무 옆의 빨간 ! 를 눌러 수락하세요.';
const LESSON_STEPS = 5;
const REFUSED = { busy: '쉬고 있는 직원이 없어요.', full: '이 재료는 더 보관할 수 없어요.', nothing: '지금은 이 지부에 부탁하거나 보낼 재료가 없어요.' };
const GUIDE_KEYS = '이동: 지도 드래그 또는 WASD  ·  확대: 휠 또는 두 손가락  ·  일시정지: Esc';

// el('button.green', { onclick }, child, 'text') makes one HTML element.
function el(name, options, ...children) {
  const [tag, ...classes] = name.split('.');
  const node = document.createElement(tag || 'div');
  node.className = classes.join(' ');
  if (tag === 'button') node.type = 'button';
  Object.assign(node, options);
  node.append(...children.filter(child => child !== null && child !== undefined));
  return node;
}
const button = (text, style, onclick) => el(`button.${style}`, { onclick }, text);
// These change the page only when something is different, so they are cheap to call in every frame.
const write = (node, text) => { if (node.shown !== text) node.textContent = node.shown = text; };
const show = (node, visible) => { if (node.hidden === visible) node.hidden = !visible; };
const tidy = value => String(Math.round(value * 100) / 100);
const iconAt = i => el('i.icon', { style: `background-position:${i % 6 * 20}% ${Math.floor(i / 6) * 100 / 3}%` });
const icon = item => iconAt(ITEMS.indexOf(item));

export class Screens {
  constructor(root, canvas, view) {
    Object.assign(this, { root, canvas, view });
    this.difficulty = 1;
    this.mode = 'story';
    this.keys = new Set();
    this.loadFailed = false;
    this.#buildHud();
    this.view.setCalm(settings.calm);
    this.#listen();
    this.#resize();
    // Things below the top bar follow its real height, which changes with the language and the window.
    new ResizeObserver(() => document.documentElement.style.setProperty('--hud-top', this.header.getBoundingClientRect().bottom + 'px')).observe(this.header);
  }

  // Shows the title screen in front of a new world.
  open(world) {
    this.#setWorld(world);
    this.#title();
    playMusic('title');
  }

  #setWorld(world) {
    this.world = world;
    this.bestWishes = Math.max(Number(load('bestWishes')) || 0, world.lifetimeCompleted);
    if (world.lifetimeCompleted > (Number(load('bestWishes')) || 0)) store('bestWishes', this.bestWishes);
    this.villageOpen = false;
    this.villageIndex = 0;
    this.selected = world.branches[0];
    // Draw the lists again, because their buttons belong to one world.
    this.shownWishes = this.shownTasks = this.shownWishState = null;
    this.menu = null;            // null, tree, assign, contact or upgrade
    this.page = 0;
    this.speed = 1;
    this.savedMonth = -1;
    // With auto accept there is no ! to press, so the old first hint would be wrong.
    this.message = rules.autoAccept ? '' : T('나무 옆 ! 로 의뢰 수락   ·   직원 배치에서 채취 인원을 늘리면 자동으로 일해요.');
    this.resultShown = false;
    this.drag = null;
    this.report = this.picker = this.recordsShown = this.planner = null;
    this.chapter = world.year;   // the last year whose story was told
    this.worker = null;          // { branch, figure } while a worker is selected
    this.coach = -1;             // step of the guided first wish
    this.ordered = false;
    this.firstGold = 0;
    this.prepared = null;
    this.learnedContact = !!load('seen.contact');
    this.requestHint = null;
    this.listOpen = false;
    this.windows.replaceChildren();
    this.effects.replaceChildren();
    this.confettiLayer.replaceChildren();
    this.tutorial = this.titleScreen = this.pausePanel = this.guide = this.options = null;
    show(this.notice, false);
    for (const label of this.labels) label.until = 0;
    this.view.setWorld(world);
    this.view.resetView(0);
    world.on('changed', (branch, text, value) => this.#changed(branch, text, value));
    world.on('gold', (branch, gold, ready) => { this.#goldEffect(branch, gold, ready); this.view.celebrate(branch); });
    world.on('streak', (branch, count) => { cheer(count); this.#confetti(branch); });
    world.on('weather', (event, step) => this.#weather(event, step));
    world.on('prize', (key, amount) => {
      this.#notify(S(key) + '  +' + amount + ' G');
      this.dirty = true;
    });
    world.on('warning', months => this.#notify(months === 1 ? T('크리스마스까지 1개월 남았어요!') : F('크리스마스까지 {0}개월 남았어요!', months)));
    this.dirty = true;
  }

  get waiting() { return this.titleScreen || this.tutorial || this.pausePanel || this.guide || this.options || this.resultShown || this.report || this.picker || this.recordsShown || this.planner; }

  // Messages --------------------------------------------------------------

  #changed(branch, text, value) {
    this.message = value === undefined ? T(text) : F(text, T(value));
    if (text.startsWith('의뢰 완료')) pop(); else bell();
    if (!branch && !text.startsWith('새 ') && this.menu !== 'contact') this.#notify(this.message);
    this.dirty = true;
  }
  #notify(text) {
    this.message = text;
    this.notice.textContent = text;
    this.noticeUntil = performance.now() + 4000;
    show(this.notice, true);
    this.dirty = true;
  }
  #weather({ kind, branch, from }, step) {
    if (step > 2) return;
    const { world } = this, name = T(world.branches[branch].name);
    const days = Math.max(1, Math.ceil((from - world.elapsed) * 365 / world.yearSeconds));
    if (kind === 'storm') wind(); else bell();
    this.#notify((step === 1 ? S('soon', days, name, S(kind)) + '.' : `${name}: ${S(kind)}!`) + ' ' + S(kind + '_info'));
  }
  // A small burst of paper snow over the branch. Calm mode leaves it out.
  #confetti(branch) {
    if (settings.calm || this.waiting) return;
    const point = this.view.home(branch.stage - 1, 6), burst = el('.confetti');
    burst.style.transform = `translate(${point.x}px,${point.y}px)`;
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + Math.random() * .4, far = 34 + Math.random() * 30;
      const piece = el('i');
      piece.style.setProperty('--x', `${(Math.cos(angle) * far).toFixed(0)}px`);
      piece.style.setProperty('--y', `${(Math.sin(angle) * far * .7 - 26).toFixed(0)}px`);
      piece.style.setProperty('--turn', `${Math.round(Math.random() * 540 - 270)}deg`);
      piece.style.background = ['#ffcd50', '#f05c6e', '#7fe0a8', '#9fd3ff', '#fff'][i % 5];
      burst.append(piece);
    }
    this.confettiLayer.append(burst);
    setTimeout(() => burst.remove(), 1600);
  }
  #branchError(branch, text) {
    this.message = T(text);
    const label = this.labels[branch.stage - 1];
    write(label.bubble, this.message);
    label.until = performance.now() + 5000;
    this.dirty = true;
  }
  #goldEffect(branch, gold, ready) {
    if (this.world.lifetimeCompleted > this.bestWishes) {
      this.bestWishes = this.world.lifetimeCompleted;
      store('bestWishes', this.bestWishes);
      if ([3, 12].includes(this.bestWishes)) this.#notify((this.world.dailyPaid && this.world.dailyGoal === this.bestWishes ? '+50 G · ' : '') + '★ ' + S(this.bestWishes === 3 ? 'hat1' : 'hat2') + ' · ' + S('village'));
    }
    if (this.world.lifetimeCompleted === 1) this.firstGold = gold;
    if (this.waiting) return;
    const node = el('.gold-effect', {}, el('span.wish-plus', {}, ready ? S('ready_done', plan.pay * 100) : '★ +1'), el('span', {}, el('img', { src: 'assets/ui/coin.webp', alt: '' }), `+${gold} G`));
    node.branch = branch.stage - 1;
    node.born = performance.now();
    this.effects.append(node);
  }

  // Main screen -----------------------------------------------------------

  #buildHud() {
    const root = this.root;
    this.labelLayer = el('.labels');
    this.labels = [];
    for (let i = 0; i < 6; i++) this.labels.push(this.#branchLabels(i));
    this.menuPanel = el('.tree-menu');
    this.labelLayer.append(this.menuPanel);
    this.effects = el('.effects');
    this.confettiLayer = el('.effects');
    this.selection = el('.selection', { hidden: true });

    const pictures = { date: 'snow.svg', gold: 'coin.webp', trust: 'heart.svg', done: 'star.svg' };
    this.statusParts = Object.keys(pictures).map(name => el('b'));
    this.status = el('.status', {}, ...Object.keys(pictures).map((name, i) =>
      el(`span.stat.stat-${name}`, {}, el('img', { src: `assets/ui/${pictures[name]}`, alt: '' }), this.statusParts[i])));
    // One button for the speed: each press goes 1× → 2× → 3× → 1×.
    this.speedButton = button('', 'speed', () => {
      const speed = this.speed % 3 + 1;
      this.speed = speed;
      this.#notify(F('진행 속도 {0}배', speed));
    });
    this.settingsButton = button('⚙\uFE0E', 'dark.icon-button', () => this.#settings());
    this.pauseButton = button('', 'dark.pause', () => this.#pause());
    this.pauseButton.append(el('i'), el('i'));
    this.listButton = button('', 'red.list-button', () => { this.listOpen = !this.listOpen; this.dirty = true; });
    this.helpButton = button('?', 'green.help.icon-button', () => this.#guide());
    this.planButton = el('button.green.icon-button.plan-button', { onclick: () => this.#plan() }, el('img', { src: 'assets/ui/plan.svg', alt: '' }), this.planMark = el('i', {}, '!'));
    this.header = el('header', {}, this.status, el('.tools', {}, this.listButton, rules.plan ? this.planButton : null, this.speedButton, this.pauseButton,
      el('i.tool-gap'), this.helpButton, this.settingsButton));

    this.chips = el('.chips');
    this.rescueButton = button('', 'red.rescue', () => this.#plan(true));
    this.rescueButton.hidden = true;
    this.bookButton = button('', 'book-button', () => this.#journal());
    this.bookButton.hidden = true;
    this.chips.append(this.bookButton, this.rescueButton);
    this.idleButton = button('', 'green.idle', () => this.#nextWorker());
    this.wishTitle = el('h2');
    this.wishHint = el('p');
    this.cards = el('.cards');
    this.pageText = el('span.page');
    this.pages = el('.pages', {}, button('◀', 'green', () => this.#turnPage(-1)), this.pageText, button('▶', 'green', () => this.#turnPage(1)));
    this.nextLetter = el('button.next-letter', { hidden: true, onclick: () => this.#plan() });
    this.sidebar = el('aside', {}, el('.wish-heading', {}, this.wishTitle, this.wishHint), this.cards, this.pages, this.nextLetter);

    this.contactHint = el('.contact-hint');
    this.contactCancel = button('', 'gray', () => this.close());
    this.contactBar = el('.contact-bar', { hidden: true }, this.contactHint, this.contactCancel);
    this.taskTitle = el('b');
    this.taskHint = el('p');
    this.taskButtons = el('.tasks');
    this.taskBar = el('.task-bar', { hidden: true }, el('.task-heading', {}, el('div', {}, this.taskTitle, this.taskHint), this.taskCancel = button('✕', 'gray', () => this.#dropWorker())), this.taskButtons);
    this.coachText = el('p');
    this.coachCount = el('b');
    this.coachSkip = button('', 'gray', () => this.#endCoach(this.coach < 4));
    this.coachAction = button('', 'green.coach-action', () => {
      if (this.waiting) return;
      if (this.coach === 1) this.#nextWorker();
      else if (this.coach === 2 && this.worker) this.#order(this.coachItem);
      else if (this.coach === 4) {
        this.#endCoach();
        if (this.world.campaign) this.#journal('bookSkills');
        else this.#plan();
      }
    });
    this.coachGift = el('img', { src: 'assets/ui/wish-gift.png', alt: '', hidden: true });
    this.coachCard = el('.coach', { hidden: true }, this.coachGift, this.coachCount, this.coachText, this.coachAction, this.coachSkip);
    this.coachText.setAttribute('aria-live', 'polite');
    this.coachArrow = el('.coach-arrow', { hidden: true }, el('i', {}, '▼'));
    this.notice = el('.notice', { hidden: true });
    this.notice.setAttribute('role', 'status');
    this.vacationText = el('b');
    this.vacationHint = el('p');
    this.skipButton = button('', 'green', () => this.world.advanceVacation(this.world.vacationRemaining));
    this.vacation = el('.vacation', { hidden: true }, el('div', {}, this.vacationText, this.vacationHint), this.skipButton);
    this.miniMap = miniMap(this.view, () => this.world);
    this.modal = el('.modal-layer');
    this.windows = el('.windows');
    root.append(this.labelLayer, this.confettiLayer, this.effects, this.selection, this.chips, this.idleButton, this.miniMap, this.header, this.sidebar, this.contactBar, this.taskBar,
      this.vacation, this.coachArrow, this.coachCard, this.modal, this.notice, this.windows);
    // Buttons click, and the first click of all allows music.
    document.addEventListener('pointerdown', allowSound, { capture: true });
    document.addEventListener('keydown', allowSound, { capture: true });
    root.addEventListener('click', event => { if (event.target.closest('button')) tap(); });
  }

  #branchLabels(i) {
    const branch = () => this.world.branches[i];
    const label = { until: 0 };
    label.name = el('.branch-name');
    label.letter = button('✉', 'gold.lost-letter', () => this.#journal('bookPages', i));
    label.staff = el('span');
    label.wishes = el('span');
    label.open = el('span.open', {}, el('i.person'), label.staff, el('i.star', {}, '★'), label.wishes, label.elves = el('span.elves'));
    label.lock = el('span');
    label.title = el('button.branch-title', { onclick: () => this.select(branch()) }, label.open, label.lock);
    label.mark = el('button.mark', { onclick: () => this.accept(branch()) });
    label.send = el('button.send', { onclick: () => this.#dispatch(branch()) }, el('img', { src: 'assets/ui/send.webp', alt: '' }));
    label.target = el('button.target', { onclick: () => this.select(branch()) });
    label.target.addEventListener('pointerdown', event => this.#pointerDown(event));
    label.radio = el('.radio', {}, el('i.person'), label.radioText = el('span'));
    label.bubble = el('.bubble');
    label.nodes = this.view.places[i].nodes.map(node => ({ ...node, plate: el('.plate') }));
    this.labelLayer.append(...label.nodes.map(node => node.plate), label.name, label.title, label.mark, label.send, label.target, label.radio, label.bubble, label.letter);
    return label;
  }

  #updateLabels() {
    const { world, view, menu, selected } = this;
    const unit = this.unit, contact = menu === 'contact', open = menu === 'tree' || menu === 'assign';
    // Labels shrink with the map, but stay readable.
    const zoom = Math.min(1.35, Math.max(this.compact ? .8 : .62, 9.2 / view.zoom)), scale = unit * zoom;
    const put = (node, x, y, size = 1) => {
      const place = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${(zoom * size).toFixed(3)})`;
      if (node.place !== place) node.style.transform = node.place = place;
    };
    const menuHeight = open ? this.menuPanel.offsetHeight : 0;
    // Keep the menu and the name above it below the top bar.
    const menuBottom = open ? Math.max(view.home(selected.stage - 1, 4.3).y, this.header.offsetTop + this.header.offsetHeight + 70 * scale + menuHeight) : 0;
    world.branches.forEach((branch, i) => {
      const label = this.labels[i], home = view.home(i), top = view.home(i, 4.3);
      const seen = !contact && !(open && branch !== selected);
      const ready = branch.unlocked && world.readyDeliveries(branch) > 0;
      const details = seen && branch.unlocked && view.zoom <= (this.compact ? Math.max(18.5, view.usualZoom) : 9.6);
      for (const node of label.nodes) {
        show(node.plate, details);
        if (!details) continue;
        node.plate.classList.toggle('goal', this.worker?.branch === branch);
        write(node.plate, `${T(node.item)}  ${branch.stock(node.item)}/${world.storageFor(branch, node.item)}`);
        const point = view.project(node.point);
        put(node.plate, point.x, point.y + 24 * scale);
      }
      show(label.name, seen);
      show(label.letter, !!(details && !menu && !this.waiting && !this.worker && this.coach < 0 && world.campaign?.canFind(i)));
      show(label.title, seen);
      show(label.mark, seen && branch.waiting > 0 && (!rules.autoAccept || !!branch.offered?.extra));
      show(label.send, seen && ready);
      show(label.target, contact && branch.unlocked && branch !== selected);
      show(label.radio, contact && branch === selected);
      show(label.bubble, label.until > performance.now() && !contact);
      if (seen) {
        write(label.name, T(branch.name));
        show(label.open, branch.unlocked);
        show(label.lock, !branch.unlocked);
        write(label.staff, `${branch.totalAssigned}/${branch.workers}`);
        write(label.wishes, `${branch.acceptedCount}/${branch.wishCapacity}`);
        write(label.lock, this.#unlockText(branch));
        const elves = ELVES.filter(kind => branch.helpers[kind]).join();
        if (label.shownElves !== elves) {
          label.shownElves = elves;
          label.elves.replaceChildren(...elves.split(',').filter(Boolean).map(kind => el('img', { src: `assets/ui/elf-${kind}.svg`, alt: S('elf_' + kind) })));
        }
        // Normal wishes come first. The gold button offers a bonus wish.
        const bonus = !!branch.offered?.extra, offers = branch.missions.filter(w => !w.accepted && w.extra === bonus).length;
        write(label.mark, `${bonus ? '×' + world.bonusPay : '!'}  ${offers}`);
        label.mark.classList.toggle('bonus', bonus);
        const nameY = open && branch === selected ? menuBottom - menuHeight - 34 * scale : top.y - 20 * scale;
        put(label.name, top.x, nameY);
        if (!label.letter.hidden) {
          const title = S('bookPages') + ' · ' + T(branch.name);
          if (label.letter.title !== title) label.letter.ariaLabel = label.letter.title = title;
          put(label.letter, top.x - 140 * scale - 24, nameY, 1 / zoom);
        }
        put(label.title, home.x, home.y + 95 * scale);
        put(label.mark, home.x + 163 * scale, home.y + 95 * scale);
        put(label.send, top.x + 182 * scale, nameY);
        if (!label.bubble.hidden) put(label.bubble, top.x, nameY - 62 * scale);
      } else if (contact && branch.unlocked) {
        const y = home.y + 40 * scale, size = this.compact ? .9 : 1 / zoom;
        if (branch === selected) {
          write(label.radioText, rules.anyJob ? `${branch.free}/${branch.workers}` : `${branch.active(ROLES.radio)}/${branch.assigned[ROLES.radio]}`);
          put(label.radio, home.x, y, size);
        } else {
          write(label.target, `${T(branch.name)}  ${rules.anyJob ? branch.free : branch.totalAssigned}/${F('{0}명', branch.workers)}\n${T('소원')} ${branch.acceptedCount}/${branch.wishCapacity}`);
          label.target.classList.toggle('chosen', !!this.drag?.chosen?.includes(branch));
          put(label.target, home.x, y, size);
        }
      }
    });
    show(this.menuPanel, open);
    if (open) {
      const top = view.home(selected.stage - 1, 4.3), half = this.menuPanel.offsetWidth / 2 + 6;
      const x = Math.min(view.width - half, Math.max(half, top.x));
      this.menuPanel.style.transform = `translate(${x.toFixed(1)}px,${menuBottom.toFixed(1)}px) translate(-50%,-100%)`;
    }
    for (const node of [...this.effects.children]) {
      const age = (performance.now() - node.born) / 1000;
      if (age > 2.2) { node.remove(); continue; }
      const point = view.home(node.branch, 6 + age * .8);
      if (this.coach === 4 && this.compact && view.height < 500) point.y = view.height * .77;
      node.style.transform = `translate(${point.x}px,${point.y}px) translate(-50%,-50%) scale(${Math.min(1, .6 + age * 2).toFixed(2)})`;
      node.style.opacity = Math.min(1, (2.2 - age) / .6);
    }
  }

  #unlockText(branch) {
    const year = this.world.unlockYear(branch);
    if (year > this.world.finalYear) return S('story_only');
    return branch.stage === 2 ? T('1년 차 6월에 자동 해금') : F('{0}년 차에 자동 해금', year);
  }

  #updateStatus() {
    show(this.miniMap, this.coach < 0 && this.taskBar.hidden && !(this.compact && this.listOpen));
    this.miniMap.draw();
    const { world } = this, { month, day } = world.date, two = value => String(value).padStart(2, '0');
    const [date, gold, trust, done] = this.statusParts;
    write(date, `${F('{0}년', `${world.year}/${world.finalYear}`)}  ${two(month)}/${two(day)}`);
    write(gold, `${world.gold} G`);
    write(trust, `${world.trust}/5`);
    write(done, `${world.totalCompleted}/${world.totalMissions}`);
    done.parentNode.title = T('소원');
    // A soft warning when trust is low.
    trust.parentNode.classList.toggle('low', world.trust <= 2);
    write(this.speedButton, ['▶ 1×', '▶▶ 2×', '▶▶▶ 3×'][this.speed - 1]);
    this.speedButton.classList.toggle('chosen', this.speed > 1);
    const chips = [];
    if (world.streakLeft > 0 && this.coach < 0 && world.branches.some(b => b.acceptedCount || b.waiting)) {
      const bonus = Math.round(Math.min(chain.most, world.streak * chain.step) * 100);
      chips.push(['combo', '★ ×' + world.streak + ' · ' + S('combo_time', Math.ceil(world.streakLeft), bonus)]);
    }
    const storm = world.storm;
    if (storm) write(this.rescueButton, '❄ ' + S('sendRescue') + ' · ' + T(world.branches[storm.branch].name) + ' · ' + Math.ceil((storm.to-world.now)*365/world.yearSeconds) + 'd');
    show(this.rescueButton, !!storm && !this.menu && !this.waiting && !world.inVacation);
    for (const { kind, branch, from, to, told } of world.events) {
      if (kind === 'storm' && told === 2) continue;
      if (told !== 1 && told !== 2) continue;
      const days = Math.max(1, Math.ceil(((told === 1 ? from : to) - world.elapsed) * 365 / world.yearSeconds));
      chips.push([kind, S(told === 1 ? 'soon' : 'active', days, T(world.branches[branch].name), S(kind))]);
    }
    show(this.bookButton, !!world.campaign && !this.menu && !this.waiting && !this.worker && this.coach < 0 &&
      !world.inVacation && !(this.compact && this.listOpen));
    if (!this.bookButton.hidden) {
      write(this.bookButton, '✦  ' + entry(world.campaign)[1]);
      this.bookButton.classList.toggle('eve-ready', world.campaign.finale);
    }
    while (this.chips.children.length < chips.length + 2) this.chips.append(el('.chip', {}));
    [...this.chips.children].slice(2).forEach((node, i) => {
      show(node, i < chips.length && this.menu !== 'contact');
      if (i < chips.length) { write(node, chips[i][1]); node.className = 'chip ' + chips[i][0]; }
    });
    if (rules.plan) {
      const offer = world.invitation;
      write(this.planMark, offer && !offer.choice ? '★' : '!');
      show(this.planMark, !!(offer && !offer.choice) || this.#freeElf());
      for (const { branch, wish, bar, text } of this.readyBars ?? []) {
        const left = world.readyLeft(branch, wish), days = Math.ceil((wish.due - world.now) * 365 / world.yearSeconds);
        show(bar, left > 0);
        if (left <= 0) continue;
        bar.firstChild.style.width = (left * 100).toFixed(1) + '%';
        write(text, S('ready_left', plan.pay * 100, days));
      }
      const [next] = world.letters, days = next ? Math.max(0, Math.ceil((next.at - world.now) * 365 / world.yearSeconds)) : 0;
      show(this.nextLetter, !!next);
      const key = next && [next.spec.id, next.branch.id, settings.language].join();
      if (next && this.nextLetter.key !== key) {
        this.nextLetter.key = key;
        this.nextLetter.replaceChildren(el('span', {}, el('b', {}, S('next_letter')), this.nextDays = el('small')), el('span.letter-to', {}, el(`i.dot.${next.branch.id}`), T(next.branch.name)), this.#letterItems(next));
      }
      if (next) write(this.nextDays, S('in_days', days));
      // With the sidebar folded, an empty wish count looks like the game has stopped.
      const preview = !!next && !this.wishCount && this.coach < 0;
      this.listButton.classList.toggle('preview', preview);
      write(this.listButton, preview ? S('nextIn', days) : T('소원') + ' ' + this.wishCount);
    }
    const free = world.branches.reduce((n, b) => n + (b.unlocked ? b.free : 0), 0);
    write(this.idleButton, S('free', free));
    show(this.idleButton, free > 0 && !this.worker && !this.menu && this.coach < 0);
    show(this.vacation, world.inVacation && !this.titleScreen);
    if (world.inVacation) write(this.vacationText, F('{0}  {1}초', T(world.summerVacation ? '여름휴가' : '겨울휴가'), Math.ceil(world.vacationRemaining)));
  }

  // Redraws everything that only changes after an action.
  #refresh() {
    this.dirty = false;
    const { world, menu } = this, contact = menu === 'contact';
    this.view.contacting = contact ? this.selected : null;
    this.root.classList.toggle('contacting', contact);
    this.root.classList.toggle('list-open', this.listOpen);
    this.settingsButton.ariaLabel = this.settingsButton.title = T('설정');
    this.helpButton.ariaLabel = this.helpButton.title = T('게임 방법');
    this.listButton.setAttribute('aria-expanded', String(this.listOpen));
    write(this.contactHint, T('나무를 클릭하거나 드래그해 교신할 지부를 선택하세요'));
    write(this.contactCancel, T('취소'));
    this.taskCancel.ariaLabel = T('취소');
    write(this.vacationHint, T('업무는 쉬어요. 업그레이드를 하기 좋은 시간이에요!'));
    write(this.skipButton, T('휴가 스킵'));
    this.pauseButton.ariaLabel = T('일시정지');
    this.bookButton.title = S('journal') + ' (J)';
    this.planButton.ariaLabel = this.planButton.title = S('plan');
    show(this.contactBar, contact);
    this.#wishList();
    this.#treeMenu();
    this.modal.replaceChildren();
    if (menu === 'upgrade') this.#upgradeWindow();
    if (world.over && !this.resultShown && !this.titleScreen) this.#result();
  }

  #turnPage(step) {
    this.page += step;
    if (this.menu !== 'contact') this.close();
    this.dirty = true;
  }

  #wishList() {
    const { world } = this, wishes = [];
    for (const accepted of [true, false])
      for (const branch of world.branches)
        for (const wish of branch.missions)
          if (!wish.complete && !wish.expired && wish.accepted === accepted) wishes.push({ branch, wish });
    const pages = Math.max(1, Math.ceil(wishes.length / PAGE));
    if (this.requestHint) {
      const index = wishes.findIndex(({ branch, wish }) => branch === this.requestHint && wish.accepted);
      if (index >= 0) this.page = Math.floor(index / PAGE);
    }
    this.page = Math.min(pages - 1, Math.max(0, this.page));
    write(this.wishTitle, wishes.length ? F('전체 지부 의뢰    {0}건', wishes.length) : T('새 의뢰를 기다리는 중이에요.'));
    this.wishCount = wishes.length;
    write(this.wishHint, world.mode === 'daily' ? this.#quest() : !wishes.length && world.letters.length ? S('peekTip') : S('hint'));
    if (!rules.plan) write(this.listButton, T('소원') + ' ' + this.wishCount);
    write(this.pageText, `${this.page + 1} / ${pages}`);
    show(this.pages, pages > 1);
    const shown = wishes.slice(this.page * PAGE, this.page * PAGE + PAGE);
    // A card under the mouse must not be replaced while the player clicks, so only changed cards are redrawn.
    // The next useful step for a wish, so the whole game can be played from this list.
    const action = (branch, wish) => {
      if (!wish.accepted) {
        if (branch.acceptedCount >= branch.wishCapacity) return rules.autoAccept ? 'slot_wait' : '';
        if (!rules.autoAccept) return 'accept';
        return wish.extra ? 'take_bonus' : '';
      }
      if (this.coach >= 0 && this.coach < 3) return 'clock_paused';
      if (world.canBring(branch)) return 'bring';
      if (branch.free > 0 && world.canAsk(branch)) return 'ask';
      return 'working';
    };
    for (const entry of shown) {
      entry.next = action(entry.branch, entry.wish);
      if (entry.next === 'working') {
        entry.item = world.gatherChoice(entry.branch, entry.wish);
        if (entry.item) entry.next = 'gather_item';
      }
    }
    const signature = shown.map(({ branch, wish, next, item }) => [branch.id, wish.spec.id, wish.accepted, wish.golden, branch.stockVersion, world.reward(branch, wish), next, item]).join() + settings.language;
    if (signature === this.shownWishes) return;
    this.shownWishes = signature;
    this.readyBars = [];
    this.cards.replaceChildren(...shown.map(({ branch, wish, next, item }) => {
      const state = wish.extra && !wish.accepted ? 'bonus' : wish.accepted ? 'active' : 'waiting';
      const bar = rules.plan && wish.due !== undefined ? el('.ready-bar', { hidden: true }, el('i'), el('span')) : null;
      if (bar) this.readyBars.push({ branch, wish, bar, text: bar.lastChild });
      const status = wish.extra ? `${T('추가')} ×${world.bonusPay}` + (wish.accepted ? ` · ${T('진행 중')}` : '') : T(wish.accepted ? '진행 중' : '대기');
      return el(`.card.${branch.id}${wish.extra ? '.bonus' : ''}${wish.golden ? '.golden' : ''}`, { onclick: () => this.#focus(branch) },
        wish.golden ? el('b.gold-label', {}, '★ ' + S('goldHint')) : null,
        el('strong', {}, el(`span.island`, {}, el(`i.dot.${branch.id}`), T(branch.name)), el(`span.state.${state}`, {}, status), el('span.pay', {}, el('img', { src: 'assets/ui/coin.webp', alt: '' }), `${world.reward(branch, wish)} G`)),
        el('p', {}, settings.language ? T(wish.spec.id) : wish.spec.text),
        el('.needs', {}, ...groupItems(wish.spec.required).map(([item, amount]) => {
          const have = branch.stock(item), maker = world.producers.get(item);
          return el(`span.need${have >= amount ? '.done' : ''}`, {}, el(`b.${maker.id}`, {}, icon(item)), el('span', {}, T(item)), el('small', {}, `${Math.min(have, amount)}/${amount}`));
        })),
        bar,
        wish.extra && !wish.accepted ? el('small.wish-advice', {}, S('bonusHint')) :
          world.year === 1 && (next === 'ask' || next === 'bring') ? el('small.wish-advice', {}, S(next === 'ask' ? 'routeAsk' : 'sendNow')) : null,
        el('.card-foot', {}, this.#wishAction(next, branch, wish, item)));
    }));
  }

  #wishAction(action, branch, wish, item) {
    if (!action) return null;
    if (['working', 'slot_wait', 'clock_paused'].includes(action)) return el('span.working', {}, S(action));
    const color = { bring: 'red', take_bonus: 'gold', gather_item: 'green.gather' }[action] ?? 'green';
    const label = item ? S(action, T(item)) : S(action).replace('×2', '×' + this.world.bonusPay);
    return button(label, 'act.' + color, event => {
      event.stopPropagation();
      tap();
      this.#act(action, branch, wish, item);
    });
  }

  #act(action, branch, wish, item) {
    const { world } = this;
    if (action === 'gather_item' && world.gatherChoice(branch, wish) === item &&
        world.gatherByHand(branch, item) === '') this.#dropWorker();
    if ((action === 'accept' || action === 'take_bonus') && !world.acceptOne(branch, wish)) this.#branchError(branch, '수락 가능한 소원 수가 가득 찼어요.');
    if (action === 'ask') world.askAll(branch);
    if (action === 'bring') world.bringAll(branch);
    this.dirty = true;
  }

  // Space or the button selects the next worker without work.
  #nextWorker() {
    const { world, view } = this, count = world.branches.length, start = this.worker ? this.worker.branch.stage : this.lastIdle ?? 0;
    for (let n = 0; n < count; n++) {
      const branch = world.branches[(start + n) % count], figure = branch.unlocked && branch.free > 0 ? view.idle(branch.stage - 1) : null;
      if (!figure) continue;
      const at = view.home(branch.stage - 1);
      if (at.x < 60 || at.y < 120 || at.x > view.width - (this.compact ? 60 : 480 * this.unit) || at.y > view.height - 120) view.focusOn(branch.stage - 1);
      this.#choose(branch, figure);
      this.lastIdle = branch.stage;
      return;
    }
  }

  #focus(branch) {
    if (this.menu === 'contact') return;
    this.close();
    this.listOpen = false;
    this.view.focusOn(branch.stage - 1);
  }

  #treeMenu() {
    const { menu, selected: branch, menuPanel: panel } = this;
    if (menu !== 'tree' && menu !== 'assign') return;
    // The clock can be stopped for the lesson. Always offer a way back to it.
    const back = button('✕', 'gray.tree-close', () => this.close());
    back.ariaLabel = T('닫기');
    if (!branch.unlocked) {
      panel.className = 'tree-menu paper actions';
      panel.replaceChildren(el('b.locked', {}, this.#unlockText(branch)), back);
    } else if (menu === 'tree') {
      panel.className = 'tree-menu paper actions';
      panel.replaceChildren(...[
        button(T('업그레이드'), 'green', () => this.#setMenu('upgrade')),
        rules.plan ? button(S('plan_short'), 'green', () => this.#plan()) : null,
        rules.anyJob ? null : button(T('직원 배치'), 'green', () => this.#setMenu('assign')),
        !this.world.branches[1].unlocked ? null : button(T('교신 명령'), 'green', () => {
          this.listOpen = false;
          this.view.showAll();
          this.#setMenu('contact');
        }), back].filter(Boolean));
    } else {
      panel.className = 'tree-menu paper staff';
      const change = (role, step) => {
        if (branch.assign(role, step)) this.dirty = true;
        else this.#branchError(branch, step > 0 ? '배치할 수 있는 인원이 없어요.' : '이 업무에 배치된 직원이 없어요.');
      };
      panel.replaceChildren(
        el('.row', {}, el('b', {}, `${T('직원 배치')}   ${branch.totalAssigned} / ${F('{0}명', branch.workers)}`), button(T('뒤로'), 'gray', () => this.#setMenu('tree'))),
        ...ROLE_ROWS.map(([name, role]) => el('.row', {}, el('b', {}, T(name)), button('◀', 'green', () => change(role, -1)),
          el('b.count', {}, F('{0}명', branch.assigned[role])), button('▶', 'green', () => change(role, 1)))));
    }
  }

  #setMenu(menu) {
    this.menu = menu;
    this.dirty = true;
  }

  #upgradeWindow() {
    const { world, selected: branch } = this;
    const shade = el('.shade', { onclick: event => { if (event.target === shade) this.close(); } });
    const buttons = UPGRADE_ROWS.map(([name, type, art, effect]) => {
      const cost = world.upgradeCost(branch, type), level = branch.level(type);
      const unit = value => type === UPGRADES.speed ? F('{0}초', tidy(value)) : tidy(value);
      const price = cost === null ? T('최대') : `${world.upgradeValues(branch, type).map(unit).join(' → ')}  /  ${cost}G`;
      const card = button('', cost !== null && world.gold >= cost ? 'green' : 'gray', () => {
        if (world.upgrade(branch, type)) {
          this.dirty = true;
          this.message = S('buildTrack', branch.builds);
          this.save();
          this.view.celebrate(branch);
        }
        else this.#branchError(branch, '골드가 부족하거나 최고 단계예요.');
      });
      card.append(el('i.upgrade-art', { style: `background-image:url(assets/ui/up-${art}.svg)` }),
        el('span', {}, el('b', {}, `${T(name)} Lv.${level}`), el('small', {}, T(effect)), el('em', {}, price)));
      return card;
    });
    shade.append(el('.sheet.upgrades', {},
      el('.heading', {}, el('h2', {}, `${T(branch.name)}   /   ${T('업그레이드')}`), el('b', {}, F('소지금 {0} G', world.gold)), button(T('닫기'), 'gray', () => this.close())),
      el('p', {}, F('채취 {0}초 · 지상 {1} · 공중 {2} · 직원 {3}명', tidy(branch.harvestSeconds * (world.campaign?.gather ?? 1)),
        tidy(branch.groundSpeed * (world.campaign?.walk ?? 1)), tidy(branch.flightSpeed * (world.campaign?.flight ?? 1)), branch.workers)),
      branch.builds === 0 ? el('p.build-advice', {}, S('buildTip')) : null,
      el('p.build-track', {}, S('buildTrack', branch.builds)),
      el('.grid', {}, ...buttons), button(S('village'), 'green.village-link', () => this.#plan(true)), el('p.small', {}, this.message)));
    this.modal.append(shade);
  }

  // Planning ahead ------------------------------------------------------------

  // Is there an elf that costs nothing and has no island yet?
  #freeElf() {
    const { world } = this;
    return !world.over && world.branches.some(branch => ELVES.some(kind => world.helperCost(branch, kind) === 0));
  }
  // The materials of a letter. A tick: enough of it is in stock where it is made.
  #letterItems({ spec }) {
    const { world } = this;
    return el('span.letter-items', {}, ...groupItems(spec.required).map(([item, amount]) => {
      const maker = world.producers.get(item), have = maker.stock(item) >= amount;
      return el(`span.need${have ? '.done' : ''}`, { title: `${T(item)} · ${T(maker.name)}` }, el(`b.${maker.id}`, {}, icon(item)), amount > 1 ? `×${amount}` : null);
    }));
  }

  // Santa's plan: what is coming, what each island keeps ready, and the elves. The game waits meanwhile.
  #quest() {
    const w = this.world;
    return w.dailyPaid ? '✓ ' + S('dailyPrize') : S('quest', w.lifetimeCompleted, w.dailyGoal);
  }

  #journal(tab, found) {
    const { world } = this, c = world.campaign;
    if (!c || this.waiting || world.over || this.coach >= 0) return;
    if (found !== undefined) {
      if (!c.discover(found)) return;
      store('letters', [...new Set([...archive(), ...c.pages])]);
      bell();
    }
    if (c.finale && (!tab || tab === 'bookStory')) c.introSeen = true;
    this.close();
    this.listOpen = false;
    const sheet = el('.sheet.journal', { role:'dialog', ariaLabel:S('journal') });
    this.planner = this.#window('dim', sheet);
    this.planner.addEventListener('click', e => { if (e.target === this.planner) this.#closePlan(); });
    journal(sheet, world, tab ?? entry(c)[0], {
      el, icon, found, close: () => this.#closePlan(),
      openPlan: () => { this.#closePlan(); this.#plan(); },
      save: () => { this.dirty = true; this.save(); tap(); },
      visit: i => { this.#closePlan(); this.view.resetView(i); },
      celebrate: (b, launch) => {
        this.view.celebrate(b);
        if (launch) { this.view.launchSleigh(); fanfare(); }
        else bell();
      }
    });
    this.save();
  }
  #plan(village = false) {
    if (!rules.plan || this.waiting || this.world.over) return;
    this.prepared = null;
    this.villageOpen = village;
    this.villageIndex = this.world.storm?.branch ?? (this.selected.unlocked ? this.selected.stage - 1 : 0);
    this.close();
    this.listOpen = false;
    this.planner = this.#window('dim', el('.sheet.plan'));
    this.planner.addEventListener('click', event => { if (event.target === this.planner) this.#closePlan(); });
    this.#drawPlan();
  }
  #closePlan() {
    this.planner.remove();
    this.planner = null;
    this.save();
    this.dirty = true;
  }
  #drawPlan() {
    const { world } = this, sheet = this.planner.firstChild, at = sheet.scrollTop;
    const date = time => { const { month, day } = world.dateAt(time); return `${month}/${day}`; };
    const letters = world.letters.map(letter => el('.plan-letter', {}, el('b.when', {}, date(letter.at)), el('span.letter-to', {}, el(`i.dot.${letter.branch.id}`), T(letter.branch.name)),
      this.#letterItems(letter), letter.golden ? el('span.state.bonus', { title:S('golden') }, '★ ×2') :
        letter.extra ? el('span.state.bonus', {}, `×${world.bonusPay}`) : null));
    const events = world.events.filter(event => !event.rescued && event.to > world.elapsed).map(({ kind, branch, from, to }) =>
      el(`.plan-event.${kind}`, {}, el('b', {}, `${date(from)} – ${date(to)}`), el('span', {}, `${T(world.branches[branch].name)}: ${S(kind)}`), el('small', {}, S(kind + '_info'))));
    const redraw = () => { this.dirty = true; this.#drawPlan(); };
    const elf = (branch, kind) => {
      const name = S('elf_' + kind), cost = world.helperCost(branch, kind), year = world.helperYear(kind);
      const picture = el('img', { src: `assets/ui/elf-${kind}.svg`, alt: '' });
      if (branch.helped(kind)) return el('span.elf.here', { title: name }, picture, el('b', {}, '✓'));
      const node = el(`button.elf.${cost !== null && world.gold >= cost ? 'green' : 'gray'}`, { title: name, ariaLabel: `${name}, ${T(branch.name)}`, onclick: () => {
        if (!world.hire(branch, kind)) return;
        cheer(1);
        redraw();
      } }, picture, el('b', {}, cost === null ? S('from_year', year) : cost === 0 ? S('free_elf') : `${cost} G`));
      node.disabled = cost === null || world.gold < cost;
      return node;
    };
    const keep = (branch, item) => {
      const wanted = world.letters.reduce((n, letter) => n + letter.spec.required.filter(name => name === item).length, 0);
      const amount = branch.target(item), next = plan.targets[(plan.targets.indexOf(amount) + 1) % plan.targets.length];
      return el(`button.keep${amount ? '.on' : ''}`, { ariaLabel: `${T(item)}: ${amount}`, onclick: () => { if (world.setTarget(branch, item, next)) redraw(); } },
        el(`b.${branch.id}`, {}, icon(item)), el('span', {}, T(item)), el('em', {}, amount ? S('keep', branch.stock(item), amount) : String(branch.stock(item))), wanted ? el('i', { title: S('letters') }, String(wanted)) : null);
    };
    const share = world.readyShare, [two, three] = plan.stars;
    const mark = (at, text) => el('i', { style: `left:${at * 100}%` }, text);
    const heading = el('.heading', {}, el('h2', {}, S(this.villageOpen ? 'village' : 'plan')), el('b', {}, F('소지금 {0} G', world.gold)),
      button(S(this.villageOpen ? 'plan_short' : 'village'), 'green.village-link', () => {
        this.villageOpen = !this.villageOpen;
        sheet.scrollTop = 0;
        redraw();
      }), button(T('닫기'), 'gray', () => this.#closePlan()));
    const daily = world.mode === 'daily' ? el('p.build-track', {}, this.#quest()) : null;
    if (this.villageOpen) {
      sheet.replaceChildren(heading, ...[daily, this.#village(redraw)].filter(Boolean));
      sheet.scrollTop = at;
      return;
    }
    const book = world.campaign && this.coach < 0 ? button('✦  ' + S('journal') + '  ·  ' + S('bookTrade') + ' / ' + S('bookSkills') + ' / ' + S('bookPages'),
      'book-button.plan-book', () => { this.#closePlan(); this.#journal('bookStory'); }) : null;
    const lesson = this.#prepLesson(redraw);
    sheet.replaceChildren(heading, ...(lesson ? [lesson] : []), ...(book ? [book] : []), ...(daily ? [daily] : []), ...(world.invitation ? [this.#routePanel()] : []),
      el('.plan-top', {},
        el('section', {}, el('h3', {}, S('letters')), ...(letters.length ? letters : [el('p', {}, S('no_letters'))]),
          ...(events.length ? [el('h3', {}, S('events')), ...events] : [])),
        el('section', {}, el('h3', {}, S('ready_title', plan.pay * 100)), el('p', {}, S('earlyPay', plan.pay * 100)),
          el('.ready-goal', {}, el('span', { style: `width:${(world.timed ? share : 0) * 100}%` }), mark(two, '★★'), mark(three, '★★★')),
          el('p.ready-count', {}, S('ready_count', world.ready, world.timed)))),
      el('h3', {}, S('islands')), el('p', {}, S(world.year < world.helperYear('store') ? 'keep_one' : 'keep_info', world.helperYear('store')) + ' ', el('b.wanted-hint', {}, S('wanted'))),
      ...(!world.branches[1].unlocked ? [] : [el('.elf-names', {}, ...ELVES.map(kind => el('span', {}, el('img', { src: `assets/ui/elf-${kind}.svg`, alt: '' }), el('span', {}, el('b', {}, S('elf_' + kind)), el('small', {}, S(`elf_${kind}_info`))))))]),
      el('.plan-islands', {}, ...world.branches.filter(branch => branch.unlocked).map(branch => el(`.plan-island.card.${branch.id}`, {},
        el('.plan-name', {}, el('strong', {}, el(`i.dot.${branch.id}`), T(branch.name)), world.branches[1].unlocked ? el('.elf-row', {}, ...ELVES.map(kind => elf(branch, kind))) : null),
        el('.keeps', {}, ...branch.items.map(item => keep(branch, item)))))));
    sheet.scrollTop = at;
  }

  #prepLesson(redraw) {
    const w = this.world;
    if (w.year !== 1 || this.coach >= 0 || !w.lifetimeCompleted || w.yearPending) return null;
    const tip = this.prepared ?? stockLesson(w);
    if (!tip) return null;
    const { branch, item, count } = tip, amount = branch.target(item), goal = plan.targets[1];
    if (this.prepared && !amount) return null;
    return el('.prep-lesson', {}, icon(item),
      el('p', { role:'status' }, amount ? '✓ ' + S('prepDone', T(item), amount) : S('prepIdea', T(item), count, T(branch.name))),
      amount ? null : button(S('prepAction', T(item), goal), 'green.prep-action', () => {
        if (!w.setTarget(branch, item, goal)) return;
        this.prepared = tip;
        this.save();
        redraw();
      }));
  }
  #routePanel() {
    const w = this.world, {from,to,item,cost,choice} = w.invitation;
    const title = el('strong', {}, '★ ' + S('starRoute') + ' · ' + T(from.name) + ' → ' + T(to.name));
    const count = el('span', {}, S('lightCount', w.links.filter(Boolean).length));
    const panel = el('section.star-route', {}, title, count);
    if (choice) {
      panel.append(el('p', {}, '✓ ' + S(choice === 'shield' ? 'starShield' : 'starFlight')));
      return panel;
    }
    const have = from.stock(item);
    const actions = el('.route-actions');
    const demand = w.branches.reduce((n,b) => n+b.required(item),0);
    const upcoming = w.letters.reduce((n,l) => n+l.spec.required.filter(x=>x===item).length,0);
    panel.append(el('p', {}, S('offerLight', T(item))), el('p', {}, S('routeTip')),
      el('p.route-stock', {}, S('routeStock', have, demand, upcoming)), actions);
    const pending = w.orders.filter(o => o.destination === from && o.item === item).length;
    const gather = button(have + '/' + cost + ' · ' + (pending + have >= cost ? S('incoming') : S('gather_item', T(item))), 'green', () => {
      for (let n = have + pending; n < cost; n++) if (w.gatherByHand(from,item)) break;
      this.#closePlan();
      this.view.focusOn(from.stage-1);
    });
    if (have < cost) {
      gather.disabled = pending + have >= cost || !from.free;
      actions.append(gather);
      if (!from.free && have + pending < cost) panel.append(el('p', {}, S('lightWait')));
    }
    for (const kind of ['flight','shield']) {
      const node = button(S(kind === 'flight' ? 'starFlight' : 'starShield'), 'green.'+kind, () => {
        if (!w.lightRoute(kind)) return;
        this.#closePlan();
        this.view.focusOn(to.stage-1);
        this.view.celebrate(to);
        this.#notify('★ ' + S('lightCount', w.links.filter(Boolean).length));
      });
      node.disabled = have < cost;
      actions.append(node);
    }
    return panel;
  }

  #village(redraw) {
    const w = this.world, b = w.branches[this.villageIndex];
    const choice = (label, active, apply, disabled = false) => {
      const node = button(label, active ? 'green' : 'paper', () => { apply(); redraw(); });
      node.setAttribute('aria-pressed', String(active));
      node.disabled = disabled;
      return node;
    };
    const group = (key, ...buttons) => el('.choices-row.' + key, {}, ...buttons);
    let rescue = null;
    if (w.storm) {
      const island = w.branches[w.storm.branch], item = island.items[0];
      const stocked = island.stock(item) > 0;
      const waiting = w.orders.some(o => o.destination === island && o.item === item);
      const action = button(stocked ? S('sendRescue') : waiting ? S('incoming') : !island.free ? T(REFUSED.busy) : S('gather_item', T(item)), 'red', () => {
        if (stocked) {
          if (w.rescue()) this.view.celebrate(island);
        } else if (!waiting && island.free) w.gatherByHand(island, item);
        this.#closePlan();
        this.view.focusOn(island.stage-1);
      });
      rescue = el('.storm-task', {}, el('b', {}, S('rescue', T(island.name), T(item))), action);
    }
    return el('.village', {}, rescue,
      group('locations', ...w.branches.filter(x=>x.unlocked).map(x=>choice(T(x.name), x === b, () => { this.villageIndex = x.stage-1; }))),
      el('p.build-track', {}, S('buildTrack', b.builds)),
      el('h3', {}, S('team')), group('captains', ...[0,1,2].map(i => {
        const node = choice(S('captain'+i), b.leader === i, () => { b.leader = i; });
        node.prepend(el('img', { src:'assets/people/santa'+(i+1)+'.webp', alt:'' }));
        return node;
      })),
      el('h3', {}, S('trim')), group('trims', ...[0,1,2].map(i => choice(S('trim'+i), b.trim === i, () => { b.trim = i; }))),
      el('h3', {}, S('closet', this.bestWishes)), group('hats', ...[0,3,12].map((n,i) =>
        choice(S('hat'+i) + (this.bestWishes<n ? ' 🔒 '+n : ''), w.outfit === i, () => { w.outfit = i; }, this.bestWishes<n))));
  }

  // Player actions ----------------------------------------------------------

  // Selecting a worker and giving orders.
  #choose(branch, figure) {
    this.close();
    this.worker = { branch, figure };
    this.listOpen = false;
    this.dirty = true;
    this.view.chosen = figure;
    tap();
  }
  #dropWorker() {
    this.worker = this.view.chosen = null;
  }
  // target is the name of a material or another branch.
  #order(target) {
    const { branch, figure } = this.worker, index = branch.stage - 1, world = this.world;
    const problem = typeof target === 'string' ? world.gatherByHand(branch, target) : world.sendByHand(branch, target);
    if (problem) return this.#branchError(branch, REFUSED[problem]);
    tap();
    this.ordered = true;
    const sent = figure.trip ? this.view.idle(index) : figure;
    this.view.sent = sent;
    // Continue with the next free worker, so several orders go quickly.
    const next = branch.free > 0 ? this.view.idle(index, sent) : null;
    if (next) this.worker.figure = this.view.chosen = next;
    else this.#dropWorker();
  }

  #drawTasks() {
    const { world, worker } = this;
    show(this.taskBar, !!worker && !this.menu && !this.waiting && !world.over && this.coach !== 2);
    // Messages move up, so they never cover the task bar.
    this.notice.style.bottom = this.taskBar.hidden ? '' : this.taskBar.offsetHeight + 30 * this.unit + 12 + 'px';
    if (this.taskBar.hidden) return;
    const { branch } = worker;
    const items = branch.items.map(item => [item, world.missingForRequest(branch, item)]);
    const visits = world.branches.map(target => [target, world.taskAt(branch, target)]).filter(([, task]) => task);
    const signature = [settings.language, branch.id, branch.free, ...items.flat(), ...visits.flatMap(([target, task]) => [target.id, task.kind, task.amount])].join();
    if (signature === this.shownTasks) return;
    this.shownTasks = signature;
    write(this.taskTitle, `${T(branch.name)}  ·  ${F('쉬는 직원 {0}명', branch.free)}`);
    write(this.taskHint, T('지도에서 재료나 다른 지부를 우클릭(탭)하거나 아래에서 고르세요.'));
    this.taskButtons.replaceChildren(
      ...items.map(([item, need]) => el(`button.task${need ? '.green' : '.gray'}`, { onclick: () => this.#order(item) }, icon(item), T(item) + (need ? ` ×${need}` : ''))),
      ...visits.map(([target, { kind, amount }]) => button(kind === 'deliver' ? F('{0}에 배송', T(target.name)) : F('{0}에 재료 {1}개 부탁', T(target.name), amount), kind === 'deliver' ? 'red' : 'dark', () => this.#order(target))));
  }

  // The guided first wish.
  #endCoach(skipLessons = false) {
    if (this.coach === 2) this.#dropWorker();
    if (skipLessons) {
      this.learnedContact = true;
      store('seen.contact', true);
    }
    this.coach = -1;
    this.dirty = true;
    store('seen.coach', true);
    this.save();
  }
  #drawCoach() {
    const first = this.world.branches[0], { view } = this;
    if (this.coach >= 0) {
      const done = [first.acceptedCount + first.lifetimeCompleted > 0, !!this.worker, this.ordered, first.lifetimeCompleted > 0][this.coach];
      if (done) {
        if (this.coach === 2) this.#dropWorker();
        this.coach++;
        this.dirty = true;
      }
      else if (this.coach === 2 && !this.worker) this.coach = 1;
    }
    const visible = this.coach >= 0 && !this.waiting && !this.world.over && !this.menu;
    show(this.coachCard, visible);
    let point = null;
    if (visible) {
      const skip = rules.autoAccept ? 1 : 0;
      write(this.coachCount, `${this.coach + 1 - skip} / ${LESSON_STEPS - skip}`);
      const story = !!this.world.campaign;
      const prompt = { 1: 'first_worker', 2: 'first_item', 3: 'firstWatch', 4: story ? 'skillEarned' : 'planEarned' }[this.coach];
      const reward = this.coach === 4 && this.firstGold ? '+' + this.firstGold + ' G · ' : '';
      write(this.coachText, reward + (prompt ? S(prompt) : T(ACCEPT_WISH)));
      write(this.coachSkip, this.coach === 4 ? S('later') : T('건너뛰기'));
      const mark = this.labels[0].mark.getBoundingClientRect(), idle = view.idle(0);
      const item = first.items.find(name => this.world.missingForRequest(first, name) > 0) ?? first.items[0];
      this.coachItem = item;
      show(this.coachGift, this.coach === 4);
      const action = { 1: S('choose_worker'), 2: S('gather_item', T(item)), 4: S(story ? 'gotPoint' : 'plan_short') }[this.coach];
      show(this.coachAction, !!action);
      if (action) write(this.coachAction, action);
      if (this.coach === 0) point = { x: mark.x + mark.width / 2, y: mark.y };
      if (this.coach === 1 && idle) point = view.project(idle.body.position, 1.7);
      if (this.coach === 2) point = view.project(view.places[0].nodes.find(node => node.item === item).point, view.height < 400 ? 1.4 : 2.4);
    }
    show(this.coachArrow, !!point);
    if (point) this.coachArrow.style.transform = `translate(${point.x.toFixed(1)}px,${point.y.toFixed(1)}px) translate(-50%,-100%)`;
  }

  close() {
    this.#dropWorker();
    if (this.menu === 'contact') {
      this.#endDrag(false);
      this.view.restoreView();
    }
    this.menu = null;
    this.dirty = true;
  }
  select(branch) {
    this.#dropWorker();
    if (this.menu === 'contact') {
      const sent = this.world.request(this.selected, branch);
      this.close();
      if (!sent) this.#notify(T('필요한 자원이나 교신 가능한 직원을 확인하세요.'));
    } else {
      this.selected = branch;
      this.menu = 'tree';
    }
    this.dirty = true;
  }
  accept(branch) {
    this.close();
    this.selected = branch;
    if (!this.world.accept(branch)) this.#branchError(branch, '수락 가능한 소원 수가 가득 찼어요.');
  }
  #dispatch(branch) {
    this.close();
    const count = this.world.dispatchReadyDeliveries(branch);
    if (count) this.#changed(branch, '배송 {0}건을 예약했어요.', String(count));
  }

  // Mouse, touch and keyboard -------------------------------------------------

  #listen() {
    const { canvas } = this;
    this.pointers = new Map();
    canvas.addEventListener('pointerdown', event => this.#pointerDown(event));
    // Labels must not block a right-click on the map below them.
    this.labelLayer.addEventListener('pointerdown', event => { if (event.button === 2) this.#pointerDown(event); });
    addEventListener('pointermove', event => this.#pointerMove(event));
    addEventListener('pointerup', event => this.#pointerUp(event, true));
    addEventListener('pointercancel', event => this.#pointerUp(event, false));
    document.addEventListener('contextmenu', event => event.preventDefault());
    addEventListener('wheel', event => {
      if (this.waiting || this.menu === 'upgrade' || event.target.closest?.('aside')) return;
      this.view.zoomBy(event.deltaY > 0 ? 1 / .88 : .88);
    }, { passive: true });
    addEventListener('resize', () => this.#resize());
    addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'Escape') this.#escape();
      if (!this.waiting && !event.repeat && this.menu !== 'upgrade' && this.menu !== 'contact') {
        if (event.code === 'KeyP') this.#plan();
        if (event.code === 'KeyJ') this.#journal();
        if (event.code === 'Space' && !event.target.closest?.('button, input, select, textarea')) {
          event.preventDefault();
          this.#nextWorker();
        }
        const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
        if (digit && !this.taskBar.hidden) this.taskButtons.children[digit[1] - 1]?.click();
      }
      this.keys.add(event.code);
    });
    addEventListener('keyup', event => this.keys.delete(event.code));
    addEventListener('blur', () => { this.keys.clear(); this.save(); });
    addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.save();
      pauseMusic(document.hidden);
    });
  }

  #pointerDown(event) {
    if (this.waiting || this.menu === 'upgrade') return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, button: event.ctrlKey ? 2 : event.button, moved: false, onMap: event.target === this.canvas || event.button === 2 });
    if (this.pointers.size > 1) {
      this.#endDrag(false);
      for (const pointer of this.pointers.values()) pointer.moved = true;
    }
  }

  #pointerMove(event) {
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer && event.pointerType === 'mouse') {
      const over = event.target === this.canvas && !this.waiting && this.menu !== 'contact' && this.view.pickWorker(event.clientX, event.clientY, false);
      this.canvas.style.cursor = over ? 'pointer' : '';
    }
    if (!pointer) return;
    const before = [...this.pointers.values()].map(p => ({ x: p.x, y: p.y }));
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (!pointer.moved && Math.hypot(pointer.x - pointer.startX, pointer.y - pointer.startY) < 7) return;
    if (!pointer.moved) {
      pointer.moved = true;
      if (this.menu === 'contact' && pointer.button === 0) this.drag = { x: pointer.startX, y: pointer.startY, order: [], chosen: [] };
      else this.view.pan(pointer.x - pointer.startX - dx, pointer.y - pointer.startY - dy);
    }
    if (this.drag) return this.#moveDrag(pointer);
    this.view.pan(dx / this.pointers.size, dy / this.pointers.size);
    if (this.pointers.size === 2) {
      const now = [...this.pointers.values()], gap = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);
      if (gap(now) > 10) this.view.zoomBy(gap(before) / gap(now));
    }
  }

  #pointerUp(event, finished) {
    const pointer = this.pointers.get(event.pointerId);
    this.pointers.delete(event.pointerId);
    if (!pointer) return;
    if (this.drag) return this.#endDrag(finished);
    if (!finished || pointer.moved || !pointer.onMap || pointer.button === 1 || this.waiting) return;
    const { clientX: x, clientY: y } = event, right = pointer.button === 2, touch = event.pointerType !== 'mouse';
    if (this.menu !== 'contact') {
      const hit = right ? null : this.view.pickWorker(x, y, touch);
      if (hit) return this.#choose(this.world.branches[hit.index], hit.figure);
      if (this.worker) {
        const index = this.worker.branch.stage - 1, item = this.view.pickItem(index, x, y);
        if (item) return this.#order(item);
        const target = this.world.branches[this.view.pickIsland(x, y)];
        if ((right || touch) && target?.unlocked && target !== this.worker.branch) return this.#order(target);
      }
    }
    if (right) return;
    const branch = this.world.branches[this.view.pick(x, y)];
    if (branch && (this.menu !== 'contact' || (branch.unlocked && branch !== this.selected))) this.select(branch);
    else this.close();
  }

  // In the contact view, dragging selects several branches. The first ones reached go first.
  #moveDrag({ x, y }) {
    const { drag, world, selected, view } = this;
    const left = Math.min(x, drag.x), right = Math.max(x, drag.x), top = Math.min(y, drag.y), bottom = Math.max(y, drag.y);
    Object.assign(this.selection.style, { left: left + 'px', top: top + 'px', width: right - left + 'px', height: bottom - top + 'px' });
    show(this.selection, true);
    const inside = branch => {
      const point = view.home(branch.stage - 1, 1.5);
      return branch !== selected && branch.unlocked && point.x >= left && point.x <= right && point.y >= top && point.y <= bottom &&
        branch.items.some(item => world.missingForRequest(selected, item) > 0);
    };
    const away = branch => { const point = view.home(branch.stage - 1, 1.5); return Math.hypot(point.x - drag.x, point.y - drag.y); };
    drag.order = drag.order.filter(inside);
    for (const branch of world.branches.filter(inside).sort((a, b) => away(a) - away(b))) if (!drag.order.includes(branch)) drag.order.push(branch);
    const free = selected.spare(ROLES.radio);
    drag.chosen = drag.order.slice(0, free);
  }

  #endDrag(send) {
    const { drag } = this;
    if (!drag) return;
    this.drag = null;
    show(this.selection, false);
    if (!send) return;
    const sent = drag.chosen.filter(branch => this.world.request(this.selected, branch)).length;
    this.close();
    if (!sent) this.#notify(T('필요한 자원이나 교신 가능한 직원을 확인하세요.'));
  }

  #escape() {
    if (this.recordsShown) return this.#closeRecords();
    if (this.report) return this.#closeReport();
    if (this.guide) return this.#closeGuide();
    if (this.options) return this.#closeSettings();
    if (this.planner) return this.#closePlan();
    if (this.confirmation) return this.#closeConfirmation();
    if (this.pausePanel) return this.#resume();
    if (this.waiting) return;
    if (this.menu || this.worker) this.close();
    else this.#pause();
  }

  #resize() {
    const width = innerWidth, height = innerHeight, full = Math.min(width / 1920, height / 1080);
    this.compact = full < .5;
    this.unit = this.compact ? Math.max(full, Math.min(.55, width / 900, height / 700)) : full;
    document.documentElement.style.fontSize = this.unit * 100 + 'px';
    document.documentElement.classList.toggle('compact', this.compact);
    this.view.resize(width, height, this.compact ? 0 : .34);
    if (this.menu === 'contact') this.view.showAll();
  }

  // Every frame ----------------------------------------------------------------

  frame(step) {
    const { world } = this;
    // Also while the first wish is explained and the world waits.
    if (!this.waiting && world.autoAccept()) this.dirty = true;
    if (!this.waiting) {
      if (world.inVacation) world.advanceVacation(step);
      // The first wish runs only after the order. Pause again to show its reward.
      const deadline = this.coach >= 0 && this.coach !== 3 ? false : world.advance(step * this.speed);
      this.#autoSave();
      if (deadline) {
        this.close();
        this.page = 0;
        if (!world.over && world.report) this.#yearReport();
        else if (!world.over) this.#notify((world.lastTrustGain ? F('완벽한 크리스마스! 신뢰도 +{0}.', world.lastTrustGain) : F('크리스마스 마감! 실패 {0}건.', world.lastFailed)) + ' ' + T(world.year === world.finalYear ? '올해가 끝나면 클리어예요!' : '새 의뢰는 내년에 도착해요.'));
      }
      if (world.cardOffer && !this.waiting) this.#newYear();
      if (!this.menu && !this.worker && !this.waiting && world.campaign?.finale && !world.campaign.introSeen)
        this.#journal('bookStory');
      if (this.menu !== 'upgrade') this.#moveWithKeys(step);
      // Teach requests when the first inter-island wish actually needs a courier.
      const request = !this.waiting && !this.menu && !this.worker && this.coach < 0 && !world.over &&
        !world.inVacation && !this.learnedContact && world.branches[1].unlocked &&
        world.branches.find(b => b.unlocked && b.acceptedCount && b.free > 0 && !world.canBring(b) && world.canAsk(b));
      if (request) {
        this.learnedContact = true;
        this.#showTutorial([S('askTip', S('ask'), S('bring'))], S('step3_t'), {
          key:'seen.contact', action:T('소원'), onNext:() => {
            this.requestHint = request;
            this.listOpen = this.compact;
            this.dirty = true;
          }
        });
      }
    }
    // Returning couriers can make Ask available without changing stock.
    const state = [world.wishVersion, ...world.branches.flatMap(b => [b.stockVersion, b.free]),
      ...world.events.map(event => event.told)].join();
    if (state !== this.shownWishState) {
      this.shownWishState = state;
      if (!this.dirty) this.#wishList();
    }
    if (this.dirty) this.#refresh();
    if (this.requestHint) {
      this.cards.querySelector('.' + this.requestHint.id + ' .act')?.scrollIntoView({ block:'nearest' });
      this.requestHint = null;
    }
    if (!this.notice.hidden && performance.now() > this.noticeUntil) show(this.notice, false);
    if (!this.notice.hidden) this.#placeNotice();
    festivalBells(!this.waiting && !world.over && world.branches.some(branch => branch.unlocked && world.eventAt(branch, 'festival')));
    if (this.titleScreen || this.resultShown) return;
    this.#updateStatus();
    this.#updateLabels();
    this.#drawTasks();
    this.#drawCoach();
    this.view.render(this.waiting ? 0 : step);
  }

  // A message sits above the controls at the bottom of the screen, never on top of them.
  #placeNotice() {
    // With the list open on a phone, the message moves to the top, below the top bar and the weather chips.
    if (this.compact && this.listOpen) {
      const top = Math.max(this.header.getBoundingClientRect().bottom, ...[...this.chips.children].map(chip => chip.getBoundingClientRect().bottom)) + 8 + 'px';
      if (this.notice.style.top !== top) Object.assign(this.notice.style, { top, bottom: 'auto' });
      return;
    }
    if (this.notice.style.top) this.notice.style.top = '';
    const notice = this.notice.getBoundingClientRect();
    let bottom = 0;
    for (const node of [this.taskBar, this.contactBar, this.idleButton, this.vacation]) {
      if (node.hidden) continue;
      const box = node.getBoundingClientRect();
      if (box.bottom > innerHeight / 2 && box.left < notice.right && box.right > notice.left) bottom = Math.max(bottom, innerHeight - box.top);
    }
    const value = bottom ? bottom + 8 + 'px' : '';
    if (this.notice.style.bottom !== value) this.notice.style.bottom = value;
  }

  #moveWithKeys(step) {
    const down = (...codes) => (codes.some(code => this.keys.has(code)) ? 1 : 0);
    const x = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), y = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown');
    if (!x && !y) return;
    const speed = this.view.height * 1.25 * step / Math.hypot(x, y);
    this.view.pan(-x * speed, y * speed * Math.sqrt(1 / 3));
  }

  // Saved game -------------------------------------------------------------------

  #autoSave() {
    const month = this.world.year * 12 + this.world.date.month;
    if (month === this.savedMonth && !this.world.over) return;
    this.savedMonth = month;
    this.save();
  }
  save() {
    if (!this.world || this.titleScreen) return;
    const save = this.world.over ? null : this.world.capture();
    if (save?.web && this.coach >= 0) save.web.lesson = { step:this.coach, gold:this.firstGold };
    store('save', save);
  }
  #continue() {
    let world;
    const save = load('save');
    try {
      world = World.restore(save);
    } catch (error) {
      // Keep the unreadable save for inspection and start again with a clean one.
      console.error(error);
      try { localStorage.setItem('santa-game.save.bad', localStorage.getItem('santa-game.save')); } catch { /* no storage */ }
      store('save', null);
      this.loadFailed = true;
      this.#title();
      return;
    }
    this.loadFailed = false;
    this.#setWorld(world);
    const lesson = save.web?.lesson;
    this.coach = resumeLesson(world, lesson?.step, load('seen.coach'));
    if (this.coach === 4 && Number.isInteger(lesson.gold)) this.firstGold = lesson.gold;
    this.difficulty = world.difficulty;
    this.mode = world.mode;
    playMusic('game');
  }
  #newGame() {
    const start = () => {
      store('save', null);
      this.loadFailed = false;
      const { mode } = this, daily = mode === 'daily';
      const next = new World(daily ? 1 : this.difficulty, seeded(daily ? today() : Math.floor(Math.random() * 2 ** 32)), mode);
      if (daily) next.day = today();
      this.#setWorld(next);
      playMusic('game');
      const guided = !load('seen.coach');
      const firstStep = rules.autoAccept ? 1 : 0;
      if (guided) this.coach = firstStep;
      const welcome = (next.campaign ? S('welcomeStar') + ' ' : '') + S('winRule', next.finalYear);
      const alternate = () => {
        if (guided) return this.#endCoach(true);
        // A returning player can opt back in without clearing game data.
        this.coach = firstStep;
        this.learnedContact = false;
        store('seen.coach', null);
        store('seen.contact', null);
        this.save();
      };
      this.#showTutorial([welcome], next.campaign ? S('name') : S('mode_' + mode), {
        action:guided ? S('teachMe') : T('게임 시작'),
        secondary:guided ? S('skipLesson') : S('teachMe'), onSkip:alternate
      });
    };
    if (!hasSave()) return start();
    this.#confirm('새 게임을 시작하면 저장된 게임이 지워져요.', '새로 시작', start);
  }

  // Windows ------------------------------------------------------------------------

  #window(style, ...children) {
    const layer = el(`.window.${style}`, {}, ...children);
    this.windows.append(layer);
    return layer;
  }

  #title() {
    this.titleScreen?.remove();
    const languages = LANGUAGES.map((name, i) => button(name, i === settings.language ? 'green' : 'gray', () => this.#setLanguage(i)));
    languages.forEach((node, i) => node.setAttribute('aria-pressed', String(i === settings.language)));
    const levels = DIFFICULTIES.map((name, i) => button(T(name), i === this.difficulty ? 'green' : 'gray', () => {
      this.difficulty = i;
      levels.forEach((node, j) => {
        node.className = j === i ? 'green' : 'gray';
        node.setAttribute('aria-pressed', String(j === i));
      });
    }));
    levels.forEach((node, i) => node.setAttribute('aria-pressed', String(i === this.difficulty)));
    const modes = MODES.map(id => el(`button.${id === this.mode ? 'green' : 'gray'}`, { onclick: () => { this.mode = id; this.#title(); } },
      el('b', {}, S('mode_' + id)), el('small', {}, S(`mode_${id}_info`))));
    modes.forEach((node, i) => node.setAttribute('aria-pressed', String(MODES[i] === this.mode)));
    const korean = settings.language === 0;
    const start = el('button.start', { onclick: () => this.#newGame() }, korean ? el('img', { src: 'assets/ui/start-ko.webp', alt: T('게임 시작') }) : el('span', {}, T('게임 시작')));
    // Three rows, so nothing covers the picture: the top bar, the whole picture, then the buttons.
    this.titleScreen = this.#window('title', el('.backdrop'), el('.stage', {}, el(settings.calm ? '.frame.still' : '.frame', {}, el('.picture'), garland())), settings.calm ? null : el('.snowfall'), settings.calm ? null : magic(),
      el('.languages', {}, ...languages),
      el('.corner', {}, button(T('설정'), 'dark', () => this.#settings()), button(T('게임 방법'), 'green', () => this.#guide()), button('★ ' + S('records'), 'green', () => this.#records())),
      el('.choices', {},
        hasSave() ? button(T('이어하기'), 'green.continue', () => this.#continue())
          : this.loadFailed ? el('.load-failed', {}, T('저장 파일을 불러올 수 없어요.')) : null,
        el('.levels.modes', {}, ...modes), this.mode === 'daily' ? null : el('.levels', {}, ...levels), start));
  }

  #setLanguage(language) {
    settings.language = language;
    keepSettings();
    showLanguage();
    this.message = '';
    for (const label of this.labels) label.until = 0;
    if (this.titleScreen) {
      this.#title();
      // Keep an open settings window in front of the new title screen.
      if (this.options) this.windows.append(this.options);
    }
    if (this.pausePanel && !this.confirmation) this.#drawPause();
    this.dirty = true;
  }

  #showTutorial(lines, heading, { key, onNext, action, secondary = T('건너뛰기'), onSkip } = {}) {
    let step = 0;
    const title = el('h2'), text = el('p');
    const finish = skip => {
      if (key) store(key, true);
      this.tutorial.remove();
      this.tutorial = null;
      if (skip) onSkip?.();
      else onNext?.();
    };
    const next = button('', 'green', () => { if (++step < lines.length) draw(); else finish(false); });
    const draw = () => {
      title.textContent = T(heading) + (lines.length > 1 ? '  ' + (step + 1) + ' / ' + lines.length : '');
      text.textContent = F(lines[step], this.world.finalYear);
      write(next, step === lines.length - 1 && action ? action : T('다음 ▶'));
    };
    const skip = button(secondary, 'gray', () => finish(true));
    this.tutorial = this.#window('tutorial', el('.dialogue', {}, title, text, el('.row', {}, skip, next)),
      el('img', { src: 'assets/people/guide.webp', alt: '' }));
    draw();
    next.focus({ preventScroll:true });
  }

  // Christmas and New Year ------------------------------------------------------

  #yearReport() {
    const { world } = this, { report } = world, line = (name, value) => el('.stat', {}, el('span', {}, name), el('b', {}, value));
    const id = report.done[Math.floor(Math.random() * report.done.length)], wish = missions.find(mission => mission.id === id);
    if (report.failed) comfort(); else fanfare();
    this.report = this.#window('dim', el('.sheet.report', {}, el('h1', {}, S('report', report.year)), starPicture(world.finalYear, report.year),
      world.mode === 'story' ? el('p', {}, '★ ' + S('lightCount', world.links.filter(Boolean).length) + (report.shield ? ' · ' + S('lightSaved') : '')) : null,
      world.campaign && report.year === world.finalYear ? el('p', {}, S('eve') + ' · ' + world.campaign.packed.length + '/6' +
        (world.campaign.complete ? ' · ' + S('eveSuccess') + ' +300 G' : '')) : null,
      el('.grid', {}, line(S('report_done'), report.done.length), line(S('report_missed'), report.failed), rules.plan ? line(S('report_ready'), `${report.ready ?? 0} / ${report.done.length}`) : null,
        line(S('report_gold'), `${report.gold} G`), line(S('report_trust'), `♥ ${world.trust}/5${report.trust ? ` (${report.trust > 0 ? '+' : ''}${report.trust})` : ''}`)),
      wish ? el('.letter', {}, el('b', {}, S('letter')), el('p', {}, settings.language ? T(wish.id) : wish.text), el('p.reply', {}, S('thanks_' + wish.category))) : null,
      button(S('next'), 'green', () => this.#closeReport())));
  }
  #closeReport() {
    this.report.remove();
    this.report = null;
  }

  // First the story of the new year, then the gift cards.
  #newYear() {
    const { world } = this;
    this.close();
    if (world.mode === 'story' && this.chapter < world.year) {
      this.chapter = world.year;
      const lines = [S('year_' + world.year)];
      if (world.campaign.nextChapter?.year === world.year) lines[0] += '\n✦ ' + S('journal') + ' · ' + S('newPromise');
      if (world.year === world.finalYear) lines.push(S('eveHelp'));
      return this.#showTutorial(lines, S('name'));
    }
    const pick = id => {
      world.pickCard(id);
      fanfare();
      this.picker.remove();
      this.picker = null;
      this.save();
      this.dirty = true;
      // A new kind of elf: choose its island.
      const fresh = rules.helpers ? ELVES.filter(kind => world.helperYear(kind) === world.year) : [];
      if (fresh.length) this.#showTutorial(fresh.map(kind => S('elf_new', S('elf_' + kind), S(`elf_${kind}_info`))), S('plan'),
        { onNext:() => this.#plan(), action:S('plan_short') });
    };
    this.picker = this.#window('dim', el('.sheet.picker', {}, el('h1', {}, S('pick_title')),
      el('.gifts', {}, ...world.cardOffer.map(id => el('button.gift', { onclick: () => pick(id) },
        el('.gift-picture', {}, iconAt(ITEM_KEYS.indexOf(CARD_ITEMS[id]))), el('b', {}, S('card_' + id)), el('span', {}, S(`card_${id}_info`))))),
      el('p', {}, world.picked.length ? S('pick_mine', world.picked.map(id => S('card_' + id)).join(', ')) : S('pick_hint'))));
  }

  #records() {
    if (this.recordsShown) return;
    const best = load('records') ?? {}, have = load('badges') ?? [], pages = archive();
    const row = (name, entry) => el('.stat', {}, el('span', {}, name), el('b', {}, entry ? `${stars(entry.stars)}  ${entry.score.toLocaleString('en')}` : S('none_yet')));
    this.recordsShown = this.#window('dim', el('.sheet.statistics.records', {}, el('h1', {}, S('records')),
      el('.grid', {}, ...['story', 'short'].flatMap(mode => DIFFICULTIES.map((name, i) => row(`${S('mode_' + mode)} · ${T(name)}`, best[`${mode}-${i}`]))),
        row(S('mode_daily'), best['daily-' + today()])),
      el('h2', {}, `${S('badges')}  ${have.length} / ${Object.keys(BADGES).length}`),
      el('.grid.badges', {}, ...Object.keys(BADGES).map(id => el(`.badge${have.includes(id) ? '.have' : ''}`, {}, el('b', {}, `★ ${S('badge_' + id)}`), el('span', {}, S(`badge_${id}_info`))))),
      pages.length ? el('details.book-archive', {}, el('summary', {}, '✉  ' + S('bookPages') + ' · ' + pages.length + '/6'),
        ...pages.map(i => el('p', {}, el('b', {}, T(this.world.branches[i].name) + ' · '), S('page' + i)))) : null,
      button(T('닫기'), 'green', () => this.#closeRecords())));
  }
  #closeRecords() {
    this.recordsShown.remove();
    this.recordsShown = null;
  }
  // Keeps the best result and new badges. Returns what is new.
  #remember() {
    const { world } = this, best = load('records') ?? {}, have = load('badges') ?? [];
    const key = world.mode === 'daily' ? 'daily-' + world.day : `${world.mode}-${world.difficulty}`, before = best[key];
    // Old daily results are not shown any more.
    for (const old of Object.keys(best)) if (old.startsWith('daily-') && old !== key && old !== 'daily-' + today()) delete best[old];
    const record = world.cleared && world.score > (before?.score ?? 0);
    best[key] = { score: Math.max(world.score, before?.score ?? 0), stars: Math.max(world.stars, before?.stars ?? 0) };
    const fresh = Object.keys(BADGES).filter(id => !have.includes(id) && BADGES[id](world));
    store('records', best);
    store('badges', [...have, ...fresh]);
    return { record, best: best[key], fresh };
  }

  // Keep the first steps short. The strategy pages can be read at any time
  // without starting a game or changing a saved decision.
  #guide() {
    if (this.guide || this.options || this.resultShown) return;
    const mode = this.titleScreen ? this.mode : this.world.mode;
    const story = mode === 'story', years = modes[mode].years;
    const heading = T('게임 방법'), back = button(T('닫기'), 'green.guide-close', () => this.#closeGuide());
    const tabs = el('nav.guide-tabs', { ariaLabel: heading });
    const body = el('.guide-body', { tabIndex:0 });
    const art = file => el('img', { src:'assets/' + file, alt:'' });
    const card = (image, title, description, ...extra) => el('article.lesson', {}, image,
      el('div', {}, el('h2', {}, title), el('p', {}, description), ...extra));
    const keys = el('details.guide-keys', {}, el('summary', {}, S('see')),
      el('.see', {}, ...[[art('people/guide.webp'), 'see_nari'], [art('people/santa2.webp'), 'see_worker'],
        [el('span.pic-tree', {}, '🎄'), 'see_tree'], [iconAt(0), 'see_item'],
        [el('span.pic-route', {}, el('i'), el('i'), el('i'), el('i')), 'see_route']]
        .map(([image, name]) => el('.see-one', {}, el('.see-pic', {}, image), el('span', {}, S(name))))),
      el('p.desktop-controls', {}, S('how_pc'), el('br'), T(GUIDE_KEYS), el('br'), S('keys'), el('br'),
        'P · ' + S('plan_short') + (story ? '   /   J · ' + S('journal') : '')),
      el('p.touch-controls', {}, S('how_phone')));
    const sections = {
      basics: [
        el('.lesson-goal', {}, art('ui/heart.svg'), el('div', {}, el('b', {}, S('mode_' + mode) + ' · ' + S('goal')), el('p', {}, S('winRule', years)))),
        card(art('ui/HeartBow.svg'), '1 · ' + S('step1_t'), S(rules.autoAccept ? 'autoStart' : 'step1'),
          el('p.compact-controls', {}, S('mapPhone')), el('p.wide-controls', {}, S('mapPC'))),
        card(art('people/santa2.webp'), '2 · ' + S('step2_t'), S('step2')),
        card(art('people/sleigh.webp'), '3 · ' + S('step3_t'), S('askTip', S('ask'), S('bring'))),
        card(art('ui/coin.webp'), '4 · ' + S('step4_t'), S('step4')), keys
      ],
      strategy: [
        card(art('ui/plan.svg'), S('plan'), S('guide_plan')),
        card(art('ui/star.svg'), S('ready_title', plan.pay * 100), S('earlyPay', plan.pay * 100)),
        card(art('ui/HeartBow.svg'), T('추가') + ' / ★ ' + S('golden'), S('riskBonus'), el('p', {}, '★ ' + S('goldHint'))),
        card(art('ui/up-gather.svg'), T('업그레이드'), S('buildTip')),
        card(art('people/santa2.webp'), S('village'), S('captainTip', S('plan_short'), S('village'))),
        card(art('people/sleigh.webp'), S('storm'), S('stormTip', S('sendRescue'))),
        card(art('ui/elf-deliver.svg'), S('islands'), S('guide_elves')),
        card(art('ui/wish-gift.png'), S('pick_title'), S('guide_cards'))
      ]
    };
    if (story) sections.journal = [
      card(art('people/guide.webp'), '✦ ' + S('journal'), S('bookIntro')),
      card(art('ui/up-team.svg'), S('bookSkills'), S('skillTip')),
      card(art('ui/elf-store.svg'), S('bookTrade'), S('tradeTip')),
      card(art('ui/star.svg'), S('starRoute'), S('routeTip')),
      card(art('ui/coin.webp'), S('bookStory'), S('choiceTip')),
      card(art('ui/elf-ask.svg'), S('bookPages'), S('pageHint')),
      card(art('ui/wish-gift.png'), S('eve'), S('eveHelp'))
    ];
    const select = name => {
      for (const node of tabs.children) node.setAttribute('aria-pressed', String(node.dataset.page === name));
      body.replaceChildren(...sections[name]);
      body.scrollTop = 0;
    };
    for (const name of Object.keys(sections)) {
      const node = button(S(name), 'dark', () => select(name));
      node.dataset.page = name;
      tabs.append(node);
    }
    select('basics');
    this.guideReturn = document.activeElement;
    this.guide = this.#window('dim', el('.sheet.guide', { role:'dialog', ariaModal:'true', ariaLabel:heading },
      el('.guide-top', {}, el('h1', {}, heading), back), tabs, body));
    this.guide.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const last = body.querySelector('summary') ?? body;
      if (event.shiftKey ? event.target === back : event.target === last) {
        event.preventDefault();
        (event.shiftKey ? last : back).focus();
      }
    });
    back.focus({ preventScroll:true });
  }
  #closeGuide() {
    this.guide.remove();
    this.guide = null;
    this.guideReturn?.focus({ preventScroll:true });
    this.guideReturn = null;
  }

  #settings() {
    if (this.options || this.guide || this.resultShown) return;
    const next = { ...settings };
    const draw = () => {
      const say = key => T(key, next.language);
      const step = (name, amount) => { next[name] = Math.min(100, Math.max(0, next[name] + amount * 5)); };
      const rows = [
        ['언어', LANGUAGES[next.language], d => { next.language = (next.language + d + LANGUAGES.length) % LANGUAGES.length; }],
        ['전체 음량', next.master + '%', d => step('master', d)],
        ['효과음', next.effects + '%', d => step('effects', d)],
        ['음소거', say(next.mute ? '켜짐' : '꺼짐'), () => { next.mute = !next.mute; }],
        ['차분한 모드', say(next.calm ? '켜짐' : '꺼짐'), () => { next.calm = !next.calm; }]];
      const change = (action, d) => () => { action(d); applyVolume(next); draw(); };
      sheet.replaceChildren(el('h1', {}, say('설정')),
        ...rows.map(([name, value, action]) => el('.option', {}, el('b', {}, say(name)),
          button('◀', 'green', change(action, -1)), el('span', {}, value), button('▶', 'green', change(action, 1)))),
        el('.row', {}, button(say('취소'), 'gray', () => this.#closeSettings()), button(say('적용'), 'green', () => {
          const { language, ...sound } = next;
          Object.assign(settings, sound);
          keepSettings();
          this.view.setCalm(settings.calm);
          if (language !== settings.language) this.#setLanguage(language);
          this.#closeSettings();
        })));
    };
    const sheet = el('.sheet.options');
    this.options = this.#window('dim', sheet);
    draw();
  }
  #closeSettings() {
    applyVolume();
    this.options.remove();
    this.options = null;
  }

  #pause() {
    if (this.waiting || this.world.over) return;
    this.close();
    this.save();
    this.#drawPause();
  }
  #drawPause() {
    const panel = this.#window('dim', el('.sheet.pause-menu', {}, el('h1', {}, T('일시정지')),
      button(T('계속하기'), 'green', () => this.#resume()), button(T('설정'), 'green', () => this.#settings()),
      button(T('게임 방법'), 'green', () => this.#guide()), button(T('나가기'), 'gray', () => {
        this.#confirm('타이틀 화면으로 돌아갈까요? 진행 상황은 저장돼요.', '타이틀로 돌아가기', () => {
          this.save();
          this.open(new World());
        });
      })));
    if (this.pausePanel) this.pausePanel.replaceWith(panel);
    this.pausePanel = panel;
  }
  #resume() {
    this.pausePanel.remove();
    this.pausePanel = null;
  }

  #confirm(question, yes, action) {
    if (this.confirmation) return;
    this.confirmation = this.#window('dim', el('.sheet.question', {}, el('h2', {}, T(question)), el('.row', {},
      button(T('취소'), 'gray', () => this.#closeConfirmation()),
      button(T(yes), 'green', () => { this.#closeConfirmation(); action(); }))));
  }
  #closeConfirmation() {
    this.confirmation.remove();
    this.confirmation = null;
  }

  #result() {
    const { world } = this;
    this.resultShown = true;
    this.save();
    const { record, best, fresh } = this.#remember();
    if (world.cleared) fanfare(); else comfort();
    const layer = this.#window('result', el(`.picture.${world.cleared ? 'clear' : 'gameover'}`, { role: 'img', ariaLabel: T(world.cleared ? '게임 클리어!' : '게임 종료') }),
      world.cleared && !settings.calm ? el('.snowfall') : null,
      el('.ending', {}, el('.ending-stars', {}, stars(world.stars)),
        el('b', {}, S('score', world.score.toLocaleString('en')) + '  ·  ' + (record ? S('record') : S('best', best.score.toLocaleString('en')))),
        el('p', {}, S(!world.cleared ? 'end_lose' : world.campaign?.ending ?? 'end_short')),
        world.cleared && world.campaign ? el('b.fresh', {}, S('bookPages') + ' ' + world.campaign.pages.length + '/6  ·  ' + S('eve') + ' ' + world.campaign.packed.length + '/6') : null,
        world.cleared ? null : el('p.tip', {}, S('lose_tip')),
        fresh.length ? el('p.fresh', {}, S('badge_new', fresh.map(id => S('badge_' + id)).join(', '))) : null, el('small', {}, rules.plan ? S('star_hint_plan', world.finalYear / 2, plan.stars[0] * 100, plan.stars[1] * 100, Math.round(world.readyShare * 100)) : S('star_hint', world.finalYear / 2))),
      el('.row', {}, el('button.start', { onclick: () => this.open(new World()) }, el('span', {}, T('타이틀로 돌아가기'))),
        el('button.start', { onclick: () => layer.append(this.#statistics()) }, el('span', {}, T('통계 보기')))));
  }
  #statistics() {
    const { world } = this, line = (name, value) => el('.stat', {}, el('span', {}, name), el('b', {}, value));
    const layer = el('.window.dim', {}, el('.sheet.statistics', {}, el('h1', {}, T('게임 통계')),
      el('.grid', {},
        line(T('도달 연도'), F('{0}년', world.year)), line(T('완료한 의뢰'), F('{0}건', world.lifetimeCompleted)),
        line(T('실패한 의뢰'), F('{0}건', world.lifetimeFailed)), line(T('획득한 총 골드'), world.totalEarned.toLocaleString('en') + ' G'),
        line(T('해금한 지부'), `${world.branches.filter(b => b.unlocked).length} / ${world.branches.length}`), line(T('남은 신뢰도'), `${world.trust} / 5`)),
      el('h2', {}, T('지부별 완료 의뢰')),
      el('.grid', {}, ...world.branches.map(branch => line(T(branch.name), F('{0}건', branch.lifetimeCompleted)))),
      button(T('닫기'), 'green', () => layer.remove())));
    return layer;
  }
}
