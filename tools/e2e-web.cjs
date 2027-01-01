// End-to-end check of the browser game, mobile-first (not part of npm test: needs Playwright + Chromium, which are not dependencies).
// usage: NODE_PATH=$(npm root -g) node tools/e2e-web.cjs   (after npm run build:web). Exits non-zero on any failed check.
const { chromium } = require('playwright'); const path = require('path');
const URL_ = 'file://' + path.resolve(__dirname, '../web/index.html');
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
const NLEV = require('fs').readdirSync(path.resolve(__dirname, '../data/levels')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(require('fs').readFileSync(path.resolve(__dirname, '../data/levels', f), 'utf8'))).filter((l) => l.campaign.position !== null).length; // campaign levels only (held-back levels are not in the game)
const TUT_DONE = () => { try { localStorage.setItem('rowTutorial', '"done"'); } catch (e) {} };
(async () => {
  const b = await chromium.launch();
  const mk = async (opts = {}) => { const c = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, ...opts }); const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errs.push(m.text())); return p; };
  const dismiss = async (p) => { if (await p.locator('#briefing').isVisible()) await p.click('#startBtn'); };
  const fresh = async (opts) => { const p = await mk(opts); await p.addInitScript(TUT_DONE); await p.goto(URL_); await p.click('#homePlay'); await dismiss(p); return p; };
  const tapMap = async (p, fx, fy) => { const bx = await p.locator('#map').boundingBox(); await p.touchscreen.tap(bx.x + bx.width * fx, bx.y + bx.height * fy); };
  const disabledLevels = async (p) => { await p.click('#levelBtn'); const n = await p.locator('#levels button:disabled').count(); await p.click('#closeLevels'); return n; };

  // ---- guided tutorial through real taps (fresh install) ----
  let p = await mk(); await p.goto(URL_);
  ok(await p.locator('#home').isVisible() && /^Play$/.test((await p.locator('#homePlay').innerText()).trim()), 'first launch shows the Home screen with a Play button');
  ok(!(await p.locator('#app').isVisible()), 'the game screen is not shown behind Home');
  await p.click('#homePlay');
  ok(await p.locator('#howto').isVisible(), 'first Play shows the welcome screen');
  await p.click('#gotit');
  ok(/Run/.test(await p.locator('#coach').innerText()), 'coach step 1 asks to press Run');
  ok(await p.locator('#run.glow').count() === 1, 'Run button is highlighted');
  ok(!(await p.locator('#briefing').isVisible()), 'no briefing sheet on top of the guided first level');
  ok((await disabledLevels(p)) === NLEV - 1, 'only level 1 is unlocked on a fresh install');
  await p.click('#run'); await p.click('#skip');
  ok(/Not yet/.test(await p.locator('#result').innerText()), 'baseline run fails as designed (result sheet)');
  await p.click('#retryBtn');
  ok(/Tap junction C/.test(await p.locator('#coach').innerText()), 'coach step 2 points at junction C');
  await tapMap(p, 0.5, 0.5);
  ok(/from e/i.test(await p.locator('#coach').innerText()), 'tapping C advances the coach');
  await p.getByRole('button', { name: /Priority from E/ }).click();
  ok(/Run.*again/.test(await p.locator('#coach').innerText()), 'choosing E advances the coach to "Run again"');
  await p.click('#run'); await p.click('#skip');
  ok(/Solved/.test(await p.locator('#result').innerText()), 'tutorial path solves level 1');
  ok(await p.locator('#nextBtn').isVisible(), 'Next level button is offered');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('rowTutorial'))) === 'done', 'tutorial completion is saved');
  await p.click('#nextBtn');
  ok(await p.locator('#briefing').isVisible() && /Detour/.test(await p.locator('#briefing').innerText()), 'Next level opens the level 2 briefing');
  await p.click('#startBtn');
  ok(await p.evaluate(() => __row.state.levelIdx) === 1, 'level 2 is loaded');
  ok((await disabledLevels(p)) === NLEV - 2, 'solving level 1 unlocked level 2 only');
  // ---- three failed tries unlock the next level ----
  for (let i = 0; i < 3; i++) { await p.click('#run'); await p.click('#skip'); await p.click('#retryBtn'); }
  ok((await disabledLevels(p)) === NLEV - 3, 'three failed attempts unlock the next level');
  // ---- level picker + briefing with real taps ----
  await p.click('#levelBtn'); await p.getByRole('button', { name: /Level 3/ }).click();
  ok(await p.locator('#briefing').isVisible() && /Sirens/.test(await p.locator('#briefing').innerText()), 'picking a level shows its briefing');
  await p.click('#startBtn');
  await p.click('#goals'); ok(await p.locator('#briefing').isVisible(), 'tapping the goals bar re-opens the briefing');
  await p.click('#startBtn');
  // ---- settings ----
  await p.click('#settingsBtn'); ok(await p.locator('#settings').isVisible(), 'settings opens');
  await p.click('#optSound'); ok(await p.evaluate(() => __row.settings.sound) === false, 'sound toggle works');
  await p.click('#optHaptics'); ok(await p.evaluate(() => __row.settings.haptics) === false, 'vibration toggle works');
  await p.keyboard.press('Escape'); ok(!(await p.locator('#settings').isVisible()), 'Escape closes settings');
  await p.reload(); await p.click('#homePlay'); await dismiss(p);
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
  ok(Object.keys(inBrowser.hashes).length === NLEV && Object.entries(inBrowser.hashes).every(([id, h]) => JSON.stringify(golden.levels[id]) === JSON.stringify(h)), `browser (Chromium) event hashes equal Node golden hashes for every campaign level (${NLEV}; baseline + reference)`);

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
    const t = await p.locator('#result').innerText();
    await p.waitForTimeout(420); // the sheet slides up for 0.28s; measure the settled layout
    const fit = await p.evaluate(() => { const r = document.getElementById('resultBody').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; });
    ok(!/\b[VBC]\d+\b/.test(f.replace(/\bFinished in \d+/, '')), `level ${i + 1}: no raw engine vehicle ids in the failure text the player reads`);
    ok(/Hint 1 of 3:/.test(f) && /Not yet/.test(f) && /Solved/.test(t) && !/Not yet/.test(t) && /3 of 3 stars/.test(t) && fit, `level ${i + 1}: failing run shows hint, reference solution earns 3 stars, result sheet fits the screen`);
    await p.keyboard.press('Escape'); // the real user path to dismiss the result sheet
  }
  const idn = await p.evaluate(() => LEVELS.map((l) => { const vi = __row.vinfo(l), names = l.vehicles.map((v) => vi[v.id].name), nums = l.vehicles.map((v) => vi[v.id].color + '|' + vi[v.id].num); return { id: l.id, unique: new Set(names).size === names.length, colors: new Set(l.vehicles.filter((v) => v.type !== 'emergency').map((v) => vi[v.id].color)).size, nums: new Set(nums).size === nums.length }; }));
  ok(idn.every((x) => x.unique), 'vehicle identity: every vehicle in every level has a unique spoken name');
  ok(idn.every((x) => x.colors <= 8), `vehicle identity: no level needs more colours than the palette has (max ${Math.max(...idn.map((x) => x.colors))} of 8)`);
  ok(idn.every((x) => x.nums), 'vehicle identity: colour + roof number is unique for every vehicle in every level');
  // accessible-list path (no canvas tapping)
  await p.evaluate(() => __row.loadLevel(1)); await p.locator('#targets summary').click();
  await p.getByRole('button', { name: 'Road A–C' }).click();
  ok(/Road A–C/.test(await p.locator('#inspector').innerText()), 'roads can be selected from the accessible list');
  await p.getByRole('button', { name: 'A→C only' }).click();
  ok(await p.evaluate(() => JSON.stringify(__row.state.ivs)) === '[{"type":"one_way","target":"AC","params":{"direction":"ab"}}]', 'one-way set via list');
  await p.getByRole('button', { name: 'Done', exact: true }).click(); ok(await p.locator('#targets').count() === 1, 'Done returns to the overview');
  await p.evaluate(() => __row.setIv('one_way', 'BD', { direction: 'ab' }));
  ok(/No slots left/.test(await p.locator('#msg').innerText()), 'over-budget change is refused with an explanation');
  // real touch on the map: junction vs road vs terminal route preview
  await p.evaluate(() => __row.loadLevel(1));
  await tapMap(p, 0.3, 0.3); ok(/Junction A/.test(await p.locator('#inspector').innerText()), 'tap on a junction selects it');
  await tapMap(p, 0.3, 0.5); ok(/Road A–C/.test(await p.locator('#inspector').innerText()), 'tap on a road selects it');
  await p.getByRole('button', { name: 'Done', exact: true }).click();
  await tapMap(p, 0.07, 0.7); ok(await p.evaluate(() => __row.state.routeFocus) === 'K1', 'tap on a start circle previews that vehicle route');
  // ---- corrupted save data is tolerated ----
  await p.evaluate(() => { localStorage.setItem('rowProgress', '{"v":2,"best":{"L001":{"stars":"x"},"L002":5},"attempts":{"L001":"y"}}'); localStorage.setItem('rowSettings', 'not json'); });
  await p.reload(); ok(await p.locator('#homePlay').isVisible(), 'corrupt saves do not break startup');
  ok(p.errs.length === 0, 'no console errors across all levels ' + JSON.stringify(p.errs));

  // ---- new screens: home, chapters, help, about, storage-blocked notice ----
  { const q = await fresh(); await q.click('#homeBtn');
    ok(await q.locator('#home').isVisible(), 'the Home button returns to Home');
    ok(/Continue · 1\. First Junction/.test((await q.locator('#homePlay').innerText()).replace(/\s+/g, ' ')) || /Play/.test(await q.locator('#homePlay').innerText()), 'Home primary action names where you are');
    await q.click('#homeLevels'); ok(await q.locator('#chapters').isVisible() && (await q.locator('#chapters .tile').count()) === NLEV && (await q.locator('#chapters h3').count()) >= 2, 'Chapters screen shows every level tile grouped under its chapter');
    ok((await q.locator('#chapters .tile:disabled').count()) === NLEV - 1, 'only level 1 is unlocked on a fresh install (tiles)');
    await q.locator('#chapters .tile').first().click(); ok(await q.locator('#briefing').isVisible() && await q.locator('#app').isVisible(), 'tapping a tile opens that level (briefing)');
    await q.click('#startBtn'); await q.click('#homeBtn'); await q.click('#homeHelp');
    ok(/Who goes first/.test(await q.locator('#help').innerText()) && /Ambulances/.test(await q.locator('#help').innerText()), 'Help screen lists the precedence rules and the ambulance rule');
    await q.keyboard.press('Escape'); ok(await q.locator('#home').isVisible(), 'Escape leaves Help for Home');
    await q.click('#homeAbout'); ok(/collects nothing/.test(await q.locator('#about').innerText()) && /Version \d+\.\d+\.\d+/.test(await q.locator('#about').innerText()), 'About screen states the data policy and the version');
    await q.click('#aboutBack'); await q.click('#homeSettings'); ok(await q.locator('#settings').isVisible(), 'Settings opens from Home'); await q.keyboard.press('Escape'); ok(await q.evaluate(() => document.activeElement && document.activeElement.id) === 'homeSettings', 'focus returns to the Settings button on Home');
    // progress shows on Home after solving
    await q.click('#homePlay'); await dismiss(q); await q.evaluate(() => { for (const iv of __row.level.referenceSolution) __row.setIv(iv.type, iv.target, iv.params); }); await q.click('#run'); await q.click('#skip'); await q.keyboard.press('Escape'); await q.click('#homeBtn');
    ok(new RegExp(`3/${NLEV * 3}`).test(await q.locator('#homeStars').innerText()), `Home shows total stars out of ${NLEV * 3} after a 3-star solve`); ok(/Continue · 2\. Detour/.test((await q.locator('#homePlay').innerText()).replace(/\s+/g, ' ')), 'Continue points to the next unsolved level');
    const blocked = await mk(); await blocked.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('blocked'); }; }); await blocked.goto(URL_);
    ok(await blocked.locator('#storageNotice').isVisible(), 'a blocked-storage browser sees an explicit "progress cannot be saved" notice'); await blocked.click('#homePlay'); ok(await blocked.locator('#howto').isVisible() || await blocked.locator('#briefing').isVisible(), 'the game is still playable when storage is blocked'); }

  // ---- Android bridge contract (what MainActivity exposes): native vibration + Back button ----
  { const c = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true }); const q = await c.newPage(); const calls = [];
    await q.exposeFunction('__nativeVibrate', (s) => calls.push(s));
    await q.addInitScript(() => { window.RowNative = { vibrate: (s) => window.__nativeVibrate(s), exit() {} }; localStorage.setItem('rowTutorial', '"done"'); });
    await q.goto(URL_); await q.waitForTimeout(200); await q.click('#homePlay');
    ok(await q.evaluate(() => window.__rowBack()) === true && !(await q.locator('#briefing').isVisible()), 'Back closes the level briefing first');
    await q.evaluate(() => __row.setIv('priority', 'C', { approach: 'sN' })); await q.waitForTimeout(100);
    ok(calls.length >= 1 && /^\d+$/.test(calls[0]), 'haptics go through window.RowNative.vibrate: ' + JSON.stringify(calls));
    await q.evaluate(() => { __row.settings.haptics = false; }); const n0 = calls.length; await q.evaluate(() => __row.setIv('priority', 'C', { approach: 'sS' })); await q.waitForTimeout(100);
    ok(calls.length === n0, 'vibration setting off silences the native bridge');
    await q.click('#settingsBtn'); ok(await q.evaluate(() => window.__rowBack()) === true && !(await q.locator('#settings').isVisible()), 'Back closes the settings sheet first');
    await q.click('#run'); ok(await q.evaluate(() => window.__rowBack()) === true && await q.evaluate(() => __row.state.anim) === null, 'Back stops playback first');
    ok(await q.evaluate(() => window.__rowBack()) === true && await q.locator('#home').isVisible(), 'Back in the game with nothing open goes to Home');
    ok(await q.evaluate(() => window.__rowBack()) === false, 'Back on Home returns false (the Android app exits)');
    await q.click('#homeHelp'); ok(await q.evaluate(() => window.__rowBack()) === true && await q.locator('#home').isVisible(), 'Back from Help returns to Home'); }

  // ---- accessibility behaviour (what automated axe checks cannot see) ----
  p = await fresh();
  const ann = async () => { await p.waitForTimeout(150); return p.locator('#announce').textContent(); }; // announcements are deliberately delayed ~40ms so repeats are re-read
  const focusId = () => p.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.className || document.activeElement.tagName));
  await p.focus('#levelBtn'); await p.keyboard.press('Enter');
  ok(await p.locator('#levelSheet').isVisible(), 'a keyboard user can open the level picker with Enter');
  ok(await p.evaluate(() => document.getElementById('levelSheet').contains(document.activeElement)), 'focus moves INTO the opened dialog');
  ok(await p.evaluate(() => document.getElementById('app').hasAttribute('inert') && document.getElementById('app').getAttribute('aria-hidden') === 'true'), 'the page behind a dialog is inert and hidden from screen readers');
  const seen = new Set(); for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); seen.add(await p.evaluate(() => document.getElementById('levelSheet').contains(document.activeElement))); }
  ok(seen.size === 1 && seen.has(true), 'Tab stays trapped inside the dialog (14 presses)');
  await p.keyboard.press('Shift+Tab'); ok(await p.evaluate(() => document.getElementById('levelSheet').contains(document.activeElement)), 'Shift+Tab also stays inside');
  await p.keyboard.press('Escape');
  ok(!(await p.locator('#levelSheet').isVisible()) && !(await p.evaluate(() => document.getElementById('app').hasAttribute('inert'))), 'Escape closes the dialog and un-inerts the page');
  ok(await focusId() === 'levelBtn', 'focus returns to the control that opened the dialog (' + await focusId() + ')');
  await p.focus('#settingsBtn'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
  ok(await focusId() === 'settingsBtn', 'focus returns to the settings button after closing settings');
  // result sheet: focus management + announcements
  await p.click('#run'); await p.click('#skip');
  ok(await p.evaluate(() => document.getElementById('result').contains(document.activeElement)), 'focus moves into the result dialog');
  ok(/Not yet\./.test(await ann()) && /Hint 1 of 3/.test(await ann()), 'screen-reader live region announces the failed result and the hint');
  await p.keyboard.press('Escape'); ok(!(await p.locator('#result').isVisible()), 'Escape closes the result dialog (Adjust rules)');
  await p.evaluate(() => { __row.state.ivs = []; for (const iv of __row.level.referenceSolution) __row.setIv(iv.type, iv.target, iv.params); });
  ok(/Priority set at junction C/.test(await ann()), 'changing a rule is announced in words');
  await p.click('#run'); await p.click('#skip'); ok(/Solved with 3 of 3 stars/.test(await ann()), 'success is announced');
  await p.keyboard.press('Escape');
  ok(await p.locator('main h1').count() === 1 && await p.locator('main').count() === 1, 'one main landmark with one level-one heading');
  ok(await p.evaluate(() => { const b = document.getElementById('levelBtn'); const t = b.innerText.replace(/[^A-Za-z0-9 .]/g, ''); return t.includes(String(__row.state.levelIdx + 1)) ; }), 'level button visible text is part of its accessible name');
  // welcome overlay is a modal too
  const wf = await mk(); await wf.goto(URL_); await wf.click('#homePlay');
  ok(await wf.evaluate(() => document.getElementById('howto').contains(document.activeElement)) && await wf.evaluate(() => document.getElementById('app').hasAttribute('inert')), 'welcome overlay takes focus and makes the page inert');
  await wf.click('#gotit'); ok(!(await wf.evaluate(() => document.getElementById('app').hasAttribute('inert'))), 'page is interactive again after the welcome overlay');

  // ---- reduced motion ----
  p = await fresh({ reducedMotion: 'reduce' });
  await p.click('#run'); await p.waitForTimeout(700);
  ok(await p.evaluate(() => __row.state.anim.t) === 0, 'reduced motion: run starts paused');
  const rm = await mk({ reducedMotion: 'reduce' }); await rm.addInitScript(() => localStorage.removeItem('rowTutorial')); await rm.goto(URL_); await rm.click('#homePlay'); await rm.click('#gotit'); await rm.waitForTimeout(400);
  const a1 = await rm.evaluate(() => { const c = document.getElementById('map'); return c.toDataURL().length + ':' + [...document.getElementById('map').getContext('2d').getImageData(0, 0, 40, 40).data].join('').length; });
  await rm.waitForTimeout(700); const a2 = await rm.evaluate(() => { const c = document.getElementById('map'); return c.toDataURL().length + ':' + [...document.getElementById('map').getContext('2d').getImageData(0, 0, 40, 40).data].join('').length; });
  ok(a1 === a2, 'reduced motion: the tutorial highlight ring is static (canvas unchanged over time)');
  ok(await rm.evaluate(() => getComputedStyle(document.getElementById('run')).animationName === 'none'), 'reduced motion: the glowing Run button animation is off');

  // ---- mobile layouts: the whole game is ONE screen in portrait; map beside the panel in landscape ----
  for (const [name, w, h] of [['320x568', 320, 568], ['360x640', 360, 640], ['360x740', 360, 740], ['412x915', 412, 915], ['768x1024', 768, 1024], ['844x390 landscape', 844, 390], ['1280x720', 1280, 720]]) {
    p = await fresh({ viewport: { width: w, height: h } });
    for (const lvl of [0, 6, 9, 11]) { // L001, L005 (signals), L010 (crisis), L016 (city exam)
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
  await p.evaluate(() => __row.loadLevel(6)); await tapMap(p, 0.3, 0.3); // campaign level 7 = Fair Share (signal)
  const vis = await p.evaluate(() => { const i = document.getElementById('inspector').getBoundingClientRect(), last = [...document.querySelectorAll('#sigF button')].pop().getBoundingClientRect(), first = document.querySelector('#sigP button').getBoundingClientRect(), mapW = document.getElementById('map').getBoundingClientRect().width; return { lastIn: last.bottom <= i.bottom + 1 && last.top >= i.top, firstIn: first.top >= i.top, mapW }; });
  ok(vis.lastIn && vis.firstIn, '360x640 L5: signal panel (phase length + green-first) fully visible without scrolling');
  ok(vis.mapW >= 220, `360x640 L5: map still >= 220px with the signal panel open (${Math.round(vis.mapW)})`);
  // sheets fit small screens and can scroll
  p = await fresh({ viewport: { width: 320, height: 568 } });
  await p.click('#levelBtn'); await p.waitForTimeout(420); const sh = await p.evaluate(() => { const r = document.querySelector('#levelSheet .box').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; });
  ok(sh, '320x568: level picker sheet fits the screen');
  // old Android System WebViews (Chromium < 99) have no canvas roundRect: the board must still draw (art.js fallback)
  { const q = await mk(); await q.addInitScript(() => { delete CanvasRenderingContext2D.prototype.roundRect; }); await q.addInitScript(TUT_DONE); await q.goto(URL_); await q.click('#homePlay'); await dismiss(q);
    const drawn = await q.evaluate(() => { const cv = document.getElementById('map'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let opaque = 0, colours = new Set(); for (let i = 0; i < d.length; i += 4 * 97) { if (d[i + 3] > 200) { opaque++; colours.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); } } return { opaque, colours: colours.size }; });
    ok(drawn.opaque > 500 && drawn.colours >= 8 && q.errs.length === 0, `compat: board still draws without native canvas roundRect (${drawn.colours} colours, errors: ${q.errs.length})`); }
  await b.close();
  console.log(failed ? `\n${failed} CHECK(S) FAILED` : '\nALL CHECKS PASSED'); process.exit(failed ? 1 : 0);
})();
