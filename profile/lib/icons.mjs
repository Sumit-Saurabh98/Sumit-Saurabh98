// Logos from simple-icons, with simple line icons for anything simple-icons does not have.
import * as si from 'simple-icons';

const BY_SLUG = new Map(
  Object.values(si)
    .filter((o) => o && typeof o === 'object' && o.slug && o.path)
    .map((o) => [o.slug, o])
);

// 24x24 line icons, drawn with stroke only.
const LINE = {
  cloud: '<path d="M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.2 4.4 4.4 0 0 0 7 18z"/>',
  linkedin:
    '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V17M8 7.2v.1M12 17v-6.5M12 13.5c0-2 1.2-3 2.6-3S17 11.4 17 13.5V17"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6l8.5 7 8.5-7"/>',
  database: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
};

/**
 * SVG markup for an icon at (x, y) with the given size, in one colour.
 * `name` is a simple-icons slug; `fallback` names a line icon used when the slug is missing.
 */
export function icon(name, fallback, x, y, size, color) {
  const s = size / 24;
  const found = BY_SLUG.get(name);
  if (found) return `<g transform="translate(${x} ${y}) scale(${s})"><path d="${found.path}" fill="${color}"/></g>`;
  const line = LINE[fallback] ?? LINE[name] ?? LINE.code;
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${color}" stroke-width="${(1.8).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round">${line}</g>`;
}

export const hasLogo = (name) => BY_SLUG.has(name);
