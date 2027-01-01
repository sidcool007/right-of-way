// Screenshot evidence for the brief's viewport matrix: Planning and the configuration sheet at every required size, taken from the real build.
// usage: NODE_PATH=$(npm root -g) node tools/capture-evidence.cjs
const { chromium } = require('playwright'); const path = require('path');
const URL_ = 'file://' + path.resolve(__dirname, '../web/index.html'), OUT = path.resolve(__dirname, '../docs/evidence/viewports');
const SIZES = [[360, 800], [375, 812], [390, 844], [412, 915], [430, 932], [667, 375], [844, 390]];
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of SIZES) {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 }); const p = await c.newPage();
    await p.addInitScript(() => { localStorage.setItem('rowTutorial', '"done"'); localStorage.setItem('rowIntro', '"done"'); sessionStorage.setItem('rowSplash', '1'); });
    await p.goto(URL_); await p.waitForSelector('#homePlay');
    await p.evaluate(() => __row.openBriefing(11)); await p.tap('#startBtn'); await p.waitForTimeout(250);
    await p.screenshot({ path: `${OUT}/${w}x${h}-planning-L12.png` });
    await p.tap('#tool-signal'); await p.getByRole('button', { name: 'Junction B', exact: true }).tap(); await p.getByRole('radio', { name: '2 steps', exact: true }).tap(); await p.waitForTimeout(350);
    await p.screenshot({ path: `${OUT}/${w}x${h}-sheet-signal.png` });
    console.log('wrote', `${w}x${h}`); await c.close();
  }
  await b.close();
})();
