// Local preview: README.md in light and dark side by side, each at GitHub's profile README width.
// Run: node profile/preview.mjs   then open http://localhost:4173
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT ?? 4173);
const README_WIDTH = 830; // content width of a README on a GitHub profile page (desktop)

function page() {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  // A <picture> follows the OS colour scheme; here each column is pinned to one theme instead.
  const pinned = (mode) =>
    readme.replace(/<source media="\(prefers-color-scheme: dark\)" srcset="[^"]*">/g, '').replace(/-light\.svg/g, `-${mode}.svg`);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Profile cards preview</title>
<style>
  body{margin:0;font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#eaeef2}
  header{padding:14px 24px;color:#59636e}
  main{display:flex;gap:24px;padding:0 24px 40px;align-items:flex-start;flex-wrap:wrap}
  .col{width:${README_WIDTH}px;padding:24px;border-radius:8px;border:1px solid}
  .light{background:#fff;border-color:#d1d9e0}
  .dark{background:#0d1117;border-color:#3d444d}
  .col h2{font-size:13px;font-weight:600;margin:0 0 16px;color:#59636e}
  .col p{margin:0 0 16px}
  .col img{max-width:100%;vertical-align:middle}
</style></head><body>
<header>Preview of README.md at ${README_WIDTH}px, light (left) and dark (right). Re-run <code>node profile/render.mjs</code> and reload to see changes.</header>
<main>
  <div class="col light"><h2>light</h2>${pinned('light')}</div>
  <div class="col dark"><h2>dark</h2>${pinned('dark')}</div>
</main></body></html>`;
}

const TYPES = { '.svg': 'image/svg+xml', '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png' };
createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/' || path === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(page());
  }
  const file = normalize(join(ROOT, path));
  if (file.startsWith(join(ROOT, 'profile')) && existsSync(file) && statSync(file).isFile()) {
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    return res.end(readFileSync(file));
  }
  res.writeHead(404).end('not found');
}).listen(PORT, '127.0.0.1', () => console.log(`preview: http://localhost:${PORT}`));
