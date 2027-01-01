// Persistence check (Phase 7): junk/legacy saves, schema v3 migration, personal-best storage + replay, storage-full reporting.
// usage: NODE_PATH=$(npm root -g) node tools/persistence-check.cjs
const { chromium } = require('playwright'); let f = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) f++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 360, height: 740 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const url = 'file://' + require('path').resolve(__dirname, '../web/index.html');
  // 1. garbage saves must not crash and must fall back to empty progress
  await p.goto(url); await p.evaluate(() => localStorage.setItem('rowTutorial', '"done"'));
  // find the save key from the source
  const key = await p.evaluate(() => (document.documentElement.innerHTML.match(/SAVE_KEY = '([^']+)'/) || [])[1]);
  ok(!!key, 'save key found: ' + key);
  for (const junk of ['{not json', '[]', '{"v":99}', '{"v":3,"best":{"L001":{"stars":9}}}', '{"v":3,"best":{"L001":{"stars":2,"changes":1,"ivs":[{"type":"evil"}]}}}', 'null']) {
    await p.evaluate(([k, j]) => localStorage.setItem(k, j), [key, junk]); await p.reload(); await p.waitForSelector('#homePlay');
    const best = await p.evaluate(() => JSON.stringify(__row.state.progress.best));
    ok(best === '{}' || /"L001":\{"stars":2,"changes":1\}/.test(best), 'junk save tolerated: ' + junk.slice(0, 40) + ' -> ' + best);
  }
  // 2. v2 migration keeps stars
  await p.evaluate(([k]) => localStorage.setItem(k, JSON.stringify({ v: 2, best: { L001: { stars: 3, changes: 1 } }, attempts: { L002: 2 } })), [key]); await p.reload(); await p.waitForSelector('#homePlay');
  ok((await p.evaluate(() => __row.state.progress.best.L001.stars)) === 3 && (await p.evaluate(() => __row.state.progress.v)) === 3, 'v2 save migrates to v3 with stars intact');
  // 3. solve L001 with 1 change, then worse run, check personal best persists + load best works
  await p.evaluate(([k]) => localStorage.removeItem(k), [key]); await p.reload(); await p.waitForSelector('#homePlay'); await p.click('#homePlay'); const sb = p.locator('#startBtn'); if (await sb.count() && await sb.isVisible()) await sb.click();
  await p.evaluate(() => { __row.loadLevel(0); for (const iv of __row.level.referenceSolution) __row.setIv(iv.type, iv.target, iv.params); });
  await p.click('#run'); await p.click('#skip'); await p.waitForTimeout(300);
  const stored = await p.evaluate(([k]) => JSON.parse(localStorage.getItem(k)), [key]);
  ok(stored.v === 3 && stored.best.L001.stars === 3 && Array.isArray(stored.best.L001.ivs) && stored.best.L001.ivs.length >= 1, 'best solution stored with its interventions');
  ok(/Personal best:[\s\S]*3 of 3 stars/.test(await p.locator('#result').innerText()), 'result sheet shows personal best');
  await p.keyboard.press('Escape'); await p.evaluate(() => { __row.loadLevel(0); }); // clear the plan
  await p.evaluate(() => { __row.state.ivs.length = 0; }); await p.click('#run'); await p.click('#skip'); await p.waitForTimeout(300);
  const lb = p.locator('#loadBest'); ok(await lb.count() === 1, 'worse run offers "Load my best solution"');
  ok(/did not beat it|Personal best/.test(await p.locator('#result').innerText()), 'worse run shows it did not beat the best');
  await lb.click(); await p.waitForTimeout(200);
  ok((await p.evaluate(() => __row.state.ivs.length)) >= 1, 'loading best restores the saved interventions');
  await p.click('#run'); await p.click('#skip'); await p.waitForTimeout(300); ok(/3 of 3 stars/.test(await p.locator('#result').innerText()), 'replaying the loaded best gives 3 stars again');
  // 4. storage full: setItem throws -> notice, no crash
  await p.keyboard.press('Escape'); await p.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); }; });
  await p.evaluate(() => { __row.loadLevel(1); __row.state.ivs.length = 0; for (const iv of __row.level.referenceSolution) __row.setIv(iv.type, iv.target, iv.params); }); await p.click('#run'); await p.click('#skip'); await p.waitForTimeout(300);
  ok(/Couldn't save/.test(await p.locator('body').innerText()), 'failed save is reported to the player');
  ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await b.close(); process.exit(f ? 1 : 0);
})();
