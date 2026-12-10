import type { View } from 'react-native';

import { CARD_HEIGHT, CARD_WIDTH } from './ShareCard';
import type { ShareCardData } from './card';

export type ShareYearImageInput = { cardRef: React.RefObject<View | null>; card: ShareCardData; message: string; dialogTitle: string };

/**
 * Shares the picture of the year together with the text (web): the card is
 * drawn on a canvas (the same design as ShareCard.tsx), then shared as a file
 * where the browser allows it, otherwise downloaded. The phone version, which
 * captures the real view, is in shareImage.native.ts.
 */
export async function shareYearImage(input: ShareYearImageInput): Promise<boolean> {
  return shareOnWeb(input.card, input.message, input.dialogTitle);
}

// ---------------------------------------------------------------------------
// Web

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Draws the card (the same design as ShareCard.tsx) as a 1080 × 1920 PNG. Web only. */
export async function drawYearCard(card: ShareCardData, iconUrl: string): Promise<Blob | null> {
  const scale = 1080 / CARD_WIDTH;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = CARD_HEIGHT * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  const font = (weight: number, size: number) => `${weight} ${size}px Inter, system-ui, -apple-system, 'Segoe UI', sans-serif`;

  ctx.fillStyle = '#1F5C4A';
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  const circle = (cx: number, cy: number, r: number, color: string, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  circle(-170 + 260, -150 + 260, 260, '#5FB892', 0.3);
  circle(CARD_WIDTH + 140 - 200, CARD_HEIGHT + 120 - 200, 200, '#E2C37C', 0.26);
  ctx.save();
  ctx.translate(CARD_WIDTH - 28 - 95, 200 + 95);
  ctx.rotate((24 * Math.PI) / 180);
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#5FB892';
  roundRect(ctx, -95, -95, 190, 190, 42);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  ctx.font = font(800, 34);
  ctx.fillText(card.title, CARD_WIDTH / 2, 118, CARD_WIDTH - 40);
  ctx.fillStyle = '#9ADCBE';
  ctx.font = font(700, 16);
  ctx.fillText(card.name, CARD_WIDTH / 2, 146, CARD_WIDTH - 40);

  const tileW = (CARD_WIDTH - 56 - 10) / 2;
  const tileH = 96;
  card.tiles.forEach((tile, i) => {
    const x = 28 + (i % 2) * (tileW + 10);
    const y = 172 + Math.floor(i / 2) * (tileH + 10);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, x, y, tileW, tileH, 20);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = font(900, 40);
    ctx.fillText(tile.value, x + tileW / 2, y + 52, tileW - 16);
    ctx.font = font(700, 13);
    ctx.globalAlpha = 0.9;
    ctx.fillText(tile.label.toUpperCase(), x + tileW / 2, y + 78, tileW - 16);
    ctx.globalAlpha = 1;
  });

  // Chips, centred in one row (each is as wide as its text).
  ctx.font = font(700, 14);
  const widths = card.chips.map((chip) => ctx.measureText(chip).width + 28);
  const total = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, widths.length - 1) * 8;
  let cx = (CARD_WIDTH - total) / 2;
  card.chips.forEach((chip, i) => {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    roundRect(ctx, cx, 392, widths[i], 32, 16);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(chip, cx + widths[i] / 2, 413);
    cx += widths[i] + 8;
  });

  const icon = await loadImage(iconUrl);
  if (icon) {
    ctx.save();
    roundRect(ctx, CARD_WIDTH / 2 - 32, 458, 64, 64, 18);
    ctx.clip();
    ctx.drawImage(icon, CARD_WIDTH / 2 - 32, 458, 64, 64);
    ctx.restore();
  }
  ctx.fillStyle = '#fff';
  ctx.font = font(800, 28);
  ctx.fillText(card.brand, CARD_WIDTH / 2, 560);
  ctx.fillStyle = '#E2C37C';
  ctx.font = font(700, 16);
  ctx.fillText(card.url, CARD_WIDTH / 2, 586);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

async function shareOnWeb(card: ShareCardData, message: string, title: string): Promise<boolean> {
  const iconUrl = resolveIconUrl();
  const blob = await drawYearCard(card, iconUrl);
  if (!blob) return false;
  const file = new File([blob], 'shelfiee-yil-yakunlari.png', { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  try {
    if (nav.share && nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], text: message, title });
      return true;
    }
  } catch (error) {
    // The reader dismissed the sheet: nothing to do. Anything else falls through to the download.
    if ((error as Error)?.name === 'AbortError') return false;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

function resolveIconUrl(): string {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const asset = require('@/assets/images/icon.png');
  // react-native-web gives a URL string or an { uri } object, depending on the bundler.
  return typeof asset === 'string' ? asset : (asset?.uri ?? asset?.default ?? '');
}
