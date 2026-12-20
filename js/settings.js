// Language, sound and saved games. Everything is kept in this browser only.
import { texts } from './data.js';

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
  '안녕하세요! 함께 소원을 이뤄 봐요.\n지도를 드래그하거나 WASD로 이동하고, 휠이나 두 손가락으로 확대하거나 축소할 수 있어요.': [
    '你好！一起来实现愿望吧。\n拖动地图或按 WASD 移动，用滚轮或双指缩放。',
    'こんにちは！一緒に願いをかなえましょう。\nマップをドラッグするか WASD で移動し、ホイールか2本指で拡大・縮小できます。',
    'Hello! Let’s make wishes come true together.\nDrag the map or use WASD to move. Use the wheel or two fingers to zoom.',
    'Xin chào! Hãy cùng nhau thực hiện các điều ước.\nKéo bản đồ hoặc dùng WASD để di chuyển. Dùng con lăn hoặc hai ngón tay để phóng to, thu nhỏ.'],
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
  mute: saved.mute === true
};
export const keepSettings = () => store('settings', settings);

export function T(key, language = settings.language) {
  const row = language && (WEB_TEXTS[key] ?? texts[key]);
  return row ? row[language - 1] : key;
}
export const F = (key, ...values) => T(key).replace(/\{(\d)\}/g, (_, i) => values[i]);
export const showLanguage = () => { document.documentElement.lang = CODES[settings.language]; };

// Music starts after the first click, because browsers do not allow it earlier.
const songs = { title: ['title'], game: ['game1', 'game2'] };
const music = new Audio();
music.preload = 'none';
let mood = null, track = 0, context = null, allowed = false;

export function applyVolume({ master, effects, mute } = settings) {
  const volume = mute ? 0 : master / 100;
  music.volume = volume;
  music.muted = volume === 0;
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
  playTrack();
}
export function allowSound() {
  if (allowed) return;
  allowed = true;
  try { context = new AudioContext(); } catch { context = null; }
  playTrack();
}
export function pauseMusic(paused) {
  if (!allowed) return;
  if (paused) music.pause();
  else music.play().catch(() => {});
}
export function beep(frequency, seconds) {
  if (!context || !beepVolume) return;
  if (context.state === 'suspended') context.resume();
  const tone = context.createOscillator(), gain = context.createGain(), now = context.currentTime;
  tone.frequency.value = frequency;
  gain.gain.setValueAtTime(.18 * beepVolume, now);
  gain.gain.exponentialRampToValueAtTime(.0001, now + seconds);
  tone.connect(gain).connect(context.destination);
  tone.start(now);
  tone.stop(now + seconds);
}
export const tap = () => beep(740, .065);
export const bell = () => beep(988, .23);
