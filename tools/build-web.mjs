// Bundles the engine + levels + UI into one self-contained web/index.html (no modules, works from file://).
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fnv1a } from '../src/core/simulation.js';
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const strip = (src) => src.replace(/^import .*;\s*$/gm, '').replace(/^export (function|const|class|let) /gm, '$1 ');
const core = ['ruleset', 'roadGraph', 'rules', 'routePlanner', 'simulation', 'objectives'].map((n) => `// ---- ${n}.js\n${strip(read(`src/core/${n}.js`))}`).join('\n');
// Only the 12-level representative campaign ships in the game; held-back levels (campaign.position === null) stay in data/levels for tools and tests.
const levels = readdirSync(new URL('data/levels/', root)).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(read(`data/levels/${f}`))).filter((l) => l.campaign.position !== null).sort((a, b) => a.campaign.position - b.campaign.position);
const pkg = JSON.parse(read('package.json'));
export const coreBundle = `${core}\nconst LEVELS = ${JSON.stringify(levels)};\nconst APP_VERSION = ${JSON.stringify(pkg.version)};`;
const bundle = `${coreBundle}\n// ---- art.js\n${read('web/art.js')}\n// ---- app.js\n${read('web/app.js')}`;
// Fonts (SIL OFL 1.1, see web/fonts/OFL-*.txt) are embedded as base64 so the game needs no network and no external requests.
const FONTS = [['Inter', 500, 'Inter-500'], ['Inter', 700, 'Inter-700']];
const fontCss = FONTS.map(([fam, w, f]) => `@font-face{font-family:'${fam}';font-weight:${w};font-style:normal;font-display:swap;src:url(data:font/woff2;base64,${readFileSync(new URL(`web/fonts/${f}.woff2`, root)).toString('base64')}) format('woff2')}`).join('\n');
if (/<\/script>/i.test(bundle)) throw new Error('bundle contains </script>');
// Canonical full-page and service-worker builders: the writer below and tests/web_bundle.test.js both use these, so a stale committed file is detectable byte for byte.
export const buildHtml = () => read('web/template.html').replace('/*__FONTS__*/', () => fontCss).replace('/*__BUNDLE__*/', () => bundle);
export const buildSw = (html) => read('web/sw.template.js').replace('__VERSION__', fnv1a(html));
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const html = buildHtml();
  writeFileSync(new URL('web/index.html', root), html);
  writeFileSync(new URL('web/sw.js', root), buildSw(html));
  console.log(`wrote web/sw.js (cache row-${fnv1a(html)})`);
  console.log(`wrote web/index.html (${bundle.length} bytes, ${levels.length} levels)`);
}
