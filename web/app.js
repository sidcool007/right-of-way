// Presentation layer for the browser prototype. Consumes the engine's event stream; never decides outcomes.
const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'rowProgress';
const TYPE_LABEL = { car: 'car', bus: 'bus', emergency: 'ambulance', heavy: 'truck' };
const TYPE_COLOR = { car: '#5aa9ff', bus: '#ff9f43', emergency: '#ff5d5d', heavy: '#b58cff' };

const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = { levelIdx: 0, ivs: [], selected: null, result: null, anim: null, routeFocus: null, progress: loadProgress() };
const level = () => LEVELS[state.levelIdx];

function loadProgress() { try { const p = JSON.parse(localStorage.getItem(SAVE_KEY)); if (p && p.v === 1) return p; } catch (e) {} return { v: 1, best: {} }; }
function saveProgress() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.progress)); } catch (e) {} }

// ---------- geometry ----------
const canvas = $('map'); const ctx = canvas.getContext('2d');
let W = 360, graph = null;
function resize() {
  const w = Math.min(canvas.parentElement.clientWidth || 360, 540);
  const dpr = window.devicePixelRatio || 1;
  W = w; canvas.width = Math.round(w * dpr); canvas.height = Math.round(w * dpr);
  canvas.style.height = w + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
}
const P = (id) => { const l = level().layout[id]; return [l[0] * W, l[1] * W]; };
// Vehicles are drawn between "stop lines" just outside junction boxes, so queued vehicles on different roads never overlap.
function edgeGeom(e) {
  let a = P(e.from), b = P(e.to); const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; const ux = dx / L, uy = dy / L;
  const isIx = (id) => level().nodes.find((n) => n.id === id).kind === 'intersection';
  if (isIx(e.from)) a = [a[0] + ux * 24, a[1] + uy * 24];
  if (isIx(e.to)) b = [b[0] - ux * 24, b[1] - uy * 24];
  return { a, b, ux, uy, off: [-uy * 6, ux * 6] };
}
function distToSeg(px, py, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); }

// ---------- rules view ----------
function rules() { return applyInterventions(level(), state.ivs); }
function plannedRoute(v) { const r = rules(); return r.errors.length ? null : planRoute(graph, r, v.origin, v.destination); }

// ---------- drawing ----------
function draw() {
  if (!graph) return;
  const L = level(); const r = rules();
  ctx.clearRect(0, 0, W, W);
  ctx.lineCap = 'round';
  for (const s of L.segments) {
    const a = P(s.a), b = P(s.b);
    ctx.strokeStyle = state.selected && state.selected.seg === s.id ? '#3d4a60' : '#2c3441'; ctx.lineWidth = 20;
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    ctx.strokeStyle = '#586275'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 6]);
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.setLineDash([]);
    const dirs = r.allowedDirs ? [...r.allowedDirs.get(s.id)] : ['ab', 'ba'];
    if (dirs.length === 1) { // one-way: arrow + badge (not colour alone)
      const [from, to] = dirs[0] === 'ab' ? [a, b] : [b, a];
      arrow(from, to, '#ffc83d');
    }
  }
  if (state.routeFocus) { // planned route of the focused vehicle
    const v = L.vehicles.find((x) => x.id === state.routeFocus); const route = v && plannedRoute(v);
    ctx.strokeStyle = TYPE_COLOR[v.type]; ctx.lineWidth = 4; ctx.globalAlpha = 0.9; ctx.setLineDash([2, 6]);
    if (route) for (const eid of route) { const g = edgeGeom(graph.edges.get(eid)); ctx.beginPath(); ctx.moveTo(g.a[0] + g.off[0], g.a[1] + g.off[1]); ctx.lineTo(g.b[0] + g.off[0], g.b[1] + g.off[1]); ctx.stroke(); }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  for (const n of L.nodes) {
    const [x, y] = P(n.id);
    if (n.kind === 'intersection') {
      const sel = state.selected && state.selected.ix === n.id;
      ctx.fillStyle = '#3a4456'; ctx.strokeStyle = sel ? '#ffc83d' : '#7b879b'; ctx.lineWidth = sel ? 3 : 2;
      ctx.fillRect(x - 16, y - 16, 32, 32); ctx.strokeRect(x - 16, y - 16, 32, 32);
      ctx.fillStyle = '#e8edf4'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n.id, x, y);
      const sg = r.signals && r.signals.get(n.id);
      if (sg) { ctx.fillStyle = '#4cd08a'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.fillText('⏱' + sg.period, x + 12, y - 20); }
      const pr = r.priority && r.priority.get(n.id);
      if (pr) { const seg = L.segments.find((s) => s.id === pr); const other = seg.a === n.id ? seg.b : seg.a; const [ox, oy] = P(other); const d = Math.hypot(ox - x, oy - y) || 1; const sx = x + (ox - x) / d * 30, sy = y + (oy - y) / d * 30; star(sx, sy, 8); }
    } else {
      ctx.fillStyle = '#1a2029'; ctx.strokeStyle = '#7b879b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9aa7b8'; ctx.font = '10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n.id.length > 3 ? n.id.slice(0, 3) : n.id, x, y);
      const starts = L.vehicles.filter((v) => v.origin === n.id).map((v) => v.id), ends = L.vehicles.filter((v) => v.destination === n.id).map((v) => v.id);
      ctx.font = '9px system-ui'; ctx.fillStyle = '#6fb1ff';
      const ty = y < W / 2 ? y + 20 : y - 20;
      const lab = (l) => (l.length > 3 ? `${l[0]}–${l[l.length - 1]}` : l.join(' '));
      if (starts.length) ctx.fillText('▶ ' + lab(starts), clampX(x), ty);
      if (ends.length) { ctx.fillStyle = '#4cd08a'; ctx.fillText('⚑ ' + lab(ends), clampX(x), ty + (y < W / 2 ? 11 : -11) * (starts.length ? 1 : 0)); }
    }
  }
  if (state.anim) { drawLights(state.anim.t); drawVehicles(state.anim.t); }
}
function drawLights(t) {
  const step = Math.max(1, Math.floor(t)), r = rules();
  if (!r.signals) return;
  for (const [ixId, sg] of r.signals) {
    const ix = graph.intersections.get(ixId); if (!ix.signalGroups) continue;
    for (const grp of ix.signalGroups) for (const sid of grp) {
      const seg = level().segments.find((x) => x.id === sid); const [cx, cy] = P(ixId), [ox, oy] = P(seg.a === ixId ? seg.b : seg.a); const d = Math.hypot(ox - cx, oy - cy) || 1;
      const x = cx + (ox - cx) / d * 30 + (-(oy - cy) / d) * -13, y = cy + (oy - cy) / d * 30 + ((ox - cx) / d) * -13;
      const g = signalGreen(ix, sg, sid, step);
      ctx.fillStyle = g ? '#4cd08a' : '#ff6b6b'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#0b0e13'; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g ? '✓' : '✕', x, y + 0.5);
    }
  }
}
const clampX = (x) => Math.max(34, Math.min(W - 34, x));
function arrow(a, b, color) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(mx + ux * 11, my + uy * 11); ctx.lineTo(mx - ux * 6 - uy * 8, my - uy * 6 + ux * 8); ctx.lineTo(mx - ux * 6 + uy * 8, my - uy * 6 - ux * 8); ctx.closePath(); ctx.fill();
}
function star(x, y, r) { ctx.fillStyle = '#ffc83d'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke(); }

// ---------- vehicle tracks from events ----------
function buildTracks(result) {
  const tr = {};
  for (const v of level().vehicles) tr[v.id] = { v, spawn: null, moves: [], arrive: null };
  for (const e of result.events) {
    if (e.type === 'spawn') tr[e.vehicle].spawn = e.step;
    else if (e.type === 'move') tr[e.vehicle].moves.push({ step: e.step, from: e.from, to: e.to });
    else if (e.type === 'arrive') tr[e.vehicle].arrive = e.step;
  }
  return tr;
}
function vehiclePose(tk, t) {
  if (tk.spawn === null || t < tk.spawn) return null;
  if (tk.arrive !== null && t >= tk.arrive) return null;
  let m = null; for (const mv of tk.moves) if (mv.step <= t) m = mv;
  if (!m) { const [x, y] = P(tk.v.origin); return { x, y, waiting: true, edge: null }; }
  const e = graph.edges.get(m.to), g = edgeGeom(e);
  const p = Math.max(0, Math.min(1, (t - m.step) / e.duration));
  return { x: g.a[0] + (g.b[0] - g.a[0]) * p + g.off[0], y: g.a[1] + (g.b[1] - g.a[1]) * p + g.off[1], waiting: p >= 1, edge: m.to, p, moveStep: m.step, g };
}
function drawVehicles(t) {
  const tracks = state.anim.tracks, poses = [];
  for (const id in tracks) { const p = vehiclePose(tracks[id], t); if (p) poses.push({ id, v: tracks[id].v, p }); }
  const byEdge = {};
  for (const q of poses) if (q.p.edge) (byEdge[q.p.edge] = byEdge[q.p.edge] || []).push(q);
  for (const k in byEdge) { // queue stacking: head of line at the end, followers behind it
    const list = byEdge[k].sort((a, b) => a.p.moveStep - b.p.moveStep || (a.id < b.id ? -1 : 1));
    list.forEach((q, i) => { const pp = Math.min(q.p.p, 1 - i * 0.16); const g = q.p.g; q.p.x = g.a[0] + (g.b[0] - g.a[0]) * pp + g.off[0]; q.p.y = g.a[1] + (g.b[1] - g.a[1]) * pp + g.off[1]; });
  }
  const origin = {};
  for (const q of poses) if (!q.p.edge) { const n = origin[q.v.origin] = (origin[q.v.origin] || 0); q.p.x += (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 11; origin[q.v.origin]++; }
  for (const q of poses) drawVehicle(q.p.x, q.p.y, q.v, q.p.waiting);
}
function drawVehicle(x, y, v, waiting) {
  ctx.fillStyle = TYPE_COLOR[v.type]; ctx.strokeStyle = waiting ? '#ff6b6b' : '#0b0e13'; ctx.lineWidth = waiting ? 2.5 : 1.5;
  ctx.beginPath();
  if (v.type === 'bus') ctx.roundRect(x - 11, y - 7, 22, 14, 3);
  else if (v.type === 'emergency') { ctx.moveTo(x, y - 10); ctx.lineTo(x + 10, y + 8); ctx.lineTo(x - 10, y + 8); ctx.closePath(); }
  else if (v.type === 'heavy') ctx.rect(x - 9, y - 9, 18, 18);
  else ctx.arc(x, y, 8, 0, 7);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#0b0e13'; ctx.font = 'bold 8px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(v.id, x, y + (v.type === 'emergency' ? 3 : 0.5));
}

// ---------- UI ----------
function renderLevels() {
  $('levels').innerHTML = '';
  LEVELS.forEach((l, i) => {
    const b = document.createElement('button'); const best = state.progress.best[l.id];
    b.className = i === state.levelIdx ? 'sel' : ''; b.innerHTML = `${l.id.replace('L00', '')}<br><span class="stars">${'★'.repeat(best ? best.stars : 0)}${'☆'.repeat(3 - (best ? best.stars : 0))}</span>`;
    b.setAttribute('aria-label', `Level ${l.id} ${l.title}`); b.onclick = () => loadLevel(i); $('levels').appendChild(b);
  });
}
function renderBrief(evalResult) {
  const L = level(), used = state.ivs.length, budget = L.interventions.budget;
  const mark = (i) => (evalResult ? (evalResult.primary[i].passed ? '<span class="mark ok">✓</span>' : '<span class="mark bad">✗</span>') : '<span class="mark">•</span>');
  const text = (o) => ({ all_arrive: 'Every vehicle reaches its destination', completes_by: `Everyone has arrived by step ${o.step}`, vehicle_arrives_by: `${o.vehicle} arrives by step ${o.step}`, max_total_delay: `Total waiting ≤ ${o.value}`, max_wait: `Nobody waits more than ${o.value} in a row`, interventions_at_most: `Use at most ${o.value} change(s)`, no_deadlock: 'No deadlock' })[o.type];
  const sec = L.objectives.secondary.map((o) => `<li><span class="tier">${o.tier === 2 ? '★★' : '★★★'}</span>${text(o)}</li>`).join('');
  $('brief').innerHTML = `<h2>${L.id.replace('L00', '')}. ${L.title}</h2><div class="tag">${L.scenario}</div>
    <ul>${L.objectives.primary.map((o, i) => `<li>${mark(i)}${text(o)}</li>`).join('')}</ul>
    <div class="tag" style="margin-top:6px">Bonus stars</div><ul>${sec}</ul>
    <div style="margin-top:8px"><b>Changes: ${used} / ${budget}</b></div>`;
  $('vehicles').innerHTML = '';
  for (const v of L.vehicles) { const b = document.createElement('button'); b.className = 'chip' + (state.routeFocus === v.id ? ' sel' : ''); b.textContent = `${v.id} ${TYPE_LABEL[v.type]} ${v.origin}→${v.destination}`; b.onclick = () => { state.routeFocus = state.routeFocus === v.id ? null : v.id; renderBrief(evalResult); draw(); }; $('vehicles').appendChild(b); }
}
function say(m) { $('msg').textContent = m || ''; }

function axisOf(ixId, segIds) { // 'vertical' | 'horizontal' for a signal group, from presentation layout
  const [cx, cy] = level().layout[ixId]; const seg = level().segments.find((x) => x.id === segIds[0]); const [ox, oy] = level().layout[seg.a === ixId ? seg.b : seg.a];
  return Math.abs(oy - cy) >= Math.abs(ox - cx) ? 'vertical' : 'horizontal';
}
function otherEnd(seg, node) { return seg.a === node ? seg.b : seg.a; }
function inspect() {
  const L = level(), sel = state.selected, box = $('inspector');
  if (!sel) { box.innerHTML = '<span class="tag">Tap a junction (square) to change who goes first, or a road to make it one-way. Tap a vehicle chip to see its route.</span>'; return; }
  if (sel.ix) {
    const ix = L.intersections.find((i) => i.id === sel.ix); const cur = state.ivs.find((i) => i.type === 'priority' && i.target === sel.ix);
    const anyHere = L.interventions.available.some((a) => (a.type === 'priority' || a.type === 'signal') && a.targets.includes(sel.ix));
    if (!anyHere) { box.innerHTML = `<b>Junction ${sel.ix}</b><div class="tag">No changes are available here in this level.</div>`; return; }
    const approaches = [...new Set(ix.movements.map((m) => m.from))].sort();
    const canSignal = L.interventions.available.some((a) => a.type === 'signal' && a.targets.includes(sel.ix)) && ix.signalGroups;
    const hasPrio = L.interventions.available.some((a) => a.type === 'priority' && a.targets.includes(sel.ix));
    if (canSignal) signalPanel(box, ix, sel.ix, !hasPrio);
    if (!hasPrio) return;
    box.insertAdjacentHTML('beforeend', canSignal ? '<hr style="border:0;border-top:1px solid var(--line);margin:10px 0">' : '');
    const holder = document.createElement('div'); box.appendChild(holder);
    holder.innerHTML = `<b>Junction ${sel.ix} — who goes first?</b><div class="tag">Priority beats vehicle class when movements conflict. Without it: ambulance, then bus, then longer-waiting, then ID.</div><div class="chips" id="opts"></div>`;
    const opts = holder.querySelector('#opts');
    const none = document.createElement('button'); none.className = 'chip' + (!cur ? ' sel' : ''); none.textContent = 'Default'; none.onclick = () => setIv('priority', sel.ix, null); opts.appendChild(none);
    for (const ap of approaches) { const seg = L.segments.find((s) => s.id === ap); const b = document.createElement('button'); b.className = 'chip' + (cur && cur.params.approach === ap ? ' sel' : ''); b.textContent = `★ from ${otherEnd(seg, sel.ix)}`; b.onclick = () => setIv('priority', sel.ix, { approach: ap }); opts.appendChild(b); }
  } else {
    const seg = L.segments.find((s) => s.id === sel.seg); const cur = state.ivs.find((i) => i.type === 'one_way' && i.target === seg.id);
    const ok = L.interventions.available.some((a) => a.type === 'one_way' && a.targets.includes(seg.id));
    if (!ok) { box.innerHTML = `<b>Road ${seg.a}–${seg.b}</b><div class="tag">This road can't be changed in this level.</div>`; return; }
    box.innerHTML = `<b>Road ${seg.a}–${seg.b}</b><div class="tag">One-way closes the other direction. Traffic that used it re-routes (or fails if there is no other way).</div><div class="chips" id="opts"></div>`;
    const opts = box.querySelector('#opts');
    for (const [lab, dir] of [['Two-way', null], [`${seg.a}→${seg.b} only`, 'ab'], [`${seg.b}→${seg.a} only`, 'ba']]) { const b = document.createElement('button'); b.className = 'chip' + ((cur ? cur.params.direction : null) === dir ? ' sel' : ''); b.textContent = lab; b.onclick = () => setIv('one_way', seg.id, dir ? { direction: dir } : null); opts.appendChild(b); }
  }
}
function signalPanel(box, ix, id, only) {
  const cur = state.ivs.find((i) => i.type === 'signal' && i.target === id);
  const ax = ix.signalGroups.map((g) => axisOf(id, g));
  box.innerHTML = `<b>Junction ${id} — traffic signal</b><div class="tag">Roads take turns. Each phase lasts the chosen number of steps; a vehicle on red waits even if the junction is empty.</div>
    <div class="tag" style="margin-top:6px">Phase length</div><div class="chips" id="sigP"></div><div class="tag" style="margin-top:6px">Green first</div><div class="chips" id="sigF"></div>`;
  const P = box.querySelector('#sigP'), F = box.querySelector('#sigF');
  for (const p of [0, 1, 2, 3, 4]) { const b = document.createElement('button'); b.className = 'chip' + ((cur ? cur.params.period : 0) === p ? ' sel' : ''); b.textContent = p ? `${p} step${p > 1 ? 's' : ''}` : 'Off'; b.onclick = () => setIv('signal', id, p ? { period: p, first: cur ? cur.params.first : 0 } : null); P.appendChild(b); }
  [0, 1].forEach((f) => { const b = document.createElement('button'); b.className = 'chip' + (cur && cur.params.first === f ? ' sel' : ''); b.textContent = `${ax[f]} roads`; b.onclick = () => setIv('signal', id, { period: cur ? cur.params.period : 2, first: f }); F.appendChild(b); });
}
function setIv(type, target, params) {
  stopAnim();
  const next = state.ivs.filter((i) => !(i.type === type && i.target === target));
  if (params) next.push({ type, target, params });
  if (next.length > level().interventions.budget) { say(`No slots left (${level().interventions.budget}). Remove a change first.`); return; }
  const check = applyInterventions(level(), next);
  if (check.errors.length) { say(check.errors[0]); return; }
  state.ivs = next; state.result = null; $('result').style.display = 'none'; say(''); renderBrief(); inspect(); draw();
}

canvas.addEventListener('click', (ev) => {
  if (state.anim && state.anim.playing) return;
  const rc = canvas.getBoundingClientRect(), x = (ev.clientX - rc.left) * (W / rc.width), y = (ev.clientY - rc.top) * (W / rc.height);
  const L = level();
  for (const n of L.nodes) if (n.kind === 'intersection') { const [nx, ny] = P(n.id); if (Math.abs(x - nx) < 24 && Math.abs(y - ny) < 24) { state.selected = { ix: n.id }; inspect(); draw(); return; } }
  let best = null, bd = 16;
  for (const s of L.segments) { const d = distToSeg(x, y, P(s.a), P(s.b)); if (d < bd) { bd = d; best = s; } }
  state.selected = best ? { seg: best.id } : null; inspect(); draw();
});

// ---------- run / playback ----------
function run() {
  const r = rules(); if (r.errors.length) { say(r.errors[0]); return; }
  state.result = simulate(level(), state.ivs);
  state.anim = { t: 0.0, playing: !REDUCED, speed: 1, tracks: buildTracks(state.result), last: performance.now() };
  $('playback').style.display = 'flex'; $('result').style.display = 'none'; $('pause').textContent = 'Pause'; $('speed').textContent = '1×';
  state.selected = null; inspect(); say('');
  if (REDUCED) { $('pause').textContent = 'Play'; say('Reduced motion: use Step to advance one step at a time.'); caption(); draw(); } else requestAnimationFrame(tick);
}
function stopAnim() { state.anim = null; $('playback').style.display = 'none'; $('caption').textContent = ''; draw(); }
function tick(now) {
  const a = state.anim; if (!a) return;
  if (a.playing) { a.t += (now - a.last) / 700 * a.speed; }
  a.last = now;
  const end = state.result.steps + 0.6;
  if (a.t >= end) { a.t = end; a.playing = false; finish(); }
  caption(); draw();
  if (state.anim && state.anim.playing) requestAnimationFrame(tick);
}
function describeWait(e) { const r = e.reason; return r.type === 'red' ? `${e.vehicle} waits at ${e.node}: red signal` : r.type === 'conflict' ? `${e.vehicle} waits at ${e.node}: its path crosses ${r.with}'s` : r.type === 'capacity' ? `${e.vehicle} waits at ${e.node}: road ${r.edge.split(':')[0]} is full` : `${e.vehicle} waits at ${e.node}`; }
function caption() {
  const a = state.anim; if (!a) return; const s = Math.floor(a.t); const evs = state.result.events.filter((e) => e.step === s && (e.type === 'wait' || e.type === 'arrive' || e.type === 'deadlock' || e.type === 'no_route'));
  $('caption').innerHTML = `<b>Step ${s}</b> · ` + (evs.map((e) => e.type === 'wait' ? describeWait(e) : e.type === 'arrive' ? `${e.vehicle} arrives` : e.type === 'deadlock' ? 'DEADLOCK' : '').filter(Boolean).slice(0, 4).join(' · ') || 'moving');
}
function finish() {
  const L = level(), res = state.result, ev = evaluateObjectives(L, res);
  renderBrief(ev); $('pause').textContent = 'Replay';
  const best = state.progress.best[L.id];
  if (ev.valid && (!best || ev.stars > best.stars || (ev.stars === best.stars && state.ivs.length < best.changes))) { state.progress.best[L.id] = { stars: ev.stars, changes: state.ivs.length }; saveProgress(); renderLevels(); }
  const groups = {};
  for (const e of res.events) if (e.type === 'wait') { const k = `${e.vehicle}|${e.node}|${e.reason.type}|${e.reason.with || e.reason.edge}`; (groups[k] = groups[k] || { e, n: 0 }).n++; }
  const why = Object.values(groups).sort((x, y) => y.n - x.n).slice(0, 5).map((g) => `<li>${describeWait(g.e)} <span class="tag">(${g.n} step${g.n > 1 ? 's' : ''})</span></li>`).join('');
  const lines = ev.primary.concat(ev.secondary).map((o) => `<li><span class="mark ${o.passed ? 'ok' : 'bad'}">${o.passed ? '✓' : '✗'}</span>${o.detail}</li>`).join('');
  const headline = ev.valid ? `<span class="big stars">${'★'.repeat(ev.stars)}${'☆'.repeat(3 - ev.stars)}</span> Solved` : '<span class="big bad">Not yet</span>';
  const noRoute = res.vehicles.filter((v) => v.failReason === 'no_route').map((v) => `${v.id} has no legal route`).join(', ');
  $('result').style.display = 'block';
  $('result').innerHTML = `${headline}<div class="tag">${res.outcome === 'completed' ? `Finished in ${res.steps} steps` : `Run ended: ${res.outcome}`} · ${state.ivs.length} change(s) · total waiting ${res.metrics.totalDelay}</div>
    <ul>${lines}</ul>${noRoute ? `<div class="bad">${noRoute}</div>` : ''}<div class="tag" style="margin-top:8px">Why traffic waited</div><ul>${why || '<li>Nobody waited.</li>'}</ul>${ev.valid ? '' : `<div class="hint">Hint: ${L.hint}</div>`}`;
}
$('run').onclick = run;
$('undo').onclick = () => { stopAnim(); state.ivs.pop(); state.result = null; $('result').style.display = 'none'; say(''); renderBrief(); inspect(); draw(); };
$('reset').onclick = () => { stopAnim(); state.ivs = []; state.selected = null; state.result = null; $('result').style.display = 'none'; say(''); renderBrief(); inspect(); draw(); };
$('pause').onclick = () => { const a = state.anim; if (!a) return; if (a.t >= state.result.steps + 0.6) { a.t = 0; a.playing = true; a.last = performance.now(); $('pause').textContent = 'Pause'; requestAnimationFrame(tick); return; } a.playing = !a.playing; $('pause').textContent = a.playing ? 'Pause' : 'Play'; if (a.playing) { a.last = performance.now(); requestAnimationFrame(tick); } };
$('step').onclick = () => { const a = state.anim; if (!a) return; a.playing = false; $('pause').textContent = 'Play'; a.t = Math.min(state.result.steps + 0.6, Math.floor(a.t) + 1); caption(); draw(); if (a.t >= state.result.steps + 0.6) finish(); };
$('speed').onclick = () => { const a = state.anim; if (!a) return; a.speed = a.speed === 1 ? 2 : a.speed === 2 ? 4 : 1; $('speed').textContent = a.speed + '×'; };
$('skip').onclick = () => { const a = state.anim; if (!a) return; a.t = state.result.steps + 0.6; a.playing = false; caption(); draw(); finish(); };

function loadLevel(i) {
  stopAnim(); state.levelIdx = i; state.ivs = []; state.selected = null; state.result = null; state.routeFocus = null;
  graph = buildGraph(level()); $('result').style.display = 'none'; say('');
  renderLevels(); renderBrief(); inspect(); resize();
}
function howTo() {
  let seen = false; try { seen = localStorage.getItem('rowHowTo') === '1'; } catch (e) {}
  const box = $('howto'); if (seen) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  box.innerHTML = '<b>How to play</b><ul><li><b>1.</b> Read the goals. Vehicles (▶ start, ⚑ destination) drive on their own.</li><li><b>2.</b> Tap a junction or road to change one rule. You have a limited number of changes.</li><li><b>3.</b> Press Run and watch. Red rings mark vehicles that are waiting - the list afterwards says why.</li></ul><button id="gotit" style="margin-top:6px">Got it</button>';
  $('gotit').onclick = () => { try { localStorage.setItem('rowHowTo', '1'); } catch (e) {} box.style.display = 'none'; };
}
window.addEventListener('resize', resize);
window.__row = { state, loadLevel, run, setIv, get level() { return level(); } };
howTo();
loadLevel(0);

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
