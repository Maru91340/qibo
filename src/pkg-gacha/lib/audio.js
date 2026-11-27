/**
 * 抽卡板块音频：一个开关同时控制 BGM 与音效（与设计稿口径一致，关闭后音效也静音）。
 * 音源在分包内 /pkg-gacha/static/audio/（约 310KB），不占主包体积。
 * BGM 循环播放，跨页面（卡池页 ↔ 记录页）不间断；偏好本地持久化。
 */
const PREF_KEY = 'qibo-gacha-audio-v1';
const BGM_FILE = '/pkg-gacha/static/audio/bgm-pool.mp3';
const SFX_FILES = {
  switch: '/pkg-gacha/static/audio/sfx-pool-switch.mp3',
  draw: '/pkg-gacha/static/audio/sfx-draw.mp3',
  3: '/pkg-gacha/static/audio/sfx-rarity-3.mp3',
  4: '/pkg-gacha/static/audio/sfx-rarity-4.mp3',
  5: '/pkg-gacha/static/audio/sfx-rarity-5.mp3'
};
const SFX_VOLUME = { switch: 0.5, draw: 0.55, 3: 0.45, 4: 0.5, 5: 0.58 };
const BGM_VOLUME = 0.42;

let bgmCtx = null;
const sfxCtx = {};
let enabled = readPref();
/** 真实播放状态：顶层图标只在真的出声时才转圈（首帧被浏览器拦截时不能假装在播）。 */
let playing = false;
const listeners = new Set();
let autoplayArmed = false;

function setPlaying(next) {
  if (playing === next) return;
  playing = next;
  listeners.forEach((fn) => {
    try {
      fn(playing);
    } catch (error) {
      /* 订阅方异常不影响音频 */
    }
  });
}

function readPref() {
  try {
    return uni.getStorageSync(PREF_KEY) !== '0';
  } catch (error) {
    return true;
  }
}

function savePref() {
  try {
    uni.setStorageSync(PREF_KEY, enabled ? '1' : '0');
  } catch (error) {
    /* 存储不可用时保持内存态即可 */
  }
}

function ensureBgm() {
  if (bgmCtx) return bgmCtx;
  bgmCtx = uni.createInnerAudioContext();
  bgmCtx.src = BGM_FILE;
  bgmCtx.loop = true;
  bgmCtx.volume = BGM_VOLUME;
  // 状态以音频上下文回调为准：自动播放被拦截时不会误报“正在播放”
  bgmCtx.onPlay(() => setPlaying(true));
  bgmCtx.onPause(() => setPlaying(false));
  bgmCtx.onStop(() => setPlaying(false));
  bgmCtx.onEnded(() => setPlaying(false));
  bgmCtx.onError(() => setPlaying(false));
  return bgmCtx;
}

function ensureSfx(name) {
  if (sfxCtx[name]) return sfxCtx[name];
  const ctx = uni.createInnerAudioContext();
  ctx.src = SFX_FILES[name];
  ctx.volume = SFX_VOLUME[name] || 0.5;
  sfxCtx[name] = ctx;
  return ctx;
}

export function isAudioOn() {
  return enabled;
}

/** 真实出声中（不是“开关打开”）：给顶栏图标决定要不要播旋转动画。 */
export function isBgmPlaying() {
  return playing;
}

/** 订阅真实播放状态变化；返回取消订阅函数。 */
export function onAudioState(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 播放 BGM；已开启且正在播放时不重复起播，可在每次交互时安全重试（兼容首帧自动播放被拦的场景）。 */
export function playBgm() {
  if (!enabled) return;
  const ctx = ensureBgm();
  if (!playing) {
    try {
      ctx.play();
    } catch (error) {
      /* 被自动播放策略拦截时静默失败，等下一次交互重试 */
    }
  }
}

/**
 * 首帧自动播放兜底：浏览器（以及部分小程序基础库）要求音频起播必须来自用户手势，
 * 所以进页面后挂一次性的全局手势监听，用户第一次点/碰屏幕就把 BGM 接上。
 * 这段只在 H5 生效，小程序端由页面内的 tap 处理器重试即可。
 */
export function armAutoplayRetry() {
  if (autoplayArmed) return;
  autoplayArmed = true;
  // #ifdef H5
  if (typeof document === 'undefined') return;
  const kick = () => {
    playBgm();
    if (!playing) return; // 还没起来就留着监听，继续等下一次手势
    document.removeEventListener('pointerdown', kick, true);
    document.removeEventListener('touchstart', kick, true);
    document.removeEventListener('keydown', kick, true);
  };
  document.addEventListener('pointerdown', kick, true);
  document.addEventListener('touchstart', kick, true);
  document.addEventListener('keydown', kick, true);
  // #endif
}

export function pauseBgm() {
  if (bgmCtx && !bgmCtx.paused) bgmCtx.pause();
}

/** 音效：stop() 归零后 play()，保证连点时每次都从头响。 */
export function playSfx(name) {
  if (!enabled) return;
  if (!SFX_FILES[name]) return;
  const ctx = ensureSfx(name);
  try {
    ctx.stop();
  } catch (error) {
    /* 尚未加载完成时忽略 */
  }
  ctx.play();
}

/** 切换开关；返回切换后的状态。 */
export function toggleAudio() {
  enabled = !enabled;
  savePref();
  if (enabled) playBgm();
  else pauseBgm();
  return enabled;
}

/** 页面卸载时停 BGM；上下文保留以便下次进入复用。 */
export function disposeAudio() {
  pauseBgm();
  setPlaying(false);
}
