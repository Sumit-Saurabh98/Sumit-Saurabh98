// Checks every card: it must parse as an image, follow GitHub's image rules, and be referenced by README.md.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, 'cards');
const readme = readFileSync(join(HERE, '..', 'README.md'), 'utf8');
const problems = [];

for (const f of readdirSync(DIR).filter((f) => f.endsWith('.svg')).sort()) {
  const svg = readFileSync(join(DIR, f), 'utf8');
  const bad = (msg) => problems.push(`${f}: ${msg}`);
  try {
    const meta = await sharp(Buffer.from(svg)).metadata(); // librsvg: fails on malformed XML
    if (!meta.width || !meta.height) bad('no size');
  } catch (e) {
    bad('does not parse: ' + e.message);
  }
  if (/<script|on[a-z]+=|javascript:/i.test(svg)) bad('contains script or event handlers');
  if (/<foreignObject/i.test(svg)) bad('contains foreignObject');
  if (/(href|src)="(?!#|data:)/i.test(svg) || /url\((?!#|data:)/i.test(svg.replace(/url\(data:[^)]*\)/g, ''))) bad('loads an outside file');
  if (/:hover/.test(svg)) bad('uses :hover');
  if (!/<title>[^<]+<\/title>/.test(svg)) bad('missing <title>');
  if (!/prefers-reduced-motion/.test(svg)) bad('missing prefers-reduced-motion');
  if (!/@font-face/.test(svg)) bad('missing embedded font');
  if (!readme.includes(`profile/cards/${f}`)) bad('not used in README.md');
}
for (const m of readme.matchAll(/profile\/cards\/([\w-]+\.svg)/g)) if (!existsSync(join(DIR, m[1]))) problems.push(`README.md points at missing ${m[1]}`);
for (const m of readme.matchAll(/<img [^>]*>/g)) if (!/alt="[^"]+"/.test(m[0])) problems.push(`README.md image without alt text: ${m[0]}`);

if (problems.length) {
  console.error('check: problems found\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log(`check: ${readdirSync(DIR).length} cards OK`);
