// Save/migration integrity check (brief section 13): current and every supported old save version, corrupt/partial/unknown-field/newer-version saves,
// idempotent migration, non-destructive recovery (the original is kept and the player is told), personal best, and storage failure.
// usage: NODE_PATH=$(npm root -g) node tools/persistence-check.cjs
const { chromium } = require('playwright'); const path = require('path');
let f = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) f++; };
let url = 'file://' + path.resolve(__dirname, '../web/index.html'); // replaced by the local http server (file:// drops localStorage writes followed by a reload)
const KEY = 'rowProgress', BK = 'rowProgressBackup';
(async () => {
  const srv = await require('./static-server.cjs').start(); url = srv.url;
  const b = await chromium.launch();
  const page = async (seed) => { const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true }); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); await p.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('rowTutorial', '"done"'); localStorage.setItem('rowIntro', '"done"'); sessionStorage.setItem('rowSplash', '1'); if (v !== null) localStorage.setItem(k, v); } }, [KEY, seed]); await p.goto(url); await p.waitForSelector('#homePlay'); return p; };
  const best = (p) => p.evaluate(() => JSON.stringify(__row.state.progress.best));
  const notice = async (p) => (await p.locator('#saveNotice').isVisible()) ? (await p.locator('#saveNotice').innerText()) : '';

  // ---- unreadable saves: never a silent reset ----
  for (const [name, raw] of [['corrupted JSON', '{not json'], ['truncated JSON', '{"v":3,"best":{"L001":{"stars":3,'], ['an array', '[]'], ['a number', '7'], ['a string', '"x"'], ['null', 'null'], ['missing version', '{"best":{}}'], ['version 0', '{"v":0,"best":{}}'], ['version as text', '{"v":"3","best":{}}'], ['empty string', '']]) {
    const p = await page(raw); const nt = await notice(p), bk = await p.evaluate((k) => localStorage.getItem(k), BK);
    ok((await best(p)) === '{}' && p.errs.length === 0, `${name}: the app starts (no crash) with empty progress`);
    ok(bk === raw && /could not be read/.test(nt), `${name}: the ORIGINAL is kept as a backup and the player is told (${nt.slice(0, 42)}...)`);
    await p.context().close();
  }
  // ---- newer version ----
  let p = await page('{"v":4,"best":{"L001":{"stars":3,"changes":1}}}');
  ok((await best(p)) === '{}' && /newer version/.test(await notice(p)) && (await p.evaluate((k) => localStorage.getItem(k), BK)) === '{"v":4,"best":{"L001":{"stars":3,"changes":1}}}', 'newer save version: kept as a backup, not interpreted, player told'); await p.context().close();
  // ---- partial saves keep what is valid ----
  p = await page(JSON.stringify({ v: 3, best: { L001: { stars: 3, changes: 1 }, L002: { stars: 9 }, L004: 'x', L005: { stars: 2, changes: 1, ivs: [{ type: 'evil' }] } }, attempts: { L001: 2, L002: -1, L004: 'n' } }));
  const pb = JSON.parse(await best(p));
  ok(pb.L001 && pb.L001.stars === 3 && pb.L005 && pb.L005.stars === 2 && !pb.L005.ivs && !pb.L002 && !pb.L004, 'partial save: valid entries are kept, invalid ones skipped, a malformed stored plan is dropped but its stars survive');
  ok(/skipped/.test(await notice(p)) && !!(await p.evaluate((k) => localStorage.getItem(k), BK)), 'partial save: the player is told and the original is kept'); await p.context().close();
  // ---- unknown fields are ignored, known data kept ----
  p = await page(JSON.stringify({ v: 3, best: { L001: { stars: 2, changes: 1, future: 'x' } }, attempts: {}, theme: 'dark', extra: [1, 2] }));
  ok(JSON.parse(await best(p)).L001.stars === 2 && (await notice(p)) === '' && (await p.evaluate((k) => localStorage.getItem(k), BK)) === null, 'unknown fields: ignored without noise, nothing lost, no backup needed'); await p.context().close();
  // ---- supported old versions migrate deterministically and idempotently ----
  const V1 = JSON.stringify({ v: 1, best: { L001: { stars: 3, changes: 1 }, L002: { stars: 1, changes: 1 } } });
  const V2 = JSON.stringify({ v: 2, best: { L001: { stars: 3, changes: 1 } }, attempts: { L002: 2 } });
  const V3 = JSON.stringify({ v: 3, best: { L001: { stars: 3, changes: 1 } }, attempts: { L002: 2 } });
  for (const [name, raw] of [['v1', V1], ['v2', V2], ['v3 (current)', V3]]) {
    p = await page(raw); const first = await p.evaluate(() => JSON.stringify(__row.state.progress));
    ok(JSON.parse(first).v === 3 && JSON.parse(first).best.L001.stars === 3 && (await notice(p)) === '', `${name}: loads as schema v3 with stars intact, no notice`);
    await p.evaluate(() => { localStorage.setItem('rowProgress', JSON.stringify(__row.state.progress)); }); // persist the migrated form
    await p.reload(); await p.waitForSelector('#homePlay'); const second = await p.evaluate(() => JSON.stringify(__row.state.progress));
    ok(first === second, `${name}: migration is idempotent (load, save, load gives identical progress)`);
    await p.evaluate(() => { localStorage.setItem('rowProgress', JSON.stringify(__row.state.progress)); }); await p.reload(); await p.waitForSelector('#homePlay');
    ok(second === (await p.evaluate(() => JSON.stringify(__row.state.progress))), `${name}: a second save/load cycle is stable`); await p.context().close();
  }
  ok(JSON.parse(await (async () => { const q = await page(V1); const r = await q.evaluate(() => JSON.stringify(__row.state.progress.attempts)); await q.context().close(); return r; })()) !== null, 'v1 has no attempts field: migration supplies an empty one');

  // ---- personal best (new UI: plan header button) and the full play loop through real taps ----
  p = await page(null); await p.evaluate(() => __row.openBriefing(0)); await p.tap('#startBtn');
  const build = async () => { await p.tap('#tool-priority'); await p.getByRole('button', { name: 'Junction C', exact: true }).tap(); await p.getByRole('radio', { name: 'The road from E', exact: true }).tap(); await p.tap('#cfgApply'); };
  await build(); await p.tap('#run'); await p.tap('#skip'); await p.waitForTimeout(150);
  const stored = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  ok(stored.v === 3 && stored.best.L001.stars === 3 && stored.best.L001.ivs.length === 1 && stored.best.L001.changes === 1, 'solving a level stores the best result with its plan (schema v3)');
  ok(/3 of 3 stars/.test(await p.locator('#resultBody').innerText()), 'the result reports what was stored');
  await p.tap('#retryBtn'); await p.getByRole('button', { name: /Remove Priority/ }).tap();
  ok(await p.locator('#loadBest').isVisible() && /Load my best plan/.test(await p.locator('#loadBest').innerText()), 'with an empty plan the saved best can be loaded ("Load my best plan")');
  await p.tap('#loadBest'); await p.waitForTimeout(80);
  ok((await p.evaluate(() => __row.state.ivs.length)) === 1 && !(await p.locator('#loadBest').isVisible()), 'loading the best plan restores it and the button hides (it never runs the plan by itself)');
  await p.tap('#run'); await p.tap('#skip'); await p.waitForTimeout(100);
  ok(/3 of 3 stars/.test(await p.locator('#resultBody').innerText()), 'the loaded best plan replays to 3 stars');
  await p.tap('#levelsBtn'); ok(/Completed - best 3 of 3 stars, 1 change/.test(await p.locator('.lrow').first().innerText()), 'the Campaign shows the persisted best');
  // a worse plan never overwrites a better best
  await p.locator('.lrow').first().tap(); await p.tap('#startBtn'); await p.tap('#run'); await p.tap('#skip'); await p.waitForTimeout(100);
  ok(JSON.parse(await best(p)).L001.stars === 3, 'a failed attempt never overwrites the stored best');
  ok(p.errs.length === 0, 'no page errors in the play loop ' + JSON.stringify(p.errs)); await p.context().close();

  // ---- storage full or blocked at save time ----
  p = await page(null); await p.evaluate(() => __row.openBriefing(0)); await p.tap('#startBtn'); await build();
  await p.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); }; });
  await p.tap('#run'); await p.tap('#skip'); await p.waitForTimeout(150);
  ok(/SUCCESS/.test(await p.locator('#resultBody').innerText()), 'storage failure: the result is still shown (play continues)');
  await p.tap('#retryBtn'); ok(/Couldn't save your progress/.test(await p.locator('#msg').innerText()) && await p.locator('#run').isEnabled(), "storage failure: the player is told in the game screen and can keep playing (Run stays enabled)");
  await p.evaluate(() => __row.showView('home')); ok(await p.locator('#storageNotice').isVisible(), 'storage failure: Home explains that progress is not being saved');
  ok(p.errs.length === 0, 'storage failure: no page errors ' + JSON.stringify(p.errs)); await p.context().close();

  await b.close(); await srv.close(); console.log(`\n${n - f} passed, ${f} failed`); process.exit(f ? 1 : 0);
})();
