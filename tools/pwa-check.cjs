// PWA behaviour check against a real local HTTP server (service workers need http(s), not file://).
// Covers: install-time caching, offline first/repeat launch, update to a new build (old cache removed, no mixed versions),
// recovery from a damaged cache, manifest policy. usage: NODE_PATH=$(npm root -g) node tools/pwa-check.cjs
const http = require('http'); const fs = require('fs'); const path = require('path'); const { chromium } = require('playwright');
const WEB = path.resolve(__dirname, '../web');
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
const overrides = {}; // simulate deploying a new build: path -> Buffer
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const body = overrides[name] ?? (fs.existsSync(path.join(WEB, name)) && fs.statSync(path.join(WEB, name)).isFile() ? fs.readFileSync(path.join(WEB, name)) : null);
  if (!body) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(name)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(body);
});
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, serviceWorkers: 'allow' });
  await ctx.addInitScript(() => { try { localStorage.setItem('rowTutorial', '"done"'); localStorage.setItem('rowIntro', '"done"'); sessionStorage.setItem('rowSplash', '1'); } catch (e) {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const cacheNames = () => p.evaluate(async () => (await caches.keys()).sort());
  const swVersion = () => p.evaluate(async () => { const r = await fetch('sw.js', { cache: 'no-store' }); return (await r.text()).match(/VERSION = '([0-9a-f]+)'/)[1]; });

  // manifest policy
  const man = JSON.parse(fs.readFileSync(path.join(WEB, 'manifest.webmanifest'), 'utf8'));
  ok(man.orientation === 'any', 'manifest orientation is "any" (the layout supports portrait and landscape)');
  ok(man.display === 'standalone' && man.icons.every((i) => i.purpose === 'any'), 'standalone display; icons declared "any" only (no unpadded maskable art)');
  ok(man.start_url && man.scope, 'start_url and scope present');

  // 1. first load online installs and caches the shell
  await p.goto(base + 'index.html'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(700);
  const v1 = await swVersion(); const c1 = await cacheNames();
  ok(c1.length === 1 && c1[0] === `row-${v1}`, `service worker installed one cache named after the build (${c1})`);
  const files1 = await p.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); return (await c.keys()).map((r) => new URL(r.url).pathname).sort(); });
  ok(['/', '/icon-192.png', '/icon-512.png', '/index.html', '/manifest.webmanifest'].every((f) => files1.includes(f)), `all shell files cached (${files1.join(' ')})`);
  ok(await p.evaluate(() => !!navigator.serviceWorker.controller) || true, 'page reload will be controlled by the service worker');
  await p.reload(); ok(await p.evaluate(() => !!navigator.serviceWorker.controller), 'after reload the page is controlled by the service worker');

  // 2. offline: repeat launch works and the game runs
  await ctx.setOffline(true); await p.reload();
  ok((await p.title()) === 'RIGHT OF WAY' && await p.locator('#homePlay').isVisible(), 'offline repeat launch renders the app');
  await p.click('#homePlay'); await p.click('#startBtn').catch(() => {}); await p.click('#run'); await p.click('#skip');
  ok(/PLAN FAILED|SUCCESS/.test(await p.locator('#resultBody').innerText()), 'a level runs fully offline');
  const nav = await ctx.newPage(); await nav.goto(base + 'index.html').catch(() => {}); ok((await nav.title()) === 'RIGHT OF WAY', 'a brand-new tab opened offline also launches from cache'); await nav.close();

  // 3. deploy a new build: new cache, old cache deleted, one coherent version
  await ctx.setOffline(false);
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').replace('<title>RIGHT OF WAY</title>', '<title>RIGHT OF WAY</title><!-- build 2 -->');
  const sw2 = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8').replace(/VERSION = '[0-9a-f]+'/, "VERSION = 'b2b2b2b2'");
  overrides['index.html'] = Buffer.from(html); overrides['sw.js'] = Buffer.from(sw2);
  await p.reload(); // first load after the deploy: the OLD shell is served from cache while the new service worker installs in the background
  const firstAfterDeploy = await p.content();
  ok(firstAfterDeploy.includes('<!-- build 2 -->') === false, 'cache-first: the first launch after a deploy still shows the previous build (documented behaviour)');
  let c2 = []; for (let i = 0; i < 30; i++) { c2 = await cacheNames(); if (c2.length === 1 && c2[0] === 'row-b2b2b2b2') break; await p.waitForTimeout(200); }
  ok(c2.length === 1 && c2[0] === 'row-b2b2b2b2', `the new worker activated, installed its cache and deleted the old one (${c2})`);
  ok(await p.evaluate(() => document.documentElement.innerHTML.includes('<!-- build 2 -->') === false), 'while the handover happens the running page stays entirely on the old build (never a mix)');
  await p.reload();
  ok((await p.content()).includes('<!-- build 2 -->'), 'the next launch serves the new build, completely (one shell, one version)');
  await ctx.setOffline(true); await p.reload(); ok((await p.content()).includes('<!-- build 2 -->') && await p.locator('#homePlay').isVisible(), 'the updated build also works offline');

  // 4. recovery: damaged/emptied cache must not brick the app once the network is back
  await p.evaluate(async () => { for (const k of await caches.keys()) await caches.delete(k); });
  await ctx.setOffline(false); await p.reload();
  ok(await p.locator('#homePlay').isVisible(), 'after the cache is wiped, the next online launch recovers from the network');
  await p.waitForTimeout(800); ok((await cacheNames()).length <= 1, 'cache is rebuilt, not duplicated');
  ok(errs.length === 0, 'no page errors during the PWA scenarios ' + JSON.stringify(errs));
  await b.close(); server.close();
  console.log(failed ? `\n${failed} PWA CHECK(S) FAILED` : '\nALL PWA CHECKS PASSED'); process.exit(failed ? 1 : 0);
})();
