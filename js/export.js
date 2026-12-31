// おみくじ本文だけを、画面表示と独立した縦長のPNGにする。
export const PNG_WIDTH = 1080;
const SIDE = 88;
const CONTENT_WIDTH = PNG_WIDTH - SIDE * 2;
const FONT_FAMILY = '"Yu Mincho", "Hiragino Mincho ProN", "Noto Serif CJK JP", serif';

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of String(text).split(/\r?\n/)) {
    if (!paragraph) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const char of paragraph) {
      if (line && ctx.measureText(line + char).width > maxWidth) {
        lines.push(line);
        line = char;
      } else {
        line += char;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function renderContent(ctx, item, collection, paint) {
  let y = 78;
  ctx.textBaseline = 'top';

  function write(text, size, lineHeight, color = '#352b25', weight = 'normal', gap = 16) {
    ctx.font = `${weight} ${size}px ${FONT_FAMILY}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    const lines = wrapText(ctx, text, CONTENT_WIDTH);
    if (paint) lines.forEach((line, index) => ctx.fillText(line, SIDE, y + index * lineHeight));
    y += lines.length * lineHeight + gap;
  }

  function heading(text) {
    y += 24;
    if (paint) {
      ctx.strokeStyle = '#d5bfa4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(SIDE, y);
      ctx.lineTo(PNG_WIDTH - SIDE, y);
      ctx.stroke();
    }
    y += 24;
    write(text, 30, 43, '#784338', 'bold', 12);
  }

  write('つくよみちゃんの百籤みくじ', 35, 50, '#784338', 'bold', 28);
  write(`第${item.number}番　${item.fortune}`, 62, 76, '#913f31', 'bold', 4);

  heading('漢文原文');
  const charStep = 56;
  const columnStep = 78;
  const maxChars = Math.max(...item.original.map((line) => Array.from(line).length));
  const originalTop = y + 8;
  const firstX = PNG_WIDTH / 2 + (item.original.length - 1) * columnStep / 2;
  if (paint) {
    ctx.font = `normal 43px ${FONT_FAMILY}`;
    ctx.fillStyle = '#352b25';
    ctx.textAlign = 'center';
    item.original.forEach((line, column) => {
      Array.from(line).forEach((char, row) => {
        ctx.fillText(char, firstX - column * columnStep, originalTop + row * charStep);
      });
    });
    ctx.textAlign = 'left';
  }
  y = originalTop + maxChars * charStep + 16;

  heading('読み下し文');
  for (const line of item.kundoku) write(line, 29, 43, '#352b25', 'normal', 8);

  heading('現代語訳');
  write(item.translation, 29, 44, '#352b25', 'normal', 8);

  if (item.details.length) {
    heading('個別運勢');
    for (const detail of item.details) {
      write(detail.label, 28, 42, '#784338', 'bold', 4);
      write(detail.original, 25, 38, '#67594f', 'normal', 3);
      write(detail.translation, 27, 42, '#352b25', 'normal', 25);
    }
  }

  heading('出典');
  const source = collection.source ?? {};
  for (const part of [collection.title, source.title, source.edition,
    source.holdingInstitution, item.sourceLocator].filter(Boolean)) {
    write(part, 23, 35, '#574b40', 'normal', 7);
  }
  return Math.ceil(y + 76);
}

export async function createFortunePng(item, collection) {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = PNG_WIDTH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('画像の描画を開始できませんでした。');
  const height = renderContent(ctx, item, collection, false);
  canvas.height = height;
  const drawCtx = canvas.getContext('2d');
  if (!drawCtx) throw new Error('画像の描画を開始できませんでした。');
  drawCtx.fillStyle = '#fbf5e9';
  drawCtx.fillRect(0, 0, PNG_WIDTH, height);
  drawCtx.strokeStyle = '#c5a684';
  drawCtx.lineWidth = 4;
  drawCtx.strokeRect(25, 25, PNG_WIDTH - 50, height - 50);
  renderContent(drawCtx, item, collection, true);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob || blob.type !== 'image/png') throw new Error('PNG画像を作成できませんでした。');
  return blob;
}
