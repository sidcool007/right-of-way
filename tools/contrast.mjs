// WCAG 2.x contrast ratios for the design tokens (docs/design-tokens.json). usage: node tools/contrast.mjs
import { readFileSync } from 'node:fs';
export const tokens = JSON.parse(readFileSync(new URL('../docs/design-tokens.json', import.meta.url), 'utf8'));
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
export const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export function report() {
  const rows = [];
  for (const [fg, bg, min] of tokens.pairs) { const r = ratio(tokens.color[fg], tokens.color[bg]); rows.push({ fg, bg, min, r, ok: r >= min }); }
  tokens.vehicle.forEach((c, i) => { const r = ratio(c, tokens.color.road); rows.push({ fg: `vehicle ${tokens.vehicleNames[i]} ${c}`, bg: 'road', min: 3, r, ok: r >= 3 }); });
  return rows;
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) for (const x of report()) console.log(`${x.ok ? 'PASS' : 'FAIL'} ${x.fg} on ${x.bg}: ${x.r.toFixed(2)}:1 (needs ${x.min}:1)`);
