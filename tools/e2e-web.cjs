// End-to-end check of the browser game, mobile-first (not part of npm test: needs Playwright + Chromium, which are not dependencies).
// usage: NODE_PATH=$(npm root -g) node tools/e2e-web.cjs   (after npm run build:web). Exits non-zero on any failed check.
const { chromium } = require('playwright'); const path = require('path');
const URL_ = 'file://' + path.resolve(__dirname, '../web/index.html');
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
const TUT_DONE = () => { try { localStorage.setItem('rowTutorial', '"done"'); } catch (e) {} };
(async () => {
  const b = await chromium.launch();
  const mk = async (opts = {}) => { const c = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, ...opts }); const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errs.push(m.text())); return p; };
  const dismiss = async (p) => { if (await p.locator('#briefing').isVisible()) await p.click('#startBtn'); };
  const fresh = async (opts) => { const p = await mk(opts); await p.addInitScript(TUT_DONE); await p.goto(URL_); await dismiss(p); return p; };
  const tapMap = async (p, fx, fy) => { const bx = await p.locator('#map').boundingBox(); await p.touchscreen.tap(bx.x + bx.width * fx, bx.y + bx.height * fy); };
  const disabledLevels = async (p) => { await p.click('#levelBtn'); const n = await p.locator('#levels button:disabled').count(); await p.click('#closeLevels'); return n; };

  // ---- guided tutorial through real taps (fresh install) ----
  let p = await mk(); await p.goto(URL_);
  ok(await p.locator('#howto').isVisible(), 'first run shows the welcome screen');
  await p.click('#gotit');
  ok(/Run/.test(await p.locator('#coach').innerText()), 'coach step 1 asks to press Run');
  ok(await p.locator('#run.glow').count() === 1, 'Run button is highlighted');
  ok(!(await p.locator('#briefing').isVisible()), 'no briefing sheet on top of the guided first level');
  ok((await disabledLevels(p)) === 9, 'only level 1 is unlocked on a fresh install');
  await p.click('#run'); await p.click('#skip');
  ok(/Not yet/.test(await p.locator('#result').innerText()), 'baseline run fails as designed (result sheet)');
  await p.click('#retryBtn');
  ok(/Tap junction C/.test(await p.locator('#coach').innerText()), 'coach step 2 points at junction C');
  await tapMap(p, 0.5, 0.5);
  ok(/from E/.test(await p.locator('#coach').innerText()), 'tapping C advances the coach');
  await p.getByRole('button', { name: /★ from E/ }).click();
  ok(/Run.*again/.test(await p.locator('#coach').innerText()), 'choosing E advances the coach to "Run again"');
  await p.click('#run'); await p.click('#skip');
  ok(/Solved/.test(await p.locator('#result').innerText()), 'tutorial path solves level 1');
  ok(await p.locator('#nextBtn').isVisible(), 'Next level button is offered');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('rowTutorial'))) === 'done', 'tutorial completion is saved');
  await p.click('#nextBtn');
  ok(await p.locator('#briefing').isVisible() && /Detour/.test(await p.locator('#briefing').innerText()), 'Next level opens the level 2 briefing');
  await p.click('#startBtn');
  ok(await p.evaluate(() => __row.state.levelIdx) === 1, 'level 2 is loaded');
  ok((await disabledLevels(p)) === 8, 'solving level 1 unlocked level 2 only');
  // ---- three failed tries unlock the next level ----
  for (let i = 0; i < 3; i++) { await p.click('#run'); await p.click('#skip'); await p.click('#retryBtn'); }
  ok((await disabledLevels(p)) === 7, 'three failed attempts unlock the next level');
  // ---- level picker + briefing with real taps ----
  await p.click('#levelBtn'); await p.getByRole('button', { name: /Level 3/ }).click();
  ok(await p.locator('#briefing').isVisible() && /Crossroads/.test(await p.locator('#briefing').innerText()), 'picking a level shows its briefing');
  await p.click('#startBtn');
  await p.click('#goals'); ok(await p.locator('#briefing').isVisible(), 'tapping the goals bar re-opens the briefing');
  await p.click('#startBtn');
  // ---- settings ----
  await p.click('#settingsBtn'); ok(await p.locator('#settings').isVisible(), 'settings opens');
  await p.click('#optSound'); ok(await p.evaluate(() => __row.settings.sound) === false, 'sound toggle works');
  await p.click('#optHaptics'); ok(await p.evaluate(() => __row.settings.haptics) === false, 'vibration toggle works');
  await p.keyboard.press('Escape'); ok(!(await p.locator('#settings').isVisible()), 'Escape closes settings');
  await p.reload(); await dismiss(p);
  ok(await p.evaluate(() => __row.settings.sound) === false, 'settings persist across reload');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('rowProgress')).best.L001.stars) === 3, 'progress persists across reload');
  await p.click('#settingsBtn'); await p.click('#optReset'); ok(/again/.test(await p.locator('#optReset').innerText()), 'reset needs a confirming second tap');
  await p.click('#optReset'); ok(await p.evaluate(() => Object.keys(__row.state.progress.best).length) === 0, 'reset erases progress');
  ok(p.errs.length === 0, 'no console errors in the tutorial/settings flow ' + JSON.stringify(p.errs));

  // ---- determinism across runtimes: the engine inside Chromium must reproduce Node's golden event hashes exactly ----
  p = await fresh();
  const golden = JSON.parse(require('fs').readFileSync(path.resolve(__dirname, '../tests/golden/hashes.json'), 'utf8'));
  const inBrowser = await p.evaluate(() => ({ version: SIM_VERSION, hashes: Object.fromEntries(LEVELS.map((l) => [l.id, { baseline: simulate(l, []).hash, reference: simulate(l, l.referenceSolution).hash }])) }));
  ok(inBrowser.version === golden.simVersion, `browser engine version ${inBrowser.version} matches golden ${golden.simVersion}`);
  ok(JSON.stringify(inBrowser.hashes) === JSON.stringify(golden.levels), 'browser (Chromium) event hashes equal Node golden hashes for every level (baseline + reference)');

  // ---- hint ladder escalates with each failed attempt (and stays on the last rung) ----
  p = await fresh();
  const rungs = [];
  for (let i = 0; i < 4; i++) { await p.click('#run'); await p.click('#skip'); rungs.push((await p.locator('#result .hint').innerText()).match(/Hint (\d) of 3/)[1]); await p.click('#retryBtn'); }
  ok(JSON.stringify(rungs) === '["1","2","3","3"]', `hint ladder escalates 1 -> 2 -> 3 and holds (${rungs})`);

  // ---- every level: failing run shows hint; reference solution gets 3 stars; result sheet fits the screen ----
  p = await fresh();
  const N = await p.evaluate(() => LEVELS.length);
  for (let i = 0; i < N; i++) {
    await p.evaluate((k) => __row.loadLevel(k), i);
    await p.click('#run'); await p.click('#skip');
    const f = await p.locator('#result').innerText(); await p.click('#retryBtn');
    await p.evaluate(() => { __row.state.ivs = []; for (const iv of __row.level.referenceSolution) __row.setIv(iv.type, iv.target, iv.params); });
    await p.click('#run'); await p.click('#skip');
    const t = (await p.locator('#result').innerText()).split('\n')[0];
    const fit = await p.evaluate(() => { const r = document.getElementById('resultBody').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; });
    ok(/Hint 1 of 3:/.test(f) && /Not yet/.test(f) && /★★★ Solved/.test(t) && fit, `level ${i + 1}: failing run shows hint, reference solution earns 3 stars, result sheet fits the screen`);
    await p.evaluate(() => document.getElementById('retryBtn') ? document.getElementById('retryBtn').click() : document.getElementById('result').style.setProperty('display', 'none'));
  }
  // accessible-list path (no canvas tapping)
  await p.evaluate(() => __row.loadLevel(1)); await p.locator('#targets summary').click();
  await p.getByRole('button', { name: 'Road A–C' }).click();
  ok(/Road A–C/.test(await p.locator('#inspector').innerText()), 'roads can be selected from the accessible list');
  await p.getByRole('button', { name: 'A→C only' }).click();
  ok(await p.evaluate(() => JSON.stringify(__row.state.ivs)) === '[{"type":"one_way","target":"AC","params":{"direction":"ab"}}]', 'one-way set via list');
  await p.getByRole('button', { name: 'Done' }).click(); ok(await p.locator('#targets').count() === 1, 'Done returns to the overview');
  await p.evaluate(() => __row.setIv('one_way', 'BD', { direction: 'ab' }));
  ok(/No slots left/.test(await p.locator('#msg').innerText()), 'over-budget change is refused with an explanation');
  // real touch on the map: junction vs road vs terminal route preview
  await p.evaluate(() => __row.loadLevel(1));
  await tapMap(p, 0.3, 0.3); ok(/Junction A/.test(await p.locator('#inspector').innerText()), 'tap on a junction selects it');
  await tapMap(p, 0.3, 0.5); ok(/Road A–C/.test(await p.locator('#inspector').innerText()), 'tap on a road selects it');
  await p.getByRole('button', { name: 'Done' }).click();
  await tapMap(p, 0.07, 0.7); ok(await p.evaluate(() => __row.state.routeFocus) === 'K1', 'tap on a start circle previews that vehicle route');
  // ---- corrupted save data is tolerated ----
  await p.evaluate(() => { localStorage.setItem('rowProgress', '{"v":2,"best":{"L001":{"stars":"x"},"L002":5},"attempts":{"L001":"y"}}'); localStorage.setItem('rowSettings', 'not json'); });
  await p.reload(); ok(await p.locator('#levelBtn').isVisible(), 'corrupt saves do not break startup');
  ok(p.errs.length === 0, 'no console errors across all levels ' + JSON.stringify(p.errs));

  // ---- Android bridge contract (what MainActivity exposes): native vibration + Back button ----
  { const c = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true }); const q = await c.newPage(); const calls = [];
    await q.exposeFunction('__nativeVibrate', (s) => calls.push(s));
    await q.addInitScript(() => { window.RowNative = { vibrate: (s) => window.__nativeVibrate(s), exit() {} }; localStorage.setItem('rowTutorial', '"done"'); });
    await q.goto(URL_); await q.waitForTimeout(200);
    ok(await q.evaluate(() => window.__rowBack()) === true && !(await q.locator('#briefing').isVisible()), 'Back closes the level briefing first');
    await q.evaluate(() => __row.setIv('priority', 'C', { approach: 'sN' })); await q.waitForTimeout(100);
    ok(calls.length >= 1 && /^\d+$/.test(calls[0]), 'haptics go through window.RowNative.vibrate: ' + JSON.stringify(calls));
    await q.evaluate(() => { __row.settings.haptics = false; }); const n0 = calls.length; await q.evaluate(() => __row.setIv('priority', 'C', { approach: 'sS' })); await q.waitForTimeout(100);
    ok(calls.length === n0, 'vibration setting off silences the native bridge');
    ok(await q.evaluate(() => window.__rowBack()) === false, 'Back with nothing open returns false (app exits)');
    await q.click('#settingsBtn'); ok(await q.evaluate(() => window.__rowBack()) === true && !(await q.locator('#settings').isVisible()), 'Back closes the settings sheet first');
    await q.click('#run'); ok(await q.evaluate(() => window.__rowBack()) === true && await q.evaluate(() => __row.state.anim) === null, 'Back stops playback first'); }

  // ---- reduced motion ----
  p = await fresh({ reducedMotion: 'reduce' });
  await p.click('#run'); await p.waitForTimeout(700);
  ok(await p.evaluate(() => __row.state.anim.t) === 0, 'reduced motion: run starts paused');

  // ---- mobile layouts: the whole game is ONE screen in portrait; map beside the panel in landscape ----
  for (const [name, w, h] of [['320x568', 320, 568], ['360x640', 360, 640], ['360x740', 360, 740], ['412x915', 412, 915], ['768x1024', 768, 1024], ['844x390 landscape', 844, 390], ['1280x720', 1280, 720]]) {
    p = await fresh({ viewport: { width: w, height: h } });
    for (const lvl of [0, 4, 9]) {
      await p.evaluate((k) => __row.loadLevel(k), lvl);
      const m = await p.evaluate(() => { const g = (id) => document.getElementById(id).getBoundingClientRect(); const r = g('map'), run = g('run'); return { hs: document.documentElement.scrollWidth > innerWidth, vs: document.documentElement.scrollHeight > innerHeight + 1, mapW: r.width, mapTop: r.top, mapBottom: r.bottom, runBottom: run.bottom, runTop: run.top, ih: innerHeight, insp: g('inspector').height, small: [...document.querySelectorAll('button')].filter((x) => { const q = x.getBoundingClientRect(); return q.width > 0 && q.height < 43.5; }).length }; });
      const wide = w >= 820 || (w > h && h <= 560);
      ok(!m.hs && !m.vs, `${name} L${lvl + 1}: whole game fits one screen (no page scroll)`);
      ok(m.runTop >= 0 && m.runBottom <= m.ih + 1, `${name} L${lvl + 1}: Run button fully on screen (${Math.round(m.runTop)}..${Math.round(m.runBottom)} of ${m.ih})`);
      ok(m.mapW >= 220 && m.mapTop >= -1 && m.mapBottom <= m.ih + 1, `${name} L${lvl + 1}: whole map visible, ${Math.round(m.mapW)}px wide`);
      if (!wide) ok(m.insp >= 100, `${name} L${lvl + 1}: rule panel keeps >= 100px (${Math.round(m.insp)})`);
      ok(m.small === 0, `${name} L${lvl + 1}: all buttons >= 44px tall (${m.small} smaller)`);
    }
  }
  // the signal panel (tallest rule panel) must be fully usable without scrolling on a 360x640 phone
  p = await fresh({ viewport: { width: 360, height: 640 } });
  await p.evaluate(() => __row.loadLevel(4)); await tapMap(p, 0.3, 0.3); // level 5 = Fair Share (signal)
  const vis = await p.evaluate(() => { const i = document.getElementById('inspector').getBoundingClientRect(), last = [...document.querySelectorAll('#sigF button')].pop().getBoundingClientRect(), first = document.querySelector('#sigP button').getBoundingClientRect(), mapW = document.getElementById('map').getBoundingClientRect().width; return { lastIn: last.bottom <= i.bottom + 1 && last.top >= i.top, firstIn: first.top >= i.top, mapW }; });
  ok(vis.lastIn && vis.firstIn, '360x640 L5: signal panel (phase length + green-first) fully visible without scrolling');
  ok(vis.mapW >= 220, `360x640 L5: map still >= 220px with the signal panel open (${Math.round(vis.mapW)})`);
  // sheets fit small screens and can scroll
  p = await fresh({ viewport: { width: 320, height: 568 } });
  await p.click('#levelBtn'); const sh = await p.evaluate(() => { const r = document.querySelector('#levelSheet .box').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; });
  ok(sh, '320x568: level picker sheet fits the screen');
  await b.close();
  console.log(failed ? `\n${failed} CHECK(S) FAILED` : '\nALL CHECKS PASSED'); process.exit(failed ? 1 : 0);
})();
