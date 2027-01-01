// Browser end-to-end suite for the portrait-first UI (real taps on a touch-enabled Chromium; no test-only shortcuts for the planning flow).
// usage: NODE_PATH=$(npm root -g) node tools/e2e-web.cjs      Exits 1 on any failure.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
let URL_ = 'file://' + path.resolve(__dirname, '../web/index.html'), ORIGIN = ''; // replaced by the local http server in main()
const DATA = fs.readdirSync(path.resolve(__dirname, '../data/levels')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.resolve(__dirname, '../data/levels', f), 'utf8'))).filter((l) => l.campaign.position !== null).sort((a, b) => a.campaign.position - b.campaign.position);
const NLEV = DATA.length;
let failed = 0, passed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? passed++ : failed++; };
const SEEN = () => { try { sessionStorage.setItem('rowSplash', '1'); localStorage.setItem('rowIntro', '"done"'); } catch (e) {} };
const TUT_DONE = () => { try { localStorage.setItem('rowTutorial', '"done"'); localStorage.setItem('rowIntro', '"done"'); sessionStorage.setItem('rowSplash', '1'); } catch (e) {} };
const targetLabel = (lv, iv) => { if (iv.type !== 'one_way') return `Junction ${iv.target}`; const s = lv.segments.find((x) => x.id === iv.target); return `Road ${s.a}-${s.b}`; };

(async () => {
  const srv = await require('./static-server.cjs').start(); URL_ = srv.url; ORIGIN = srv.origin;
  const b = await chromium.launch();
  const mk = async (opts = {}) => { const c = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, ...opts }); const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errs.push(m.text())); return p; };
  const fresh = async (opts, tut = true) => { const p = await mk(opts); if (tut) await p.addInitScript(TUT_DONE); else await p.addInitScript(SEEN); await p.goto(URL_); await p.waitForSelector('#homePlay'); return p; };
  const view = (p) => p.evaluate(() => document.body.dataset.view);
  const open = async (p, idx) => { await p.evaluate((k) => __row.openBriefing(k), idx); await p.tap('#startBtn'); await p.waitForTimeout(60); };
  const tapNode = async (p, id) => { const [x, y] = await p.evaluate((n) => __row.pt(n), id); await p.touchscreen.tap(x, y); await p.waitForTimeout(60); };
  const applyUI = async (p, lv, iv) => { // the player's path: tool -> target -> options -> Apply
    await p.tap(`#tool-${iv.type}`); await p.getByRole('button', { name: targetLabel(lv, iv), exact: true }).tap();
    for (const lab of await p.evaluate((x) => __row.labelsFor(x), iv)) await p.getByRole('radio', { name: lab, exact: true }).tap();
    await p.tap('#cfgApply'); await p.waitForTimeout(60);
  };
  const plan = (p) => p.evaluate(() => JSON.stringify(__row.state.ivs));
  const small = (p) => p.evaluate(() => [...document.querySelectorAll('button, [role="radio"], summary')].filter((e) => e.offsetParent !== null && !e.closest('[hidden]')).map((e) => { const r = e.getBoundingClientRect(); return { n: (e.getAttribute('aria-label') || e.innerText || e.id).trim().slice(0, 28), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((x) => x.h < 44 || x.w < 44));

  // ================= 1. Home =================
  let p = await fresh();
  ok(/RIGHT OF WAY/.test(await p.locator('#home h1').innerText()), 'Home: title RIGHT OF WAY');
  ok(/Every car is driving to its flag/.test(await p.locator('.lede').innerText()) && /press Run/.test(await p.locator('.lede').innerText()), 'Home: the opening sentence says what the game is (cars driving to flags, you choose who goes first, press Run)');
  ok((await p.locator('#homePlay').innerText()).trim() === 'PLAY', 'Home: first launch shows PLAY (no saved position)');
  ok(await p.locator('#homeProgress').innerText() === '', 'Home: no progress summary before any progress exists');
  const hb = await p.evaluate(() => { const r = document.getElementById('homePlay').getBoundingClientRect(); return { b: r.bottom, h: r.height, ih: innerHeight, sh: document.documentElement.scrollHeight }; });
  ok(hb.b <= hb.ih && hb.h >= 56 && hb.sh <= hb.ih + 1, `Home: the dominant action is visible without scrolling at 360x800 (bottom ${Math.round(hb.b)} of ${hb.ih}, ${Math.round(hb.h)}px tall)`);
  const order = await p.evaluate(() => ['homePlay', 'homeLevels', 'homeHelp', 'homeSettings'].map((id) => document.getElementById(id).getBoundingClientRect().top));
  ok(order[0] < order[1] && order[1] < order[2] && Math.abs(order[2] - order[3]) < 2, 'Home: order is PLAY, LEVELS, then HOW TO PLAY and SETTINGS side by side');
  ok(!(await p.locator('text=/Daily|Challenge|Achievement|Profile/i').count()), 'Home: no unimplemented destinations (Daily, Challenges, Achievements, Profile)');
  ok((await small(p)).length === 0, `Home: every control is at least 44x44 (${JSON.stringify(await small(p))})`);
  const heroPx = await p.evaluate(() => { const cv = document.getElementById('heroCanvas'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4 * 211) if (d[i + 3] > 200) n++; return n; });
  ok(heroPx > 300, 'Home: the cropped live board is drawn');
  ok(/Nerd Fox Game Studio/.test(await p.locator('#home .studio').innerText()), 'Home: the studio credit is shown');
  const q0 = await mk(); await q0.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('blocked'); }; }); await q0.goto(URL_); await q0.waitForSelector('#homePlay');
  ok(await q0.locator('#storageNotice').isVisible(), 'Home: a blocked-storage notice is shown'); await q0.context().close();

  // ================= 2. Campaign =================
  await p.tap('#homeLevels'); await p.waitForTimeout(80);
  ok((await view(p)) === 'campaign' && (await p.locator('#campaign h1').innerText()) === 'Campaign', 'Campaign: back navigation heading');
  ok((await p.locator('.lrow').count()) === NLEV, `Campaign: ${NLEV} level rows (only real levels)`);
  const heads = await p.locator('.chapter h2').allInnerTexts();
  ok(heads.length === 4 && heads.map((h) => h.toLowerCase().replace(/chapter \d+ - /, '')).join('|') === 'foundations|network thinking|control mastery|traffic crisis', `Campaign: chapters come from the level data (${heads.join(' / ')})`);
  ok((await p.locator('.lrow:disabled').count()) === NLEV - 1, 'Campaign: only level 1 is unlocked at first');
  ok(/Locked: complete level 1 first/.test(await p.locator('.lrow').nth(1).innerText()), 'Campaign: a locked row says why (textual reason)');
  ok((await p.locator('.lrow[aria-current="true"]').count()) === 1 && /Next up/.test(await p.locator('.lrow[aria-current="true"]').innerText()), 'Campaign: the next level has aria-current and the words "Next up"');
  ok((await small(p)).length === 0, 'Campaign: every control is at least 44x44');
  ok(!(await p.locator('text=/\\/ ?50|Daily|Achievement/').count()), 'Campaign: no invented 50-level denominator, stars totals or rewards');
  await p.locator('.lrow').first().tap(); await p.waitForTimeout(80);

  // ================= 3. Briefing =================
  ok((await view(p)) === 'briefing', 'Briefing: opens as its own screen');
  ok(/Level 1 - First Junction/.test(await p.locator('#briefTitle').innerText()), 'Briefing: level id and title');
  const bt = await p.locator('#briefBody').innerText();
  ok(/Your mission/.test(bt) && /Get all 4 vehicles to their flags/.test(bt) && /the two buses always go first/.test(bt) && /Every vehicle reaches its flag/.test(bt) && /You can make up to 1 change/.test(bt) && /Choose which road's vehicles go first/.test(bt), 'Briefing: mission in plain words, what is going wrong, exact goals, what Priority does, and the budget');
  ok(/Optional: earn more stars/.test(bt) && /2 stars/.test(bt) && /3 stars/.test(bt), 'Briefing: optional stars appear because they exist in the level data');
  const sb = await p.evaluate(() => { const st = document.getElementById('startBtn').getBoundingClientRect(), bb = document.getElementById('briefBody'), cards = [...bb.querySelectorAll('.card')], g = cards.find((c) => /To win/.test(c.innerText)).getBoundingClientRect(), m = cards[0].getBoundingClientRect(); return { b: st.bottom, ih: innerHeight, goalsBottom: g.bottom, startTop: st.top, missionTop: m.top }; });
  ok(sb.b <= sb.ih && sb.missionTop >= 0 && sb.goalsBottom <= sb.startTop, 'Briefing: START LEVEL is always on screen, and the mission and the full goal list are readable without scrolling at 360x800 (the rest scrolls)');
  await p.tap('#briefBack'); ok((await view(p)) === 'campaign', 'Briefing: Back returns to the Campaign');
  await p.locator('.lrow').first().tap(); await p.tap('#startBtn'); await p.waitForTimeout(80);
  ok((await view(p)) === 'game', 'START LEVEL enters planning');

  // ================= 4. Planning: tray, targeting, sheet, plan =================
  const L1 = DATA[0];
  ok((await p.locator('#tray .tool').count()) === 1 && (await p.locator('#tool-priority').count()) === 1, 'Planning: the tray contains only the interventions this level offers (Priority)');
  ok(/Changes used 0 \/ 1/.test(await p.locator('#budget').innerText()), 'Planning: budget chip shows 0 / 1');
  ok(/No changes yet/.test(await p.locator('#planList').innerText()), 'Planning: empty plan has an empty-state message');
  ok((await small(p)).length === 0, `Planning: every control is at least 44x44 (${JSON.stringify(await small(p))})`);
  await p.tap('#tool-priority'); await p.waitForTimeout(60);
  ok((await p.locator('#tool-priority').getAttribute('aria-pressed')) === 'true' && await p.locator('#targets').isVisible(), 'Tapping a tool enters a visible target-selection state (pressed tool + target list)');
  ok(/choose a junction on the board/.test(await p.locator('#targets').innerText()), 'Targeting: the instruction names the tool and the target type');
  ok(await p.evaluate(() => __row.state.phase === 'targeting' && __row.state.target.legal.has('C')), 'Targeting: legal targets are computed from the level (junction C)');
  await p.tap('#tgtCancel'); ok((await p.evaluate(() => __row.state.phase)) === 'plan' && (await plan(p)) === '[]', 'Cancel during targeting leaves the plan unchanged');
  await p.tap('#tool-priority'); await p.keyboard.press('Escape'); ok((await p.evaluate(() => __row.state.phase)) === 'plan', 'Escape cancels target selection');
  await p.tap('#tool-priority'); await tapNode(p, 'C'); await p.waitForTimeout(80);
  ok(await p.locator('#cfg').isVisible() && /Priority at junction C/.test(await p.locator('#cfgTitle').innerText()), 'Tapping the junction on the canvas opens the configuration sheet with the exact name');
  ok(/goes first/.test(await p.locator('#cfgEffect').innerText()), 'Sheet: one plain-language sentence describes the effect');
  const radios = await p.getByRole('radio').allInnerTexts(); ok(radios.length === 4 && radios.every((r) => /^The road from [NESW]/.test(r.trim())), `Sheet: only the legal options are offered (${radios.map((r) => r.trim()).join(', ')})`);
  ok(await p.locator('#cfgApply').isDisabled(), 'Sheet: Apply is disabled until an option is chosen (no partial change can exist)');
  ok((await plan(p)) === '[]', 'Sheet open: the plan is still empty');
  await p.getByRole('radio', { name: 'The road from E', exact: true }).tap(); await p.waitForTimeout(60);
  ok(await p.locator('#cfgApply').isEnabled() && (await p.getByRole('radio', { name: 'The road from E', exact: true }).getAttribute('aria-checked')) === 'true', 'Sheet: the selected option has an explicit state and Apply enables');
  ok(await p.evaluate(() => !!__row.state.draft && __row.state.draft.params.approach === 'sE' && __row.state.ivs.length === 0), 'Preview: the board previews the draft while the plan is still unchanged');
  ok(await p.evaluate(() => document.getElementById('app').hasAttribute('inert')), 'Sheet: the page behind is inert');
  const cb = await p.evaluate(() => { const r = document.querySelector('#cfg .box').getBoundingClientRect(), a = document.getElementById('cfgApply').getBoundingClientRect(), c = document.getElementById('cfgCancel').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, ih: innerHeight, ah: a.height, ch: c.height }; });
  ok(cb.top >= 0 && cb.bottom <= cb.ih + 1 && cb.ah >= 44 && cb.ch >= 44, 'Sheet: stays inside the viewport; Apply and Cancel are at least 44px tall');
  ok((await small(p)).length === 0, `Sheet: every control is at least 44x44 (${JSON.stringify(await small(p))})`);
  await p.tap('#cfgCancel'); await p.waitForTimeout(60);
  ok((await plan(p)) === '[]' && (await p.evaluate(() => __row.state.draft === null && __row.state.phase === 'plan')), 'Cancel leaves the plan unchanged and discards the draft');
  ok(await p.evaluate(() => document.activeElement && document.activeElement.id === 'tool-priority'), 'Cancel restores focus to the tool that started the flow');
  await applyUI(p, L1, L1.referenceSolution[0]);
  ok((await plan(p)) === JSON.stringify(L1.referenceSolution), 'Apply commits exactly the chosen change to the plan');
  ok(/Changes used 1 \/ 1/.test(await p.locator('#budget').innerText()) && /1 of 1/i.test(await p.locator('#planTitle').innerText()), 'Apply: the budget updates immediately');
  ok(/Priority at junction C: the road from E goes first/.test(await p.locator('#planList').innerText()), 'Plan summary: the applied change is listed in plain language');
  ok(await p.locator('#tool-priority').isEnabled(), 'Budget exhausted: a tool that already has a change stays enabled so that change can be edited');
  ok(/No changes left/.test(await p.locator('#planList').innerText()), 'Budget exhausted: the plan explains it in text');
  ok((await p.locator('#announce').innerText()).includes('Changes used 1 of 1'), 'Apply is announced with the remaining budget');
  ok((await p.locator('.prow').count()) === 1, 'Plan summary has one row per change');
  await p.getByRole('button', { name: /Edit Priority at junction C/ }).tap(); await p.waitForTimeout(60);
  ok(await p.locator('#cfg').isVisible() && (await p.getByRole('radio', { name: 'The road from E', exact: true }).getAttribute('aria-checked')) === 'true' && await p.locator('#cfgApply').isDisabled() && /already applied/.test(await p.locator('#cfgErr').innerText()), 'Edit: the sheet is prefilled; re-applying the same value is rejected with an inline reason (duplicate)');
  ok(await p.locator('#cfgRemove').isVisible(), 'Edit: Remove is offered only when editing an applied change');
  await p.getByRole('radio', { name: 'The road from W', exact: true }).tap(); await p.tap('#cfgApply'); await p.waitForTimeout(60);
  ok(/the road from W goes first/.test(await p.locator('#planList').innerText()) && (await p.locator('.prow').count()) === 1, 'Edit: changing the option replaces the change (one target, one change)');
  ok(await p.evaluate(() => document.activeElement && document.activeElement.dataset.edit === 'priority|C'), "Apply from an Edit restores focus to that row's Edit button");
  await p.getByRole('button', { name: /Remove Priority at junction C/ }).tap(); await p.waitForTimeout(60);
  ok((await plan(p)) === '[]' && /Changes used 0 \/ 1/.test(await p.locator('#budget').innerText()) && await p.locator('#tool-priority').isEnabled(), 'Remove: the change leaves the plan, the budget is restored and the tool is enabled again');
  await applyUI(p, L1, L1.referenceSolution[0]); await tapNode(p, 'C'); await p.waitForTimeout(80);
  ok(await p.locator('#cfg').isVisible() && /Priority at junction C/.test(await p.locator('#cfgTitle').innerText()), 'Tapping an applied target on the board opens it for editing');
  await p.keyboard.press('Escape'); ok(!(await p.locator('#cfg').isVisible()), 'Escape closes the sheet without changing the plan');
  ok((await plan(p)) === JSON.stringify(L1.referenceSolution), 'Escape keeps the applied plan');
  await p.tap('#run'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => __row.state.phase === 'running') && !(await p.locator('#tray').isVisible()), 'Simulation: the tray is removed while running');
  ok(await p.locator('.prow button').first().isDisabled(), 'Simulation: Edit and Remove are disabled while running');
  const before = await plan(p); await tapNode(p, 'C'); ok((await p.locator('#cfg').isVisible()) === false && (await plan(p)) === before, 'Simulation: board taps cannot edit the plan');
  ok(/Step \d+ of \d+/.test(await p.locator('#caption').innerText()), 'Simulation: the current step and the total are shown');
  ok(await p.locator('#pause').isVisible() && await p.locator('#speed').isVisible() && await p.locator('#step').isVisible() && await p.locator('#skip').isVisible(), 'Simulation: pause/resume, speed, step and skip are offered');
  await p.tap('#pause'); const t1 = await p.evaluate(() => __row.state.anim.t); await p.waitForTimeout(250); const t2 = await p.evaluate(() => __row.state.anim.t);
  ok(t1 === t2 && /Resume/.test(await p.locator('#pause').innerText()), 'Pause preserves the exact simulation state');
  await p.tap('#speed'); ok((await p.locator('#speed').innerText()) === '2x', 'Speed control cycles');
  ok((await small(p)).length === 0, `Simulation: every control is at least 44x44 (${JSON.stringify(await small(p))})`);
  await p.tap('#skip'); await p.waitForTimeout(150);

  // ================= 5. Result =================
  ok((await view(p)) === 'result', 'Result: completion transitions to the result screen');
  const rt = await p.locator('#resultBody').innerText();
  ok(/^SUCCESS/.test(rt.trim()) && /Met:/.test(rt) && !/Not met/.test(rt) && /Steps: \d+\. Changes: 1 of 1/.test(rt), 'Result: explicit SUCCESS, a met/not-met checklist with values, steps and changes');
  ok(/3 of 3 stars - new best/.test(rt) && /1 star:\s*Met|1 star: Earned/.test(rt) && /2 stars: Met/.test(rt) && /3 stars: Met/.test(rt) && /1 change used/.test(rt) && !/1 interventions/.test(rt), 'Result: one labelled line per star (1 = completed, 2 and 3 = the level\'s own goals) and correct grammar'),
  ok(!/better than target|\d+%/i.test(rt), 'Result: no invented percentages or "better than target" claims');
  ok(await p.locator('#nextBtn').isVisible() && await p.locator('#retryBtn').isVisible() && await p.locator('#levelsBtn').isVisible(), 'Result: RETRY and LEVELS, and NEXT LEVEL because it is genuinely unlocked');
  ok((await view(p)) === 'result', 'Result: there is no automatic advance to the next level');
  ok((await p.locator('#announce').innerText()).includes('Success'), 'Result: success is announced');
  ok((await small(p)).length === 0, 'Result: every control is at least 44x44');
  await p.tap('#retryBtn'); await p.waitForTimeout(80);
  ok((await view(p)) === 'game' && (await plan(p)) === JSON.stringify(L1.referenceSolution) && await p.locator('#tray').isVisible(), 'RETRY returns to planning with the plan kept and editing re-enabled');
  await p.getByRole('button', { name: /Remove Priority/ }).tap(); await p.tap('#run'); await p.tap('#skip'); await p.waitForTimeout(150);
  const ft = await p.locator('#resultBody').innerText();
  ok(/^PLAN FAILED/.test(ft.trim()) && /Not met:/.test(ft) && /First decisive failure/.test(ft) && /Hint 1 of 3/.test(ft), 'Result: PLAN FAILED with the unmet goal, the first decisive failure and a hint');
  ok(/(Red|Teal|Blue|Yellow|Violet|Pink|Lime|Sky|Orange) (car|bus)/.test(ft) && /waits at C/.test(ft) && /steps? \d/.test(ft), 'Result: the failure names the vehicle, the junction and the step');
  ok(!(await p.locator('#nextBtn').count()), 'Result: NEXT LEVEL is not shown after a failure');
  ok(!/\bV[0-9]\b/.test(ft), 'Result: no raw engine vehicle ids in player text');
  await p.tap('#levelsBtn'); ok((await view(p)) === 'campaign', 'LEVELS goes to the Campaign');
  await p.context().close();

  // ================= 6. Every campaign level through the real UI =================
  p = await fresh();
  for (let i = 0; i < NLEV; i++) {
    const lv = DATA[i]; await open(p, i);
    ok(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('#tray .tool')].map((t) => t.dataset.type).sort())) === JSON.stringify(lv.interventions.available.map((a) => a.type).sort()), `L${i + 1} ${lv.title}: the tray offers exactly the level's interventions`);
    await p.tap('#run'); await p.tap('#skip'); await p.waitForTimeout(80);
    const f = await p.locator('#resultBody').innerText(); ok(/^PLAN FAILED/.test(f.trim()) && /Hint 1 of 3/.test(f), `L${i + 1}: the baseline plan fails with an explanation and a hint`);
    await p.tap('#retryBtn'); await p.waitForTimeout(60);
    for (const iv of lv.referenceSolution) await applyUI(p, lv, iv);
    const normal = (a) => JSON.stringify([...a].sort((x, y) => (x.type + x.target < y.type + y.target ? -1 : 1)).map((x) => ({ type: x.type, target: x.target, params: x.params })));
    ok(normal(JSON.parse(await plan(p))) === normal(lv.referenceSolution), `L${i + 1}: building the reference solution through the UI yields exactly that plan`);
    await p.tap('#run'); await p.tap('#skip'); await p.waitForTimeout(100);
    const w = await p.locator('#resultBody').innerText(); ok(/^SUCCESS/.test(w.trim()) && /3 of 3 stars/.test(w), `L${i + 1}: the reference plan earns SUCCESS with 3 stars`);
    const foot = await p.evaluate(() => { const r = document.getElementById('resultFoot').getBoundingClientRect(); return { b: r.bottom, ih: innerHeight }; }); ok(foot.b <= foot.ih + 1, `L${i + 1}: the result actions are fully on screen`);
    ok(!/\b[VBCKTP]\d+\b/.test(w.replace(/Steps: \d+/, '')), `L${i + 1}: no raw engine vehicle ids in the result text`);
  }
  const idn = await p.evaluate(() => LEVELS.map((l) => { const vi = __row.vinfo(l), names = l.vehicles.map((v) => vi[v.id].name), cn = l.vehicles.map((v) => vi[v.id].color + '|' + vi[v.id].num); return { u: new Set(names).size === names.length, c: new Set(cn).size === cn.length, g: new Set(l.vehicles.filter((v) => v.type !== 'emergency').map((v) => vi[v.id].color)).size }; }));
  ok(idn.every((x) => x.u && x.c) && idn.every((x) => x.g <= 8), 'Vehicle identity: unique spoken name and colour+number for every vehicle in every level (at most 8 colours)');
  ok(p.errs.length === 0, 'No console or page errors across all 12 levels ' + JSON.stringify(p.errs.slice(0, 2)));
  await p.context().close();

  // ================= 7. Partial configuration, budget reason, board as text, help round trip =================
  p = await fresh(); await open(p, 6);
  await p.tap('#tool-signal'); await p.getByRole('button', { name: 'Junction A', exact: true }).tap();
  await p.getByRole('radio', { name: '2 steps', exact: true }).tap();
  ok(await p.locator('#cfgApply').isDisabled() && /choose every option first/.test(await p.locator('#cfgApply').getAttribute('aria-label')), 'Signal sheet: a partially configured change cannot be applied (Apply says what is missing)');
  ok(await p.evaluate(() => __row.state.draft === null), 'Signal sheet: no preview until the change is complete');
  await p.getByRole('radio', { name: 'Horizontal roads', exact: true }).tap();
  ok(await p.locator('#cfgApply').isEnabled() && (await p.evaluate(() => __row.state.draft.params.period === 2)), 'Signal sheet: a complete choice enables Apply and previews on the board');
  ok((await p.locator('[role=radio]').count()) === 6 && (await p.locator('#cfgOpts').innerText()).match(/\b[1-4] steps?\b/g).length === 4, 'Signal sheet: offers exactly the engine phase lengths 1-4 and two green-first choices');
  await p.tap('#cfgApply');
  ok(/phases of 2 steps, horizontal roads green first/.test(await p.locator('#planList').innerText()), 'Signal plan row describes phase length and green-first group');
  ok(await p.locator('#tool-priority').isDisabled() && /no changes left/i.test(await p.locator('#tool-priority').getAttribute('aria-label')), 'Budget exhausted: the other tool is disabled and says why (accessible name)');
  const L13 = DATA[5]; await open(p, 5);
  for (const iv of [{ type: 'priority', target: 'B', params: { approach: 'BC' } }, { type: 'priority', target: 'C', params: { approach: 'CF' } }]) await applyUI(p, L13, iv);
  await p.evaluate(() => __row.openCfg('priority', 'D', document.getElementById('run')));
  await p.getByRole('radio').first().tap(); await p.waitForTimeout(60);
  ok(await p.locator('#cfgApply').isDisabled() && /No changes left \(2\)\. Remove one first\./.test(await p.locator('#cfgErr').innerText()), 'Budget: an extra change is rejected with a persistent inline reason');
  await p.tap('#cfgCancel');
  await p.locator('#boardText summary').tap(); await p.waitForTimeout(60);
  const tv = await p.locator('#textView').innerText();
  ok(/Junction A/.test(tv) && /Vehicles/.test(tv) && /from .* to /.test(tv) && /Legal interventions \(up to 2\)/.test(tv) && /Current plan/.test(tv), 'Board as text: junctions, vehicles with routes, legal interventions and the plan');
  const showBtn = p.locator('#textView [data-route]').first(); await showBtn.tap(); await p.waitForTimeout(40);
  ok((await showBtn.getAttribute('aria-pressed')) === 'true' && await p.evaluate(() => !!__row.state.routeFocus), 'Board as text: "Show route" toggles a route preview on the board');
  const keep = await plan(p); await p.tap('#gameHelp'); await p.waitForTimeout(60);
  ok((await view(p)) === 'help', 'Help opens from the game'); await p.tap('#helpBack'); await p.waitForTimeout(60);
  ok((await view(p)) === 'game' && (await plan(p)) === keep, 'Help: returning preserves the level and the applied plan');
  ok((await small(p)).length === 0, 'Planning with two changes: every control is at least 44x44');
  await p.context().close();

  // ================= 8. Back navigation (Android back / Escape) =================
  p = await fresh(); await open(p, 0);
  await p.tap('#tool-priority'); await p.getByRole('button', { name: 'Junction C', exact: true }).tap();
  ok(await p.evaluate(() => window.__rowBack() === true && __row.state.phase === 'plan' && document.getElementById('cfg').style.display !== 'flex'), 'Back: closes the sheet first (plan unchanged)');
  await p.tap('#tool-priority'); ok(await p.evaluate(() => window.__rowBack() === true && __row.state.phase === 'plan'), 'Back: then cancels target selection');
  await p.tap('#run'); await p.waitForTimeout(150); ok(await p.evaluate(() => window.__rowBack() === true && __row.state.phase === 'plan' && !__row.state.anim), 'Back: then stops a running simulation and returns to planning');
  ok(await p.evaluate(() => window.__rowBack() === true && document.body.dataset.view === 'campaign'), 'Back: then leaves the level to the Campaign');
  ok(await p.evaluate(() => window.__rowBack() === true && document.body.dataset.view === 'home'), 'Back: then Home');
  ok(await p.evaluate(() => window.__rowBack() === false), 'Back: on Home it returns false so the app may exit');
  await p.context().close();

  // ================= 9. Tutorial =================
  p = await fresh({}, false); await p.tap('#homePlay'); await p.tap('#startBtn'); await p.waitForTimeout(80);
  const step = () => p.locator('#banner').innerText();
  ok(/Tutorial 1 of 5/.test(await step()) && /Press Run Simulation/.test(await step()), 'Tutorial: step 1 names the exact control');
  ok(await p.locator('#banner').isVisible(), 'Tutorial: instructions live in a persistent banner, not a transient toast');
  ok(await p.locator('#tutNext').isDisabled() && await p.locator('#tutBack').isDisabled() && await p.locator('#tutSkip').isEnabled(), 'Tutorial: Next and Back are disabled when not applicable; Skip is always available');
  const tb = await p.evaluate(() => ['tutBack', 'tutNext', 'tutSkip'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.width, r.height]; })); ok(tb.every(([w, h]) => w >= 44 && h >= 44), 'Tutorial: Back, Next and Skip are at least 44x44');
  await p.tap('#tool-priority'); ok(/Tutorial 1 of 5/.test(await step()) && !/Done/.test(await step()), 'Tutorial: an unrelated tap (Priority tool) does not advance step 1'); await p.tap('#tgtCancel');
  await p.tap('#run'); await p.tap('#skip'); await p.waitForTimeout(80); await p.tap('#retryBtn'); await p.waitForTimeout(80);
  ok(/Tutorial 1 of 5/.test(await step()) && /Done/.test(await step()) && await p.locator('#tutNext').isEnabled(), 'Tutorial: the named action completes the step; Next is enabled and nothing advances by itself');
  await p.tap('#tutNext'); ok(/Tutorial 2 of 5/.test(await step()) && /Priority/.test(await step()), 'Tutorial: Next advances to step 2 (Priority tool)');
  await p.tap('#tutBack'); ok(/Tutorial 1 of 5/.test(await step()), 'Tutorial: Back returns to step 1');
  await p.tap('#tool-priority'); await p.waitForTimeout(40); ok(/Tutorial 1 of 5/.test(await step()) && !/Done/.test(await step()), "Tutorial: after Back, a later step's action does not skip ahead"); await p.tap('#tgtCancel');
  await p.evaluate(() => { __row.tut.step = 1; __row.tut.done = false; }); await p.tap('#tool-priority'); await p.waitForTimeout(60);
  ok(/Tutorial 2 of 5/.test(await step()) && /Done/.test(await step()), 'Tutorial: step 2 completes when targeting starts with the Priority tool'); await p.tap('#tutNext');
  await p.getByRole('button', { name: 'Junction C', exact: true }).tap(); await p.waitForTimeout(60); ok(/Tutorial 3 of 5/.test(await step()) && /Done/.test(await step()), 'Tutorial: step 3 completes when the sheet opens for junction C');
  await p.tap('#cfgCancel'); ok(/Tutorial 3 of 5/.test(await step()) && /Done/.test(await step()), 'Tutorial: cancelling the sheet does not undo a completed step'); await p.tap('#tutNext');
  ok(/Tutorial 4 of 5/.test(await step()), 'Tutorial: step 4 is Choose and Apply');
  await p.tap('#tool-priority'); await p.getByRole('button', { name: 'Junction C', exact: true }).tap(); await p.getByRole('radio', { name: 'The road from N', exact: true }).tap(); await p.tap('#cfgApply'); await p.waitForTimeout(60);
  ok(/Tutorial 4 of 5/.test(await step()) && !/Done/.test(await step()), 'Tutorial: applying the WRONG option (N) does not complete step 4');
  await p.getByRole('button', { name: /Edit Priority/ }).tap(); await p.getByRole('radio', { name: 'The road from E', exact: true }).tap(); await p.tap('#cfgApply'); await p.waitForTimeout(60);
  ok(/Tutorial 4 of 5/.test(await step()) && /Done/.test(await step()), 'Tutorial: applying the right option (E) completes step 4'); await p.tap('#tutNext');
  await p.tap('#run'); await p.tap('#skip'); await p.waitForTimeout(100);
  ok(/^SUCCESS/.test((await p.locator('#resultBody').innerText()).trim()) && (await p.evaluate(() => localStorage.getItem('rowTutorial'))) === '"done"', 'Tutorial: the final run succeeds and the tutorial is recorded as done');
  await p.tap('#retryBtn'); ok(!(await p.locator('#banner').isVisible()), 'Tutorial: the banner is gone once finished');
  await p.context().close();
  p = await fresh({}, false); await p.tap('#homePlay'); await p.tap('#startBtn'); await p.tap('#tutSkip'); await p.waitForTimeout(60);
  ok(!(await p.locator('#banner').isVisible()) && (await p.evaluate(() => localStorage.getItem('rowTutorial'))) === '"done"', 'Tutorial: Skip ends it and remembers that');
  await p.context().close();
  const rm = await mk({ reducedMotion: 'reduce' }); await rm.addInitScript(SEEN); await rm.goto(URL_); await rm.waitForSelector('#homePlay'); await rm.tap('#homePlay'); await rm.tap('#startBtn'); await rm.waitForTimeout(100);
  ok(await rm.evaluate(() => !!document.querySelector('.hintring') && getComputedStyle(document.querySelector('.hintring')).animationName === 'none'), 'Tutorial (reduced motion): the highlight is a static outline, not an animation');
  await rm.tap('#tutSkip'); await rm.tap('#run'); await rm.waitForTimeout(150);
  ok(await rm.evaluate(() => __row.state.anim && __row.state.anim.playing === false), 'Reduced motion: the simulation does not animate continuously (Step advances it)');
  await rm.tap('#step'); ok((await rm.locator('#caption').innerText()).includes('Step 1 of'), 'Reduced motion: Step advances one step');
  await rm.context().close();

  // ================= 10. Settings, persistence, progress on Home and Campaign =================
  p = await fresh(); await p.tap('#homeSettings'); await p.waitForTimeout(60);
  ok(await p.locator('#settings').isVisible() && await p.evaluate(() => document.getElementById('home').hasAttribute('inert')), 'Settings: dialog opens and the page behind is inert');
  await p.tap('#optSound'); ok((await p.evaluate(() => JSON.parse(localStorage.getItem('rowSettings')).sound)) === false, 'Settings: sound toggle persists');
  await p.tap('#optReset'); ok(/Tap again/.test(await p.locator('#optReset').innerText()), 'Settings: reset needs a second tap'); await p.keyboard.press('Escape'); ok(!(await p.locator('#settings').isVisible()), 'Settings: Escape closes');
  await p.evaluate(() => { const s = __row.state.progress; s.best.L001 = { stars: 3, changes: 1 }; localStorage.setItem('rowProgress', JSON.stringify(s)); }); await p.reload(); await p.waitForSelector('#homePlay');
  ok(/CONTINUE/.test(await p.locator('#homePlay').innerText()) && /Level 2 - Detour/.test(await p.locator('#homePlay').innerText()), 'Home: CONTINUE points at the next unsolved level');
  ok(/1 of 12 levels completed/.test(await p.locator('#homeProgress').innerText()), 'Home: a verified progress summary appears once progress exists');
  await p.tap('#homeLevels'); ok(/Completed - best 3 of 3 stars, 1 change/.test(await p.locator('.lrow').first().innerText()) && (await p.locator('.lrow:disabled').count()) === NLEV - 2, 'Campaign: completed state with the persisted best, and the next level unlocked');
  await p.context().close();
  p = await fresh(); await open(p, 0); for (let i = 0; i < 3; i++) { await p.tap('#run'); await p.tap('#skip'); await p.waitForTimeout(60); if (i < 2) await p.tap('#retryBtn'); }
  await p.tap('#levelsBtn'); ok((await p.locator('.lrow:disabled').count()) === NLEV - 2, 'Campaign: three failed attempts unlock the next level (bounded frustration)');
  await p.context().close();

  // ================= 11. Layout matrix (portrait 360/375/390/412/430, landscape 667x375 and 844x390) =================
  const MATRIX = [[360, 800], [375, 812], [390, 844], [412, 915], [430, 932], [667, 375], [844, 390]];
  for (const [w, h] of MATRIX) {
    const landscape = w > h; p = await fresh({ viewport: { width: w, height: h } });
    const nm = `${w}x${h}`;
    const hm = await p.evaluate(() => ({ ov: document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1, pb: document.getElementById('homePlay').getBoundingClientRect().bottom, ih: innerHeight }));
    ok(!hm.ov && hm.pb <= hm.ih, `${nm} Home: no page scroll and the primary action is on screen`);
    for (const lvl of [0, 6, 9, 11]) {
      await open(p, lvl); await p.waitForTimeout(120);
      const m = await p.evaluate(() => { const g = (id) => document.getElementById(id).getBoundingClientRect(), vis = (id) => { const e = document.getElementById(id); return e && e.offsetParent !== null; }; const els = ['goals', 'mapcol', 'tray', 'plan', 'bar'].filter(vis).map((id) => [id, g(id)]); let overlap = ''; for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i][1], b = els[j][1]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) overlap += `${els[i][0]}/${els[j][0]} `; } const map = g('map'), run = g('run');
        return { ov: document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1, overlap, mapW: map.width, mapL: map.left, mapR: map.right, mapT: map.top, mapB: map.bottom, runT: run.top, runB: run.bottom, planH: g('plan').height, ih: innerHeight, iw: innerWidth }; });
      const tag = `${nm} L${lvl + 1}`;
      ok(!m.ov, `${tag}: no page scroll during gameplay`);
      ok(m.runT >= 0 && m.runB <= m.ih + 1, `${tag}: RUN SIMULATION fully on screen (${Math.round(m.runT)}..${Math.round(m.runB)} of ${m.ih})`);
      ok(m.mapW >= (landscape ? 150 : 220) && m.mapL >= -1 && m.mapR <= m.iw + 1 && m.mapT >= -1 && m.mapB <= m.ih + 1, `${tag}: the whole board is visible, ${Math.round(m.mapW)}px wide`);
      ok(m.overlap === '', `${tag}: no overlapping regions (${m.overlap || 'none'})`);
      ok(m.planH >= 56, `${tag}: the plan summary keeps room (${Math.round(m.planH)}px)`);
      const sm = await small(p); ok(sm.length === 0, `${tag}: every control is at least 44x44 (${JSON.stringify(sm)})`);
    }
    await open(p, 6); await p.tap('#tool-signal'); await p.getByRole('button', { name: 'Junction A', exact: true }).tap(); await p.waitForTimeout(80);
    const sh = await p.evaluate(() => { const r = document.querySelector('#cfg .box').getBoundingClientRect(), bx = document.querySelector('#cfg .box'); return { t: r.top, b: r.bottom, ih: innerHeight, sc: bx.scrollHeight > bx.clientHeight }; });
    ok(sh.t >= -1 && sh.b <= sh.ih + 1, `${nm}: the configuration sheet stays inside the viewport${sh.sc ? ' (scrolls internally)' : ''}`);
    await p.getByRole('radio', { name: '1 step', exact: true }).tap(); await p.getByRole('radio', { name: 'Vertical roads', exact: true }).tap();
    const ab = await p.evaluate(() => { const vis = (id) => { const a = document.getElementById(id).getBoundingClientRect(); return a.top >= 0 && a.bottom <= innerHeight + 1 && a.width >= 44 && a.height >= 44; }; return vis('cfgApply') && vis('cfgCancel'); });
    ok(ab, `${nm}: Apply and Cancel are on screen without scrolling (at least 44x44)`);
    await p.tap('#cfgApply'); await p.waitForTimeout(60);
    const kept = await plan(p);
    await p.setViewportSize({ width: h, height: w }); await p.waitForTimeout(250);
    ok((await plan(p)) === kept && (await p.evaluate(() => __row.state.levelIdx)) === 6, `${nm}: rotating the device preserves the level and the applied plan`);
    await p.context().close();
  }

  // ================= 12. Focus, keyboard and announcements =================
  p = await fresh(); await open(p, 0);
  await p.focus('#tool-priority'); await p.keyboard.press('Enter'); await p.waitForTimeout(60);
  ok(await p.evaluate(() => __row.state.phase === 'targeting'), 'Keyboard: Enter on a tool starts target selection');
  await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
  ok(await p.locator('#cfg').isVisible() && await p.evaluate(() => document.activeElement.classList.contains('box')), 'Keyboard: choosing a target opens the sheet and focuses the dialog');
  const seen = []; for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => document.getElementById('cfg').contains(document.activeElement))); }
  ok(seen.every(Boolean), 'Keyboard: Tab stays inside the open dialog (12 presses)');
  await p.keyboard.press('Escape'); await p.waitForTimeout(60);
  ok(await p.evaluate(() => document.activeElement && document.activeElement.id === 'tool-priority'), 'Keyboard: Escape closes the sheet and focus returns to the tool');
  ok((await p.locator('main').count()) === 1 && (await p.locator('header').count()) >= 1 && (await p.locator('nav[aria-label]').count()) >= 1 && (await p.locator('[role=dialog][aria-modal=true]').count()) >= 2, 'Landmarks: header, main, labelled nav and modal dialogs are present');
  ok(/Road network for First Junction: 1 junction/.test(await p.locator('#map').getAttribute('aria-label')), 'Board: the canvas has a descriptive accessible name (and the text view lists the same information)');
  await p.context().close();

  // ================= 12a. Vertical slice (brief 8.2): one complete journey on L016 City Exam, all three tools, budget 3 =================
  { const VL = DATA[11], seed = { v: 3, best: Object.fromEntries(DATA.slice(0, 11).map((l) => [l.id, { stars: 3, changes: 1 }])), attempts: {} };
    const c = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true }); const v = await c.newPage(); v.errs = []; v.on('pageerror', (e) => v.errs.push(e.message)); v.on('console', (m) => m.type() === 'error' && v.errs.push(m.text()));
    await v.addInitScript(([sd]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('rowProgress', JSON.stringify(sd)); localStorage.setItem('rowTutorial', '"done"'); localStorage.setItem('rowIntro', '"done"'); sessionStorage.setItem('rowSplash', '1'); } }, [seed]);
    await v.goto(URL_); await v.waitForSelector('#homePlay');
    ok(/CONTINUE/.test(await v.locator('#homePlay').innerText()) && /Level 12 - City Exam/.test(await v.locator('#homePlay').innerText()), 'Slice: Home offers CONTINUE into the right level');
    await v.tap('#homeLevels'); await v.locator('.lrow').nth(11).tap(); await v.waitForTimeout(80);
    ok((await view(v)) === 'briefing' && /City Exam/.test(await v.locator('#briefTitle').innerText()), 'Slice: selecting the level in the Campaign opens its briefing');
    const bt2 = await v.locator('#briefBody').innerText(); ok(/up to 3 changes/.test(bt2) && /One-way/i.test(bt2) && /Priority/.test(bt2) && /Signal/.test(bt2), 'Slice: briefing shows the exact budget and all three interventions');
    await v.tap('#startBtn'); await v.waitForTimeout(80);
    ok(JSON.stringify(await v.evaluate(() => [...document.querySelectorAll('#tray .tool')].map((t) => t.dataset.type).sort())) === JSON.stringify(['one_way', 'priority', 'signal']), 'Slice: the tray offers exactly the three legal tools');
    // partial configuration, preview, cancel
    await v.tap('#tool-signal'); await v.getByRole('button', { name: 'Junction B', exact: true }).tap(); await v.getByRole('radio', { name: '2 steps', exact: true }).tap();
    ok(await v.locator('#cfgApply').isDisabled() && await v.evaluate(() => document.getElementById('app').hasAttribute('inert') && __row.state.draft === null), 'Slice: a partial configuration cannot be applied or run (Apply disabled, page inert, no preview)');
    await v.getByRole('radio', { name: 'Vertical roads', exact: true }).tap();
    ok(await v.evaluate(() => !!__row.state.draft && __row.state.ivs.length === 0), 'Slice: a complete choice previews on the board without touching the plan');
    await v.tap('#cfgCancel'); ok((await plan(v)) === '[]', 'Slice: Cancel leaves the plan unchanged');
    // apply all three, undo one, re-add
    for (const iv of VL.referenceSolution) await applyUI(v, VL, iv);
    ok((await v.locator('.prow').count()) === 2 && /Changes used 2 \/ 3/.test(await v.locator('#budget').innerText()), 'Slice: the two reference one-way changes are applied, appear in the plan, and 2 of 3 budget is shown');
    await v.getByRole('button', { name: /^Remove / }).first().tap(); await v.waitForTimeout(50);
    ok((await v.locator('.prow').count()) === 1 && /Changes used 1 \/ 3/.test(await v.locator('#budget').innerText()), 'Slice: undo (Remove) restores the budget immediately');
    const have = JSON.parse(await plan(v)).map((x) => x.type + x.target); for (const iv of VL.referenceSolution) if (!have.includes(iv.type + iv.target)) await applyUI(v, VL, iv);
    ok((await v.locator('.prow').count()) === 2 && (await plan(v)) !== '[]', 'Slice: the removed change is re-applied through the same flow');
    // run, pause, resume, success
    await v.tap('#run'); await v.waitForTimeout(400); await v.tap('#pause'); const ta = await v.evaluate(() => __row.state.anim.t); await v.waitForTimeout(200);
    ok(ta === (await v.evaluate(() => __row.state.anim.t)), 'Slice: Pause preserves the exact simulation state'); await v.tap('#pause'); await v.tap('#skip'); await v.waitForTimeout(120);
    ok(/^SUCCESS/.test((await v.locator('#resultBody').innerText()).trim()) && /3 of 3 stars/.test(await v.locator('#resultBody').innerText()), 'Slice: the reference plan succeeds with 3 stars');
    ok((await v.locator('#nextBtn').count()) === 0, 'Slice: last level has no NEXT LEVEL');
    // failure and retry
    await v.tap('#retryBtn'); await v.evaluate(() => { __row.state.ivs = []; __row.showView('game'); }); await v.tap('#run'); await v.tap('#skip'); await v.waitForTimeout(100);
    const vf = await v.locator('#resultBody').innerText(); ok(/^PLAN FAILED/.test(vf.trim()) && /First decisive failure/.test(vf) && /Hint 1 of 3/.test(vf), 'Slice: an empty plan fails with the first decisive failure and a hint');
    await v.tap('#retryBtn'); ok((await view(v)) === 'game' && await v.locator('#tray').isVisible(), 'Slice: Retry returns to planning with editing enabled');
    // save and reload
    await v.reload(); await v.waitForSelector('#homePlay'); await v.tap('#homeLevels');
    ok(/Completed - best 3 of 3 stars, 2 changes/.test(await v.locator('.lrow').nth(11).innerText()), 'Slice: the best result survives a reload');
    await v.locator('.lrow').nth(11).tap(); await v.tap('#startBtn'); await v.waitForTimeout(80);
    ok(await v.locator('#loadBest').isVisible(), 'Slice: after reload the saved best plan can be loaded'); await v.tap('#loadBest'); await v.waitForTimeout(80);
    ok((await v.locator('.prow').count()) === 2 && !(await v.locator('#loadBest').isVisible()), 'Slice: loading restores both saved changes');
    // keyboard-only change and the text representation
    // keyboard-only: add a Priority change (third tool) without touching the pointer, reaching the full budget
    await v.focus('#tool-priority'); await v.keyboard.press('Enter'); await v.waitForTimeout(60);
    await v.locator('#targets button:not(#tgtCancel)').first().focus(); await v.keyboard.press('Enter'); await v.waitForTimeout(80);
    await v.getByRole('radio').first().focus(); await v.keyboard.press('Enter'); await v.locator('#cfgApply').focus(); await v.keyboard.press('Enter'); await v.waitForTimeout(80);
    ok((await v.locator('.prow').count()) === 3 && /Changes used 3 \/ 3/.test(await v.locator('#budget').innerText()) && await v.evaluate(() => document.activeElement && !!document.activeElement.closest('#plan, #tray')), 'Slice: a Priority change is added with the keyboard alone, fills the budget to 3 of 3, and focus returns into the plan or tray');
    ok(await v.locator('#tool-signal').isDisabled() && /no changes left/i.test(await v.locator('#tool-signal').getAttribute('aria-label')) && await v.locator('#tool-one_way').isEnabled(), 'Slice: with the budget spent, Signal (no change applied) is disabled and says why, while One-way stays enabled so its changes can be edited');
    await v.locator('#boardText summary').press('Enter'); await v.waitForTimeout(60);
    const sv = await v.locator('#textView').innerText(); ok(/Legal interventions \(up to 3\)/.test(sv) && /Current plan/.test(sv) && /Vehicles/.test(sv), 'Slice: the text representation lists vehicles, legal interventions with the budget, and the plan');
    ok(!(await v.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1)) && v.errs.length === 0, 'Slice: no page scroll at 360x800 and no console errors in the whole journey ' + JSON.stringify(v.errs.slice(0, 2)));
    await c.close(); }

  // ================= 12d. First-time understanding: intro, plain language, guidance after the first failure =================
  { const mkFirst = async () => { const q = await mk(); await q.addInitScript(() => { try { sessionStorage.setItem('rowSplash', '1'); } catch (e) {} }); await q.goto(URL_); await q.waitForSelector('#homePlay'); return q; };
    let q = await mkFirst();
    ok(/PLAY/.test(await q.locator('#homePlay').innerText()), 'First launch: Home offers PLAY');
    await q.tap('#homePlay'); await q.waitForTimeout(80);
    ok((await view(q)) === 'intro' && /How this game works/.test(await q.locator('#intro h1').innerText()), 'Intro: the first PLAY shows "How this game works" before any level');
    const it = await q.locator('#intro').innerText();
    ok(/reach its flag/.test(it) && /Crossings make cars wait/.test(it) && /You decide who goes first/.test(it) && /Press Run and watch/.test(it) && /every vehicle to its flag in time/i.test(it), 'Intro: four panels say what the game is: cars drive to flags, crossings make them wait, you choose who goes first, press Run to see if all arrive in time');
    const ig = await q.evaluate(() => { const sc = document.querySelector('#intro .scroll'), go = document.getElementById('introGo').getBoundingClientRect(); return { fits: sc.scrollHeight <= sc.clientHeight + 1, goOn: go.bottom <= innerHeight && go.height >= 44, panels: document.querySelectorAll('#intro .ipanel').length, svgs: document.querySelectorAll('#intro .ipanel svg').length }; });
    ok(ig.panels === 4 && ig.svgs === 4 && ig.fits && ig.goOn, 'Intro: four illustrated panels fit one screen at 360x800 and GOT IT is on screen and at least 44 px tall');
    await q.tap('#introGo'); await q.waitForTimeout(80);
    ok((await view(q)) === 'briefing' && /Level 1/.test(await q.locator('#briefTitle').innerText()) && (await q.evaluate(() => localStorage.getItem('rowIntro'))) === '"done"', 'Intro: GOT IT continues to the Level 1 briefing and remembers it was seen');
    await q.tap('#briefBack'); await q.tap('#campBack'); await q.tap('#homePlay'); await q.waitForTimeout(80);
    ok((await view(q)) === 'briefing', 'Intro: it is not shown again once seen'); await q.context().close();
    q = await mkFirst(); await q.tap('#homePlay'); await q.evaluate(() => window.__rowBack()); await q.waitForTimeout(60);
    ok((await view(q)) === 'home', 'Intro: Back returns Home'); await q.context().close();
    q = await mk(); await q.addInitScript(() => { try { sessionStorage.setItem('rowSplash', '1'); localStorage.setItem('rowIntro', '"done"'); } catch (e) {} }); await q.goto(URL_); await q.waitForSelector('#homePlay');
    await q.tap('#homeHelp'); await q.tap('#helpIntro'); await q.waitForTimeout(60);
    ok((await view(q)) === 'intro', 'Help: "Show the quick intro" reopens the intro'); await q.tap('#introGo'); await q.waitForTimeout(60);
    ok((await view(q)) === 'help', 'Help: GOT IT returns to How to play (not to a level)'); await q.context().close();
    const sd = { v: 3, best: { L001: { stars: 3, changes: 1 } }, attempts: {} };
    q = await mk(); await q.addInitScript(([d]) => { if (!sessionStorage.getItem('seeded2')) { sessionStorage.setItem('seeded2', '1'); sessionStorage.setItem('rowSplash', '1'); localStorage.setItem('rowProgress', JSON.stringify(d)); } }, [sd]); await q.goto(URL_); await q.waitForSelector('#homePlay'); await q.tap('#homePlay'); await q.waitForTimeout(60);
    ok((await view(q)) === 'briefing', 'Intro: a player who already has progress never sees it on PLAY'); await q.context().close();
    // the first screens of the first level use plain words, and the guidance after the first failure says what to do
    q = await mk(); await q.addInitScript(() => { try { sessionStorage.setItem('rowSplash', '1'); localStorage.setItem('rowIntro', '"done"'); } catch (e) {} }); await q.goto(URL_); await q.waitForSelector('#homePlay'); await q.tap('#homePlay'); await q.tap('#startBtn'); await q.waitForTimeout(100);
    ok(/Every vehicle reaches its flag/.test(await q.locator('#goals').innerText()), 'Level 1: the goal strip states the goal as a sentence ("Every vehicle reaches its flag")');
    ok(/Tutorial 1 of 5/.test(await q.locator('#banner').innerText()) && /Every car is driving to the flag of its colour/.test(await q.locator('#banner').innerText()) && /what happens when you change nothing/.test(await q.locator('#banner').innerText()), 'Tutorial 1: explains what the cars are doing and why to press Run first');
    await q.tap('#run'); await q.tap('#skip'); await q.waitForTimeout(100);
    const rf = await q.locator('#resultBody').innerText();
    ok(/What to do next/.test(rf) && /buses went first/.test(rf) && /Press RETRY/.test(rf) && /Priority/.test(rf), 'First failure: a "What to do next" card explains why and what to press');
    ok(/Blue bus goes first/.test(rf) || /goes first in step/.test(rf), 'First failure: the wait is explained as who went first, in plain words');
    await q.tap('#retryBtn'); await q.waitForTimeout(80);
    ok(/Tutorial 1 of 5/.test(await q.locator('#banner').innerText()) && /Done\. Press Next to continue/.test(await q.locator('#banner').innerText()), 'Tutorial: after a completed stage the banner says what to press (Next)');
    await q.tap('#tutNext'); ok(/Tutorial 2 of 5/.test(await q.locator('#banner').innerText()) && /lets you choose who goes first|it lets you choose who goes first/.test(await q.locator('#banner').innerText()), 'Tutorial 2: explains what Priority is for');
    await q.context().close();
    // a finished tutorial shows no coaching card after a failed run
    q = await fresh(); await open(q, 0); await q.tap('#run'); await q.tap('#skip'); await q.waitForTimeout(80);
    ok(!/What to do next/.test(await q.locator('#resultBody').innerText()), 'After the tutorial: a failed run shows no tutorial coaching'); await q.context().close(); }

  // ================= 12b. Privacy: a full journey makes no network request at all =================
  { const c = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true }); const q1 = await c.newPage(); q1.errs = []; q1.on('pageerror', (e) => q1.errs.push(e.message)); const reqs = []; q1.on('request', (r) => { if (!/^(file|data|blob|about):/.test(r.url()) && !r.url().startsWith(ORIGIN)) reqs.push(r.url()); });
    await q1.addInitScript(TUT_DONE); await q1.goto(URL_); await q1.waitForSelector('#homePlay'); await open(q1, 0); await applyUI(q1, DATA[0], DATA[0].referenceSolution[0]); await q1.tap('#run'); await q1.tap('#skip'); await q1.waitForTimeout(300);
    ok(reqs.length === 0 && q1.errs.length === 0, `Privacy: a complete journey (home, level, plan, run, result) makes 0 requests to any other origin (saw ${reqs.length}: ${reqs.slice(0, 2).join(', ')})`);
    ok(await q1.evaluate(() => !/(https?:)?\/\/(?!www\.w3\.org)[a-z0-9.-]+\.[a-z]{2,}\//i.test(document.documentElement.outerHTML.replace(/xmlns="[^"]*"/g, ''))), 'Privacy: the page source embeds no external URL'); await c.close(); }

  // ================= 12c. Studio opening screen =================
  { const sp = await mk(); await sp.goto(URL_); await sp.waitForSelector('#splash', { state: 'visible' });
    ok((await view(sp)) === 'splash' && /NERD FOX\s*GAME STUDIO/i.test(await sp.locator('#splash h1').innerText()), 'Splash: a cold launch opens on the Nerd Fox Game Studio screen');
    ok(/fox wearing round glasses/.test(await sp.locator('#foxMark').getAttribute('aria-label')) && (await sp.locator('#foxMark').getAttribute('role')) === 'img', 'Splash: the logo has a text alternative');
    const sk = await sp.evaluate(() => { const r = document.getElementById('splashSkip').getBoundingClientRect(); return [r.width, r.height, r.bottom, innerHeight]; });
    ok(sk[0] >= 44 && sk[1] >= 44 && sk[2] <= sk[3], 'Splash: Skip is at least 44x44 and on screen');
    const t0 = Date.now(); await sp.waitForFunction(() => document.body.dataset.view === 'home', null, { timeout: 6000 }); const dt = Date.now() - t0;
    ok(dt < 4500 && (await sp.evaluate(() => sessionStorage.getItem('rowSplash'))) === '1', `Splash: it advances to Home by itself (after about ${dt} ms) and records that it was shown`);
    await sp.reload(); await sp.waitForSelector('#homePlay'); ok((await view(sp)) === 'home', 'Splash: shown once per launch (a reload in the same session goes straight to Home)');
    ok(sp.errs.length === 0, 'Splash: no console errors'); await sp.context().close(); }
  for (const [how, act] of [['a tap anywhere', (pg) => pg.touchscreen.tap(180, 300)], ['the Skip button', (pg) => pg.tap('#splashSkip')], ['Escape', (pg) => pg.keyboard.press('Escape')], ['Android Back', (pg) => pg.evaluate(() => window.__rowBack())]]) {
    const sp = await mk(); await sp.goto(URL_); await sp.waitForSelector('#splash', { state: 'visible' }); await act(sp); await sp.waitForTimeout(120);
    ok((await view(sp)) === 'home' && await sp.locator('#homePlay').isVisible(), `Splash: skipped by ${how}, landing on Home`); await sp.context().close(); }
  { const sp = await mk({ reducedMotion: 'reduce' }); await sp.goto(URL_); await sp.waitForSelector('#splash', { state: 'visible' });
    ok(await sp.evaluate(() => getComputedStyle(document.getElementById('foxMark')).animationName === 'none'), 'Splash (reduced motion): no animation');
    const t1 = Date.now(); await sp.waitForFunction(() => document.body.dataset.view === 'home', null, { timeout: 4000 }); ok(Date.now() - t1 < 2500, 'Splash (reduced motion): shorter hold'); await sp.context().close(); }
  { const sp = await mk({ viewport: { width: 667, height: 375 } }); await sp.goto(URL_); await sp.waitForSelector('#splash', { state: 'visible' });
    const lm = await sp.evaluate(() => ['foxMark', 'splashTitle', 'splashSkip'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
    ok(lm.every(Boolean), 'Splash: logo, name and Skip all fit in landscape 667x375'); await sp.context().close(); }

  // ================= 13. Engine parity, golden hashes, compatibility, typography =================
  p = await fresh(); const golden = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../tests/golden/hashes.json'), 'utf8'));
  const inB = await p.evaluate(() => ({ version: SIM_VERSION, hashes: Object.fromEntries(LEVELS.map((l) => [l.id, { baseline: simulate(l, []).hash, reference: simulate(l, l.referenceSolution).hash }])) }));
  ok(inB.version === golden.simVersion, `Browser engine ${inB.version} matches golden ${golden.simVersion}`);
  ok(Object.keys(inB.hashes).length === NLEV && Object.entries(inB.hashes).every(([id, h]) => JSON.stringify(golden.levels[id]) === JSON.stringify(h)), `Browser (Chromium) event hashes equal the Node golden hashes for all ${NLEV} campaign levels`);
  ok(await p.evaluate(() => getComputedStyle(document.body).fontFamily.startsWith('Inter') && document.fonts.check('500 16px Inter') && document.fonts.check('700 16px Inter')), 'Typography: Inter (500 and 700) is embedded and active');
  ok(await p.evaluate(() => getComputedStyle(document.body).fontVariantNumeric.includes('tabular-nums')), 'Typography: tabular numerals are on');
  await p.context().close();
  const q = await mk(); await q.addInitScript(() => { delete CanvasRenderingContext2D.prototype.roundRect; }); await q.addInitScript(TUT_DONE); await q.goto(URL_); await q.waitForSelector('#homePlay'); await open(q, 0);
  const drawn = await q.evaluate(() => { const cv = document.getElementById('map'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let opaque = 0; const cols = new Set(); for (let i = 0; i < d.length; i += 4 * 97) if (d[i + 3] > 200) { opaque++; cols.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); } return { opaque, colours: cols.size }; });
  ok(drawn.opaque > 500 && drawn.colours >= 6 && q.errs.length === 0, `Compatibility: the board still draws without native canvas roundRect (${drawn.colours} colours, errors: ${q.errs.length})`);
  await q.context().close();

  await b.close(); await srv.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  console.log(failed ? `${failed} CHECK(S) FAILED` : 'ALL CHECKS PASSED'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('E2E CRASHED:', e); process.exit(2); });
