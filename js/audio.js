export const AUDIO_SETTINGS_KEY = 'tsukuyomi-omikuji:settings:v1';
export const DEFAULT_AUDIO_SETTINGS = Object.freeze({
  version: 1,
  audioEnabled: true,
  volume: 0.7,
  bgmEnabled: true,
  bgmVolume: 0.2,
});
const BGM_DUCK_FACTOR = 0.4;
const BGM_FADE_DOWN_MS = 350;
const BGM_FADE_UP_MS = 500;

function availableStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function readAudioSettings(storage = availableStorage()) {
  try {
    const saved = storage?.getItem(AUDIO_SETTINGS_KEY);
    if (!saved) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed = JSON.parse(saved);
    if (parsed.version !== 1 || typeof parsed.audioEnabled !== 'boolean' ||
        typeof parsed.volume !== 'number' || !Number.isFinite(parsed.volume) ||
        parsed.volume < 0 || parsed.volume > 1) {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
    const bgmEnabled = typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled :
      parsed.audioEnabled && parsed.volume > 0;
    const bgmVolume = typeof parsed.bgmVolume === 'number' && Number.isFinite(parsed.bgmVolume) &&
      parsed.bgmVolume >= 0 && parsed.bgmVolume <= 1 ? parsed.bgmVolume : DEFAULT_AUDIO_SETTINGS.bgmVolume;
    return { version: 1, audioEnabled: parsed.audioEnabled, volume: parsed.volume,
      bgmEnabled, bgmVolume };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function fadeOutFactor(duration, currentTime, fadeOutMs) {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(currentTime) ||
      !Number.isFinite(fadeOutMs) || fadeOutMs <= 0) return 1;
  return Math.min(1, Math.max(0, (duration - currentTime) * 1000 / fadeOutMs));
}

export class AudioController {
  constructor({ storage = availableStorage(), AudioCtor = globalThis.Audio,
    now = () => globalThis.performance?.now?.() ?? Date.now(),
    requestFrame = globalThis.requestAnimationFrame?.bind(globalThis),
    cancelFrame = globalThis.cancelAnimationFrame?.bind(globalThis) } = {}) {
    this.storage = storage;
    this.AudioCtor = AudioCtor;
    this.now = now;
    this.requestFrame = requestFrame;
    this.cancelFrame = cancelFrame;
    this.settings = readAudioSettings(storage);
    this.active = null;
    this.activeEffect = null;
    this.bgm = null;
    this.bgmError = null;
    this.bgmFadeFrame = null;
    this.bgmFadeGeneration = 0;
  }

  get enabled() { return this.settings.audioEnabled; }
  get volume() { return this.settings.volume; }
  get bgmEnabled() { return this.settings.bgmEnabled; }
  get bgmVolume() { return this.settings.bgmVolume; }

  saveSettings() {
    try { this.storage?.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* 保存不可でも操作を続ける。 */ }
  }

  setEnabled(enabled) {
    this.settings.audioEnabled = Boolean(enabled);
    if (!this.enabled) this.stop();
    this.saveSettings();
  }

  setVolume(volume) {
    const value = Number(volume);
    this.settings.volume = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.7;
    this.active?.updateVolume();
    this.activeEffect?.updateVolume();
    if (this.volume === 0) this.stop();
    this.saveSettings();
  }

  setBgmEnabled(enabled) {
    this.settings.bgmEnabled = Boolean(enabled);
    if (!this.bgmEnabled) this.stopBgm();
    this.saveSettings();
  }

  setBgmVolume(volume) {
    const value = Number(volume);
    this.settings.bgmVolume = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.2;
    if (this.bgmVolume === 0) this.stopBgm();
    else this.updateBgmVolume();
    this.saveSettings();
  }

  cancelBgmFade() {
    this.bgmFadeGeneration += 1;
    if (this.bgmFadeFrame !== null) this.cancelFrame?.(this.bgmFadeFrame);
    this.bgmFadeFrame = null;
  }

  updateBgmVolume(animate = false) {
    if (!this.bgm) return;
    this.cancelBgmFade();
    const audio = this.bgm;
    const target = this.bgmVolume * (this.active ? BGM_DUCK_FACTOR : 1);
    if (!animate || !this.requestFrame || !this.cancelFrame || audio.volume === target) {
      audio.volume = target;
      return;
    }
    const start = audio.volume;
    const startedAt = this.now();
    const duration = this.active ? BGM_FADE_DOWN_MS : BGM_FADE_UP_MS;
    const generation = this.bgmFadeGeneration;
    const tick = () => {
      if (this.bgm !== audio || this.bgmFadeGeneration !== generation) return;
      const progress = Math.min(1, Math.max(0, (this.now() - startedAt) / duration));
      audio.volume = start + (target - start) * progress;
      this.bgmFadeFrame = progress < 1 ? this.requestFrame(tick) : null;
    };
    this.bgmFadeFrame = this.requestFrame(tick);
  }

  startBgm(url) {
    if (!this.bgmEnabled || this.bgmVolume === 0 || !url || !this.AudioCtor || this.bgm) return;
    let audio;
    try {
      audio = new this.AudioCtor(url);
      audio.loop = true;
      this.bgm = audio;
      this.bgmError = () => { if (this.bgm === audio) this.stopBgm(); };
      audio.addEventListener('error', this.bgmError);
      this.updateBgmVolume();
      Promise.resolve(audio.play()).catch(this.bgmError);
    } catch {
      if (this.bgm === audio) this.stopBgm();
    }
  }

  stopBgm() {
    const audio = this.bgm;
    if (!audio) return;
    this.cancelBgmFade();
    this.bgm = null;
    audio.removeEventListener('error', this.bgmError);
    this.bgmError = null;
    try { audio.pause(); audio.currentTime = 0; } catch { /* 読込失敗でも続行。 */ }
  }

  stop() {
    this.stopVoice();
    this.stopEffect();
  }

  stopVoice() {
    this.stopChannel('active');
  }

  stopEffect() {
    this.stopChannel('activeEffect');
  }

  stopChannel(channel) {
    const active = this[channel];
    if (!active) return;
    try { active.audio.pause(); active.audio.currentTime = 0; } catch { /* 読込失敗でも続行。 */ }
    active.finish();
  }

  play(url) {
    return this.playChannel(url, 'active');
  }

  playEffect(url, options = {}) {
    return this.playChannel(url, 'activeEffect', options);
  }

  playChannel(url, channel, { gain = 1, fadeOutMs = 0 } = {}) {
    this.stopChannel(channel);
    if (!this.enabled || this.volume === 0 || !url || !this.AudioCtor) return Promise.resolve();
    return new Promise((resolve) => {
      let audio;
      const level = Number.isFinite(gain) ? Math.min(1, Math.max(0, gain)) : 1;
      const fade = Number.isFinite(fadeOutMs) ? Math.max(0, fadeOutMs) : 0;
      try {
        audio = new this.AudioCtor(url);
      } catch { resolve(); return; }

      const updateVolume = () => {
        audio.volume = this.volume * level * fadeOutFactor(audio.duration, audio.currentTime, fade);
      };
      let frameId = null;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        if (frameId !== null && typeof globalThis.cancelAnimationFrame === 'function') {
          globalThis.cancelAnimationFrame(frameId);
        }
        audio.removeEventListener('ended', finish);
        audio.removeEventListener('error', finish);
        audio.removeEventListener('timeupdate', updateVolume);
        audio.removeEventListener('loadedmetadata', updateVolume);
        if (this[channel]?.audio === audio) this[channel] = null;
        if (channel === 'active') this.updateBgmVolume(true);
        resolve();
      };
      const timeout = setTimeout(finish, 8000);
      this[channel] = { audio, finish, updateVolume };
      if (channel === 'active') this.updateBgmVolume(true);
      audio.addEventListener('ended', finish);
      audio.addEventListener('error', finish);
      if (fade > 0) {
        audio.addEventListener('timeupdate', updateVolume);
        audio.addEventListener('loadedmetadata', updateVolume);
        if (typeof globalThis.requestAnimationFrame === 'function') {
          const tick = () => {
            if (finished) return;
            updateVolume();
            frameId = globalThis.requestAnimationFrame(tick);
          };
          frameId = globalThis.requestAnimationFrame(tick);
        }
      }
      updateVolume();
      try { Promise.resolve(audio.play()).catch(finish); } catch { finish(); }
    });
  }
}
