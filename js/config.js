// 差し替え時に調整する値をここに集める。
export const APP_CONFIG = Object.freeze({
  dataUrl: './data/omikuji.firstpass.json',
  dataMode: 'draft', // 校正完了後に 'production' にする
  bgmUrl: './assets/music/bgm.mp3',
  drawDurationMs: 1700,
  openDurationMs: 700,
  backgrounds: {
    day: './assets/images/shrine-day.jpg',
    evening: './assets/images/shrine-evening.jpg',
    nightOn: './assets/images/shrine-night-on.jpg',
    nightOff: './assets/images/shrine-night-on.jpg', // 23:00～06:00も照明ONを使用
  },
  characterImage: './assets/images/character.png',
  boxImage: './assets/images/omikuji-box.png',
  timeBoundaries: { day: 6, evening: 16, nightOn: 18, nightOff: 23 },
});

// ユーザー提供の音声素材。開封中は新しい音声を再生しない。
export const DIALOGUE = Object.freeze({
  welcome: { text: 'ようこそお越しくださいました。', audioUrl: './assets/voices/welcome.wav' },
  draw: { text: 'それでは、占ってみましょう。', audioUrl: './assets/voices/draw.wav' },
  reveal: { text: 'どんな運勢でしょうか？', audioUrl: './assets/voices/reveal.wav' },
  opening: { text: 'おみくじを開きますね。', audioUrl: null },
  fortunes: {
    '大吉': { text: 'おめでとうございます！大吉です！', audioUrl: './assets/voices/daikichi.wav' },
    '吉': { text: '吉ですね。良いことがありそうです。', audioUrl: './assets/voices/kichi.wav' },
    '半吉': { text: '半吉です。焦らず進んでいきましょう。', audioUrl: './assets/voices/hankichi.wav' },
    '小吉': { text: '小吉です。小さな幸せを大切にしましょう。', audioUrl: './assets/voices/shokichi.wav' },
    '末小吉': { text: '末小吉です。これからの運勢に期待ですね。', audioUrl: './assets/voices/sueshokichi.wav' },
    '末吉': { text: '末吉です。少しずつ運が開けていくとよいですね。', audioUrl: './assets/voices/suekichi.wav' },
    '凶': { text: '凶ですね。ですが、どうか気を落とさずに。', audioUrl: './assets/voices/kyo.wav' },
  },
});

// ユーザー提供の効果音。セリフと同じON/OFF・音量設定を使用する。
export const SOUND_EFFECTS = Object.freeze({
  draw: { url: './assets/effects/draw.mp3', gain: 0.8, fadeOutMs: 500 },
  open: { url: './assets/effects/open.mp3', gain: 1, fadeOutMs: 0 },
});

export function backgroundForHour(hour, boundaries = APP_CONFIG.timeBoundaries) {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new RangeError('時刻は0～23の整数で指定してください。');
  }
  if (hour >= boundaries.nightOff || hour < boundaries.day) return 'nightOff';
  if (hour < boundaries.evening) return 'day';
  if (hour < boundaries.nightOn) return 'evening';
  return 'nightOn';
}
