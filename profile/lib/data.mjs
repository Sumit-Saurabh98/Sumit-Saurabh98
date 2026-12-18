// Loads fetched GitHub data, or builds clearly-labelled sample data when there is none.
import { existsSync, readFileSync } from 'node:fs';
import { rng } from './svg.mjs';

const iso = (d) => d.toISOString().slice(0, 10);

/** Sample data: only used when profile/data/github.json does not exist. Every card that shows it says "Sample data". */
function sampleData(login) {
  const rand = rng('sample:' + login);
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 364);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay()); // back to Sunday, like GitHub
  const calendar = [];
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
    const r = rand();
    const count = r < (weekend ? 0.55 : 0.25) ? 0 : Math.round(1 + rand() * (weekend ? 4 : 11));
    calendar.push({ date: iso(d), count, level: 0 });
  }
  // a sample streak so the highlight has something to show
  for (let i = 120; i < 140; i++) calendar[i].count ||= 2;
  const max = Math.max(...calendar.map((c) => c.count));
  for (const c of calendar) c.level = c.count === 0 ? 0 : Math.min(4, Math.ceil((c.count / max) * 4));
  return {
    sample: true,
    login,
    followers: 42,
    totals: { commits: 1234, prs: 87, issues: 23, stars: 56, repos: 48 },
    calendar,
    languages: [
      { name: 'TypeScript', size: 520, color: '#3178c6' },
      { name: 'JavaScript', size: 260, color: '#f1e05a' },
      { name: 'Python', size: 90, color: '#3572A5' },
      { name: 'CSS', size: 60, color: '#663399' },
      { name: 'HTML', size: 40, color: '#e34c26' },
      { name: 'Go', size: 20, color: '#00ADD8' },
      { name: 'Shell', size: 10, color: '#89e051' },
    ],
    repos: {},
  };
}

export function loadData(file, login) {
  if (existsSync(file)) {
    const d = JSON.parse(readFileSync(file, 'utf8'));
    d.sample = false;
    return d;
  }
  return sampleData(login);
}

/** Longest and current streaks from a day-by-day calendar. */
export function streaks(calendar) {
  let longest = { len: 0, start: null, end: null };
  let run = 0, runStart = null;
  calendar.forEach((d, i) => {
    if (d.count > 0) {
      if (run === 0) runStart = i;
      run++;
      if (run > longest.len) longest = { len: run, start: runStart, end: i };
    } else run = 0;
  });
  // Current streak: today may not have a contribution yet, so it can end yesterday.
  let i = calendar.length - 1;
  if (i >= 0 && calendar[i].count === 0) i--;
  let end = i, len = 0;
  while (i >= 0 && calendar[i].count > 0) {
    len++;
    i--;
  }
  const current = len ? { len, start: i + 1, end } : { len: 0, start: null, end: null };
  return { longest, current };
}

/** Language shares as whole squares out of 100 (largest-remainder rounding), top N plus "Other". */
export function languageShares(languages, { exclude = [], show = 6 } = {}) {
  const list = languages.filter((l) => !exclude.includes(l.name) && l.size > 0).sort((a, b) => b.size - a.size);
  const total = list.reduce((s, l) => s + l.size, 0);
  if (!total) return [];
  let top = list.slice(0, show);
  const rest = list.slice(show).reduce((s, l) => s + l.size, 0);
  if (rest > 0) top.push({ name: 'Other', size: rest, other: true });
  const raw = top.map((l) => ({ ...l, exact: (l.size / total) * 100 }));
  raw.forEach((l) => (l.squares = Math.floor(l.exact)));
  let left = 100 - raw.reduce((s, l) => s + l.squares, 0);
  [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1)).forEach((l) => left-- > 0 && l.squares++);
  // Languages that round to zero squares fold into Other.
  const shown = raw.filter((l) => l.squares > 0 || l.other);
  const lost = raw.filter((l) => l.squares === 0 && !l.other);
  if (lost.length) {
    let other = shown.find((l) => l.other);
    if (!other) shown.push((other = { name: 'Other', squares: 0, exact: 0, other: true }));
    other.exact += lost.reduce((s, l) => s + l.exact, 0);
  }
  return shown.filter((l) => l.squares > 0);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (iso) => MONTHS[+iso.slice(5, 7) - 1];
export function prettyDate(iso, withYear = true) {
  const s = `${monthName(iso)} ${+iso.slice(8, 10)}`;
  return withYear ? `${s}, ${iso.slice(0, 4)}` : s;
}
export function prettyRange(a, b) {
  if (!a) return 'no streak yet';
  if (a === b) return prettyDate(a);
  if (a.slice(0, 4) === b.slice(0, 4)) return `${prettyDate(a, false)} – ${prettyDate(b)}`;
  return `${prettyDate(a)} – ${prettyDate(b)}`;
}
