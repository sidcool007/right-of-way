// One-off icon generator (needs Playwright). Draws an original icon: a toy-city crossroads with a yellow priority-diamond sign, a red car and a blue bus.
// usage: NODE_PATH=$(npm root -g) node tools/make-icons.cjs
const { chromium } = require('playwright'); const path = require('path');
const svg = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 512 512">
<rect width="512" height="512" fill="#b7e58c"/><rect y="0" width="512" height="128" fill="#a9db7c" opacity=".45"/><rect y="256" width="512" height="128" fill="#a9db7c" opacity=".45"/>
<g stroke-linecap="butt"><path d="M256 0V512M0 256H512" stroke="#d8ccb0" stroke-width="176"/><path d="M256 0V512M0 256H512" stroke="#efe6d0" stroke-width="166"/><path d="M256 0V512M0 256H512" stroke="#4d586d" stroke-width="128"/></g>
<g stroke="#f7f1d6" stroke-width="8" stroke-dasharray="30 26"><path d="M256 0V196M256 316V512M0 256H196M316 256H512"/></g>
<g><rect x="222" y="22" width="68" height="120" rx="26" fill="#ff5d5d" stroke="#a83a3a" stroke-width="6"/><rect x="232" y="72" width="48" height="34" rx="8" fill="#21395f"/><circle cx="256" cy="56" r="17" fill="#1d2a44" stroke="#fff" stroke-width="5"/></g>
<g><rect x="14" y="222" width="132" height="68" rx="26" fill="#3d8bff" stroke="#2456a8" stroke-width="6"/><g fill="#21395f"><rect x="34" y="236" width="20" height="40" rx="5"/><rect x="62" y="236" width="20" height="40" rx="5"/><rect x="90" y="236" width="20" height="40" rx="5"/></g><circle cx="120" cy="256" r="17" fill="#1d2a44" stroke="#fff" stroke-width="5"/></g>
<g transform="translate(256 256) rotate(-6) scale(.8)"><path d="M0 -118 118 0 0 118 -118 0z" fill="#1d2a44" opacity=".25" transform="translate(6 12)"/><path d="M0 -118 118 0 0 118 -118 0z" fill="#fff" stroke="#1d2a44" stroke-width="10" stroke-linejoin="round"/><path d="M0 -82 82 0 0 82 -82 0z" fill="#ffc42e"/></g></svg>`;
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
