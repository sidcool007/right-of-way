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
  await p.addInitScript(() => { localStorage.setItem('rowTutorial', '"done"'); localStorage.setItem('rowIntro', '"done"'); sessionStorage.setItem('rowSplash', '1'); });
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // startup (throttled)
  const t0 = Date.now(); await p.goto(URL_, { waitUntil: 'load' }); await p.waitForSelector('#homePlay'); const startup = Date.now() - t0;
  console.log(`  startup to interactive Home (4x CPU throttle): ${startup} ms`);
  ok(startup <= BUDGET.startupMs, `startup ${startup} ms <= ${BUDGET.startupMs} ms`);
  await p.click('#homePlay'); await p.click('#startBtn');
  // frame times while animating the busiest board (L016 with its solution), x3 runs
  await p.evaluate(() => { __row.loadLevel(11); __row.state.ivs = JSON.parse(JSON.stringify(__row.level.referenceSolution)); __row.showView('game'); });
  const frames = [];
  for (let run = -1; run < 3; run++) { // run -1 is an unmeasured warm-up (JIT, font and layer caches), as in any frame-time benchmark
    await p.evaluate(() => { window.__ft = []; let last = performance.now(); const f = (t) => { window.__ft.push(t - last); last = t; if (window.__ftOn) requestAnimationFrame(f); }; window.__ftOn = true; requestAnimationFrame(f); });
    await p.click('#run'); await p.waitForFunction(() => !__row.state.anim || __row.state.anim.finished || (document.body.dataset.view === 'result'), null, { timeout: 60000, polling: 100 }); // not per-frame polling: the observer must not add work to the frames being measured
    const got = await p.evaluate(() => { window.__ftOn = false; return window.__ft.slice(2); }); if (run >= 0) frames.push(...got); await p.click('#retryBtn'); await p.waitForTimeout(100);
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
  await p.click('#skip'); await p.click('#retryBtn');
  // long session: many level restarts and full runs, heap must stay flat
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); return p.evaluate(() => performance.memory.usedJSHeapSize / 1048576); };
  for (let i = 0; i < 10; i++) { await p.evaluate((k) => __row.loadLevel(k % 12), i); await p.click('#run'); await p.click('#skip'); await p.click('#retryBtn'); }
  const h0 = await heap();
  for (let i = 0; i < BUDGET.restarts; i++) { await p.evaluate((k) => __row.loadLevel(k % 12), i); await p.click('#run'); await p.click('#skip'); await p.click('#retryBtn'); }
  const h1 = await heap();
  console.log(`  JS heap after ${BUDGET.restarts} restart+run cycles: ${h0.toFixed(1)} MB -> ${h1.toFixed(1)} MB (growth ${(h1 - h0).toFixed(1)} MB)`);
  ok(h1 - h0 <= BUDGET.heapGrowthMB, `heap growth ${(h1 - h0).toFixed(1)} MB <= ${BUDGET.heapGrowthMB} MB across ${BUDGET.restarts} cycles`);
  // ---- 50-retry memory protocol (brief section 12): 3 independent runs x 50 retries, heap sampled after EVERY retry (GC first), thresholds fixed in advance ----
  // Thresholds (set before measuring; documented in docs/PERFORMANCE.md): post-warm-up growth <= 1.5 MB, least-squares slope <= 0.02 MB per retry,
  // and mean of the last 10 samples no more than 0.75 MB above the mean of the first 10 (no sustained upward trend). Desktop Chromium only: NOT a device result.
  const MEM = { growthMB: 1.5, slopeMBPerRetry: 0.02, tailMB: 0.75, runs: 3, retries: 50, warmup: 5 }; const allRuns = [];
  for (let run = 1; run <= MEM.runs; run++) {
    const q = await ctx.newPage(); const qerrs = []; q.on('pageerror', (e) => qerrs.push(e.message)); await q.addInitScript(() => { localStorage.setItem('rowTutorial', '"done"'); localStorage.setItem('rowIntro', '"done"'); sessionStorage.setItem('rowSplash', '1'); });
    const qc = await ctx.newCDPSession(q); await q.goto(URL_); await q.waitForSelector('#homePlay'); await q.evaluate(() => __row.loadLevel(11)); await q.evaluate(() => __row.showView('game'));
    const qheap = async () => { await qc.send('HeapProfiler.collectGarbage'); await qc.send('HeapProfiler.collectGarbage'); return q.evaluate(() => performance.memory.usedJSHeapSize / 1048576); };
    const cycle = async () => { await q.click('#run'); await q.click('#skip'); await q.click('#retryBtn'); };
    for (let i = 0; i < MEM.warmup; i++) await cycle();
    const baseline = await qheap(), samples = [];
    for (let i = 0; i < MEM.retries; i++) { await cycle(); samples.push(+(await qheap()).toFixed(3)); }
    const n = samples.length, mx = (n - 1) / 2, my = samples.reduce((x, y) => x + y, 0) / n; let num = 0, den = 0; samples.forEach((y, i) => { num += (i - mx) * (y - my); den += (i - mx) ** 2; }); const slope = num / den;
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, tail = mean(samples.slice(-10)) - mean(samples.slice(0, 10)), growth = samples[n - 1] - baseline;
    allRuns.push({ run, baselineMB: +baseline.toFixed(3), samplesMB: samples, growthMB: +growth.toFixed(3), slopeMBPerRetry: +slope.toFixed(5), tailMinusHeadMB: +tail.toFixed(3) });
    console.log(`  memory run ${run}: baseline ${baseline.toFixed(2)} MB, after ${MEM.retries} retries ${samples[n - 1].toFixed(2)} MB (growth ${growth.toFixed(2)} MB, slope ${slope.toFixed(4)} MB/retry, tail-head ${tail.toFixed(2)} MB)`);
    ok(growth <= MEM.growthMB && slope <= MEM.slopeMBPerRetry && tail <= MEM.tailMB && qerrs.length === 0, `memory run ${run}: growth <= ${MEM.growthMB} MB, slope <= ${MEM.slopeMBPerRetry} MB/retry, no sustained trend, no page errors`);
    await q.close();
  }
  require('fs').mkdirSync(path.resolve(__dirname, '../docs/evidence'), { recursive: true });
  require('fs').writeFileSync(path.resolve(__dirname, '../docs/evidence/memory-samples.json'), JSON.stringify({ note: 'Desktop Chromium, headless, JS heap after GC. Not a device measurement.', date: new Date().toISOString().slice(0, 10), chromium: b.version(), thresholds: MEM, level: 'L016 City Exam (retry = run, skip, retry)', runs: allRuns }, null, 1));
  const nodes = await p.evaluate(() => document.getElementsByTagName('*').length); const listeners = await cdp.send('Memory.getDOMCounters');
  console.log(`  DOM nodes ${nodes}, JS event listeners ${listeners.jsEventListeners}`);
  ok(nodes < 1200, `DOM stays small (${nodes} nodes) - no leaked elements`);
  ok(errs.length === 0, 'no page errors during the long session ' + JSON.stringify(errs));
  await b.close(); process.exit(failed ? 1 : 0);
})();
