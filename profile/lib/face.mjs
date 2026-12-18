// Turns the photo into an N x N grid of shade levels: -1 = background (empty square), 0 = brightest .. 6 = darkest.
import sharp from 'sharp';

export async function faceGrid(file, { crop = { x: 0, y: 0, size: 1 }, n = 40, levels = 7, backgroundTolerance = 26 } = {}) {
  const img = sharp(file).rotate(); // respect EXIF orientation
  const { width, height } = await img.metadata();
  const side = Math.round(Math.min(crop.size * width, width, height));
  const left = Math.max(0, Math.min(width - side, Math.round(crop.x * width)));
  const top = Math.max(0, Math.min(height - side, Math.round(crop.y * height)));

  const { data } = await img
    .extract({ left, top, width: side, height: side })
    .resize(n, n, { kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

  // Background colour: median of the top-row and side-column pixels (the plain backdrop).
  const edge = [];
  for (let i = 0; i < n; i++) edge.push(i, i * n, i * n + n - 1);
  const med = (k) => edge.map((i) => data[i * 3 + k]).sort((a, b) => a - b)[edge.length >> 1];
  const bg = [med(0), med(1), med(2)];
  const dist = (c) => Math.hypot(c[0] - bg[0], c[1] - bg[1], c[2] - bg[2]);

  // Flood-fill the background from the top and side edges only (the bottom is usually clothing).
  const isBg = new Uint8Array(n * n);
  const queue = [];
  for (let i = 0; i < n; i++) queue.push(i, i * n, i * n + n - 1);
  while (queue.length) {
    const i = queue.pop();
    if (isBg[i] || dist(px(i)) > backgroundTolerance) continue;
    isBg[i] = 1;
    const x = i % n, y = (i / n) | 0;
    if (x > 0) queue.push(i - 1);
    if (x < n - 1) queue.push(i + 1);
    if (y > 0) queue.push(i - n);
    if (y < n - 1) queue.push(i + n);
  }

  // Histogram-equalise the subject so all seven shades get used.
  const subject = [];
  for (let i = 0; i < n * n; i++) if (!isBg[i]) subject.push(lum(px(i)));
  const sorted = [...subject].sort((a, b) => a - b);
  const rank = (v) => {
    let lo = 0, hi = sorted.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sorted[m] < v) lo = m + 1;
      else hi = m;
    }
    return lo / Math.max(1, sorted.length - 1);
  };

  const grid = [];
  for (let y = 0; y < n; y++) {
    const row = [];
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (isBg[i]) row.push(-1);
      else row.push(Math.min(levels - 1, Math.floor((1 - rank(lum(px(i)))) * levels)));
    }
    grid.push(row);
  }
  return grid;
}
