// Automated accessibility audit (axe-core, WCAG 2.2 AA tags) of every screen/state of the game.
// Not part of npm test (needs Playwright + axe-core, which are not dependencies). CI installs both with --no-save.
// usage: NODE_PATH=$(npm root -g) node tools/a11y-check.cjs      Exits non-zero on any serious/critical violation.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
let axeSrc; for (const dir of (process.env.NODE_PATH || '').split(':').concat([process.cwd() + '/node_modules'])) { try { axeSrc = fs.readFileSync(path.join(dir, 'axe-core', 'axe.min.js'), 'utf8'); break; } catch (e) {} }
if (!axeSrc) { console.error('axe-core not found (npm i --no-save axe-core, or set NODE_PATH)'); process.exit(2); }
const URL_ = 'file://' + path.resolve(__dirname, '../web/index.html');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
let blocking = 0, total = 0;
(async () => {
  const b = await chromium.launch();
  const mk = async (opts = {}) => { const c = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, ...opts }); const p = await c.newPage(); await p.addInitScript(() => { try { if (!localStorage.getItem('rowTutorial') && !window.__keepFresh) localStorage.setItem('rowTutorial', '"done"'); } catch (e) {} }); return p; };
  async function audit(p, name) {
    await p.waitForTimeout(450); // sheets fade/slide in for 0.28s: audit the settled state the user actually sees, not a half-transparent frame
    await p.evaluate(axeSrc);
    const r = await p.evaluate(async (tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    total++;
    const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)), minor = r.violations.filter((v) => !['serious', 'critical'].includes(v.impact));
    console.log(`${bad.length ? 'FAIL' : 'PASS'} ${name}: ${r.passes.length} rules passed, ${bad.length} serious/critical, ${minor.length} minor/moderate`);
    for (const v of bad.concat(minor)) console.log(`   [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} node(s)) e.g. ${v.nodes[0].target.join(' ')} - ${(v.nodes[0].failureSummary || '').split('\n')[1] || ''}`);
    blocking += bad.length;
  }
  let p = await mk(); await p.goto(URL_); await p.waitForTimeout(200); await audit(p, 'home');
  await p.click('#homeLevels'); await audit(p, 'chapters / level select'); await p.click('#chBack');
  await p.click('#homeHelp'); await audit(p, 'help: how the rules work'); await p.click('#helpBack');
  await p.click('#homeAbout'); await audit(p, 'about & privacy'); await p.click('#aboutBack');
  await p.click('#homePlay'); await audit(p, 'level briefing sheet'); await p.click('#startBtn'); await audit(p, 'level screen (idle)');
  await p.click('#levelBtn'); await audit(p, 'level picker sheet'); await p.click('#closeLevels');
  await p.click('#settingsBtn'); await audit(p, 'settings sheet'); await p.click('#closeSettings');
  await p.evaluate(() => __row.loadLevel(4)); const bx = await p.locator('#map').boundingBox();
  await p.touchscreen.tap(bx.x + bx.width * 0.3, bx.y + bx.height * 0.3); await audit(p, 'signal + priority rule panel');
  await p.evaluate(() => __row.loadLevel(1)); await p.locator('#targets summary').click(); await audit(p, 'level 2 with list expanded');
  await p.click('#run'); await audit(p, 'simulation running (playback bar)'); await p.click('#skip'); await p.waitForTimeout(300); await audit(p, 'result sheet (failure + hint)');
  await p.click('#retryBtn'); await p.evaluate(() => { for (const iv of __row.level.referenceSolution) __row.setIv(iv.type, iv.target, iv.params); }); await p.click('#run'); await p.click('#skip'); await audit(p, 'result sheet (success)');
  p = await mk(); await p.addInitScript(() => { window.__keepFresh = true; localStorage.removeItem('rowTutorial'); }); await p.goto(URL_); await p.click('#homePlay'); await audit(p, 'welcome / first launch');
  await p.click('#gotit'); await audit(p, 'guided tutorial (coach visible)');
  p = await mk({ viewport: { width: 844, height: 390 } }); await p.goto(URL_); await audit(p, 'home (landscape)'); await p.click('#homePlay'); await p.click('#startBtn'); await audit(p, 'landscape layout');
  await b.close();
  console.log(blocking ? `\n${blocking} SERIOUS/CRITICAL VIOLATION(S) across ${total} states` : `\nNo serious/critical violations across ${total} states`); process.exit(blocking ? 1 : 0);
})();
