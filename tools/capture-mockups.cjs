// Captures the 8 portrait screens from the REAL implementation at 360x800 (so the mockups cannot drift from the product).
// usage: NODE_PATH=$(npm root -g) node tools/capture-mockups.cjs
const { chromium } = require('playwright'); const path = require('path');
const URL_ = 'file://' + path.resolve(__dirname, '../web/index.html'), OUT = path.resolve(__dirname, '../docs/mockups');
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, hasTouch: true }); const p = await c.newPage();
  const shot = async (n) => { await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/${n}.png` }); console.log('wrote', n); };
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('rowTutorial', '"done"'); localStorage.setItem('rowIntro', '"done"'); sessionStorage.setItem('rowSplash', '1'); } });
  await p.goto(URL_); await p.waitForSelector('#homePlay'); await shot('01-home');
  await p.tap('#homeHelp'); await p.tap('#helpIntro'); await shot('00b-intro'); await p.tap('#introBack'); await p.tap('#helpBack');
  await p.tap('#homeLevels'); await shot('02-campaign');
  await p.evaluate(() => __row.openBriefing(6)); await shot('03-briefing');
  await p.tap('#startBtn'); await shot('04-gameplay-planning');
  await p.tap('#tool-signal'); await p.getByRole('button', { name: 'Junction A', exact: true }).tap();
  await p.getByRole('radio', { name: '2 steps', exact: true }).tap(); await p.getByRole('radio', { name: 'Horizontal roads', exact: true }).tap(); await shot('05-intervention-configuration');
  await p.tap('#cfgApply'); await p.tap('#run'); await p.waitForTimeout(700); await shot('06-simulation-running');
  await p.tap('#skip'); await shot('07-result-success');
  await p.tap('#retryBtn'); await p.getByRole('button', { name: /Remove Signal/ }).tap(); await p.tap('#run'); await p.tap('#skip'); await shot('08-result-failed');
  await b.close();
})();
