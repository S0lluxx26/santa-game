// Language, sound and saved games. Everything is kept in this browser only.
import { texts } from './data.js';
import { lines } from './texts.js';

const PREFIX = 'santa-game.';
export const LANGUAGES = ['한국어', '简体中文', '日本語', 'English', 'Tiếng Việt'];
const CODES = ['ko', 'zh-Hans', 'ja', 'en', 'vi'];

// Some browsers block storage, for example in private windows. The game then runs without saving.
export function load(key) {
  try { return JSON.parse(localStorage.getItem(PREFIX + key)); } catch { return null; }
}
export function store(key, value) {
  try {
    if (value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch { return false; }
}
export const hasSave = () => { try { return localStorage.getItem(PREFIX + 'save') !== null; } catch { return false; } };

// Texts that only the web version needs: Chinese, Japanese, English, Vietnamese.
const WEB_TEXTS = {
  '재료를 더 빨리 모아요': ['更快收集材料', '材料を速く集めます', 'Collect materials faster', 'Gom nguyên liệu nhanh hơn'],
  '걸어서 더 빨리 가요': ['步行更快', '歩くのが速くなります', 'Workers walk faster', 'Nhân viên đi bộ nhanh hơn'],
  '썰매가 더 빨리 날아요': ['雪橇飞得更快', 'そりが速く飛びます', 'Sleighs fly faster', 'Xe trượt tuyết bay nhanh hơn'],
  '일하는 직원이 늘어요': ['员工增加', '働くスタッフが増えます', 'More workers', 'Thêm nhân viên'],
  '소원을 더 많이 받아요': ['可同时接更多愿望', '受けられる願いが増えます', 'Hold more wishes at once', 'Nhận được nhiều điều ước hơn'],
  '차분한 모드': ['平静模式', 'おだやかモード', 'Calm mode', 'Chế độ êm dịu'],
  '새 추가 의뢰가 도착했어요. 보상이 {0}배예요!': [
    '收到额外心愿，报酬{0}倍！', '追加の依頼が届きました。報酬は{0}倍！', 'New bonus wish! It pays ×{0}.', 'Có điều ước thêm mới! Thưởng gấp {0}.'],
  '완벽한 크리스마스! 신뢰도 +{0}.': [
    '完美的圣诞节！信任值 +{0}。', '完璧なクリスマス！信頼度 +{0}。', 'Perfect Christmas! Trust +{0}.', 'Giáng Sinh hoàn hảo! Niềm tin +{0}.'],
  '금색 ×2 는 추가 소원이에요. 골드를 두 배로 받지만, 수락하고 실패하면 신뢰도가 떨어져요. 거절해도 괜찮아요.': [
    '金色 ×2 是额外心愿：报酬翻倍，但接受后没完成会降低信任值。不接受也没关系。',
    '金色の ×2 は追加の依頼です。報酬は2倍ですが、引き受けて失敗すると信頼度が下がります。断っても大丈夫です。',
    'A gold ×2 is a bonus wish. It pays double, but you lose trust if you accept it and miss it. You may ignore it.',
    'Nút vàng ×2 là điều ước thêm. Thưởng gấp đôi, nhưng nhận rồi mà lỡ thì mất niềm tin. Bạn có thể bỏ qua.'],
  '12월 25일까지 소원을 이루세요. 신뢰도를 지키며 {0}년을 버티면 클리어예요! 한 해 동안 실패가 없으면 신뢰도를 1 되찾아요.': [
    '请在12月25日前实现心愿。保住信任值，坚持{0}年即可通关！全年没有失败可恢复1点信任值。',
    '12月25日までに願いを叶えましょう。信頼度を守って{0}年続ければクリア！失敗のない年は信頼度が1戻ります。',
    'Finish wishes by December 25. Keep some trust for {0} years to win! A year with no missed wish gives back 1 trust.',
    'Hoàn thành điều ước trước ngày 25/12. Giữ được niềm tin suốt {0} năm là thắng! Năm không lỡ điều ước nào được lại 1 niềm tin.'],
  '산타 팀을 이끌어 모두의 크리스마스 소원을 이뤄 주세요!\n목표: {0}년 동안 신뢰도 ♥ 를 지키세요. ♥ 가 0이 되면 게임이 끝나요.': [
    '带领圣诞老人团队，实现大家的圣诞心愿！\n目标：在{0}年内守住信任值 ♥。♥ 降到 0 就失败。',
    'サンタのチームを率いて、みんなのクリスマスの願いをかなえましょう！\n目標：{0}年間、信頼度 ♥ を守ること。♥ が 0 になるとゲーム終了です。',
    'Lead a team of Santas and make everyone’s Christmas wishes come true!\nYour goal: keep your trust ♥ for {0} years. At 0 ♥ the game is over.',
    'Hãy dẫn dắt đội Santa và thực hiện điều ước Giáng Sinh của mọi người!\nMục tiêu: giữ niềm tin ♥ trong {0} năm. Khi ♥ về 0, trò chơi kết thúc.'],
  '12월 25일까지 이루지 못한 소원마다 ♥ 를 1 잃어요. 소원을 이루면 골드를 받고, 골드로 지부를 키워요.\n첫 소원을 함께 이뤄 봐요!': [
    '12月25日前每有一个心愿没完成，就失去 1 ♥。完成心愿可得金币，用金币升级分部。\n一起来完成第一个心愿吧！',
    '12月25日までにかなえられなかった願い1つにつき ♥ を1つ失います。願いをかなえるとゴールドがもらえ、支部を強化できます。\n最初の願いを一緒にかなえましょう！',
    'Each wish you miss by December 25 costs 1 ♥. Each wish you finish pays gold, and gold makes your branches stronger.\nLet’s do the first wish together!',
    'Mỗi điều ước bị lỡ sau ngày 25/12 làm mất 1 ♥. Mỗi điều ước hoàn thành cho vàng để nâng cấp chi nhánh.\nHãy cùng làm điều ước đầu tiên!'],
  '소원이 도착했어요! 나무 옆의 빨간 ! 를 눌러 수락하세요.': [
    '心愿来了！点击树旁的红色 ! 来接受。',
    '願いが届きました！木のそばの赤い ! を押して引き受けましょう。',
    'A wish is here! Click the red ! next to the tree to accept it.',
    'Có điều ước mới! Nhấn dấu ! màu đỏ cạnh cây để nhận.'],
  '재료가 필요해요. 나무 옆에 서 있는 직원을 클릭하세요. (휴대폰: 탭)': [
    '需要材料。点击站在树旁的员工。（手机：轻触）',
    '材料が必要です。木のそばに立っているスタッフをクリックしましょう。（スマホ：タップ）',
    'You need materials. Click a worker standing by the tree. (Phone: tap)',
    'Bạn cần nguyên liệu. Nhấp vào một nhân viên đứng cạnh cây. (Điện thoại: chạm)'],
  '이제 빛나는 재료를 우클릭하세요. (휴대폰: 탭) 아래 버튼을 눌러도 돼요.': [
    '现在右键点击发光的材料。（手机：轻触）也可以用下方按钮。',
    '次は光っている材料を右クリックしましょう。（スマホ：タップ）下のボタンでもできます。',
    'Now right-click a glowing material. (Phone: tap) You can also use the buttons below.',
    'Giờ nhấp chuột phải vào nguyên liệu đang sáng. (Điện thoại: chạm) Bạn cũng có thể dùng các nút bên dưới.'],
  '잘했어요! 직원들이 필요한 재료를 알아서 모아요. 재료가 다 모이면 소원이 이루어져요.': [
    '做得好！员工会自动收集所需材料。材料齐了，心愿就会实现。',
    '上手です！スタッフは必要な材料を自動で集めます。材料がそろうと願いがかないます。',
    'Well done! Your workers also collect what is needed by themselves. When all materials are home, the wish comes true.',
    'Giỏi lắm! Nhân viên cũng tự lấy những thứ cần. Khi đủ nguyên liệu, điều ước thành hiện thực.'],
  '소원을 이루고 골드를 받았어요! 나무를 클릭하세요. 여기에서 지부를 업그레이드할 수 있어요.': [
    '心愿实现了，你得到了金币！点击树，可以在这里升级分部。',
    '願いがかない、ゴールドをもらいました！木をクリックしましょう。ここで支部を強化できます。',
    'Wish granted, and you earned gold! Click the tree. Here you can upgrade the branch.',
    'Điều ước đã thành và bạn nhận được vàng! Nhấp vào cây. Tại đây bạn có thể nâng cấp chi nhánh.'],
  '새 지부가 열렸어요! 지부마다 다른 재료가 있어요. 다른 지부의 재료가 필요하면 직원을 클릭하고 그 지부를 우클릭하세요. (휴대폰: 탭)': [
    '新分部开放了！每个分部有不同的材料。需要其他分部的材料时，点击员工，再右键点击那个分部。（手机：轻触）',
    '新しい支部が開きました！支部ごとに材料が違います。ほかの支部の材料が必要なら、スタッフをクリックしてその支部を右クリックしましょう。（スマホ：タップ）',
    'A new branch is open! Each branch has different materials. To ask for them, click a worker, then right-click that branch. (Phone: tap)',
    'Chi nhánh mới đã mở! Mỗi chi nhánh có nguyên liệu khác nhau. Để xin nguyên liệu, nhấp vào nhân viên rồi nhấp chuột phải vào chi nhánh đó. (Điện thoại: chạm)'],
  '부탁한 재료가 준비되면 그 지부에 빨간 배송 버튼이 나타나요. 버튼을 누르거나 그 지부의 직원을 직접 보내세요.': [
    '材料准备好后，那个分部会出现红色配送按钮。点击按钮，或直接派那里的员工送去。',
    '頼んだ材料がそろうと、その支部に赤い配送ボタンが出ます。ボタンを押すか、その支部のスタッフを直接送りましょう。',
    'When the materials are ready, a red delivery button appears at that branch. Press it, or send one of its workers yourself.',
    'Khi nguyên liệu sẵn sàng, nút giao hàng màu đỏ hiện ở chi nhánh đó. Nhấn nút, hoặc tự cử nhân viên ở đó đi giao.'],
  '업무는 쉬어요. 업그레이드를 하기 좋은 시간이에요!': [
    '工作暂停，正好可以升级！', '作業はお休み。強化のチャンスです！', 'Work is paused. A good time to upgrade!', 'Công việc tạm nghỉ. Đây là lúc tốt để nâng cấp!'],
  '직원들이 필요한 재료를 자동으로 모아요. 직원을 클릭하고 재료를 우클릭하면 직접 시킬 수도 있어요. (휴대폰: 탭)': [
    '员工会自动收集所需材料。你也可以点击员工，再右键点击材料来下令。（手机：轻触）',
    'スタッフは必要な材料を自動で集めます。スタッフをクリックして材料を右クリックすると、直接指示もできます。（スマホ：タップ）',
    'Your workers collect what is needed by themselves. You can also click a worker, then right-click a material. (Phone: tap)',
    'Nhân viên tự lấy những thứ cần. Bạn cũng có thể nhấp vào nhân viên rồi nhấp chuột phải vào nguyên liệu. (Điện thoại: chạm)'],
  '다른 지부의 재료가 필요하면 직원을 클릭하고 그 지부를 우클릭하세요. (휴대폰: 탭)': [
    '需要其他分部的材料时，点击员工，再右键点击那个分部。（手机：轻触）',
    'ほかの支部の材料が必要なら、スタッフをクリックしてその支部を右クリックしましょう。（スマホ：タップ）',
    'Need materials from another branch? Click a worker, then right-click that branch. (Phone: tap)',
    'Cần nguyên liệu từ chi nhánh khác? Nhấp vào nhân viên rồi nhấp chuột phải vào chi nhánh đó. (Điện thoại: chạm)'],
  '쉬고 있는 직원이 없어요.': [
    '没有空闲的员工。',
    '手の空いたスタッフがいません。',
    'No worker is free.',
    'Không có nhân viên nào rảnh.'],
  '이 재료는 더 보관할 수 없어요.': [
    '这种材料存满了。',
    'この材料はこれ以上保管できません。',
    'There is no more room for this material.',
    'Không còn chỗ chứa nguyên liệu này.'],
  '지금은 이 지부에 부탁하거나 보낼 재료가 없어요.': [
    '现在没有需要向这个分部索取或配送的材料。',
    '今はこの支部に頼む材料も、送る材料もありません。',
    'There is nothing to ask for or deliver at this branch now.',
    'Hiện không có gì để xin hoặc giao ở chi nhánh này.'],
  '쉬는 직원 {0}명': [
    '空闲员工 {0} 人',
    '手の空いたスタッフ {0}人',
    'Free workers: {0}',
    'Nhân viên rảnh: {0}'],
  '지도에서 재료나 다른 지부를 우클릭(탭)하거나 아래에서 고르세요.': [
    '在地图上右键点击（轻触）材料或其他分部，或在下面选择。',
    '地図で材料やほかの支部を右クリック（タップ）するか、下から選びましょう。',
    'Right-click (tap) a material or another branch on the map, or choose below.',
    'Nhấp chuột phải (chạm) vào nguyên liệu hoặc chi nhánh khác trên bản đồ, hoặc chọn bên dưới.'],
  '{0}에 배송': [
    '配送到{0}',
    '{0}へ配送',
    'Deliver to {0}',
    'Giao đến {0}'],
  '{0}에 재료 {1}개 부탁': [
    '向{0}索取 {1} 件材料',
    '{0}に材料を{1}個頼む',
    'Ask {0} for {1}',
    'Xin {0}: {1} món'],
  '이동: 지도 드래그 또는 WASD  ·  확대: 휠 또는 두 손가락  ·  일시정지: Esc': [
    '移动：拖动地图或 WASD  ·  缩放：滚轮或双指  ·  暂停：Esc',
    '移動：マップをドラッグまたは WASD  ·  拡大：ホイールか2本指  ·  一時停止：Esc',
    'Move: drag the map or WASD  ·  Zoom: wheel or two fingers  ·  Pause: Esc',
    'Di chuyển: kéo bản đồ hoặc WASD  ·  Phóng to: con lăn hoặc hai ngón tay  ·  Tạm dừng: Esc'],
  '이 브라우저에서는 게임을 표시할 수 없어요. WebGL을 켜거나 다른 브라우저를 사용해 주세요.': [
    '此浏览器无法显示游戏。请启用 WebGL 或换一个浏览器。',
    'このブラウザーではゲームを表示できません。WebGL を有効にするか、別のブラウザーをお使いください。',
    'This browser cannot show the game. Please turn on WebGL or try another browser.',
    'Trình duyệt này không hiển thị được trò chơi. Hãy bật WebGL hoặc dùng trình duyệt khác.']
};

function systemLanguage() {
  const code = (navigator.language || 'en').toLowerCase();
  return { ko: 0, zh: 1, ja: 2, vi: 4 }[code.slice(0, 2)] ?? 3;
}

const saved = load('settings') ?? {};
const between = (value, most, otherwise) => (Number.isInteger(value) && value >= 0 && value <= most ? value : otherwise);
export const settings = {
  language: between(saved.language, LANGUAGES.length - 1, systemLanguage()),
  master: between(saved.master, 100, 100),
  effects: between(saved.effects, 100, 80),
  mute: saved.mute === true,
  // Calm mode: no confetti, fewer moving things and quieter effects.
  calm: typeof saved.calm === 'boolean' ? saved.calm : matchMedia('(prefers-reduced-motion: reduce)').matches
};
export const keepSettings = () => store('settings', settings);

export function T(key, language = settings.language) {
  const row = language && (WEB_TEXTS[key] ?? texts[key]);
  return row ? row[language - 1] : key;
}
// Texts of the web version by name, for example S('combo', 3, 20).
export const S = (name, ...values) => lines[name][settings.language].replace(/\{(\d)\}/g, (_, i) => values[i]);
export const F = (key, ...values) => T(key).replace(/\{(\d)\}/g, (_, i) => values[i]);
export const showLanguage = () => { document.documentElement.lang = CODES[settings.language]; };

// Music starts after the first click, because browsers do not allow it earlier.
const songs = { title: ['title'], game: ['game1', 'game2'] };
const music = new Audio();
music.preload = 'none';
let mood = null, track = 0, context = null, allowed = false;

// So that nobody gets tired of it, the music plays lightly and takes turns: a while at its normal level,
// a while small and far away, then a short silence. Each step is [seconds, level].
const BREATH = [[60, 1], [35, .35], [25, 0]];
const LIGHT = .55;        // the loudest the music gets, as a part of the chosen volume
let breathAt = 0, level = 1, musicVolume = 1;
function setMusicLevel() {
  music.volume = musicVolume * LIGHT * level;
  music.muted = musicVolume === 0 || level < .02;   // some phones ignore the volume, but not this
}
export function breathe(seconds) {
  if (music.paused) return;
  breathAt = (breathAt + seconds) % BREATH.reduce((sum, [long]) => sum + long, 0);
  let left = breathAt, target = 1;
  for (const [long, loud] of BREATH) {
    if (left < long) { target = loud; break; }
    left -= long;
  }
  level += Math.max(-seconds / 4, Math.min(seconds / 4, target - level));   // a change takes a few seconds
  setMusicLevel();
}

export function applyVolume({ master, effects, mute } = settings) {
  const volume = mute ? 0 : master / 100;
  musicVolume = volume;
  setMusicLevel();
  beepVolume = volume * effects / 100;
}
let beepVolume = 0;
applyVolume();

function playTrack() {
  if (!mood || !allowed) return;
  music.src = `assets/music/${songs[mood][track]}.m4a`;
  music.play().catch(() => {});
}
music.addEventListener('ended', () => {
  track = (track + 1) % songs[mood].length;
  playTrack();
});
export function playMusic(next) {
  if (mood === next) return;
  mood = next;
  track = 0;
  breathAt = 0;   // a new scene starts with its music
  level = 1;
  setMusicLevel();
  playTrack();
}
export function allowSound() {
  if (allowed) return;
  allowed = true;
  try { context = new AudioContext(); } catch { context = null; }
  playTrack();
  setInterval(() => breathe(.25), 250);
}
export function pauseMusic(paused) {
  if (!allowed) return;
  if (paused) music.pause();
  else music.play().catch(() => {});
}
// All sounds are made here, so there are no sound files. They are soft on purpose:
// good moments get a happy sound, and nothing ever sounds like an alarm.
function ready() {
  if (!context || !beepVolume) return null;
  if (context.state === 'suspended') context.resume();
  if (!context.out) {
    // A gentle filter takes the sharp edge off every sound.
    const soft = context.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 4200;
    soft.connect(context.destination);
    context.out = soft;
  }
  return context;
}
const quiet = () => beepVolume * (settings.calm ? .6 : 1);

// A bell: a soft start, a slow fade and a quiet higher ring.
export function chime(frequency, seconds = .6, loud = 1, at = 0) {
  const audio = ready();
  if (!audio) return;
  const start = audio.currentTime + at;
  for (const [ratio, part] of [[1, 1], [2, .28], [3.01, .08]]) {
    const tone = audio.createOscillator(), gain = audio.createGain();
    tone.type = 'sine';
    tone.frequency.value = frequency * ratio;
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.linearRampToValueAtTime(.11 * loud * part * quiet(), start + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, start + seconds / ratio);
    tone.connect(gain).connect(audio.out);
    tone.start(start);
    tone.stop(start + seconds);
  }
}
// Soft noise, used for wind and sleigh bells.
function noise(seconds, filter, frequency, loud, at = 0, rise = .01) {
  const audio = ready();
  if (!audio) return;
  const start = audio.currentTime + at, length = Math.ceil(audio.sampleRate * seconds);
  audio.noise ??= (() => {
    const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate), samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    return buffer;
  })();
  const source = audio.createBufferSource(), shape = audio.createBiquadFilter(), gain = audio.createGain();
  source.buffer = audio.noise;
  shape.type = filter;
  shape.frequency.value = frequency;
  shape.Q.value = filter === 'bandpass' ? 8 : .7;
  gain.gain.setValueAtTime(.0001, start);
  gain.gain.linearRampToValueAtTime(loud * quiet(), start + rise);
  gain.gain.exponentialRampToValueAtTime(.0001, start + seconds);
  source.connect(shape).connect(gain).connect(audio.out);
  source.start(start, Math.random(), Math.min(seconds, length / audio.sampleRate));
}
const NOTE = n => 523.25 * 2 ** (n / 12);       // 0 is C5
const tune = (notes, length, loud = 1) => notes.forEach(([n, at]) => chime(NOTE(n), length, loud, at));

export const tap = () => chime(NOTE(7), .09, .35);
export const bell = () => tune([[4, 0], [9, .09]], .45, .55);
// A gift is delivered: a little pop and a bright bell.
export function pop() {
  const audio = ready();
  if (!audio) return;
  const tone = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
  tone.frequency.setValueAtTime(380, now);
  tone.frequency.exponentialRampToValueAtTime(900, now + .07);
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.linearRampToValueAtTime(.12 * quiet(), now + .008);
  gain.gain.exponentialRampToValueAtTime(.0001, now + .1);
  tone.connect(gain).connect(audio.out);
  tone.start(now);
  tone.stop(now + .12);
  tune([[12, .06], [16, .14], [19, .22]], .7, .8);
}
// A combo rises a little with each wish, but never gets loud or high.
export const cheer = combo => tune([[0, 0], [4, .09], [7, .18], [12, .27]].map(([n, at]) => [n + Math.min(5, combo - 1), at + .3]), .6, .6);
export const fanfare = () => tune([[0, 0], [4, .16], [7, .32], [12, .48], [11, .72], [12, .84], [16, 1.02]], 1.1, .9);
// Losing is met with a warm, quiet tune that still ends on a happy note.
export const comfort = () => tune([[7, 0], [5, .35], [4, .7], [0, 1.1], [4, 1.5], [7, 1.85]], 1.4, .55);
// A storm is quiet wind, not a warning.
export const wind = () => { noise(2.4, 'lowpass', 520, .05, 0, .9); noise(1.8, 'lowpass', 380, .035, .9, .6); };
export function jingle(at = 0) {
  for (const [time, loud] of [[0, 1], [.13, .7], [.26, .85], [.52, .6]])
    noise(.18, 'bandpass', 5200 + Math.random() * 1400, .045 * loud, at + time, .004);
}
// Soft sleigh bells over the music while a festival is on.
let bells = null;
export function festivalBells(on) {
  if (on && !bells) { jingle(); bells = setInterval(() => jingle(), 2600); }
  if (!on && bells) { clearInterval(bells); bells = null; }
}
