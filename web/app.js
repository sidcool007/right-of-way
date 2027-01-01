// Presentation layer for the browser prototype. Consumes the engine's event stream; never decides outcomes.
const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'rowProgress', SET_KEY = 'rowSettings', TUT_KEY = 'rowTutorial';
const TYPE_LABEL = { car: 'car', bus: 'bus', emergency: 'ambulance', heavy: 'truck' };
const TYPE_COLOR = { car: '#5aa9ff', bus: '#ff9f43', emergency: '#f4f6f8', heavy: '#b58cff' };
const CROSS = 0.45; // visual junction-crossing time in steps (presentation only)
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- storage (versioned, tolerant of corruption) ----------
function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
let saveFailed = false;
function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { if (k === SAVE_KEY) saveFailed = true; return false; } }
const validIv = (iv) => iv && typeof iv === 'object' && ['one_way', 'priority', 'signal'].includes(iv.type) && typeof iv.target === 'string' && iv.params && typeof iv.params === 'object';
function loadProgress() { // schema v3 {best:{id:{stars,changes,ivs?}}, attempts}; migrates v1/v2 and tolerates garbage
  const p = readJSON(SAVE_KEY), out = { v: 3, best: {}, attempts: {} };
  if (p && [1, 2, 3].includes(p.v) && p.best && typeof p.best === 'object') {
    for (const k in p.best) {
      const b = p.best[k];
      if (b && Number.isInteger(b.stars) && b.stars >= 0 && b.stars <= 3) { out.best[k] = { stars: b.stars, changes: Number.isInteger(b.changes) ? b.changes : 99 }; if (Array.isArray(b.ivs) && b.ivs.length <= 10 && b.ivs.every(validIv)) out.best[k].ivs = b.ivs; }
    }
    if (p.v >= 2 && p.attempts && typeof p.attempts === 'object') for (const k in p.attempts) if (Number.isInteger(p.attempts[k])) out.attempts[k] = p.attempts[k];
  }
  return out;
}
const settings = Object.assign({ sound: true, haptics: true }, readJSON(SET_KEY) || {});
const saveSettings = () => writeJSON(SET_KEY, settings);

// ---------- audio + haptics (synthesised, no assets) ----------
const Sfx = {
  ctx: null,
  unlock() { if (!settings.sound) return; try { if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; this.ctx = new AC(); } if (this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) {} },
  tone(f, d = 0.12, type = 'sine', v = 0.07, delay = 0) {
    if (!settings.sound || !this.ctx) return; const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + d + 0.03);
  },
  click() { this.tone(520, 0.05, 'triangle', 0.05); },
  place() { this.tone(440, 0.07, 'triangle', 0.07); this.tone(660, 0.09, 'triangle', 0.07, 0.07); },
  tick() { this.tone(190, 0.04, 'square', 0.018); },
  arrive(i) { this.tone(600 + Math.min(i, 8) * 55, 0.12, 'sine', 0.06); },
  red() { this.tone(150, 0.14, 'sawtooth', 0.025); },
  win(stars) { [523, 659, 784, 1047].slice(0, 2 + stars).forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.08, i * 0.11)); },
  fail() { this.tone(220, 0.2, 'sawtooth', 0.05); this.tone(165, 0.3, 'sawtooth', 0.05, 0.18); },
};
const buzz = (p) => {
  if (!settings.haptics) return;
  try {
    if (window.RowNative && window.RowNative.vibrate) window.RowNative.vibrate([].concat(p).join(',')); // Android app: native bridge
    else if (navigator.vibrate) navigator.vibrate(p);
  } catch (e) {}
};
document.addEventListener('pointerdown', () => Sfx.unlock(), { passive: true });

const state = { levelIdx: 0, ivs: [], selected: null, result: null, anim: null, routeFocus: null, progress: loadProgress(), pulse: null };
const level = () => LEVELS[state.levelIdx];
const isSolved = (id) => !!(state.progress.best[id] && state.progress.best[id].stars >= 1);
const unlocked = (i) => i === 0 || isSolved(LEVELS[i - 1].id) || (state.progress.attempts[LEVELS[i - 1].id] || 0) >= 3;
function saveProgress() { writeJSON(SAVE_KEY, state.progress); }

// ---------- geometry ----------
const canvas = $('map'); const ctx = canvas.getContext('2d');
let W = 360, graph = null;
function resize() {
  const lay = $('layout'), mc = $('mapcol'), wide = innerWidth >= 820 || (innerWidth > innerHeight && innerHeight <= 560);
  const h = (id) => { const e = $(id); return e && e.offsetParent !== null ? e.getBoundingClientRect().height + 6 : 0; };
  const cap = 2.5 * 12.5 * 1.25 + 3; // caption height
  const ys = Object.values(level().layout).map((l) => l[1]), m = 0.085; OY = Math.max(0, Math.min(...ys) - m); const ratio = Math.max(0.6, Math.min(1, Math.max(...ys) + m) - OY);
  let w;
  if (wide) { w = Math.min(lay.clientWidth * 0.55, (lay.clientHeight - cap) / ratio); }
  else {
    const fixed = h('goals') + h('coach') + h('msg') + h('bar') + cap + 6;
    const base = innerHeight < 620 ? 120 : 150, need = state.selected ? $('inspector').scrollHeight + 4 : 0;
    const inspectorMin = Math.min(Math.max(base, need), Math.max(base, Math.floor(innerHeight * 0.36))); // an open rule panel gets the room it needs
    w = Math.min(lay.clientWidth, (lay.clientHeight - fixed - inspectorMin) / ratio);
  }
  w = Math.floor(Math.max(220, Math.min(w, 720))); H = Math.round(w * ratio);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  W = w; canvas.width = Math.round(w * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = w + 'px'; canvas.style.height = H + 'px'; mc.style.width = w + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
}
const FS = (n) => Math.round(Math.max(n, (W / 360) * n) * 10) / 10;
let H = 0, OY = 0; // canvas height and the layout's vertical offset: the map is cropped to the city's own extent
const P = (id) => { const l = level().layout[id]; return [l[0] * W, (l[1] - OY) * W]; };
const isIx = (id) => level().nodes.find((n) => n.id === id).kind === 'intersection';
// Vehicles are drawn between "stop lines" just outside junction boxes, so queued vehicles on different roads never overlap.
function edgeGeom(e) {
  let a = P(e.from), b = P(e.to); const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; const ux = dx / L, uy = dy / L;
  const gap = W * 0.066;
  if (isIx(e.from)) a = [a[0] + ux * gap, a[1] + uy * gap];
  if (isIx(e.to)) b = [b[0] - ux * gap, b[1] - uy * gap];
  return { a, b, ux, uy, off: [-uy * W * 0.017, ux * W * 0.017] };
}
function distToSeg(px, py, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); }

// ---------- rules view ----------
const rules = () => applyInterventions(level(), state.ivs);
function plannedRoute(v) { const r = rules(); return r.errors.length ? null : planRoute(graph, r, v.origin, v.destination); }

// ---------- drawing ----------
// Palette mirrors the CSS tokens in docs/DESIGN_SYSTEM.md. Colour is never the only carrier of meaning (shape/glyph/label accompany it).
const PAL = { ground: '#0e1218', block: '#10161d', curb: '#1a2029', asphalt: '#2b323d', asphaltSel: '#3a4658', centre: '#6b7688', plaza: '#394353', plazaEdge: '#7b879b', gold: '#ffc83d', ok: '#4cd08a', bad: '#ff6b6b', ink: '#0b0e13' };
function roadPoints(s) { const a = P(s.a), b = P(s.b), dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; return { a, b, ux: dx / d, uy: dy / d, len: d }; }
function chevron(x, y, ux, uy, size, color, alpha = 1) { ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, size * 0.28); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x - ux * size - uy * size, y - uy * size + ux * size); ctx.lineTo(x + ux * size * 0.4, y + uy * size * 0.4); ctx.lineTo(x - ux * size + uy * size, y - uy * size - ux * size); ctx.stroke(); ctx.restore(); }
function draw() {
  if (!graph) return;
  const L = level(), r = rules(), k = W / 360;
  ctx.clearRect(0, 0, W, H); ctx.lineCap = 'round';
  ctx.fillStyle = PAL.ground; ctx.fillRect(0, 0, W, H);
  // faint city blocks (urban ground texture; purely decorative)
  const bs = W / 8; ctx.fillStyle = PAL.block;
  for (let gx = 0; gx < 8; gx++) for (let gy = 0; gy < Math.ceil(H / bs); gy++) { ctx.beginPath(); ctx.roundRect(gx * bs + 5 * k, gy * bs + 5 * k, bs - 10 * k, bs - 10 * k, 7 * k); ctx.fill(); }
  // roads: curb, asphalt, centre line
  for (const sg of L.segments) {
    const { a, b } = roadPoints(sg), sel = state.selected && state.selected.seg === sg.id;
    ctx.strokeStyle = PAL.curb; ctx.lineWidth = 28 * k; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    ctx.strokeStyle = sel ? PAL.asphaltSel : PAL.asphalt; ctx.lineWidth = 21 * k; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    if (sel) { ctx.strokeStyle = PAL.gold; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
    ctx.strokeStyle = PAL.centre; ctx.lineWidth = 1.4; ctx.setLineDash([6 * k, 7 * k]); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.setLineDash([]);
  }
  // one-way: repeating chevrons along the open direction (shape, not colour)
  for (const sg of L.segments) {
    const dirs = [...r.allowedDirs.get(sg.id)]; if (dirs.length !== 1) continue;
    const { a, b, ux, uy, len } = roadPoints(sg), sgn = dirs[0] === 'ab' ? 1 : -1, step = 30 * k;
    for (let t = step * 0.7; t < len - step * 0.4; t += step) { const c = sgn > 0 ? t : len - t; chevron(a[0] + ux * c, a[1] + uy * c, ux * sgn, uy * sgn, 5 * k, PAL.gold, 0.95); }
  }
  // previewed route of the focused vehicle
  if (state.routeFocus) {
    const v = L.vehicles.find((x) => x.id === state.routeFocus), route = v && plannedRoute(v);
    ctx.strokeStyle = TYPE_COLOR[v.type]; ctx.lineWidth = 4 * k; ctx.setLineDash([2 * k, 6 * k]);
    if (route) for (const eid of route) { const g = edgeGeom(graph.edges.get(eid)); ctx.beginPath(); ctx.moveTo(g.a[0] + g.off[0], g.a[1] + g.off[1]); ctx.lineTo(g.b[0] + g.off[0], g.b[1] + g.off[1]); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  // junctions: crosswalk bars + stop line on each approach, then the plaza
  for (const n of L.nodes) if (n.kind === 'intersection') {
    const [x, y] = P(n.id), h = 15 * k;
    for (const sg of L.segments) {
      if (sg.a !== n.id && sg.b !== n.id) continue;
      const other = P(sg.a === n.id ? sg.b : sg.a), dx = other[0] - x, dy = other[1] - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, px = -uy, py = ux;
      ctx.strokeStyle = 'rgba(232,237,244,0.34)'; ctx.lineWidth = 2.2 * k;
      for (let i = -2; i <= 2; i++) { const cx = x + ux * 24 * k + px * i * 4 * k, cy = y + uy * 24 * k + py * i * 4 * k; ctx.beginPath(); ctx.moveTo(cx - ux * 3 * k, cy - uy * 3 * k); ctx.lineTo(cx + ux * 3 * k, cy + uy * 3 * k); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(232,237,244,0.7)'; ctx.lineWidth = 2 * k; const sx = x + ux * 30 * k, sy = y + uy * 30 * k; ctx.beginPath(); ctx.moveTo(sx + px * 8 * k, sy + py * 8 * k); ctx.lineTo(sx - px * 8 * k, sy - py * 8 * k); ctx.stroke();
    }
    const sel = state.selected && state.selected.ix === n.id;
    ctx.fillStyle = PAL.plaza; ctx.strokeStyle = sel ? PAL.gold : PAL.plazaEdge; ctx.lineWidth = sel ? 3 : 2; ctx.beginPath(); ctx.roundRect(x - h, y - h, 2 * h, 2 * h, 6 * k); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e8edf4'; ctx.font = `bold ${FS(12)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n.id, x, y);
    const sgn = r.signals.get(n.id);
    if (sgn) { ctx.fillStyle = PAL.ok; ctx.font = `bold ${FS(10)}px system-ui`; ctx.textAlign = 'left'; ctx.fillText('⏱' + sgn.period, x + h * 0.9, y - h * 1.35); }
    const pr = r.priority.get(n.id);
    if (pr) { // gold star on the plaza edge + chevrons flowing INTO the junction along the chosen road
      const seg = L.segments.find((q) => q.id === pr), other = P(otherEnd(seg, n.id)), dx = other[0] - x, dy = other[1] - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      for (let i = 0; i < 3; i++) chevron(x + ux * (44 + i * 13) * k, y + uy * (44 + i * 13) * k, -ux, -uy, 4.2 * k, PAL.gold, 1 - i * 0.22);
      star(x + ux * 29 * k, y + uy * 29 * k, 8.5 * k);
    }
  }
  // terminals: gate rings + start/destination markers
  for (const n of L.nodes) if (n.kind === 'terminal') {
    const [x, y] = P(n.id);
    ctx.fillStyle = '#10161d'; ctx.strokeStyle = PAL.plazaEdge; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 11 * k, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c3ccd8'; ctx.font = `${FS(10)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n.id.length > 3 ? n.id.slice(0, 3) : n.id, x, y);
    const starts = L.vehicles.filter((v) => v.origin === n.id).map((v) => v.id), ends = L.vehicles.filter((v) => v.destination === n.id).map((v) => v.id);
    const lab = (l) => (l.length > 3 ? `${l[0]}–${l[l.length - 1]}` : l.join(' '));
    ctx.font = `${FS(9.5)}px system-ui`; const dy = 20 * k, ty = y < H / 2 ? y + dy : y - dy, stp = (y < H / 2 ? 1 : -1) * FS(11);
    let row = 0;
    if (starts.length) { ctx.fillStyle = '#7fbcff'; ctx.fillText('▶ ' + lab(starts), clampX(x), ty + stp * row++); }
    if (ends.length) { ctx.fillStyle = PAL.ok; ctx.fillText('⚑ ' + lab(ends), clampX(x), ty + stp * row); }
  }
  if (state.anim) { drawLights(state.anim.t); drawVehicles(state.anim.t); }
  if (state.pulse && state.pulse.ix) { const [x, y] = P(state.pulse.ix), ph = REDUCED ? 0.35 : (Date.now() % 1000) / 1000; /* static ring under reduced motion */ ctx.strokeStyle = `rgba(255,200,61,${1 - ph})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, (24 + ph * 18) * k, 0, 7); ctx.stroke(); }
}
const clampX = (x) => Math.max(W * 0.1, Math.min(W * 0.9, x));
function star(x, y, r) { ctx.fillStyle = PAL.gold; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.stroke(); }
function drawLights(t) { // signal heads at each approach stop line: glyph + colour
  const step = Math.max(1, Math.floor(t)), r = rules(), k = W / 360;
  for (const [ixId, sg] of r.signals) {
    const ix = graph.intersections.get(ixId); if (!ix.signalGroups) continue;
    for (const grp of ix.signalGroups) for (const sid of grp) {
      const seg = level().segments.find((x) => x.id === sid), [cx, cy] = P(ixId), [ox, oy] = P(seg.a === ixId ? seg.b : seg.a), d = Math.hypot(ox - cx, oy - cy) || 1, ux = (ox - cx) / d, uy = (oy - cy) / d;
      const x = cx + ux * 33 * k + uy * 15 * k, y = cy + uy * 33 * k - ux * 15 * k, g = signalGreen(ix, sg, sid, step);
      ctx.fillStyle = '#10161d'; ctx.strokeStyle = PAL.plazaEdge; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(x - 7 * k, y - 7 * k, 14 * k, 14 * k, 4 * k); ctx.fill(); ctx.stroke();
      ctx.fillStyle = g ? PAL.ok : PAL.bad; ctx.beginPath(); ctx.arc(x, y, 5 * k, 0, 7); ctx.fill();
      ctx.fillStyle = PAL.ink; ctx.font = `bold ${FS(8)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g ? '✓' : '✕', x, y + 0.5);
    }
  }
}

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
  let idx = -1; tk.moves.forEach((mv, i) => { if (mv.step <= t) idx = i; });
  if (idx < 0) { const [x, y] = P(tk.v.origin); return { x, y, hx: 1, hy: 0, waiting: true, edge: null }; }
  const m = tk.moves[idx], e = graph.edges.get(m.to), g = edgeGeom(e);
  const start = [g.a[0] + g.off[0], g.a[1] + g.off[1]];
  if (idx > 0 && t - m.step < CROSS) { // smooth visual crossing of the junction box
    const pe = graph.edges.get(tk.moves[idx - 1].to), pg = edgeGeom(pe), from = [pg.b[0] + pg.off[0], pg.b[1] + pg.off[1]], q = (t - m.step) / CROSS, dx = start[0] - from[0], dy = start[1] - from[1], d = Math.hypot(dx, dy) || 1;
    return { x: from[0] + dx * q, y: from[1] + dy * q, hx: q < 0.5 ? pg.ux : g.ux, hy: q < 0.5 ? pg.uy : g.uy, waiting: false, edge: m.to, crossing: true, p: 0, moveStep: m.step, g };
  }
  const p = Math.max(0, Math.min(1, (t - m.step) / e.duration));
  return { x: start[0] + (g.b[0] - g.a[0]) * p, y: start[1] + (g.b[1] - g.a[1]) * p, hx: g.ux, hy: g.uy, waiting: p >= 1, edge: m.to, p, moveStep: m.step, g };
}
function drawVehicles(t) {
  const tracks = state.anim.tracks, poses = [];
  for (const id in tracks) { const p = vehiclePose(tracks[id], t); if (p) poses.push({ id, v: tracks[id].v, p }); }
  const byEdge = {};
  for (const q of poses) if (q.p.edge && !q.p.crossing) (byEdge[q.p.edge] = byEdge[q.p.edge] || []).push(q);
  for (const k in byEdge) {
    byEdge[k].sort((a, b) => a.p.moveStep - b.p.moveStep || (a.id < b.id ? -1 : 1)).forEach((q, i) => {
      const pp = Math.min(q.p.p, 1 - i * 0.16), g = q.p.g;
      q.p.x = g.a[0] + g.off[0] + (g.b[0] - g.a[0]) * pp; q.p.y = g.a[1] + g.off[1] + (g.b[1] - g.a[1]) * pp;
    });
  }
  const origin = {};
  for (const q of poses) if (!q.p.edge) { const n = origin[q.v.origin] || 0; q.p.x += (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 13 * (W / 360); q.p.noLabel = n > 0; origin[q.v.origin] = n + 1; }
  for (const q of poses) drawVehicle(q.p, q.v);
}
function drawVehicle(p, v) {
  const k = W / 360, ang = Math.atan2(p.hy, p.hx), col = TYPE_COLOR[v.type];
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
  ctx.lineWidth = 1.4; ctx.strokeStyle = PAL.ink; ctx.fillStyle = col;
  const body = (x, y, w, h, rad) => { ctx.beginPath(); ctx.roundRect(x * k, y * k, w * k, h * k, rad * k); ctx.fill(); ctx.stroke(); };
  const glass = (x, y, w, h) => { ctx.fillStyle = 'rgba(11,14,19,0.78)'; ctx.fillRect(x * k, y * k, w * k, h * k); };
  if (v.type === 'bus') { body(-13, -6.2, 26, 12.4, 3.2); for (let i = 0; i < 4; i++) glass(-10 + i * 5.4, -4.2, 3.6, 8.4); glass(9, -4.6, 2.4, 9.2); }
  else if (v.type === 'emergency') { body(-11, -6, 22, 12, 3); ctx.fillStyle = '#d63a3a'; ctx.fillRect(-4.2 * k, -1.2 * k, 8.4 * k, 2.4 * k); ctx.fillRect(-1.2 * k, -4.2 * k, 2.4 * k, 8.4 * k); glass(6.5, -4.4, 3, 8.8); ctx.fillStyle = '#ff4d4d'; ctx.fillRect(2.4 * k, -5.2 * k, 2.6 * k, 3.4 * k); ctx.fillStyle = '#4da3ff'; ctx.fillRect(2.4 * k, 1.8 * k, 2.6 * k, 3.4 * k); }
  else if (v.type === 'heavy') { body(-13, -6, 17, 12, 1.6); ctx.fillStyle = '#8a64d6'; ctx.beginPath(); ctx.roundRect(5 * k, -5 * k, 8 * k, 10 * k, 2 * k); ctx.fill(); ctx.stroke(); glass(9.4, -3.6, 2.6, 7.2); }
  else { body(-9, -5.4, 18, 10.8, 3.4); glass(1.5, -4, 4.6, 8); glass(-6.4, -3.6, 2.4, 7.2); }
  ctx.restore();
  if (p.waiting) { ctx.save(); ctx.strokeStyle = PAL.bad; ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(p.x, p.y, 13 * k, 0, 7); ctx.stroke(); ctx.restore(); }
  if (p.noLabel) return; // vehicles queued behind the front one at a start gate are listed by the gate label
  ctx.fillStyle = '#f2f5f9'; ctx.strokeStyle = 'rgba(11,14,19,0.9)'; ctx.lineWidth = 2.4; ctx.font = `bold ${FS(8.5)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeText(v.id, p.x, p.y - 12 * k); ctx.fillText(v.id, p.x, p.y - 12 * k);
}

// ---------- tutorial (guided first level) ----------
const tut = { active: false, step: 0 };
const TUT = [
  { html: '<b>Welcome.</b> Vehicles drive on their own. Press <b>Run</b> to watch what happens.', btn: 'run' },
  { html: 'The commuter cars (blue) were late: the buses (orange) win at junction <b>C</b> by default. <b>Tap junction C</b>.', pulse: 'C' },
  { html: 'Choose <b>★ from E</b> (or W): that road now goes first, even ahead of the buses.' },
  { html: 'Now press <b>Run</b> again.', btn: 'run' },
  { html: '<b>Solved!</b> Priority overrides vehicle type for ordinary traffic. Later levels add one-way roads, signals and ambulances.' },
];
function tutShow() {
  const box = $('coach'), st = TUT[tut.step];
  document.querySelectorAll('.glow').forEach((b) => b.classList.remove('glow'));
  if (!tut.active || !st) { box.style.display = 'none'; state.pulse = null; resize(); return; }
  box.style.display = 'block'; box.innerHTML = `${st.html} <button class="chip" id="tutSkip" style="min-height:36px;padding:4px 8px">Skip</button>`;
  $('tutSkip').onclick = tutEnd; state.pulse = st.pulse ? { ix: st.pulse } : null;
  if (st.btn) $(st.btn).classList.add('glow');
  resize();
}
function tutEnd() { tut.active = false; writeJSON(TUT_KEY, 'done'); tutShow(); }
function tutStart() { tut.active = true; tut.step = 0; closeSheets(); if (state.levelIdx !== 0) loadLevel(0); else { state.ivs = []; state.result = null; hideResult(); renderBrief(); inspect(); draw(); } tutShow(); }
function tutEvent(name, data) {
  if (!tut.active) return;
  if (name === 'run-finished') { if (tut.step === 0 && !data.valid) tut.step = 1; else if (tut.step === 3) tut.step = data.valid ? 4 : 1; else if (tut.step === 1 && data.valid) tut.step = 4; if (tut.step === 4) writeJSON(TUT_KEY, 'done'); }
  else if (name === 'select-ix' && data === 'C' && tut.step === 1) tut.step = 2;
  else if (name === 'iv-set' && tut.step === 2 && data.type === 'priority' && data.target === 'C') { if (data.params && (data.params.approach === 'sE' || data.params.approach === 'sW')) tut.step = 3; else say('Try the east or west road: ★ from E / ★ from W.'); }
  tutShow();
}
if (!REDUCED) setInterval(() => { if (state.pulse && !state.anim) draw(); }, 90);

// ---------- sheets ----------
const sheets = ['levelSheet', 'briefing', 'result', 'settings'];
const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
let lastFocus = null;
const sheetOpen = () => sheets.find((id) => $(id).style.display === 'flex');
function setBackgroundInert(on) { for (const id of ['app', 'home', 'chapters', 'help', 'about']) { const e = $(id); if (!e) continue; if (on) { e.setAttribute('inert', ''); e.setAttribute('aria-hidden', 'true'); } else { e.removeAttribute('inert'); e.removeAttribute('aria-hidden'); } } }
function openSheet(id) {
  if (!sheetOpen() && document.activeElement && document.activeElement !== document.body) lastFocus = document.activeElement;
  $(id).style.display = 'flex'; setBackgroundInert(true);
  const box = $(id).querySelector('.box'); if (box) box.focus({ preventScroll: true }); // SR reads the dialog name; Tab then reaches its buttons
}
function closeSheet(id) {
  if ($(id).style.display !== 'flex') return;
  $(id).style.display = 'none';
  if (!sheetOpen()) { setBackgroundInert(false); const t = lastFocus && document.contains(lastFocus) && lastFocus.offsetParent !== null ? lastFocus : (document.body.dataset.view === 'game' ? $('levelBtn') : $('homePlay')); lastFocus = null; try { t.focus({ preventScroll: true }); } catch (e) {} }
}
const closeSheets = () => sheets.forEach(closeSheet);
// keep Tab inside the open dialog (and inside the welcome overlay)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const open = sheetOpen(), root = open ? $(open) : ($('howto').style.display === 'flex' ? $('howto') : null); if (!root) return;
  const items = [...root.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
  if (!items.length) { e.preventDefault(); return; }
  const first = items[0], last = items[items.length - 1], active = document.activeElement;
  if (!root.contains(active) || (e.shiftKey && (active === first || active === root.querySelector('.box'))) ) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
});
function announce(m) { const el = $('announce'); el.textContent = ''; setTimeout(() => { el.textContent = m; }, 40); }
function hideResult() { closeSheet('result'); }

// ---------- level chrome ----------
function goalShort(o) { return ({ all_arrive: 'all arrive', completes_by: `all done by ${o.step}`, vehicle_arrives_by: `${o.vehicle} by ${o.step}`, max_total_delay: `delay ≤${o.value}`, max_wait: `wait ≤${o.value}`, interventions_at_most: `≤${o.value} changes`, no_deadlock: 'no deadlock' })[o.type]; }
function objText(o) { return ({ all_arrive: 'Every vehicle reaches its destination', completes_by: `Everyone has arrived by step ${o.step}`, vehicle_arrives_by: `${o.vehicle} arrives by step ${o.step}`, max_total_delay: `Total waiting ≤ ${o.value}`, max_wait: `Nobody waits more than ${o.value} in a row`, interventions_at_most: `Use at most ${o.value} change(s)`, no_deadlock: 'No deadlock' })[o.type]; }
function renderLevels() {
  const box = $('levels'); box.innerHTML = '';
  LEVELS.forEach((l, i) => {
    const b = document.createElement('button'), best = state.progress.best[l.id], lock = !unlocked(i), n = best ? best.stars : 0;
    b.className = i === state.levelIdx ? 'sel' : ''; b.disabled = lock;
    b.innerHTML = `<span><b>${lock ? '🔒' : i + 1}</b> &nbsp;${l.title}</span><span class="stars">${'★'.repeat(n)}${'☆'.repeat(3 - n)}</span>`;
    b.setAttribute('aria-label', `Level ${i + 1} ${l.title}${lock ? ', locked: solve the previous level or try it 3 times' : `, ${n} of 3 stars`}`);
    if (i === state.levelIdx) b.setAttribute('aria-current', 'true');
    b.onclick = () => { Sfx.click(); closeSheet('levelSheet'); loadLevel(i, true); }; box.appendChild(b);
  });
  const best = state.progress.best[level().id], n = best ? best.stars : 0;
  $('levelName').textContent = `${state.levelIdx + 1}. ${level().title}`;
  $('levelStars').textContent = '★'.repeat(n) + '☆'.repeat(3 - n);
  $('levelSr').textContent = `, ${n} of 3 stars. Choose a level`;
}
function renderBrief(ev) {
  const L = level(), used = state.ivs.length, budget = L.interventions.budget;
  const mk = (i) => (ev ? (ev.primary[i].passed ? 'ok' : 'bad') : '');
  $('goals').innerHTML = `<span class="g">${L.objectives.primary.map((o, i) => `<span class="${mk(i)}">${ev ? (ev.primary[i].passed ? '✓ ' : '✗ ') : ''}${goalShort(o)}</span>`).join(' · ')}</span><span class="c" aria-hidden="true">${used}/${budget} ⚙</span><span class="sr">. Goals in full: ${L.objectives.primary.map(objText).join('; ')}. Changes used ${used} of ${budget}. Opens the briefing.</span>`;
  const sec = L.objectives.secondary.map((o) => `<li><span class="tier" aria-label="${o.tier} stars">${o.tier === 2 ? '★★' : '★★★'}</span>${objText(o)}</li>`).join('');
  $('briefBody').innerHTML = `<div class="tag">Level ${state.levelIdx + 1}</div><h2>${L.title}</h2><div class="tag">${L.scenario}</div>
    <ul>${L.objectives.primary.map((o) => `<li><span class="mark">•</span>${objText(o)}</li>`).join('')}</ul>
    <div class="tag" style="margin-top:6px">Bonus stars</div><ul>${sec}</ul>
    <div style="margin-top:8px"><b>You can make up to ${budget} change${budget > 1 ? 's' : ''}.</b></div>${state.progress.best[L.id] ? `<div class="tag" style="margin-top:6px">Your best: ${'★'.repeat(state.progress.best[L.id].stars)}${'☆'.repeat(3 - state.progress.best[L.id].stars)} with ${state.progress.best[L.id].changes} change${state.progress.best[L.id].changes === 1 ? '' : 's'}</div>` : ''}`;
  if (!state.selected) inspect();
}
function say(m) { $('msg').textContent = m || ''; resize(); }
const otherEnd = (seg, node) => (seg.a === node ? seg.b : seg.a);
function axisOf(ixId, segIds) {
  const [cx, cy] = level().layout[ixId], seg = level().segments.find((x) => x.id === segIds[0]), [ox, oy] = level().layout[otherEnd(seg, ixId)];
  return Math.abs(oy - cy) >= Math.abs(ox - cx) ? 'vertical' : 'horizontal';
}
function chipBtn(parent, label, selected, fn) { const b = document.createElement('button'); b.className = 'chip' + (selected ? ' sel' : ''); b.textContent = label; b.setAttribute('aria-pressed', !!selected); b.onclick = () => { Sfx.click(); fn(); }; parent.appendChild(b); return b; }
function describeIv(iv) { const L = level(); if (iv.type === 'priority') { const seg = L.segments.find((x) => x.id === iv.params.approach); return `Priority set at junction ${iv.target}: the road from ${otherEnd(seg, iv.target)} goes first.`; } if (iv.type === 'signal') return `Signal set at junction ${iv.target}: ${iv.params.period} step phases.`; return `Road ${iv.target} is now one-way.`; }
function select(sel) { state.selected = sel; if (sel && sel.ix) tutEvent('select-ix', sel.ix); inspect(); resize(); if (sel) announce(sel.ix ? `Junction ${sel.ix} selected. Rule options are below the map.` : `Road ${level().segments.find((x) => x.id === sel.seg).a} to ${level().segments.find((x) => x.id === sel.seg).b} selected. Options are below the map.`); }
function scrollHint() { const e = $('inspector'); e.classList.toggle('more', e.scrollHeight > e.clientHeight + 4 && e.scrollTop + e.clientHeight < e.scrollHeight - 4); }
$('inspector').addEventListener('scroll', scrollHint);

// ---------- inspector: default = vehicles + lists; selected = the rule panel ----------
function defaultPanel(box) {
  const L = level();
  box.innerHTML = '<span class="tag">Tap a junction (square) or a road on the map to change a rule. Tap a start circle to preview a route.</span><div class="chips" id="vchips"></div><details id="targets"><summary>All junctions and roads (list)</summary><div class="chips" id="targetChips"></div></details>';
  for (const v of L.vehicles) { const b = document.createElement('button'); b.className = 'chip' + (state.routeFocus === v.id ? ' sel' : ''); b.textContent = `${v.id} ${TYPE_LABEL[v.type]} ${v.origin}→${v.destination}`; b.setAttribute('aria-pressed', state.routeFocus === v.id); b.onclick = () => { state.routeFocus = state.routeFocus === v.id ? null : v.id; inspect(); draw(); }; $('vchips').appendChild(b); }
  const tc = $('targetChips');
  const add = (label, sel) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = label; b.onclick = () => select(sel); tc.appendChild(b); };
  for (const n of L.nodes) if (n.kind === 'intersection' && L.interventions.available.some((a) => (a.type === 'priority' || a.type === 'signal') && a.targets.includes(n.id))) add(`Junction ${n.id}`, { ix: n.id });
  for (const s of L.segments) if (L.interventions.available.some((a) => a.type === 'one_way' && a.targets.includes(s.id))) add(`Road ${s.a}–${s.b}`, { seg: s.id });
}
function doneBtn(box) { const b = document.createElement('button'); b.className = 'chip'; b.style.marginTop = '8px'; b.textContent = 'Done'; b.onclick = () => { Sfx.click(); select(null); }; box.appendChild(b); }
function signalPanel(box, ix, id) {
  const cur = state.ivs.find((i) => i.type === 'signal' && i.target === id), ax = ix.signalGroups.map((g) => axisOf(id, g));
  const wrap = document.createElement('div');
  wrap.innerHTML = `<b>Junction ${id} — signal</b> <span class="tag">roads take turns; red waits even if empty</span><div class="tag" style="margin-top:2px">Steps per phase</div><div class="chips seg" id="sigP"></div><div class="tag" style="margin-top:2px">Green first</div><div class="chips seg" id="sigF"></div>`;
  box.appendChild(wrap);
  for (const p of [0, ...RULES.signal.periods]) { const bt = chipBtn(wrap.querySelector('#sigP'), p ? String(p) : 'Off', (cur ? cur.params.period : 0) === p, () => setIv('signal', id, p ? { period: p, first: cur ? cur.params.first : 0 } : null)); bt.setAttribute('aria-label', p ? `${p} step${p > 1 ? 's' : ''} per phase` : 'Signal off'); }
  [0, 1].forEach((f) => chipBtn(wrap.querySelector('#sigF'), `${ax[f]} roads`, cur && cur.params.first === f, () => setIv('signal', id, { period: cur ? cur.params.period : 2, first: f })));
}
function inspect() {
  const L = level(), sel = state.selected, box = $('inspector');
  if (!sel) { defaultPanel(box); scrollHint(); return; }
  box.innerHTML = '';
  if (sel.ix) {
    const ix = L.intersections.find((i) => i.id === sel.ix), cur = state.ivs.find((i) => i.type === 'priority' && i.target === sel.ix);
    const canSignal = ix.signalGroups && L.interventions.available.some((a) => a.type === 'signal' && a.targets.includes(sel.ix));
    const hasPrio = L.interventions.available.some((a) => a.type === 'priority' && a.targets.includes(sel.ix));
    if (!canSignal && !hasPrio) { box.innerHTML = `<b>Junction ${sel.ix}</b><div class="tag">No changes are available here in this level.</div>`; doneBtn(box); return; }
    if (canSignal) signalPanel(box, ix, sel.ix);
    if (canSignal && hasPrio) box.insertAdjacentHTML('beforeend', '<hr style="border:0;border-top:1px solid var(--line);margin:8px 0">');
    if (hasPrio) {
      const wrap = document.createElement('div');
      wrap.innerHTML = `<b>Junction ${sel.ix} — who goes first?</b> <span class="tag">beats vehicle class</span><div class="chips seg" id="opts"></div>`;
      box.appendChild(wrap); const opts = wrap.querySelector('#opts');
      chipBtn(opts, 'Default', !cur, () => setIv('priority', sel.ix, null));
      for (const ap of [...new Set(ix.movements.map((m) => m.from))].sort()) chipBtn(opts, `★ from ${otherEnd(L.segments.find((s) => s.id === ap), sel.ix)}`, cur && cur.params.approach === ap, () => setIv('priority', sel.ix, { approach: ap }));
    }
  } else {
    const seg = L.segments.find((s) => s.id === sel.seg), cur = state.ivs.find((i) => i.type === 'one_way' && i.target === seg.id);
    if (!L.interventions.available.some((a) => a.type === 'one_way' && a.targets.includes(seg.id))) { box.innerHTML = `<b>Road ${seg.a}–${seg.b}</b><div class="tag">This road can't be changed in this level.</div>`; doneBtn(box); return; }
    box.innerHTML = `<b>Road ${seg.a}–${seg.b}</b><div class="tag">One-way closes the other direction; traffic re-routes (or fails if there is no other way).</div><div class="chips" id="opts"></div>`;
    for (const [lab, dir] of [['Two-way', null], [`${seg.a}→${seg.b} only`, 'ab'], [`${seg.b}→${seg.a} only`, 'ba']]) chipBtn(box.querySelector('#opts'), lab, (cur ? cur.params.direction : null) === dir, () => setIv('one_way', seg.id, dir ? { direction: dir } : null));
  }
  doneBtn(box);
  scrollHint();
}
function setIv(type, target, params) {
  stopAnim();
  const next = state.ivs.filter((i) => !(i.type === type && i.target === target));
  if (params) next.push({ type, target, params });
  if (next.length > level().interventions.budget) { say(`No slots left (${level().interventions.budget}). Remove a change first.`); buzz(40); return; }
  const check = applyInterventions(level(), next);
  if (check.errors.length) { say(check.errors[0]); return; }
  state.ivs = next; state.result = null; hideResult(); say(''); if (params) { Sfx.place(); buzz(15); }
  announce(params ? `${describeIv({ type, target, params })} Changes used ${next.length} of ${level().interventions.budget}.` : `Change removed at ${target}. Changes used ${next.length} of ${level().interventions.budget}.`);
  renderBrief(); inspect(); draw(); tutEvent('iv-set', { type, target, params });
}
canvas.addEventListener('click', (ev) => {
  if (state.anim && state.anim.playing) return;
  const rc = canvas.getBoundingClientRect(), x = (ev.clientX - rc.left) * (W / rc.width), y = (ev.clientY - rc.top) * (H / rc.height), L = level(), k = W / 360;
  for (const n of L.nodes) if (n.kind === 'intersection') { const [nx, ny] = P(n.id); if (Math.abs(x - nx) < 30 * k && Math.abs(y - ny) < 30 * k) { Sfx.click(); select({ ix: n.id }); return; } }
  for (const n of L.nodes) if (n.kind === 'terminal') {
    const [nx, ny] = P(n.id);
    if (Math.hypot(x - nx, y - ny) < 22 * k) {
      const vs = L.vehicles.filter((v) => v.origin === n.id);
      if (vs.length) { const i = vs.findIndex((v) => v.id === state.routeFocus); state.routeFocus = i === vs.length - 1 ? null : vs[i + 1].id; Sfx.click(); state.selected = null; inspect(); draw(); return; }
    }
  }
  let best = null, bd = 24 * k;
  for (const s of L.segments) { const d = distToSeg(x, y, P(s.a), P(s.b)); if (d < bd) { bd = d; best = s; } }
  select(best ? { seg: best.id } : null);
});

// ---------- run / playback ----------
function setBar(playing) { $('controls').style.display = playing ? 'none' : 'flex'; $('playback').style.display = playing ? 'flex' : 'none'; resize(); }
function run() {
  const r = rules(); if (r.errors.length) { say(r.errors[0]); return; }
  Sfx.unlock(); Sfx.click(); closeSheets(); announce('Simulation running.');
  state.result = simulate(level(), state.ivs);
  state.anim = { t: 0.0, playing: !REDUCED, speed: 1, tracks: buildTracks(state.result), last: performance.now(), soundedStep: 0 };
  setBar(true); $('pause').textContent = REDUCED ? 'Play' : 'Pause'; $('speed').textContent = '1×';
  state.selected = null; inspect(); say(''); document.querySelectorAll('.glow').forEach((b) => b.classList.remove('glow'));
  if (REDUCED) { say('Reduced motion: use Step to advance one step at a time.'); caption(); draw(); } else requestAnimationFrame(tick);
}
function stopAnim() { state.anim = null; setBar(false); $('caption').textContent = ''; draw(); }
function stepSounds(a) {
  const s = Math.floor(a.t);
  while (a.soundedStep < s && a.soundedStep < state.result.steps) {
    a.soundedStep++; const evs = state.result.events.filter((e) => e.step === a.soundedStep);
    const arr = evs.filter((e) => e.type === 'arrive').length;
    if (arr) Sfx.arrive(arr + a.soundedStep % 3); else if (evs.some((e) => e.type === 'wait' && e.reason.type === 'red')) Sfx.red(); else if (evs.some((e) => e.type === 'move')) Sfx.tick();
  }
}
function tick(now) {
  const a = state.anim; if (!a) return;
  if (a.playing) a.t += (now - a.last) / 700 * a.speed;
  a.last = now;
  const end = state.result.steps + 0.6;
  if (a.t >= end) { a.t = end; a.playing = false; stepSounds(a); finish(); }
  stepSounds(a); caption(); draw();
  if (state.anim && state.anim.playing) requestAnimationFrame(tick);
}
function describeWait(e) { const r = e.reason; return r.type === 'red' ? `${e.vehicle} waits at ${e.node}: red signal` : r.type === 'conflict' ? `${e.vehicle} waits at ${e.node}: its path crosses ${r.with}'s` : r.type === 'capacity' ? `${e.vehicle} waits at ${e.node}: road ${r.edge.split(':')[0]} is full` : `${e.vehicle} waits at ${e.node}`; }
function caption() {
  const a = state.anim; if (!a) return; const s = Math.floor(a.t);
  const evs = state.result.events.filter((e) => e.step === s && ['wait', 'arrive', 'deadlock', 'no_route'].includes(e.type));
  $('caption').innerHTML = `<b>Step ${s}</b> · ` + (evs.map((e) => (e.type === 'wait' ? describeWait(e) : e.type === 'arrive' ? `${e.vehicle} arrives` : e.type === 'deadlock' ? 'DEADLOCK' : '')).filter(Boolean).slice(0, 3).join(' · ') || 'moving');
}
function finish() {
  const a0 = state.anim; if (!a0 || a0.finished) return; // idempotent: Skip/Step/animation end can all reach here for one run
  a0.finished = true;
  const L = level(), res = state.result, ev = evaluateObjectives(L, res), prev = state.progress.best[L.id];
  renderBrief(ev); $('pause').textContent = 'Replay';
  let improved = false;
  if (ev.valid) { improved = !prev || ev.stars > prev.stars || (ev.stars === prev.stars && state.ivs.length < prev.changes); if (improved) state.progress.best[L.id] = { stars: ev.stars, changes: state.ivs.length, ivs: JSON.parse(JSON.stringify(state.ivs)) }; }
  else state.progress.attempts[L.id] = (state.progress.attempts[L.id] || 0) + 1;
  saveProgress(); renderLevels(); if (saveFailed) say("Couldn't save your progress (storage is full or blocked). You can keep playing.");
  const groups = {};
  for (const e of res.events) if (e.type === 'wait') { const k = `${e.vehicle}|${e.node}|${e.reason.type}|${e.reason.with || e.reason.edge || e.reason.approach}`; (groups[k] = groups[k] || { e, n: 0 }).n++; }
  const why = Object.values(groups).sort((x, y) => y.n - x.n).slice(0, 4).map((g) => `<li>${describeWait(g.e)} <span class="tag">(${g.n} step${g.n > 1 ? 's' : ''})</span></li>`).join('');
  const lines = (ev.valid ? ev.primary.concat(ev.secondary) : ev.primary).map((o) => `<li><span class="mark ${o.passed ? 'ok' : 'bad'}">${o.passed ? '✓' : '✗'}</span>${o.detail}</li>`).join('');
  const headline = ev.valid ? `<span class="big stars pop">${'★'.repeat(ev.stars)}${'☆'.repeat(3 - ev.stars)}</span> Solved${improved ? ' <span class="tag">· new best</span>' : ''}` : '<span class="big bad">Not yet</span>';
  const pb = state.progress.best[L.id], pbLine = pb ? `<div class="tag" id="pbLine">Personal best: ${'★'.repeat(pb.stars)}${'☆'.repeat(3 - pb.stars)} with ${pb.changes} change${pb.changes === 1 ? '' : 's'}${ev.valid && !improved ? ' · this run did not beat it' : ''}</div>` : '';
  const canLoadBest = pb && pb.ivs && JSON.stringify(pb.ivs) !== JSON.stringify(state.ivs);
  const noRoute = res.vehicles.filter((v) => v.failReason === 'no_route').map((v) => `${v.id} has no legal route`).join(', ');
  const next = state.levelIdx + 1 < LEVELS.length ? state.levelIdx + 1 : null, tries = state.progress.attempts[L.id] || 0;
  let foot = '';
  if (ev.valid && next !== null) foot = `<div class="row" style="margin-top:10px">${ev.stars < 3 ? '<button id="retryBtn">Try for more stars</button>' : ''}<button id="nextBtn" class="primary">Next level →</button></div>`;
  else if (ev.valid) foot = `<div class="tag" style="margin-top:8px">That's every level. Replay any of them for 3★ with fewer changes.</div><div class="row" style="margin-top:8px"><button id="retryBtn">Close</button></div>`;
  else foot = `${next !== null && tries >= 3 && !isSolved(L.id) ? `<div class="tag" style="margin-top:8px">Stuck? Level ${next + 1} is unlocked - you can come back to this one.</div>` : ''}<div class="row" style="margin-top:10px"><button id="retryBtn" class="primary">Adjust rules</button></div>`;
  $('resultBody').innerHTML = `${headline}<div class="tag">${res.outcome === 'completed' ? `Finished in ${res.steps} steps` : `Run ended: ${res.outcome}`} · ${state.ivs.length} change(s) · total waiting ${res.metrics.totalDelay}</div>
    ${pbLine}<ul>${lines}</ul>${ev.valid ? '' : '<div class="tag">Bonus stars are judged once the main goals are met.</div>'}${noRoute ? `<div class="bad">${noRoute}</div>` : ''}<div class="tag" style="margin-top:8px">Why traffic waited</div><ul>${why || '<li>Nobody waited.</li>'}</ul>${canLoadBest ? '<button id="loadBest" class="chip" style="margin-top:8px">Load my best solution</button>' : ''}${ev.valid ? '' : `<div class="hint">Hint ${Math.min(tries, 3)} of 3: ${L.hints[Math.min(tries, 3) - 1]}</div>`}${foot}`;
  openSheet('result'); $('resultBody').scrollTop = 0;
  if (ev.valid) { Sfx.win(ev.stars); buzz([30, 60, 30]); } else { Sfx.fail(); buzz(60); }
  announce(ev.valid ? `Solved with ${ev.stars} of 3 stars. ${res.outcome === 'completed' ? `Finished in ${res.steps} steps.` : ''}` : `Not yet. ${ev.primary.filter((o) => !o.passed).map((o) => o.detail).join(' ')} Hint ${Math.min(tries, 3)} of 3: ${L.hints[Math.min(tries, 3) - 1]}`);
  const nb = $('nextBtn'); if (nb) nb.onclick = () => { Sfx.click(); hideResult(); loadLevel(next, true); };
  const lb = $('loadBest'); if (lb) lb.onclick = () => { const r = applyInterventions(L, pb.ivs); if (r.errors.length) { say('That saved solution no longer fits this level.'); return; } Sfx.click(); hideResult(); stopAnim(); state.ivs = JSON.parse(JSON.stringify(pb.ivs)); state.result = null; say(''); renderBrief(); inspect(); draw(); announce('Your best solution is loaded. Press Run to replay it.'); };
  const rb = $('retryBtn'); if (rb) rb.onclick = () => { Sfx.click(); hideResult(); stopAnim(); renderBrief(); };
  tutEvent('run-finished', { valid: ev.valid });
}
$('run').onclick = run;
$('undo').onclick = () => { stopAnim(); state.ivs.pop(); state.result = null; hideResult(); say(''); renderBrief(); inspect(); draw(); };
$('reset').onclick = () => { stopAnim(); state.ivs = []; state.selected = null; state.result = null; hideResult(); say(''); renderBrief(); inspect(); draw(); };
$('pause').onclick = () => { const a = state.anim; if (!a) return; if (a.t >= state.result.steps + 0.6) { hideResult(); a.t = 0; a.soundedStep = 0; a.finished = false; a.playing = true; a.last = performance.now(); $('pause').textContent = 'Pause'; requestAnimationFrame(tick); return; } a.playing = !a.playing; $('pause').textContent = a.playing ? 'Pause' : 'Play'; if (a.playing) { a.last = performance.now(); requestAnimationFrame(tick); } };
$('step').onclick = () => { const a = state.anim; if (!a) return; a.playing = false; $('pause').textContent = 'Play'; a.t = Math.min(state.result.steps + 0.6, Math.floor(a.t) + 1); stepSounds(a); caption(); draw(); if (a.t >= state.result.steps + 0.6) finish(); };
$('speed').onclick = () => { const a = state.anim; if (!a) return; a.speed = a.speed === 1 ? 2 : a.speed === 2 ? 4 : 1; $('speed').textContent = a.speed + '×'; };
$('skip').onclick = () => { const a = state.anim; if (!a) return; a.t = state.result.steps + 0.6; a.playing = false; caption(); draw(); finish(); };
document.addEventListener('visibilitychange', () => { const a = state.anim; if (document.hidden && a && a.playing) { a.playing = false; $('pause').textContent = 'Play'; } });

// ---------- level picker / briefing / settings ----------
$('levelBtn').onclick = () => { Sfx.unlock(); Sfx.click(); renderLevels(); openSheet('levelSheet'); };
$('closeLevels').onclick = () => closeSheet('levelSheet');
$('goals').onclick = () => { if (state.anim && state.anim.playing) return; Sfx.click(); openSheet('briefing'); };
$('startBtn').onclick = () => { Sfx.click(); closeSheet('briefing'); };
function renderSettings() {
  const set = (id, on, label) => { const b = $(id); b.textContent = on ? `${label}: On` : `${label}: Off`; b.setAttribute('aria-pressed', on); };
  set('optSound', settings.sound, 'Sound'); set('optHaptics', settings.haptics, 'Vibration');
  $('settingsAbout').textContent = `Simulation engine v${SIM_VERSION} · ${LEVELS.length} levels · progress is stored only on this device.`;
}
let resetArmed = false;
function openSettings() { renderSettings(); openSheet('settings'); $('closeSettings').focus(); }
function closeSettings() { closeSheet('settings'); $('optReset').textContent = 'Reset…'; resetArmed = false; }
$('settingsBtn').onclick = () => { Sfx.unlock(); openSettings(); };
$('closeSettings').onclick = closeSettings;
for (const id of sheets) $(id).addEventListener('click', (e) => { if (e.target === $(id) && id !== 'result') (id === 'settings' ? closeSettings() : closeSheet(id)); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const o = sheetOpen(); if (o === 'settings') closeSettings(); else if (o === 'result') { const r = $('retryBtn'); if (r) r.click(); else closeSheet(o); } else if (o) closeSheet(o); } });
$('optSound').onclick = () => { settings.sound = !settings.sound; saveSettings(); Sfx.unlock(); Sfx.click(); renderSettings(); };
$('optHaptics').onclick = () => { settings.haptics = !settings.haptics; saveSettings(); buzz(20); renderSettings(); };
$('optTutorial').onclick = () => { closeSettings(); showView('game'); tutStart(); };
$('optReset').onclick = () => {
  if (!resetArmed) { resetArmed = true; $('optReset').textContent = 'Tap again to erase'; return; }
  state.progress = { v: 3, best: {}, attempts: {} }; saveProgress(); try { localStorage.removeItem(TUT_KEY); } catch (e) {}
  closeSettings(); showView('game'); loadLevel(0); tutStart();
};

function howTo() {
  const box = $('howto'); if (readJSON(TUT_KEY) === 'done') { box.style.display = 'none'; return false; }
  box.style.display = 'flex'; $('app').setAttribute('inert', ''); $('app').setAttribute('aria-hidden', 'true');
  box.firstElementChild.innerHTML = '<b>How to play</b><ul><li><b>1.</b> Read the goals. Vehicles (▶ start, ⚑ destination) drive on their own.</li><li><b>2.</b> Change one or two rules: who goes first, one-way roads, signals.</li><li><b>3.</b> Press Run. Red rings mark waiting vehicles; afterwards the list says why.</li></ul><button id="gotit" class="primary" style="margin-top:10px;width:100%">Got it - guide me through level 1</button>';
  $('gotit').onclick = () => { box.style.display = 'none'; $('app').removeAttribute('inert'); $('app').removeAttribute('aria-hidden'); tutStart(); };
  box.firstElementChild.focus({ preventScroll: true }); // synchronous: no window in which focus is still on the hidden Home button
  return true;
}

function loadLevel(i, showBriefing) {
  stopAnim(); if (i !== 0 && tut.active) { tut.active = false; tutShow(); }
  state.levelIdx = i; state.ivs = []; state.selected = null; state.result = null; state.routeFocus = null;
  graph = buildGraph(level()); hideResult(); say('');
  canvas.setAttribute('aria-label', `Road network for ${level().title}: ${level().nodes.filter((n) => n.kind === 'intersection').length} junction(s) and ${level().vehicles.length} vehicles. Use the lists below the map to change rules without touching the map.`);
  renderLevels(); renderBrief(); inspect(); resize();
  if (document.body.dataset.view === 'game') announce(`Level ${i + 1} of ${LEVELS.length}: ${level().title}. ${level().scenario} Goals: ${level().objectives.primary.map(objText).join('; ')}. You can make up to ${level().interventions.budget} change${level().interventions.budget > 1 ? 's' : ''}.`);
  if (showBriefing && !tut.active) openSheet('briefing');
}
function sizeSoon() { resize(); setTimeout(resize, 150); }
window.addEventListener('resize', sizeSoon);
window.addEventListener('orientationchange', sizeSoon);
// Android back button: close the top-most overlay / stop playback first; returning false lets the app exit.
window.__rowBack = () => {
  const o = sheetOpen(); if (o === 'settings') { closeSettings(); return true; } if (o) { closeSheet(o); return true; }
  if ($('howto').style.display === 'flex') { $('howto').style.display = 'none'; setBackgroundInert(false); showView('home'); return true; }
  if (state.anim) { stopAnim(); return true; }
  if (tut.active) { tutEnd(); return true; }
  if (document.body.dataset.view !== 'home') { showView('home'); return true; } // game/chapters/help/about -> home; from home the app may exit
  return false;
};
window.__row = { state, loadLevel, run, setIv, tut, draw, get level() { return level(); }, settings };
// ---------- views: home | chapters | help | about | game ----------
const storageOk = (() => { try { localStorage.setItem('rowProbe', '1'); localStorage.removeItem('rowProbe'); return true; } catch (e) { return false; } })();
function continueIndex() { const i = LEVELS.findIndex((l) => !isSolved(l.id)); return i < 0 ? LEVELS.length - 1 : i; }
function starsTotal() { return LEVELS.reduce((n, l) => n + ((state.progress.best[l.id] || { stars: 0 }).stars), 0); }
function renderHome() {
  const idx = continueIndex(), started = Object.keys(state.progress.best).length > 0 || Object.keys(state.progress.attempts).length > 0, total = starsTotal(), max = 3 * LEVELS.length;
  $('homePlay').textContent = started ? `Continue · ${idx + 1}. ${LEVELS[idx].title}` : 'Play';
  $('homeStars').textContent = `★ ${total}/${max}`; $('homeStarsSr').textContent = `${total} of ${max} stars earned`;
  $('storageNotice').hidden = storageOk && !saveFailed; $('aboutVersion').textContent = `Version ${APP_VERSION} · simulation ruleset ${SIM_VERSION} · ${LEVELS.length} levels`;
}
const CHAPTERS = { C1: ['Foundations', 'priority, one-way roads, ambulances, signals and combinations'], C2: ['Network thinking', 'a six-junction city: downstream effects, reroutes, coordinated signals, the ambulance across town'] };
function renderChapters() {
  const total = starsTotal(), max = 3 * LEVELS.length, box = $('chapterBody'); box.innerHTML = '';
  const sum = document.createElement('div'); sum.className = 'tag'; sum.style.margin = '0 0 8px'; sum.innerHTML = `<span class="stars">★ ${total}/${max}</span> overall · ${LEVELS.length} levels`; box.appendChild(sum);
  for (const ch of Object.keys(CHAPTERS)) {
    const idxs = LEVELS.map((l, i) => i).filter((i) => LEVELS[i].chapter === ch); if (!idxs.length) continue;
    const got = idxs.reduce((n, i) => n + ((state.progress.best[LEVELS[i].id] || { stars: 0 }).stars), 0);
    const card = document.createElement('div'); card.className = 'card'; card.style.marginBottom = '10px';
    card.innerHTML = `<h3 style="margin:0">Chapter ${ch.slice(1)} · ${CHAPTERS[ch][0]}</h3><div class="tag">${idxs.length} levels · <span class="stars">★ ${got}/${3 * idxs.length}</span> · ${CHAPTERS[ch][1]}</div><div class="tiles"></div>`;
    box.appendChild(card);
    for (const i of idxs) {
      const l = LEVELS[i], b = document.createElement('button'), best = state.progress.best[l.id], lock = !unlocked(i), n = best ? best.stars : 0; b.className = 'tile'; b.disabled = lock;
      b.innerHTML = `<b>${lock ? '🔒' : i + 1}</b><small aria-hidden="true">${'★'.repeat(n)}${'☆'.repeat(3 - n)}</small>`;
      b.setAttribute('aria-label', `Level ${i + 1}, ${l.title}${lock ? ', locked: solve the previous level or try it 3 times' : `, ${n} of 3 stars`}`);
      b.onclick = () => { Sfx.click(); showView('game'); loadLevel(i, true); }; card.querySelector('.tiles').appendChild(b);
    }
  }
  const more = document.createElement('div'); more.className = 'card'; more.innerHTML = '<b>More chapters</b><div class="tag">Control mastery, traffic crises and mastery puzzles are in design. They appear here when they meet the same quality checks as the chapters above.</div>'; box.appendChild(more);
}
function showView(v) {
  if (state.anim) stopAnim(); closeSheets(); document.body.dataset.view = v;
  if (v === 'home') renderHome(); if (v === 'chapters') renderChapters(); if (v === 'game') sizeSoon();
  const h = document.querySelector(v === 'game' ? '#main h1' : `#${v} h1, #${v} h2`); if (h && v !== 'game') { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  window.scrollTo(0, 0);
}
function enterGame(i, brief) {
  showView('game');
  if (readJSON(TUT_KEY) !== 'done') { loadLevel(0, false); howTo(); return; }
  loadLevel(i, brief);
}
$('homePlay').onclick = () => { Sfx.unlock(); Sfx.click(); enterGame(continueIndex(), true); };
$('homeLevels').onclick = () => { Sfx.click(); showView('chapters'); };
$('homeHelp').onclick = () => { Sfx.click(); showView('help'); };
$('homeAbout').onclick = () => { Sfx.click(); showView('about'); };
$('homeSettings').onclick = () => { Sfx.unlock(); openSettings(); };
for (const id of ['chBack', 'helpBack', 'aboutBack']) $(id).onclick = () => { Sfx.click(); showView('home'); };
$('homeBtn').onclick = () => { Sfx.click(); showView('home'); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheetOpen() && !['home', 'game'].includes(document.body.dataset.view)) showView('home'); });

loadLevel(continueIndex(), false); // game state is ready behind the home screen
showView('home');
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
