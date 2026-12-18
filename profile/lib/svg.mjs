// Shared SVG building blocks: themes, the embedded font, the card frame and the looping CSS animations.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import subsetFont from 'subset-font';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FONT_DIR = join(ROOT, 'node_modules', '@fontsource', 'jetbrains-mono', 'files');
const FONTS = {
  400: readFileSync(join(FONT_DIR, 'jetbrains-mono-latin-400-normal.woff2')),
  700: readFileSync(join(FONT_DIR, 'jetbrains-mono-latin-700-normal.woff2')),
};

/** JetBrains Mono is monospaced: every glyph advances 0.6em. */
export const CHAR_W = 0.6;

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const r1 = (n) => Math.round(n * 100) / 100;
export const fmt = r1;

// ---------- colour helpers ----------
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
export const mix = (a, b, t) => {
  const A = hex2rgb(a), B = hex2rgb(b);
  return rgb2hex(A.map((v, i) => v + (B[i] - v) * t));
};
/** Pick `n` evenly spaced colours along a list of stops. */
const ramp = (stops, n) =>
  Array.from({ length: n }, (_, i) => {
    const p = (i / (n - 1)) * (stops.length - 1);
    const k = Math.min(Math.floor(p), stops.length - 2);
    return mix(stops[k], stops[k + 1], p - k);
  });

/** Build the light and dark themes from config.colors. Every derived shade comes from the five square colours. */
export function makeThemes(colors) {
  const out = {};
  for (const mode of ['light', 'dark']) {
    const c = colors[mode];
    const sq = c.squares;
    const t = { mode, card: c.card, border: c.border, text: c.text, sub: c.secondary, sq };
    if (mode === 'light') {
      // bright parts of the photo -> pale shades, dark parts -> deep shades
      t.face = ramp([sq[1], sq[2], sq[3], sq[4], mix(sq[4], '#000000', 0.45)], 7);
      t.accent = sq[3];
      t.lang = [sq[4], sq[3], sq[2], mix(sq[4], '#000000', 0.45), sq[1], mix(sq[3], c.secondary, 0.6)];
      t.glow = '#FFFFFF';
    } else {
      // flipped: bright parts of the photo -> bright shades, dark parts -> deep shades
      t.face = ramp([mix(sq[4], '#FFFFFF', 0.55), sq[4], sq[3], sq[2], sq[1]], 7);
      t.accent = sq[4];
      t.lang = [sq[4], sq[3], mix(sq[4], '#FFFFFF', 0.5), sq[2], mix(sq[3], c.secondary, 0.6), sq[1]];
      t.glow = '#FFFFFF';
    }
    t.other = c.border;
    out[mode] = t;
  }
  return out;
}

// ---------- animations ----------
/**
 * Every animated element shares the card's period T and loops forever. Its own delay shifts the whole
 * loop, so elements build in order, hold, clear in the same order, and build again.
 * Outside an animation (no CSS animation support, or prefers-reduced-motion) the element shows its
 * normal, finished state.
 */
function keyframes(T, hold) {
  const p = (s) => r1((s / T) * 100) + '%';
  const H = T * hold; // when this element starts to clear (relative to its own delay)
  const ease = 'animation-timing-function:cubic-bezier(.2,.7,.3,1)';
  return `
@keyframes pop{0%{transform:scale(0);${ease}}${p(0.24)}{transform:scale(1.18)}${p(0.4)}{transform:scale(1)}${p(H)}{transform:scale(1);${ease}}${p(H + 0.3)},100%{transform:scale(0)}}
@keyframes fade{0%{opacity:0}${p(0.5)}{opacity:1}${p(H)}{opacity:1}${p(H + 0.4)},100%{opacity:0}}
@keyframes rise{0%{opacity:0;transform:translateY(10px);${ease}}${p(0.55)}{opacity:1;transform:translateY(0)}${p(H)}{opacity:1}${p(H + 0.4)},100%{opacity:0}}
@keyframes drop{0%{opacity:0;transform:translateY(-46px);animation-timing-function:cubic-bezier(.5,0,1,.6)}${p(0.3)}{opacity:1;transform:translateY(0);${ease}}${p(0.38)}{transform:translateY(-4px)}${p(0.48)}{transform:translateY(0)}${p(H)}{opacity:1}${p(H + 0.35)},100%{opacity:0;transform:translateY(0)}}
@keyframes flip{0%{transform:scaleX(0);${ease}}${p(0.5)}{transform:scaleX(1)}${p(H)}{transform:scaleX(1);${ease}}${p(H + 0.35)},100%{transform:scaleX(0)}}
@keyframes growy{0%{transform:scaleY(0);animation-timing-function:linear}${p(1.8)}{transform:scaleY(1)}${p(H)}{transform:scaleY(1)}${p(H + 0.5)},100%{transform:scaleY(0)}}`;
}

// ---------- card ----------
export class Card {
  /**
   * @param {object} o
   * @param {number} o.w width
   * @param {number} o.h height
   * @param {object} o.theme theme from makeThemes
   * @param {number} [o.T] loop length in seconds (10..14)
   * @param {number} [o.hold] fraction of T after which an element starts to clear
   * @param {string} o.title accessible title
   */
  constructor({ w, h, theme, T = 12, hold = 0.84, title }) {
    Object.assign(this, { w, h, theme, T, hold, title });
    this.chars = { 400: new Set(' '), 700: new Set() };
    this.delays = new Set();
    this.parts = [];
    this.defs = [];
    this.css = [];
  }

  /** Class name for an animation delay, in 50 ms steps. */
  d(sec) {
    const k = Math.max(0, Math.round(sec * 20));
    this.delays.add(k);
    return 'd' + k;
  }

  /** Record characters for the font subset and return them escaped. */
  use(str, weight = 400) {
    for (const ch of String(str)) this.chars[weight].add(ch);
    return esc(str);
  }

  text(str, x, y, { size = 14, weight = 400, fill, anchor, cls, extra = '' } = {}) {
    const a = [`x="${r1(x)}"`, `y="${r1(y)}"`, `font-size="${size}"`];
    if (weight !== 400) a.push(`font-weight="${weight}"`);
    a.push(`fill="${fill ?? this.theme.text}"`);
    if (anchor) a.push(`text-anchor="${anchor}"`);
    if (cls) a.push(`class="${cls}"`);
    return `<text xml:space="preserve" ${a.join(' ')}${extra}>${this.use(str, weight)}</text>`;
  }

  add(...s) {
    this.parts.push(...s);
    return this;
  }

  /** The window-like top bar every card shares: three squares and a path label. */
  bar(label, { right, sample } = {}) {
    const t = this.theme;
    const out = [];
    [t.sq[2], t.sq[3], t.sq[4]].forEach((c, i) =>
      out.push(`<rect x="${24 + i * 18}" y="22" width="12" height="12" rx="2" fill="${c}" class="pop ${this.d(0.05 * i)}"/>`)
    );
    out.push(this.text(label, 86, 33, { size: 14, fill: t.sub, cls: `fade ${this.d(0.1)}` }));
    let rx = this.w - 24;
    if (sample) {
      const s = 'Sample data';
      const w = s.length * 12 * CHAR_W + 16;
      out.push(
        `<g class="fade ${this.d(0.1)}"><rect x="${r1(rx - w)}" y="17" width="${r1(w)}" height="22" rx="4" fill="none" stroke="${t.sub}" stroke-dasharray="3 3"/>` +
          this.text(s, rx - w / 2, 32, { size: 12, fill: t.sub, anchor: 'middle' }) +
          '</g>'
      );
      rx -= w + 14;
    }
    if (right) out.push(this.text(right, rx, 33, { size: 14, fill: t.sub, anchor: 'end', cls: `fade ${this.d(0.2)}` }));
    out.push(`<rect x="1" y="55" width="${this.w - 2}" height="1" fill="${t.border}"/>`);
    this.add(...out);
    return this;
  }

  async render() {
    const t = this.theme;
    const fontCss = [];
    for (const weight of [400, 700]) {
      const chars = [...this.chars[weight]].join('');
      if (weight === 700 && !chars) continue;
      const buf = await subsetFont(FONTS[weight], chars, { targetFormat: 'woff2' });
      fontCss.push(
        `@font-face{font-family:'JBM';font-weight:${weight};src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2')}`
      );
    }
    const delays = [...this.delays].sort((a, b) => a - b).map((k) => `.d${k}{animation-delay:${r1(k / 20)}s}`).join('');
    const anim = ['pop', 'fade', 'rise', 'drop', 'flip', 'growy']
      .map((n) => `.${n}{animation:${n} ${this.T}s infinite backwards}`)
      .join('');
    const css = `${fontCss.join('')}
text{font-family:'JBM',ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre}
.pop,.flip,.drop,.rise,.growy{transform-box:fill-box;transform-origin:center}
.growy{transform-origin:center top}
${anim}${keyframes(this.T, this.hold)}
${this.css.join('\n')}
${delays}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(this.title)}">
<title>${esc(this.title)}</title>
<style>${css}</style>
${this.defs.length ? `<defs>${this.defs.join('')}</defs>` : ''}
<rect x="0.5" y="0.5" width="${this.w - 1}" height="${this.h - 1}" rx="12" fill="${t.card}" stroke="${t.border}"/>
${this.parts.join('\n')}
</svg>
`;
  }
}

/** Greedy word wrap for a monospaced font. */
export function wrap(str, maxChars) {
  const words = String(str).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Small deterministic random generator so renders are stable (no daily diff from randomness). */
export function rng(seed) {
  let a = typeof seed === 'number' ? seed : [...String(seed)].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
