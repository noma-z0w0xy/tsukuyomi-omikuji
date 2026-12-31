import { APP_CONFIG, DIALOGUE, SOUND_EFFECTS, backgroundForHour } from './config.js';
import { drawFortune, validateFortuneData } from './omikuji.js';
import { AudioController } from './audio.js';
import { createFortunePng } from './export.js';

const app = document.querySelector('#app');
const experience = document.querySelector('.experience');
const speechText = document.querySelector('#speechText');
const errorMessage = document.querySelector('#errorMessage');
const drawButton = document.querySelector('#drawButton');
const openButton = document.querySelector('#openButton');
const againButton = document.querySelector('#againButton');
const saveButton = document.querySelector('#saveButton');
const exportError = document.querySelector('#exportError');
const exportDialog = document.querySelector('#exportDialog');
const exportImage = document.querySelector('#exportImage');
const exportDownload = document.querySelector('#exportDownload');
const exportCloseButton = document.querySelector('#exportCloseButton');
const speechReplayButton = document.querySelector('#speechReplayButton');
const audioEnabledInput = document.querySelector('#audioEnabled');
const audioVolumeInput = document.querySelector('#audioVolume');
const audioVolumeValue = document.querySelector('#audioVolumeValue');
const bgmEnabledInput = document.querySelector('#bgmEnabled');
const bgmVolumeInput = document.querySelector('#bgmVolume');
const bgmVolumeValue = document.querySelector('#bgmVolumeValue');
const audioController = new AudioController();
const panels = {
  welcome: document.querySelector('#welcomePanel'),
  drawing: document.querySelector('#drawingPanel'),
  numbered: document.querySelector('#numberPanel'),
  opening: document.querySelector('#openingPanel'),
  result: document.querySelector('#resultPanel'),
};
let fortunes = [];
let collection = null;
let phase = 'welcome';
let pendingFortune = null;
let transitionId = 0;
let exportBusy = false;
let exportObjectUrl = null;

function cueForPhase(currentPhase) {
  if (currentPhase === 'result') return DIALOGUE.fortunes[pendingFortune?.fortune] ?? null;
  const key = { welcome: 'welcome', drawing: 'draw', numbered: 'reveal', opening: 'opening' }[currentPhase];
  return key ? DIALOGUE[key] : null;
}

function updateReplayButton() {
  speechReplayButton.hidden = !audioController.enabled || audioController.volume === 0 ||
    !cueForPhase(phase)?.audioUrl || phase === 'drawing' || phase === 'opening';
}

function renderPhase(nextPhase) {
  phase = nextPhase;
  app.dataset.phase = phase;
  speechText.textContent = cueForPhase(phase)?.text ?? 'おみくじの結果が出ました。';
  updateReplayButton();
  for (const [name, panel] of Object.entries(panels)) panel.hidden = name !== phase;
  experience.setAttribute('aria-busy', String(phase === 'drawing' || phase === 'opening'));
  drawButton.disabled = phase !== 'welcome' || fortunes.length === 0;
  openButton.disabled = phase !== 'numbered';
  againButton.disabled = phase !== 'result';
  saveButton.disabled = phase !== 'result' || exportBusy;
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function animationDelay(duration) {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : duration;
}

function wait(duration) {
  return new Promise((resolve) => window.setTimeout(resolve, duration));
}

function putLines(container, lines) {
  container.replaceChildren();
  for (const line of lines) {
    const p = document.createElement('p');
    p.textContent = line;
    container.append(p);
  }
}

function renderResult(item) {
  document.querySelector('#resultNumber').textContent = `第${item.number}番`;
  document.querySelector('#resultFortune').textContent = item.fortune;
  putLines(document.querySelector('#resultOriginal'), item.original);
  putLines(document.querySelector('#resultKundoku'), item.kundoku);
  document.querySelector('#resultTranslation').textContent = item.translation;
  const detailsSection = document.querySelector('#detailsSection');
  const detailsList = document.querySelector('#resultDetails');
  detailsList.replaceChildren();
  detailsSection.hidden = item.details.length === 0;
  for (const detail of item.details) {
    const wrapper = document.createElement('div');
    wrapper.className = 'detail';
    const heading = document.createElement('h4');
    heading.textContent = detail.label;
    const original = document.createElement('p');
    original.className = 'detail-original';
    original.textContent = detail.original;
    const translation = document.createElement('p');
    translation.textContent = detail.translation;
    wrapper.append(heading, original, translation);
    detailsList.append(wrapper);
  }
  document.querySelector('#resultSource').textContent =
    [collection.title, collection.source?.title, collection.source?.edition, item.sourceLocator]
      .filter(Boolean).join('／');
}

async function startDraw() {
  if (phase !== 'welcome' || fortunes.length === 0) return;
  audioController.startBgm(APP_CONFIG.bgmUrl);
  const currentTransition = ++transitionId;
  pendingFortune = drawFortune(fortunes);
  renderPhase('drawing');
  const effectDone = audioController.playEffect(SOUND_EFFECTS.draw.url, SOUND_EFFECTS.draw);
  const voiceDone = audioController.play(DIALOGUE.draw.audioUrl);
  await Promise.all([wait(animationDelay(APP_CONFIG.drawDurationMs)), voiceDone, effectDone]);
  if (currentTransition !== transitionId || phase !== 'drawing') return;
  document.querySelector('#stickNumber').textContent = String(pendingFortune.number);
  document.querySelector('#drawnNumber').textContent = String(pendingFortune.number);
  renderPhase('numbered');
  void audioController.play(DIALOGUE.reveal.audioUrl);
  openButton.focus();
}

async function openFortune() {
  if (phase !== 'numbered' || !pendingFortune) return;
  const currentTransition = ++transitionId;
  audioController.stop();
  renderPhase('opening');
  const effectDone = audioController.playEffect(SOUND_EFFECTS.open.url, SOUND_EFFECTS.open);
  await Promise.all([wait(animationDelay(APP_CONFIG.openDurationMs)), effectDone]);
  if (currentTransition !== transitionId || phase !== 'opening') return;
  renderResult(pendingFortune);
  renderPhase('result');
  void audioController.play(cueForPhase('result')?.audioUrl);
  panels.result.focus({ preventScroll: true });
  panels.result.scrollIntoView({ block: 'start', behavior: 'auto' });
}

function resetDraw() {
  if (phase !== 'result') return;
  transitionId += 1;
  audioController.stop();
  if (exportDialog.open) exportDialog.close();
  pendingFortune = null;
  errorMessage.hidden = true;
  exportError.hidden = true;
  renderPhase('welcome');
  drawButton.focus();
}

async function saveResultImage() {
  if (phase !== 'result' || !pendingFortune || exportBusy) return;
  const currentTransition = transitionId;
  const item = pendingFortune;
  exportBusy = true;
  saveButton.disabled = true;
  saveButton.textContent = '画像を作成中…';
  exportError.hidden = true;
  try {
    const blob = await createFortunePng(item, collection);
    if (currentTransition !== transitionId || phase !== 'result') return;
    if (exportObjectUrl) URL.revokeObjectURL(exportObjectUrl);
    exportObjectUrl = URL.createObjectURL(blob);
    exportImage.src = exportObjectUrl;
    exportDownload.href = exportObjectUrl;
    exportDownload.download = `omikuji-${String(item.number).padStart(3, '0')}.png`;
    exportDialog.showModal();
    exportCloseButton.focus();
  } catch {
    exportError.textContent = '画像を作成できませんでした。もう一度お試しください。';
    exportError.hidden = false;
  } finally {
    exportBusy = false;
    saveButton.textContent = '画像を保存';
    saveButton.disabled = phase !== 'result';
  }
}

exportDialog.addEventListener('close', () => {
  if (exportObjectUrl) URL.revokeObjectURL(exportObjectUrl);
  exportObjectUrl = null;
  exportImage.removeAttribute('src');
  exportDownload.removeAttribute('href');
  if (phase === 'result') saveButton.focus();
});
exportCloseButton.addEventListener('click', () => exportDialog.close());

function setupAudioControls() {
  audioEnabledInput.checked = audioController.enabled;
  audioVolumeInput.value = String(audioController.volume);
  audioVolumeValue.textContent = `${Math.round(audioController.volume * 100)}%`;
  bgmEnabledInput.checked = audioController.bgmEnabled;
  bgmVolumeInput.value = String(audioController.bgmVolume);
  bgmVolumeValue.textContent = `${Math.round(audioController.bgmVolume * 100)}%`;
  audioEnabledInput.addEventListener('change', () => {
    audioController.setEnabled(audioEnabledInput.checked);
    updateReplayButton();
  });
  audioVolumeInput.addEventListener('input', () => {
    audioController.setVolume(audioVolumeInput.value);
    audioVolumeValue.textContent = `${Math.round(audioController.volume * 100)}%`;
    updateReplayButton();
  });
  bgmEnabledInput.addEventListener('change', () => {
    audioController.setBgmEnabled(bgmEnabledInput.checked);
    if (bgmEnabledInput.checked) audioController.startBgm(APP_CONFIG.bgmUrl);
  });
  bgmVolumeInput.addEventListener('input', () => {
    audioController.setBgmVolume(bgmVolumeInput.value);
    bgmVolumeValue.textContent = `${Math.round(audioController.bgmVolume * 100)}%`;
    audioController.startBgm(APP_CONFIG.bgmUrl);
  });
  speechReplayButton.addEventListener('click', () => {
    if (phase !== 'drawing' && phase !== 'opening') {
      audioController.startBgm(APP_CONFIG.bgmUrl);
      void audioController.play(cueForPhase(phase)?.audioUrl);
    }
  });
}

function loadOptionalImage(url, onReady, onUnavailable) {
  if (!url) {
    onUnavailable();
    return;
  }
  const image = new Image();
  image.onload = () => onReady(url);
  image.onerror = onUnavailable;
  image.src = url;
}

function setupVisuals() {
  const time = backgroundForHour(new Date().getHours());
  app.dataset.time = time;
  const backdrop = document.querySelector('.shrine-backdrop');
  loadOptionalImage(APP_CONFIG.backgrounds[time], (url) => {
    backdrop.style.backgroundImage = `linear-gradient(180deg, rgba(30, 28, 32, .38), rgba(30, 28, 32, .03) 42%, rgba(30, 28, 32, .15)), url("${url}")`;
    backdrop.classList.add('has-image');
  }, () => backdrop.classList.add('image-unavailable'));
  const character = document.querySelector('#characterImage');
  const characterPlaceholder = document.querySelector('#characterPlaceholder');
  if (APP_CONFIG.characterImage) {
    character.onload = () => {
      character.hidden = false;
      characterPlaceholder.hidden = true;
    };
    character.onerror = () => {
      character.hidden = true;
      characterPlaceholder.hidden = false;
    };
    character.src = APP_CONFIG.characterImage;
  } else {
    characterPlaceholder.hidden = false;
  }
  loadOptionalImage(APP_CONFIG.boxImage, (url) => {
    for (const box of document.querySelectorAll('.omikuji-box')) {
      box.style.backgroundImage = `url("${url}")`;
      box.classList.add('has-image');
    }
  }, () => {
    for (const box of document.querySelectorAll('.omikuji-box')) box.classList.add('image-unavailable');
  });
}

function setupDataLabels() {
  const mode = APP_CONFIG.dataMode;
  const draft = mode === 'draft';
  const prototype = mode === 'prototype';
  const creditsIntro = document.querySelector('#creditsPrototype');
  creditsIntro.hidden = mode === 'production';
  document.querySelector('#creditsFuture').hidden = !prototype;

  if (draft) {
    document.title = 'つくよみちゃんの百籤みくじ';
    creditsIntro.textContent = '本作のおみくじは「元三大師百籤和解」をもとに制作しています。読み下し文・現代語訳・個別運勢については一定の確認を行っておりますが、今後の校正により内容が修正される場合があります。個別運勢の項目名は編集上の見出しです。';
  } else if (prototype) {
    document.title = 'つくよみちゃんの百籤みくじ｜試作版';
    creditsIntro.textContent = 'おみくじ本文・吉凶は架空の試験データです。元三大師百籤の翻刻・訳文ではありません。';
  } else {
    document.title = 'つくよみちゃんの百籤みくじ';
  }

  const source = collection.source ?? {};
  const creditsSource = document.querySelector('#creditsSource');
  creditsSource.hidden = prototype;
  if (!prototype) {
    creditsSource.textContent = [collection.title, source.title, source.edition,
      source.holdingInstitution].filter(Boolean).join('／');
    if (source.url) {
      try {
        const url = new URL(source.url);
        if (url.protocol === 'https:' || url.protocol === 'http:') {
          const link = document.createElement('a');
          link.href = url.href;
          link.textContent = '資料を開く';
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          creditsSource.append(' ', link);
        }
      } catch { /* URL が不正でも結果表示は続ける。 */ }
    }
  }
}

drawButton.addEventListener('click', startDraw);
openButton.addEventListener('click', openFortune);
againButton.addEventListener('click', resetDraw);
saveButton.addEventListener('click', saveResultImage);

setupAudioControls();
setupVisuals();
renderPhase('welcome');
// 許可された環境では初期表示から再生し、制限時は最初の操作で再試行する。
const tryStartBgm = () => audioController.startBgm(APP_CONFIG.bgmUrl);
document.addEventListener('click', tryStartBgm);
document.addEventListener('keydown', tryStartBgm);
tryStartBgm();
try {
  const response = await fetch(APP_CONFIG.dataUrl);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  fortunes = validateFortuneData(data, { mode: APP_CONFIG.dataMode });
  collection = data.collection;
  setupDataLabels();
  drawButton.textContent = 'おみくじを引く';
  renderPhase('welcome');
} catch (error) {
  drawButton.textContent = 'データを読み込めません';
  showError('おみくじデータを読み込めませんでした。ローカルHTTPサーバーから開き、JSONを確認してください。');
  console.error(error);
}
