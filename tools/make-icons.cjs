// One-off icon generator (needs Playwright). Draws an original icon: a junction with a gold priority star.
// usage: NODE_PATH=$(npm root -g) node tools/make-icons.cjs
const { chromium } = require('playwright'); const path = require('path');
const svg = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 512 512"><rect width="512" height="512" fill="#14181f"/>
<g stroke="#2c3441" stroke-width="96" stroke-linecap="butt"><path d="M256 40V472M40 256H472"/></g>
<g stroke="#586275" stroke-width="6" stroke-dasharray="26 22"><path d="M256 40V472M40 256H472"/></g>
<rect x="196" y="196" width="120" height="120" rx="14" fill="#3a4456" stroke="#7b879b" stroke-width="8"/>
<polygon points="256,205 273,244 315,248 283,276 293,317 256,295 219,317 229,276 197,248 239,244" fill="#ffc83d" stroke="#14181f" stroke-width="6"/></svg>`;
(async () => {
  const b = await chromium.launch();
  for (const n of [192, 512]) {
    const p = await b.newPage({ viewport: { width: n, height: n } });
    await p.setContent(`<body style="margin:0">${svg(n)}</body>`);
    await p.screenshot({ path: path.resolve(__dirname, `../web/icon-${n}.png`) });
  }
  // Android launcher icons (legacy square icons; launchers mask them)
  const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  const fs = require('fs');
  for (const [d, n] of Object.entries(dens)) {
    const dir = path.resolve(__dirname, `../android/app/src/main/res/mipmap-${d}`); fs.mkdirSync(dir, { recursive: true });
    const p = await b.newPage({ viewport: { width: n, height: n } });
    await p.setContent(`<body style="margin:0">${svg(n)}</body>`);
    await p.screenshot({ path: path.join(dir, 'ic_launcher.png') });
  }
  await b.close();
})();
