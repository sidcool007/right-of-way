// Browser performance + stability check (Phase 7) under a 4x CPU throttle (rough stand-in for a mid-range phone).
// usage: NODE_PATH=$(npm root -g) node tools/stability-check.cjs      Fails if a budget in docs/PERFORMANCE.md is exceeded.
const { chromium } = require('playwright'); const path = require('path');
const URL_ = 'file://' + path.resolve(__dirname, '../web/index.html');
const BUDGET = { startupMs: 1500, frameP95Ms: 34, frameMaxMs: 120, heapGrowthMB: 15, restarts: 150 };
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
(async () => {
  const b = await chromium.launch({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => localStorage.setItem('rowTutorial', '"done"'));
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // startup (throttled)
  const t0 = Date.now(); await p.goto(URL_, { waitUntil: 'load' }); await p.waitForSelector('#homePlay'); const startup = Date.now() - t0;
  console.log(`  startup to interactive Home (4x CPU throttle): ${startup} ms`);
  ok(startup <= BUDGET.startupMs, `startup ${startup} ms <= ${BUDGET.startupMs} ms`);
  await p.click('#homePlay'); await p.click('#startBtn');
  // frame times while animating the busiest board (L016 with its solution), x3 runs
  await p.evaluate(() => __row.loadLevel(11)); await p.evaluate(() => { for (const iv of __row.level.referenceSolution) __row.setIv(iv.type, iv.target, iv.params); });
  const frames = [];
  for (let run = -1; run < 3; run++) { // run -1 is an unmeasured warm-up (JIT, font and layer caches), as in any frame-time benchmark
    await p.evaluate(() => { window.__ft = []; let last = performance.now(); const f = (t) => { window.__ft.push(t - last); last = t; if (window.__ftOn) requestAnimationFrame(f); }; window.__ftOn = true; requestAnimationFrame(f); });
    await p.click('#run'); await p.waitForFunction(() => !__row.state.anim || __row.state.anim.finished || (document.getElementById('result').style.display === 'flex'), null, { timeout: 60000, polling: 100 }); // not per-frame polling: the observer must not add work to the frames being measured
    const got = await p.evaluate(() => { window.__ftOn = false; return window.__ft.slice(2); }); if (run >= 0) frames.push(...got); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  }
  const sorted = frames.slice().sort((x, y) => x - y), p50 = sorted[Math.floor(sorted.length * 0.5)], p95 = sorted[Math.floor(sorted.length * 0.95)], mx = sorted[sorted.length - 1];
  console.log(`  animation frame time at 4x throttle over ${frames.length} frames: p50 ${p50.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, max ${mx.toFixed(1)} ms`);
  ok(frames.length > 60, `enough frames sampled (${frames.length})`);
  ok(p95 <= BUDGET.frameP95Ms, `p95 frame time ${p95.toFixed(1)} ms <= ${BUDGET.frameP95Ms} ms (≈30 fps floor on a throttled CPU)`);
  ok(mx <= BUDGET.frameMaxMs, `worst frame ${mx.toFixed(1)} ms <= ${BUDGET.frameMaxMs} ms`);
  // direct draw() cost (the part of a frame our code controls), busiest board, mid-animation state, at 4x throttle
  await p.click('#run'); await p.waitForTimeout(1500);
  const drawMs = await p.evaluate(() => { const t = performance.now(); for (let i = 0; i < 200; i++) __row.draw(); return (performance.now() - t) / 200; });
  console.log(`  draw() cost on the six-junction board at 4x throttle: ${drawMs.toFixed(2)} ms per frame`);
  ok(drawMs <= 8, `draw() ${drawMs.toFixed(2)} ms <= 8 ms (half a 60 fps frame, leaving headroom for compositing)`);
  await p.click('#skip'); await p.keyboard.press('Escape');
  // long session: many level restarts and full runs, heap must stay flat
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); return p.evaluate(() => performance.memory.usedJSHeapSize / 1048576); };
  for (let i = 0; i < 10; i++) { await p.evaluate((k) => __row.loadLevel(k % 12), i); await p.click('#run'); await p.click('#skip'); await p.keyboard.press('Escape'); }
  const h0 = await heap();
  for (let i = 0; i < BUDGET.restarts; i++) { await p.evaluate((k) => __row.loadLevel(k % 12), i); await p.click('#run'); await p.click('#skip'); await p.keyboard.press('Escape'); }
  const h1 = await heap();
  console.log(`  JS heap after ${BUDGET.restarts} restart+run cycles: ${h0.toFixed(1)} MB -> ${h1.toFixed(1)} MB (growth ${(h1 - h0).toFixed(1)} MB)`);
  ok(h1 - h0 <= BUDGET.heapGrowthMB, `heap growth ${(h1 - h0).toFixed(1)} MB <= ${BUDGET.heapGrowthMB} MB across ${BUDGET.restarts} cycles`);
  const nodes = await p.evaluate(() => document.getElementsByTagName('*').length); const listeners = await cdp.send('Memory.getDOMCounters');
  console.log(`  DOM nodes ${nodes}, JS event listeners ${listeners.jsEventListeners}`);
  ok(nodes < 1200, `DOM stays small (${nodes} nodes) - no leaked elements`);
  ok(errs.length === 0, 'no page errors during the long session ' + JSON.stringify(errs));
  await b.close(); process.exit(failed ? 1 : 0);
})();
