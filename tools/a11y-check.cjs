// Automated accessibility audit (axe-core, WCAG 2.2 AA tags) of every screen/state of the portrait-first game.
// Not part of npm test (needs Playwright + axe-core, which are not dependencies). CI installs both with --no-save.
// usage: NODE_PATH=$(npm root -g) node tools/a11y-check.cjs      Exits non-zero on any serious/critical violation.
// Automated scans do NOT replace manual keyboard / screen-reader review (docs/ACCESSIBILITY.md lists what is still manual).
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
let axeSrc; for (const dir of (process.env.NODE_PATH || '').split(':').concat([process.cwd() + '/node_modules'])) { try { axeSrc = fs.readFileSync(path.join(dir, 'axe-core', 'axe.min.js'), 'utf8'); break; } catch (e) {} }
if (!axeSrc) { console.error('axe-core not found (npm i --no-save axe-core, or set NODE_PATH)'); process.exit(2); }
const URL_ = 'file://' + path.resolve(__dirname, '../web/index.html');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
let blocking = 0, total = 0;
(async () => {
  const b = await chromium.launch();
  const mk = async (opts = {}, tut = true) => { const c = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, ...{ ...opts, splash: undefined } }); const p = await c.newPage(); await p.addInitScript(([keepSplash, tutDone]) => { try { if (!keepSplash) sessionStorage.setItem('rowSplash', '1'); localStorage.setItem('rowIntro', '"done"'); if (tutDone) localStorage.setItem('rowTutorial', '"done"'); } catch (e) {} }, [!!opts.splash, tut]); return p; };
  async function audit(p, name) {
    await p.waitForTimeout(250);
    await p.evaluate(axeSrc);
    const r = await p.evaluate(async (tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    total++;
    const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)), minor = r.violations.filter((v) => !['serious', 'critical'].includes(v.impact));
    console.log(`${bad.length ? 'FAIL' : 'PASS'} ${name}: ${r.passes.length} rules passed, ${bad.length} serious/critical, ${minor.length} minor/moderate`);
    for (const v of bad.concat(minor)) console.log(`   [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} node(s)) e.g. ${v.nodes[0].target.join(' ')} - ${(v.nodes[0].failureSummary || '').split('\n')[1] || ''}`);
    blocking += bad.length;
  }
  const open = async (p, k) => { await p.evaluate((i) => __row.openBriefing(i), k); };
  let p = await mk({ splash: true }); await p.goto(URL_); await p.waitForSelector('#splash', { state: 'visible' }); await p.waitForFunction(() => document.getAnimations().every((an) => an.playState !== 'running')); await audit(p, 'studio opening screen (settled, after the fade-in)'); await p.tap('#splashSkip'); await p.context().close();
  p = await mk(); await p.goto(URL_); await p.waitForSelector('#homePlay'); await audit(p, 'home');
  await p.tap('#homeHelp'); await p.tap('#helpIntro'); await audit(p, 'how this game works (intro)'); await p.tap('#introBack'); await p.tap('#helpBack');
  await p.tap('#homeLevels'); await audit(p, 'campaign'); await p.tap('#campBack');
  await p.tap('#homeHelp'); await audit(p, 'how to play'); await p.tap('#helpBack');
  await p.tap('#homeSettings'); await audit(p, 'settings dialog'); await p.tap('#optAbout'); await audit(p, 'about and privacy'); await p.tap('#aboutBack');
  await open(p, 6); await audit(p, 'level briefing (level 7)'); await p.tap('#startBtn'); await audit(p, 'planning (idle)');
  await p.tap('#tool-signal'); await audit(p, 'planning: choosing a target');
  await p.getByRole('button', { name: 'Junction A', exact: true }).tap(); await audit(p, 'configuration sheet (signal, nothing chosen)');
  await p.getByRole('radio', { name: '1 step', exact: true }).tap(); await p.getByRole('radio', { name: 'Vertical roads', exact: true }).tap(); await audit(p, 'configuration sheet (signal, complete)');
  await p.tap('#cfgApply'); await audit(p, 'planning with an applied change');
  await p.locator('#boardText summary').tap(); await audit(p, 'board as text expanded');
  await p.tap('#run'); await p.waitForTimeout(500); await audit(p, 'simulation running');
  await p.tap('#skip'); await audit(p, 'result: success');
  await p.tap('#retryBtn'); await p.getByRole('button', { name: /Remove Signal/ }).tap(); await p.tap('#run'); await p.tap('#skip'); await audit(p, 'result: plan failed');
  await p.context().close();
  p = await mk({}, false); await p.goto(URL_); await p.tap('#homePlay'); await p.tap('#startBtn'); await audit(p, 'guided tutorial (banner visible, Run highlighted)');
  await p.context().close();
  p = await mk({ viewport: { width: 844, height: 390 } }); await p.goto(URL_); await audit(p, 'home (landscape)'); await open(p, 11); await p.tap('#startBtn'); await audit(p, 'planning (landscape, level 12)');
  await p.context().close();
  p = await mk({ viewport: { width: 180, height: 400 }, deviceScaleFactor: 1 }); await p.goto(URL_); await p.waitForSelector('#homePlay'); await open(p, 0); await p.tap('#startBtn'); await audit(p, 'planning at 200% text/zoom equivalent (180 CSS px wide)');
  await b.close();
  console.log(blocking ? `\n${blocking} SERIOUS/CRITICAL VIOLATION(S) across ${total} states` : `\nNo serious/critical violations across ${total} states`); process.exit(blocking ? 1 : 0);
})();
