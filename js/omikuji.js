export function validateFortuneData(data, { mode = 'prototype' } = {}) {
  if (!['prototype', 'draft', 'production'].includes(mode)) {
    throw new Error('おみくじデータの検証モードが正しくありません。');
  }
  if (!data || data.schemaVersion !== 1 || !data.collection || !Array.isArray(data.fortunes)) {
    throw new Error('おみくじデータの形式が正しくありません。');
  }

  const { collection, fortunes } = data;
  if (!Number.isInteger(collection.expectedCount) || collection.expectedCount < 1 ||
      fortunes.length !== collection.expectedCount) {
    throw new Error('おみくじデータの件数が一致しません。');
  }

  const numbers = new Set();
  const ids = new Set();
  for (const item of fortunes) {
    if (!item || !Number.isInteger(item.number) || item.number < 1 ||
        !item.id || typeof item.id !== 'string' || !item.fortune ||
        !Array.isArray(item.original) || item.original.length === 0 ||
        item.original.some((line) => typeof line !== 'string' || !line.trim()) ||
        !Array.isArray(item.kundoku) || item.kundoku.length === 0 ||
        item.kundoku.some((line) => typeof line !== 'string' || !line.trim()) ||
        typeof item.translation !== 'string' || !item.translation.trim() ||
        !Array.isArray(item.details) || item.details.some((detail) =>
          !detail || typeof detail.label !== 'string' || !detail.label.trim() ||
          typeof detail.original !== 'string' || !detail.original.trim() ||
          typeof detail.translation !== 'string' || !detail.translation.trim()) ||
        !item.sourceLocator || !['draft', 'verified'].includes(item.status)) {
      throw new Error('必要項目が不足しているおみくじデータがあります。');
    }
    if (numbers.has(item.number) || ids.has(item.id)) {
      throw new Error('番号またはIDが重複しています。');
    }
    numbers.add(item.number);
    ids.add(item.id);
  }

  if (mode === 'draft' || mode === 'production') {
    if (collection.expectedCount !== 100 || !collection.source?.title ||
        !collection.source?.edition || !collection.source?.rightsNote) {
      throw new Error('100件の草稿・正式版に必要な件数または出典情報が不足しています。');
    }
    for (let number = 1; number <= 100; number += 1) {
      if (!numbers.has(number)) throw new Error(`第${number}番のデータがありません。`);
    }
  }
  if (mode === 'production' && fortunes.some((item) => item.status !== 'verified')) {
    throw new Error('未校正のおみくじデータがあります。');
  }

  return fortunes;
}

// 実在する番号の各項目を同じ確率で選ぶ。開封時には呼ばない。
export function drawFortune(fortunes, random = Math.random) {
  if (!Array.isArray(fortunes) || fortunes.length === 0) {
    throw new Error('抽選できるおみくじデータがありません。');
  }
  const value = random();
  if (typeof value !== 'number' || value < 0 || value >= 1) {
    throw new Error('乱数の値が正しくありません。');
  }
  return fortunes[Math.floor(value * fortunes.length)];
}
