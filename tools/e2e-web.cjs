// Optional end-to-end check (not part of npm test: needs Playwright + Chromium, which are not dependencies).
// usage: NODE_PATH=$(npm root -g) node tools/e2e-web.cjs   (after npm run build:web)
const path = require('path'); const URL_ = 'file://' + path.resolve(__dirname, '../web/index.html');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(URL_);
  console.log('howto visible first run:', await p.locator('#howto').isVisible());
  await p.click('#gotit'); console.log('howto hidden after dismiss:', !(await p.locator('#howto').isVisible()));
  
  const N = await p.locator('#levels button').count();
  for (let i = 0; i < N; i++) {
    await p.locator('#levels button').nth(i).click();
    // failing run first: hint must show
    await p.click('#run'); await p.click('#skip');
    const failTxt = await p.locator('#result').innerText();
    const hinted = /Hint:/.test(failTxt) && /Not yet/.test(failTxt);
    // apply reference solution via the same setIv the buttons call
    await p.evaluate(() => { __row.state.ivs = []; for (const iv of __row.level.referenceSolution) __row.setIv(iv.type, iv.target, iv.params); });
    await p.click('#run'); await p.click('#skip');
    const t = (await p.locator('#result').innerText()).split('\n')[0];
    console.log(`L${i + 1}: fail shows hint=${hinted}; reference ->`, t, '| ivs', await p.evaluate(() => __row.state.ivs.length));
  }
  console.log('progress', await p.evaluate(() => localStorage.getItem('rowProgress')));
  // real touch: L2 tap road AC and pick "A→C only"
  await p.locator('#levels button').nth(1).click();
  await p.evaluate(() => { __row.state.ivs = []; });
  const box = await p.locator('#map').boundingBox();
  const W = box.width; // layout A(.3,.3) C(.3,.7): midpoint (.3,.5)
  await p.touchscreen.tap(box.x + W * 0.3, box.y + W * 0.5);
  console.log('inspector:', (await p.locator('#inspector').innerText()).replace(/\n/g, ' | ').slice(0, 120));
  await p.getByRole('button', { name: 'A→C only' }).click();
  console.log('ivs after tap:', JSON.stringify(await p.evaluate(() => __row.state.ivs)));
  // over budget message
  await p.evaluate(() => __row.setIv('one_way', 'BD', { direction: 'ab' }));
  console.log('msg:', await p.locator('#msg').innerText());
  // junction with no priority available on L2
  await p.touchscreen.tap(box.x + W * 0.3, box.y + W * 0.3);
  console.log('junction on L2:', (await p.locator('#inspector').innerText()).replace(/\n/g, ' | '));
  console.log('errors:', JSON.stringify(errs));
  // reduced motion
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const q = await c2.newPage(); await q.goto(URL_); await q.click('#run'); await q.waitForTimeout(800);
  console.log('reduced-motion t after 0.8s (should be 0):', await q.evaluate(() => __row.state.anim.t), 'msg:', await q.locator('#msg').innerText());
  await b.close();
})();
