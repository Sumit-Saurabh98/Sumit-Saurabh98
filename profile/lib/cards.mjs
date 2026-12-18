// One function per card. Each returns a finished SVG string for one theme.
import { createHash } from 'node:crypto';
import { Card, CHAR_W, wrap, clip, rng, fmt } from './svg.mjs';
import { pixelWord } from './pixelfont.mjs';
import { icon } from './icons.mjs';
import { streaks, languageShares, monthName, prettyDate, prettyRange } from './data.mjs';

const FULL = 1280;
const HALF = 630;
const num = (n) => Number(n).toLocaleString('en-US');

// ---------------------------------------------------------------- 1. header
export async function headerCard({ config, theme, face }) {
  const W = FULL, H = 420;
  const c = new Card({ w: W, h: H, theme, T: 14, hold: 0.82, title: `${config.fullName ?? config.shortName}: ${config.role}, ${config.location}` });
  const t = theme;

  // Left: the photo as a grid of rounded squares.
  const n = face.length;
  const cell = 344 / n, sz = cell * 0.84;
  const fx = 38, fy = (H - cell * n) / 2;
  c.css.push(`.f{transform-box:fill-box;transform-origin:center}`);
  const shade = [...t.face];
  const faceCss = shade.map((col, i) => `.s${i}{fill:${col}}`).join('') + `.s_{fill:${t.sq[0]}}`;
  c.css.push(faceCss);
  const fr = rng('face');
  const faceRects = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v = face[y][x];
      const delay = ((x + y) / (2 * n - 2)) * 2.2 + fr() * 0.15;
      faceRects.push(
        `<rect x="${fmt(fx + x * cell)}" y="${fmt(fy + y * cell)}" width="${fmt(sz)}" height="${fmt(sz)}" rx="1.6" class="${v < 0 ? 's_' : 's' + v} pop ${c.d(delay)}"/>`
      );
    }
  c.add(`<g>${faceRects.join('')}</g>`);

  // Right: the name in a 5x7 pixel font on a contribution-graph grid.
  const px0 = 430, pw = W - 40 - px0;
  c.add(c.text(`$ whoami`, px0, 62, { size: 16, fill: t.sub, cls: `fade ${c.d(0.2)}` }));
  c.add(c.text(`@${config.username}`, W - 40, 62, { size: 16, fill: t.sub, anchor: 'end', cls: `fade ${c.d(0.3)}` }));

  const word = pixelWord(config.shortName.slice(0, 8));
  const cols = Math.max(40, word.cols + 4), rows = 9;
  const gc = pw / cols, gs = gc * 0.82;
  const gx = px0, gy = 86;
  const startCol = 2;
  const lit = new Set(word.pixels.map((p) => `${p.col + startCol},${p.row + 1}`));
  const rand = rng('header-graph:' + config.username);
  const board = [], overlay = [], name = [], clipRects = [];
  const LIGHT = 2.4; // when the first column of the name lights up
  for (let col = 0; col < cols; col++)
    for (let row = 0; row < rows; row++) {
      const x = fmt(gx + col * gc), y = fmt(gy + row * gc), s = fmt(gs);
      board.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="2.5" fill="${t.sq[0]}" class="pop ${c.d(col * 0.03 + row * 0.01)}"/>`);
      // the random contribution graph the grid starts as
      const r = rand();
      const lvl = r < 0.42 ? 0 : r < 0.66 ? 1 : r < 0.84 ? 2 : r < 0.95 ? 3 : 4;
      if (lvl > 0)
        overlay.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="2.5" fill="${t.sq[lvl]}" class="ov ${c.d(col * 0.045 + rand() * 0.12)}"/>`);
      if (lit.has(`${col},${row}`)) {
        name.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="2.5" fill="${t.accent}" class="pop ${c.d(LIGHT + col * 0.045)}"/>`);
        clipRects.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="2.5"/>`);
      }
    }
  // Overlay squares: visible while the grid is a "random graph", then fade as each column of the name lights.
  const T = c.T, p = (s) => fmt((s / T) * 100) + '%';
  c.css.push(
    `.ov{opacity:0;animation:ov ${T}s infinite backwards}@keyframes ov{0%{opacity:0}${p(0.3)}{opacity:1}${p(LIGHT - 0.1)}{opacity:1}${p(LIGHT + 0.35)},100%{opacity:0}}`
  );
  // A soft light sweeping across the lit name.
  const sweepW = 220, sweepFrom = gx - sweepW, sweepDist = cols * gc + sweepW;
  const SW = LIGHT + cols * 0.045 + 0.6;
  c.css.push(
    `.sw{animation:sw ${T}s infinite;animation-timing-function:ease-in-out}@keyframes sw{0%,${p(SW)}{transform:translateX(0)}${p(SW + 1.4)},100%{transform:translateX(${fmt(sweepDist)}px)}}`
  );
  c.defs.push(
    `<linearGradient id="sg" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${t.glow}" stop-opacity="0"/><stop offset=".5" stop-color="${t.glow}" stop-opacity="${t.mode === 'light' ? 0.7 : 0.55}"/><stop offset="1" stop-color="${t.glow}" stop-opacity="0"/></linearGradient>`,
    `<clipPath id="nm">${clipRects.join('')}</clipPath>`
  );
  c.add(
    `<g>${board.join('')}</g>`,
    `<g>${overlay.join('')}</g>`,
    `<g>${name.join('')}</g>`,
    `<g clip-path="url(#nm)"><rect x="${fmt(sweepFrom)}" y="${gy}" width="${sweepW}" height="${fmt(rows * gc)}" fill="url(#sg)" class="sw"/></g>`
  );

  // Role and location underneath.
  let size = Math.min(26, pw / (config.role.length * CHAR_W));
  let roleLines = [config.role];
  if (size < 18) {
    size = 20;
    roleLines = wrap(config.role, Math.floor(pw / (size * CHAR_W)));
  }
  const ry = gy + rows * gc + 44;
  roleLines.slice(0, 2).forEach((line, i) => c.add(c.text(line, px0, ry + i * (size + 8), { size, weight: 700, cls: `rise ${c.d(3.6 + i * 0.15)}` })));
  const ly = ry + (Math.min(2, roleLines.length) - 1) * (size + 8) + 40;
  const meta = [config.location, config.tagline].filter(Boolean);
  let mx = px0;
  meta.forEach((m, i) => {
    c.add(`<rect x="${mx}" y="${ly - 11}" width="11" height="11" rx="2" fill="${t.accent}" class="pop ${c.d(4 + i * 0.2)}"/>`);
    c.add(c.text(m, mx + 20, ly, { size: 17, fill: t.sub, cls: `fade ${c.d(4.05 + i * 0.2)}` }));
    mx += 20 + m.length * 17 * CHAR_W + 32;
  });
  return c.render();
}

// ---------------------------------------------------------------- 2. about (git log --graph)
export async function aboutCard({ config, theme }) {
  const items = config.about ?? [];
  const W = FULL, rowH = 54, top = 100;
  const H = top + Math.max(1, items.length - 1) * rowH + 56;
  const c = new Card({ w: W, h: H, theme, T: 12, title: 'About: ' + items.map((i) => `${i.message} (${i.date})`).join('; ') });
  const t = theme;
  c.bar('~/about', { right: 'git log --graph --oneline' });

  const bx = 52;
  const firstY = top - 6, lastY = top + (items.length - 1) * rowH - 6;
  c.add(`<rect x="${bx - 1.5}" y="${firstY}" width="3" height="${Math.max(1, lastY - firstY)}" fill="${t.sq[2]}" class="growy ${c.d(0.2)}"/>`);
  const size = 18, cw = size * CHAR_W;
  items.forEach((it, i) => {
    const y = top + i * rowH;
    const hash = createHash('sha1').update(it.message).digest('hex').slice(0, 7);
    const d0 = 0.3 + i * 0.4;
    c.add(`<rect x="${bx - 8}" y="${y - 14}" width="16" height="16" rx="3" fill="${i === 0 ? t.accent : t.card}" stroke="${t.accent}" stroke-width="2.5" class="pop ${c.d(d0)}"/>`);
    const head = i === 0 ? `<tspan fill="${t.accent}" font-weight="700">${c.use('(HEAD -> ', 700)}</tspan><tspan fill="${t.text}" font-weight="700">${c.use('main', 700)}</tspan><tspan fill="${t.accent}" font-weight="700">${c.use(') ', 700)}</tspan>` : '';
    const prefixChars = 8 + (i === 0 ? 15 : 0);
    const dateW = it.date.length * cw;
    const maxMsg = Math.floor((W - 48 - dateW - 40 - (bx + 32) - prefixChars * cw) / cw);
    c.add(
      `<text xml:space="preserve" x="${bx + 32}" y="${y}" font-size="${size}" class="rise ${c.d(d0 + 0.1)}"><tspan fill="${t.accent}">${c.use(hash + ' ')}</tspan>${head}<tspan fill="${t.text}">${c.use(clip(it.message, maxMsg))}</tspan></text>`
    );
    c.add(c.text(it.date, W - 48, y, { size: 16, fill: t.sub, anchor: 'end', cls: `fade ${c.d(d0 + 0.25)}` }));
  });
  return c.render();
}

// ---------------------------------------------------------------- 3. stack
export async function stackCard({ config, theme }) {
  const tools = (config.stack ?? []).slice(0, 16);
  const perRow = 8, gap = 12, pad = 40;
  const tw = (FULL - pad * 2 - gap * (perRow - 1)) / perRow, th = 124;
  const rows = Math.ceil(tools.length / perRow);
  const H = 80 + rows * th + (rows - 1) * gap + 32;
  const c = new Card({ w: FULL, h: H, theme, T: 12, title: 'Tech stack: ' + tools.map((x) => x.name).join(', ') });
  const t = theme;
  c.bar('~/stack', { right: `ls ./tools  (${tools.length})` });
  tools.forEach((tool, i) => {
    const col = i % perRow, row = Math.floor(i / perRow);
    const x = pad + col * (tw + gap), y = 80 + row * (th + gap);
    const label = clip(tool.name, Math.floor((tw - 12) / (14 * CHAR_W)));
    c.add(
      `<g class="flip ${c.d(0.3 + i * 0.13)}"><rect x="${fmt(x)}" y="${y}" width="${fmt(tw)}" height="${th}" rx="8" fill="${t.sq[0]}" stroke="${t.border}"/>` +
        icon(tool.icon, tool.fallback, fmt(x + tw / 2 - 21), y + 22, 42, t.text) +
        c.text(label, x + tw / 2, y + th - 20, { size: 14, anchor: 'middle' }) +
        `</g>`
    );
  });
  return c.render();
}

// ---------------------------------------------------------------- 4. stats (towers)
export async function statsCard({ data, theme }) {
  const W = HALF, H = 360;
  const T = data.totals;
  const items = [
    ['commits', T.commits],
    ['PRs', T.prs],
    ['issues', T.issues],
    ['stars', T.stars],
    ['repos', T.repos],
  ];
  const c = new Card({
    w: W, h: H, theme, T: 12,
    title: `GitHub stats${data.sample ? ' (sample data)' : ''}: ` + items.map(([k, v]) => `${num(v)} ${k}`).join(', ') + `, ${num(data.followers)} followers`,
  });
  const t = theme;
  c.bar('~/stats', { right: data.sample ? undefined : `${num(data.followers)} followers`, sample: data.sample });
  const MAXB = 10, bh = 15, bg = 3, bw = 52;
  const maxV = Math.max(1, ...items.map(([, v]) => v));
  const base = 300, colW = (W - 60) / items.length;
  items.forEach(([label, v], i) => {
    const cx = 30 + colW * i + colW / 2;
    const blocks = v <= 0 ? 0 : Math.max(1, Math.round(1 + (MAXB - 1) * (Math.log10(v + 1) / Math.log10(maxV + 1))));
    const d0 = 0.3 + i * 0.25;
    if (blocks === 0) c.add(`<rect x="${fmt(cx - bw / 2)}" y="${base - bh}" width="${bw}" height="${bh}" rx="3" fill="${t.sq[0]}" class="pop ${c.d(d0)}"/>`);
    for (let k = 0; k < blocks; k++) {
      const lvl = k >= 7 ? 4 : k >= 3 ? 3 : 2;
      c.add(`<rect x="${fmt(cx - bw / 2)}" y="${base - (k + 1) * (bh + bg) + bg}" width="${bw}" height="${bh}" rx="3" fill="${t.sq[lvl]}" class="drop ${c.d(d0 + k * 0.1)}"/>`);
    }
    const topY = base - Math.max(1, blocks) * (bh + bg) + bg;
    c.add(c.text(num(v), cx, topY - 12, { size: 20, weight: 700, anchor: 'middle', cls: `rise ${c.d(d0 + Math.max(1, blocks) * 0.1 + 0.1)}` }));
    c.add(c.text(label, cx, base + 28, { size: 14, fill: t.sub, anchor: 'middle', cls: `fade ${c.d(d0)}` }));
  });
  c.add(`<rect x="24" y="${base + 6}" width="${W - 48}" height="1" fill="${t.border}"/>`);
  return c.render();
}

// ---------------------------------------------------------------- 5. languages
export async function languagesCard({ data, config, theme }) {
  const W = HALF, H = 360;
  const shares = languageShares(data.languages ?? [], config.languages);
  const c = new Card({
    w: W, h: H, theme, T: 12,
    title: `Languages by code size${data.sample ? ' (sample data)' : ''}: ` + shares.map((s) => `${s.name} ${s.squares}%`).join(', '),
  });
  const t = theme;
  c.bar('~/languages', { right: data.sample ? undefined : 'by bytes of code', sample: data.sample });
  const cell = 25, sz = 21, gx = 32, gy = 80;
  const colorOf = (i, s) => (s.other ? t.other : t.lang[i % t.lang.length]);
  let k = 0;
  const firstSquare = [];
  shares.forEach((s, li) => {
    firstSquare[li] = k;
    for (let j = 0; j < s.squares; j++, k++) {
      const x = gx + (k % 10) * cell, y = gy + Math.floor(k / 10) * cell;
      c.add(`<rect x="${x}" y="${y}" width="${sz}" height="${sz}" rx="3" fill="${colorOf(li, s)}" class="pop ${c.d(0.3 + k * 0.03)}"/>`);
    }
  });
  for (; k < 100; k++) {
    const x = gx + (k % 10) * cell, y = gy + Math.floor(k / 10) * cell;
    c.add(`<rect x="${x}" y="${y}" width="${sz}" height="${sz}" rx="3" fill="${t.sq[0]}" class="pop ${c.d(0.3 + k * 0.03)}"/>`);
  }
  const lx = gx + 10 * cell + 28, lw = W - 32 - lx;
  const step = Math.min(32, 240 / Math.max(1, shares.length));
  shares.forEach((s, i) => {
    const y = gy + 14 + i * step;
    const d = c.d(0.3 + firstSquare[i] * 0.03);
    c.add(
      `<g class="fade ${d}"><rect x="${lx}" y="${y - 12}" width="14" height="14" rx="3" fill="${colorOf(i, s)}"/>` +
        c.text(clip(s.name, Math.floor((lw - 80) / (15 * CHAR_W))), lx + 24, y, { size: 15 }) +
        c.text(`${s.squares}%`, W - 32, y, { size: 15, weight: 700, anchor: 'end' }) +
        `</g>`
    );
  });
  if (!shares.length) c.add(c.text('no language data', lx, gy + 14, { size: 15, fill: t.sub }));
  c.add(c.text('1 square = 1%', lx, gy + 10 * cell - 4, { size: 13, fill: t.sub, cls: `fade ${c.d(0.5)}` }));
  return c.render();
}

// ---------------------------------------------------------------- 6. streak
export async function streakCard({ data, theme }) {
  const W = FULL, H = 300;
  const cal = data.calendar ?? [];
  const { longest, current } = streaks(cal);
  const total = cal.reduce((s, d) => s + d.count, 0);
  const first = cal[0]?.date, last = cal.at(-1)?.date;
  const c = new Card({
    w: W, h: H, theme, T: 13,
    title:
      `Contributions in the past year${data.sample ? ' (sample data)' : ''}: ${num(total)} total; ` +
      `current streak ${current.len} days; longest streak ${longest.len} days` +
      (longest.len ? ` (${prettyRange(cal[longest.start].date, cal[longest.end].date)})` : ''),
  });
  const t = theme;
  c.bar('~/streak', { right: data.sample ? undefined : 'past year', sample: data.sample });

  const cell = 16.4, sz = 13, gx = 76, gy = 100;
  const firstDow = first ? new Date(first + 'T00:00:00Z').getUTCDay() : 0;
  const pos = (i) => {
    const k = i + firstDow;
    return { col: Math.floor(k / 7), row: k % 7 };
  };
  // weekday + month labels
  [['Mon', 1], ['Wed', 3], ['Fri', 5]].forEach(([l, r]) => c.add(c.text(l, gx - 10, gy + r * cell + 11, { size: 12, fill: t.sub, anchor: 'end', cls: `fade ${c.d(0.2)}` })));
  // A month label sits above the first week column whose first day falls in that month.
  let prevMonth = null, lastLabelCol = -9;
  cal.forEach((d, i) => {
    const { col, row } = pos(i);
    if (row !== 0 && i !== 0) return;
    const m = d.date.slice(0, 7);
    if (m !== prevMonth && col - lastLabelCol >= 3 && col <= 50) {
      c.add(c.text(monthName(d.date), gx + col * cell, gy - 10, { size: 12, fill: t.sub, cls: `fade ${c.d(0.2 + col * 0.03)}` }));
      lastLabelCol = col;
    }
    prevMonth = m;
  });
  cal.forEach((d, i) => {
    const { col, row } = pos(i);
    c.add(`<rect x="${fmt(gx + col * cell)}" y="${fmt(gy + row * cell)}" width="${sz}" height="${sz}" rx="2.5" fill="${t.sq[d.level]}" class="pop ${c.d(col * 0.035 + row * 0.02)}"/>`);
  });
  // The longest streak lights up one day at a time.
  if (longest.len) {
    const step = Math.min(0.16, 3 / longest.len);
    for (let i = longest.start; i <= longest.end; i++) {
      const { col, row } = pos(i);
      c.add(
        `<rect x="${fmt(gx + col * cell - 1.5)}" y="${fmt(gy + row * cell - 1.5)}" width="${sz + 3}" height="${sz + 3}" rx="3.5" fill="none" stroke="${t.text}" stroke-width="1.8" class="pop ${c.d(2.4 + (i - longest.start) * step)}"/>`
      );
    }
  }
  // legend
  const ly = gy + 7 * cell + 22;
  const lgx = gx + 53 * cell - 5 * 17 - 40;
  c.add(c.text('Less', lgx - 8, ly + 11, { size: 12, fill: t.sub, anchor: 'end', cls: `fade ${c.d(1.5)}` }));
  t.sq.forEach((col, i) => c.add(`<rect x="${lgx + i * 17}" y="${ly}" width="13" height="13" rx="2.5" fill="${col}" class="pop ${c.d(1.5 + i * 0.06)}"/>`));
  c.add(c.text('More', lgx + 5 * 17 + 4, ly + 11, { size: 12, fill: t.sub, cls: `fade ${c.d(1.8)}` }));
  if (longest.len)
    c.add(
      `<rect x="${gx}" y="${ly}" width="13" height="13" rx="3" fill="none" stroke="${t.text}" stroke-width="1.8" class="pop ${c.d(2.4)}"/>` +
        c.text('longest streak', gx + 22, ly + 11, { size: 12, fill: t.sub, cls: `fade ${c.d(2.4)}` })
    );

  // stats beside the graph
  const sx = gx + 53 * cell + 40;
  const stats = [
    ['Total contributions', num(total), first ? prettyRange(first, last) : '—'],
    ['Current streak', `${current.len} day${current.len === 1 ? '' : 's'}`, current.len ? prettyRange(cal[current.start].date, cal[current.end].date) : 'no streak right now'],
    ['Longest streak', `${longest.len} day${longest.len === 1 ? '' : 's'}`, longest.len ? prettyRange(cal[longest.start].date, cal[longest.end].date) : 'no streak yet'],
  ];
  stats.forEach(([label, value, sub], i) => {
    const y = 92 + i * 66;
    c.add(`<rect x="${sx}" y="${y - 12}" width="4" height="52" rx="1" fill="${i === 2 ? t.accent : t.sq[2]}" class="pop ${c.d(0.4 + i * 0.2)}"/>`);
    c.add(c.text(label, sx + 16, y, { size: 13, fill: t.sub, cls: `fade ${c.d(0.4 + i * 0.2)}` }));
    c.add(c.text(value, sx + 16, y + 24, { size: 22, weight: 700, cls: `rise ${c.d(0.5 + i * 0.2)}` }));
    c.add(c.text(sub, sx + 16, y + 42, { size: 12, fill: t.sub, cls: `fade ${c.d(0.6 + i * 0.2)}` }));
  });
  return c.render();
}

// ---------------------------------------------------------------- 7. projects
export async function projectsHeadingCard({ config, theme }) {
  const projects = config.projects ?? [];
  const W = FULL, H = 118;
  const c = new Card({ w: W, h: H, theme, T: 12, title: `Projects: ${projects.map((p) => p.name).join(', ')}` });
  const t = theme;
  c.add(`<rect x="32" y="40" width="14" height="14" rx="3" fill="${t.accent}" class="pop ${c.d(0)}"/>`);
  c.add(c.text('Projects', 58, 56, { size: 30, weight: 700, cls: `rise ${c.d(0.1)}` }));
  c.add(c.text(`$ ls ~/projects  ·  ${projects.length} pinned repos, click one to open it`, 58, 86, { size: 15, fill: t.sub, cls: `fade ${c.d(0.3)}` }));
  // a strip of squares on the right, one ripple per project
  for (let i = 0; i < 24; i++) {
    const lvl = 1 + ((i * 7) % 4);
    c.add(`<rect x="${W - 40 - (24 - i) * 20}" y="${H / 2 - 8}" width="16" height="16" rx="3" fill="${t.sq[lvl]}" class="pop ${c.d(0.2 + i * 0.06)}"/>`);
  }
  return c.render();
}

export async function projectCard({ project, data, theme }) {
  const W = HALF, H = 236;
  const c = new Card({ w: W, h: H, theme, T: 12, title: `${project.name}: ${project.description} (${project.language}; ${(project.tags ?? []).join(', ')})` });
  const t = theme;
  c.bar('repo', { right: undefined });
  c.add(c.text(clip(project.name, 30), 32, 98, { size: 26, weight: 700, cls: `rise ${c.d(0.2)}` }));
  // open-in-new-tab arrow made from a square and a line
  c.add(
    `<g class="pop ${c.d(0.4)}" fill="none" stroke="${t.accent}" stroke-width="2.5" stroke-linecap="round"><path d="M${W - 58} 74h14v14M${W - 44} 74l-14 14"/></g>`
  );
  const lines = wrap(project.description, Math.floor((W - 64) / (15 * CHAR_W))).slice(0, 3);
  lines.forEach((l, i) => c.add(c.text(l, 32, 132 + i * 22, { size: 15, fill: t.sub, cls: `fade ${c.d(0.4 + i * 0.12)}` })));
  const by = H - 26;
  const langColor = data.repos?.[project.name]?.color ?? t.accent;
  c.add(`<rect x="32" y="${by - 12}" width="13" height="13" rx="3" fill="${langColor}" class="pop ${c.d(0.8)}"/>`);
  c.add(c.text(project.language ?? '', 54, by, { size: 14, cls: `fade ${c.d(0.85)}` }));
  let x = W - 32;
  [...(project.tags ?? [])].slice(0, 3).reverse().forEach((tag, i) => {
    const w = tag.length * 13 * CHAR_W + 18;
    x -= w;
    c.add(
      `<g class="pop ${c.d(0.9 + (2 - i) * 0.12)}"><rect x="${fmt(x)}" y="${by - 17}" width="${fmt(w)}" height="24" rx="4" fill="${t.sq[0]}" stroke="${t.border}"/>` +
        c.text(tag, x + w / 2, by, { size: 13, fill: t.accent, anchor: 'middle' }) +
        `</g>`
    );
    x -= 8;
  });
  return c.render();
}

// ---------------------------------------------------------------- 8. links
export async function linkCard({ link, theme, index }) {
  const W = 300, H = 96;
  const c = new Card({ w: W, h: H, theme, T: 12, title: `${link.label}: ${link.url.replace(/^mailto:/, '')}` });
  const t = theme;
  const off = index * 0.15;
  c.add(`<g class="pop ${c.d(off)}">${icon(link.icon, link.fallback, 28, 30, 36, t.text)}</g>`);
  c.add(c.text(link.label, 82, 56, { size: 24, weight: 700, cls: `rise ${c.d(off + 0.2)}` }));
  for (let i = 0; i < 4; i++) c.add(`<rect x="${W - 30 - i * 13}" y="${H - 24}" width="9" height="9" rx="2" fill="${t.sq[4 - i]}" class="pop ${c.d(off + 0.3 + (3 - i) * 0.08)}"/>`);
  return c.render();
}

// ---------------------------------------------------------------- 9. footer
export async function footerCard({ theme }) {
  const W = FULL, H = 210;
  const c = new Card({ w: W, h: H, theme, T: 11, hold: 0.82, title: 'git push origin main: Everything up-to-date' });
  const t = theme;
  const size = 20, cw = size * CHAR_W;
  const cmd = '$ git push origin main';
  const x0 = 40, y0 = 62;
  c.add(c.text(cmd, x0, y0, { size, weight: 700 }));
  // typing: a card-coloured cover steps right one character at a time
  const T = c.T, p = (s) => fmt((s / T) * 100) + '%';
  const typeEnd = 1.4;
  c.css.push(
    `.ty{transform:translateX(${fmt(cmd.length * cw)}px);animation:ty ${T}s infinite}` +
      `@keyframes ty{0%{transform:translateX(0);animation-timing-function:steps(${cmd.length},end)}${p(typeEnd)},${p(T * c.hold + 1.2)}{transform:translateX(${fmt(cmd.length * cw)}px)}${p(T * c.hold + 1.25)},100%{transform:translateX(0)}}`
  );
  c.add(`<rect x="${x0}" y="${y0 - size}" width="${fmt(cmd.length * cw + 4)}" height="${size + 8}" fill="${t.card}" class="ty"/>`);
  c.add(`<rect x="${fmt(x0 + cmd.length * cw + 6)}" y="${y0 - 17}" width="11" height="20" fill="${t.accent}" class="fade ${c.d(0.1)}"/>`);
  // progress bar of squares
  const n = 48, gap = 4, bw = (W - 80 - gap * (n - 1)) / n;
  const by = 92;
  for (let i = 0; i < n; i++) {
    const lvl = i < n * 0.25 ? 2 : i < n * 0.75 ? 3 : 4;
    c.add(`<rect x="${fmt(x0 + i * (bw + gap))}" y="${by}" width="${fmt(bw)}" height="${fmt(bw)}" rx="3" fill="${t.sq[0]}"/>`);
    c.add(`<rect x="${fmt(x0 + i * (bw + gap))}" y="${by}" width="${fmt(bw)}" height="${fmt(bw)}" rx="3" fill="${t.sq[lvl]}" class="pop ${c.d(typeEnd + 0.2 + i * 0.05)}"/>`);
  }
  const doneAt = typeEnd + 0.2 + n * 0.05 + 0.2;
  c.add(c.text('Everything up-to-date', x0, by + bw + 50, { size, fill: t.accent, weight: 700, cls: `rise ${c.d(doneAt)}` }));
  c.add(c.text('thanks for stopping by · cards rebuilt daily by GitHub Actions', W - 40, by + bw + 50, { size: 14, fill: t.sub, anchor: 'end', cls: `fade ${c.d(doneAt + 0.3)}` }));
  return c.render();
}
