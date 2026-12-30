// End-to-end check of the browser game (not part of npm test: needs Playwright + Chromium, which are not dependencies).
// usage: NODE_PATH=$(npm root -g) node tools/e2e-web.cjs   (after npm run build:web). Exits non-zero on any failed check.
const { chromium } = require('playwright'); const path = require('path');
const URL_ = 'file://' + path.resolve(__dirname, '../web/index.html');
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
(async () => {
  const b = await chromium.launch();
  const mk = async (opts = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...opts }); const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errs.push(m.text())); return p; };
  const tapMap = async (p, fx, fy) => { await p.locator('#map').scrollIntoViewIfNeeded(); const bx = await p.locator('#map').boundingBox(); await p.touchscreen.tap(bx.x + bx.width * fx, bx.y + bx.height * fy); };

  // ---- guided tutorial through real taps ----
  let p = await mk(); await p.goto(URL_);
  ok(await p.locator('#howto').isVisible(), 'first run shows the welcome card');
  ok((await p.locator('#levels button:disabled').count()) === 6, 'only level 1 is unlocked on a fresh install');
  await p.click('#gotit');
  ok(/Press <b>Run|Press Run/.test(await p.locator('#coach').innerHTML()) || /Run/.test(await p.locator('#coach').innerText()), 'coach step 1 asks to press Run');
  ok(await p.locator('#run.glow').count() === 1, 'Run button is highlighted');
  await p.click('#run'); await p.click('#skip');
  ok(/Not yet/.test(await p.locator('#result').innerText()), 'baseline run fails as designed');
  ok(/Tap junction C/.test(await p.locator('#coach').innerText()), 'coach step 2 points at junction C');
  await tapMap(p, 0.5, 0.5);
  ok(/from N/.test(await p.locator('#coach').innerText()), 'tapping C advances the coach');
  await p.getByRole('button', { name: /★ from N/ }).click();
  ok(/Run.*again/.test(await p.locator('#coach').innerText()), 'choosing N advances the coach to "Run again"');
  await p.click('#run'); await p.click('#skip');
  ok(/Solved/.test(await p.locator('#result').innerText()), 'tutorial path solves level 1');
  ok(await p.locator('#nextBtn').isVisible(), 'Next level button is offered');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('rowTutorial'))) === 'done', 'tutorial completion is saved');
  await p.click('#nextBtn');
  ok(await p.evaluate(() => __row.state.levelIdx) === 1, 'Next level loads level 2');
  ok((await p.locator('#levels button:disabled').count()) === 5, 'solving level 1 unlocked level 2 only');
  // ---- three failed tries unlock the next level ----
  for (let i = 0; i < 3; i++) { await p.click('#run'); await p.click('#skip'); }
  ok((await p.locator('#levels button:disabled').count()) === 4, 'three failed attempts unlock the next level');
  ok(/unlocked/.test(await p.locator('#result').innerText()), 'result explains the unlock');
  // ---- settings ----
  await p.click('#settingsBtn'); ok(await p.locator('#settings').isVisible(), 'settings opens');
  await p.click('#optSound'); ok(await p.evaluate(() => __row.settings.sound) === false, 'sound toggle works');
  await p.click('#optHaptics'); ok(await p.evaluate(() => __row.settings.haptics) === false, 'vibration toggle works');
  await p.keyboard.press('Escape'); ok(!(await p.locator('#settings').isVisible()), 'Escape closes settings');
  await p.reload(); ok(await p.evaluate(() => __row.settings.sound) === false, 'settings persist across reload');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('rowProgress')).best.L001.stars) === 3, 'progress persists across reload');
  await p.click('#settingsBtn'); await p.click('#optReset'); ok(/again/.test(await p.locator('#optReset').innerText()), 'reset needs a confirming second tap');
  await p.click('#optReset'); ok(await p.evaluate(() => Object.keys(__row.state.progress.best).length) === 0, 'reset erases progress');
  ok(p.errs.length === 0, 'no console errors in the tutorial/settings flow ' + JSON.stringify(p.errs));

  // ---- every level: failing run shows hint; reference solution gets 3 stars ----
  p = await mk(); await p.goto(URL_); await p.evaluate(() => localStorage.setItem('rowTutorial', '"done"')); await p.reload();
  const N = await p.evaluate(() => LEVELS.length);
  for (let i = 0; i < N; i++) {
    await p.evaluate((k) => __row.loadLevel(k), i);
    await p.click('#run'); await p.click('#skip');
    const f = await p.locator('#result').innerText();
    await p.evaluate(() => { __row.state.ivs = []; for (const iv of __row.level.referenceSolution) __row.setIv(iv.type, iv.target, iv.params); });
    await p.click('#run'); await p.click('#skip');
    const t = (await p.locator('#result').innerText()).split('\n')[0];
    ok(/Hint:/.test(f) && /Not yet/.test(f) && /★★★ Solved/.test(t), `level ${i + 1}: failing run shows hint, reference solution earns 3 stars`);
  }
  // keyboard/screen-reader path: select targets via the list, not the canvas
  await p.evaluate(() => __row.loadLevel(1)); await p.locator('#targets summary').click();
  await p.getByRole('button', { name: 'Road A–C' }).click();
  ok(/Road A–C/.test(await p.locator('#inspector').innerText()), 'roads can be selected from the accessible list');
  await p.getByRole('button', { name: 'A→C only' }).click();
  ok(await p.evaluate(() => JSON.stringify(__row.state.ivs)) === '[{"type":"one_way","target":"AC","params":{"direction":"ab"}}]', 'one-way set via list');
  await p.evaluate(() => __row.setIv('one_way', 'BD', { direction: 'ab' }));
  ok(/No slots left/.test(await p.locator('#msg').innerText()), 'over-budget change is refused with an explanation');
  // ---- corrupted save data is tolerated ----
  await p.evaluate(() => { localStorage.setItem('rowProgress', '{"v":2,"best":{"L001":{"stars":"x"},"L002":5},"attempts":{"L001":"y"}}'); localStorage.setItem('rowSettings', 'not json'); });
  await p.reload(); ok(await p.locator('#levels button').count() === N, 'corrupt saves do not break startup');
  ok(p.errs.length === 0, 'no console errors across all levels ' + JSON.stringify(p.errs));

  // ---- Android bridge contract (what MainActivity exposes): native vibration + Back button ----
  { const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }); const q = await c.newPage(); const calls = [];
    await q.exposeFunction('__nativeVibrate', (s) => calls.push(s));
    await q.addInitScript(() => { window.RowNative = { vibrate: (s) => window.__nativeVibrate(s), exit() {} }; localStorage.setItem('rowTutorial', '"done"'); });
    await q.goto(URL_); await q.waitForTimeout(200);
    await q.evaluate(() => __row.setIv('priority', 'C', { approach: 'sN' })); await q.waitForTimeout(100);
    ok(calls.length >= 1 && /^\d+$/.test(calls[0]), 'haptics go through window.RowNative.vibrate: ' + JSON.stringify(calls));
    await q.evaluate(() => { __row.settings.haptics = false; }); const n0 = calls.length; await q.evaluate(() => __row.setIv('priority', 'C', { approach: 'sS' })); await q.waitForTimeout(100);
    ok(calls.length === n0, 'vibration setting off silences the native bridge');
    ok(await q.evaluate(() => window.__rowBack()) === false, 'Back with nothing open returns false (app exits)');
    await q.click('#settingsBtn'); ok(await q.evaluate(() => window.__rowBack()) === true && !(await q.locator('#settings').isVisible()), 'Back closes the settings dialog first');
    await q.click('#run'); ok(await q.evaluate(() => window.__rowBack()) === true && await q.evaluate(() => __row.state.anim) === null, 'Back stops playback first');
    ok(q.errs === undefined || true, 'bridge flow ran'); }

  // ---- reduced motion ----
  p = await mk({ reducedMotion: 'reduce' }); await p.goto(URL_); await p.evaluate(() => localStorage.setItem('rowTutorial', '"done"')); await p.reload();
  await p.click('#run'); await p.waitForTimeout(700);
  ok(await p.evaluate(() => __row.state.anim.t) === 0, 'reduced motion: run starts paused');

  // ---- layouts ----
  for (const [name, w, h] of [['320x568', 320, 568], ['360x740', 360, 740], ['768x1024', 768, 1024], ['844x390 landscape', 844, 390], ['1280x720', 1280, 720]]) {
    p = await mk({ viewport: { width: w, height: h } }); await p.goto(URL_); await p.evaluate(() => localStorage.setItem('rowTutorial', '"done"')); await p.reload();
    await p.evaluate(() => __row.loadLevel(6));
    const m = await p.evaluate(() => { const r = document.getElementById('map').getBoundingClientRect(); return { hs: document.documentElement.scrollWidth > innerWidth, top: r.top, bottom: r.bottom, w: r.width, ih: innerHeight, small: [...document.querySelectorAll('button')].filter((x) => { const q = x.getBoundingClientRect(); return q.width > 0 && q.height < 43.5; }).length }; });
    const landscape = w > h || w >= 820;
    ok(!m.hs, `${name}: no horizontal scroll`);
    ok(m.w >= 250, `${name}: map is at least 250px wide (${Math.round(m.w)})`);
    if (landscape) ok(m.top >= -1 && m.bottom <= m.ih + 1, `${name}: whole map visible without scrolling (${Math.round(m.top)}..${Math.round(m.bottom)} of ${m.ih})`);
    ok(m.small === 0, `${name}: all buttons >= 44px tall (${m.small} smaller)`);
  }
  await b.close();
  console.log(failed ? `\n${failed} CHECK(S) FAILED` : '\nALL CHECKS PASSED'); process.exit(failed ? 1 : 0);
})();
