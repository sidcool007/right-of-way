// Presentation layer for the browser prototype. Consumes the engine's event stream; never decides outcomes.
const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'rowProgress', SET_KEY = 'rowSettings', TUT_KEY = 'rowTutorial', INTRO_KEY = 'rowIntro';
const TYPE_LABEL = { car: 'car', bus: 'bus', emergency: 'ambulance', heavy: 'truck' };
const CROSS = 0.45; // visual junction-crossing time in steps (presentation only)
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- storage (versioned, tolerant of corruption) ----------
function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
let saveFailed = false;
function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { if (k === SAVE_KEY) saveFailed = true; return false; } }
const validIv = (iv) => iv && typeof iv === 'object' && ['one_way', 'priority', 'signal'].includes(iv.type) && typeof iv.target === 'string' && iv.params && typeof iv.params === 'object';
// Save schema v3: { v: 3, best: { [levelId]: { stars 0-3, changes, ivs? } }, attempts: { [levelId]: n } }. Older versions (1, 2) migrate deterministically and idempotently.
// Nothing is ever discarded silently: if a save cannot be read or only partly read, the ORIGINAL text is kept under BACKUP_KEY and the player is told.
const BACKUP_KEY = 'rowProgressBackup'; let saveNotice = '';
function loadProgress() {
  const out = { v: 3, best: {}, attempts: {} };
  let raw = null; try { raw = localStorage.getItem(SAVE_KEY); } catch (e) {}
  if (raw === null) return out;
  const keep = (why) => { try { if (localStorage.getItem(BACKUP_KEY) === null) localStorage.setItem(BACKUP_KEY, raw); } catch (e) {} saveNotice = why; };
  let p; try { p = JSON.parse(raw); } catch (e) { p = undefined; }
  if (p === undefined || p === null || typeof p !== 'object' || Array.isArray(p) || !Number.isInteger(p.v) || p.v < 1) { keep('Your saved progress could not be read. A copy was kept on this device and you are starting fresh.'); return out; }
  if (p.v > 3) { keep('Your saved progress was made by a newer version of the game. A copy was kept on this device and this version starts fresh.'); return out; }
  let dropped = 0;
  if (p.best && typeof p.best === 'object' && !Array.isArray(p.best)) for (const k of Object.keys(p.best)) {
    const b = p.best[k];
    if (b && typeof b === 'object' && Number.isInteger(b.stars) && b.stars >= 0 && b.stars <= 3) { out.best[k] = { stars: b.stars, changes: Number.isInteger(b.changes) ? b.changes : 99 }; if (Array.isArray(b.ivs) && b.ivs.length <= 10 && b.ivs.every(validIv)) out.best[k].ivs = b.ivs; else if (b.ivs !== undefined) dropped++; }
    else dropped++;
  } else if (p.best !== undefined) dropped++;
  if (p.v >= 2 && p.attempts && typeof p.attempts === 'object' && !Array.isArray(p.attempts)) for (const k of Object.keys(p.attempts)) { if (Number.isInteger(p.attempts[k]) && p.attempts[k] >= 0) out.attempts[k] = p.attempts[k]; else dropped++; }
  if (dropped) keep(`${dropped} saved item${dropped > 1 ? 's' : ''} could not be read and ${dropped > 1 ? 'were' : 'was'} skipped. A copy of the original was kept on this device.`);
  return out; // unknown fields are ignored (forward compatible); known-good entries are kept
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

const state = { levelIdx: 0, ivs: [], result: null, anim: null, routeFocus: null, progress: loadProgress(), pulse: null, draft: null, target: null, phase: 'plan' };
const isSolved = (id) => !!(state.progress.best[id] && state.progress.best[id].stars >= 1);
const unlocked = (i) => i === 0 || isSolved(LEVELS[i - 1].id) || (state.progress.attempts[LEVELS[i - 1].id] || 0) >= 3;
function saveProgress() { writeJSON(SAVE_KEY, state.progress); }

// ---------- geometry ----------
// A "scene" is everything the renderer needs: canvas context, size, level, graph and play state. The game board and the animated Home city are both scenes.
const canvas = $('map'); const ctx0 = canvas.getContext('2d');
let ctx = ctx0, W = 360, H = 0, OY = 0, K = 1, DPR = 1, graph = null, LV = null, S = state; // K: art scale (shrinks on crowded maps)
const level = () => LV || LEVELS[state.levelIdx];
function sceneFit(L, w) {
  const ys = Object.values(L.layout).map((l) => l[1]), m = 0.085, oy = Math.max(0, Math.min(...ys) - m), ratio = Math.max(0.6, Math.min(1, Math.max(...ys) + m) - oy);
  const minSeg = Math.min(...L.segments.map((s) => Math.hypot(L.layout[s.a][0] - L.layout[s.b][0], L.layout[s.a][1] - L.layout[s.b][1])));
  return { ratio, OY: oy, W: w, H: Math.round(w * ratio), K: (w / 360) * Math.max(0.78, Math.min(1.3, minSeg / 0.27)) };
}
function withScene(sc, fn) { const sv = { ctx, W, H, OY, K, DPR, graph, LV, S }; ({ ctx, W, H, OY, K, DPR, graph, LV, S } = sc); try { return fn(); } finally { ({ ctx, W, H, OY, K, DPR, graph, LV, S } = sv); } }
function resize() {
  const lay = $('layout'), mc = $('mapcol'), wide = innerWidth >= 820 || (innerWidth > innerHeight && innerHeight <= 560);
  const vis = (id) => { const e = $(id); return e && e.offsetParent !== null ? e.getBoundingClientRect().height + 8 : 0; };
  const cap = $('caption').getBoundingClientRect().height + 8, ratio = sceneFit(level(), 360).ratio; // caption + gaps
  let w;
  if (wide) { w = Math.min(lay.clientWidth * 0.5, (lay.clientHeight - cap) / ratio); }
  else {
    const fixed = vis('goals') + vis('banner') + vis('tray') + vis('targets') + vis('msg') + vis('bar') + cap + 16, planMin = innerHeight < 700 ? 88 : 120;
    w = Math.min(lay.clientWidth, (lay.clientHeight - fixed - planMin) / ratio);
  }
  w = Math.floor(Math.max(220, Math.min(w, 720)));
  const f = sceneFit(level(), w); DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  W = f.W; H = f.H; OY = f.OY; K = f.K; canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; mc.style.width = W + 'px';
  ctx0.setTransform(DPR, 0, 0, DPR, 0, 0); draw();
}
const FS = (n) => Math.round(Math.max(n, (W / 360) * n) * 10) / 10;
const P = (id) => { const l = level().layout[id]; return [l[0] * W, (l[1] - OY) * W]; };
const isIx = (id) => level().nodes.find((n) => n.id === id).kind === 'intersection';
// Geometry constants (units of K): road 28 wide (two 14-wide lanes), sidewalk 36, junction box half-size 14.
const G = { road: 28, walk: 36, box: 14, lane: 7, stop: 19.7, zebraIn: 15, zebraOut: 18.6, gap: 32.5, carLen: 22 };
// Vehicles are drawn between "stop lines" just outside junction boxes, so queued vehicles on different roads never overlap.
function edgeGeom(e) {
  let a = P(e.from), b = P(e.to); const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; const ux = dx / L, uy = dy / L;
  if (isIx(e.from)) a = [a[0] + ux * G.gap * K, a[1] + uy * G.gap * K];
  if (isIx(e.to)) b = [b[0] - ux * G.gap * K, b[1] - uy * G.gap * K];
  return { a, b, ux, uy, off: [-uy * G.lane * K, ux * G.lane * K], len: Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1])) };
}
function distToSeg(px, py, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); }

// ---------- rules view ----------
// The plan plus the change being configured in the sheet (the draft): the board previews the draft before Apply, but the plan never contains a partial change.
const planWith = (ivs, draft) => (draft && draft.params ? [...ivs.filter((i) => !(i.type === draft.type && i.target === draft.target)), { type: draft.type, target: draft.target, params: draft.params }] : ivs);
const rules = () => applyInterventions(level(), planWith(S.ivs, S.draft));
function plannedRoute(v) { const r = rules(); return r.errors.length ? null : planRoute(graph, r, v.origin, v.destination); }

// ---------- vehicle identity: one colour per route group, a number on the roof, a spoken name everywhere ----------
const VIC = {};
function vinfo(L) {
  if (VIC[L.id]) return VIC[L.id];
  const m = {}, groups = {}; let ci = 0, amb = 0;
  for (const v of L.vehicles) {
    const num = v.id.replace(/\D/g, '') || v.id;
    if (v.type === 'emergency') { amb++; m[v.id] = { color: '#ffffff', name: amb > 1 ? `Ambulance ${amb}` : 'Ambulance', num, type: v.type, gkey: v.id }; continue; }
    const gk = `${v.type}|${v.origin}|${v.destination}`;
    if (!(gk in groups)) groups[gk] = ci++ % VEH_COLORS.length;
    const c = groups[gk]; m[v.id] = { color: VEH_COLORS[c], name: `${VEH_NAMES[c]} ${TYPE_LABEL[v.type]}`, num, type: v.type, gkey: gk };
  }
  const size = {}; for (const id in m) size[m[id].gkey] = (size[m[id].gkey] || 0) + 1;
  for (const id in m) if (size[m[id].gkey] > 1) m[id].name += ` ${m[id].num}`; // convoys of identical vehicles are told apart by number
  return (VIC[L.id] = m);
}
const vname = (id) => (vinfo(level())[id] || { name: id }).name;
const vtext = (s) => { const ids = level().vehicles.map((v) => v.id).sort((a, b) => b.length - a.length); return ids.length ? String(s).replace(new RegExp(`\\b(${ids.join('|')})\\b`, 'g'), (m) => vname(m)) : String(s); }; // presentation-only: engine text keeps ids, players read names
const ico = (n, c = '') => `<svg class="ic ${c}" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
const starsHTML = (n, total = 3, cls = '') => Array.from({ length: total }, (_, i) => `<svg class="st ${i < n ? 'on' : ''} ${cls}" style="--i:${i}" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-star"/></svg>`).join('');
function vIcon(type, color, h = 17) { // small side-view silhouette used in chips and goals
  const d = shade(color === '#ffffff' ? '#cfd6e2' : color, -0.35), g = '#21395f', w = h * 2;
  const body = { car: `<rect x="5" y="3" width="34" height="16" rx="7" fill="${color}" stroke="${d}" stroke-width="1.6"/><rect x="22" y="5.5" width="10" height="11" rx="2.5" fill="${g}"/><rect x="10" y="6.5" width="5" height="9" rx="2" fill="${g}"/>`,
    bus: `<rect x="1" y="3" width="42" height="16" rx="6" fill="${color}" stroke="${d}" stroke-width="1.6"/>${[6, 13, 20, 27].map((x) => `<rect x="${x}" y="6" width="5" height="10" rx="1.4" fill="${g}"/>`).join('')}<rect x="35" y="5.5" width="5" height="11" rx="1.6" fill="${g}"/>`,
    heavy: `<rect x="1" y="3" width="28" height="16" rx="3" fill="#eef2f7" stroke="#9fb0c4" stroke-width="1.6"/><rect x="3" y="9" width="24" height="4" fill="${color}"/><rect x="30" y="3" width="13" height="16" rx="5" fill="${color}" stroke="${d}" stroke-width="1.6"/><rect x="36" y="5.5" width="4" height="11" rx="1.4" fill="${g}"/>`,
    emergency: `<rect x="2" y="3" width="40" height="16" rx="6" fill="#fff" stroke="#9fb0c4" stroke-width="1.6"/><rect x="5" y="9.4" width="34" height="3.2" fill="#e5484d"/><rect x="10" y="6" width="3.4" height="10" fill="#e5484d"/><rect x="6.7" y="9.3" width="10" height="3.4" fill="#e5484d"/><rect x="31" y="5.5" width="6" height="11" rx="1.6" fill="${g}"/>` }[type];
  return `<svg class="vi" viewBox="0 0 44 22" width="${w}" height="${h}" aria-hidden="true" focusable="false">${body}</svg>`;
}

// ---------- drawing ----------
const BG = {};
function bgLayer(L) { // ground + scenery never change during play: draw once per size
  const key = `${L.id}|${W}|${H}|${DPR}`; if (BG[key]) return BG[key];
  if (Object.keys(BG).length > 10) for (const k in BG) delete BG[k];
  const c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); const g = c.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.fillStyle = ART.ground; g.fillRect(0, 0, W, H);
  const segs = L.segments.map((s) => [P(s.a), P(s.b)]), pts = L.nodes.map((n) => P(n.id)), cells = Math.max(7, Math.round(W / (44 * K)));
  drawScenery(g, W, H, cells, L.id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0), K, (x, y, m) => segs.some(([a, b]) => distToSeg(x, y, a, b) < 22 * K + m) || pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 30 * K + m));
  return (BG[key] = c);
}
const sgnAt = (id) => rules().signals.get(id);
const isLegalTarget = (kind, id) => !!(S.target && S.target.kind === kind && S.target.legal.has(id));
const isChosenTarget = (kind, id) => !!(S.target && S.target.kind === kind && S.target.selected === id);
function pill(x, y, text, k, filled) { // target tag: amber outline (or amber fill when chosen) + the target's name: a second indicator besides the outline
  ctx.font = `700 ${FS(9)}px Inter, system-ui, sans-serif`; const w = ctx.measureText(text).width + 10 * k, h = 14 * k;
  ctx.fillStyle = filled ? ART.accent : ART.ink; ctx.strokeStyle = ART.accent; ctx.lineWidth = 1.6 * k; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = filled ? ART.ink : ART.accent; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 0.5 * k);
}
function draw() {
  if (!graph) return;
  const L = level(), r = rules(), k = K, vi = vinfo(L), tNow = S.anim ? S.anim.t : undefined;
  ctx.clearRect(0, 0, W, H); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.drawImage(bgLayer(L), 0, 0, W, H);
  // roads: edge line, asphalt, lane paint. While choosing a target, legal roads get an amber rim and a name tag.
  for (const sg of L.segments) {
    const a = P(sg.a), b = P(sg.b), legal = isLegalTarget('road', sg.id), chosen = isChosenTarget('road', sg.id);
    if (legal) { ctx.strokeStyle = ART.accent; ctx.lineWidth = (G.road + (chosen ? 9 : 6)) * k; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
    ctx.strokeStyle = ART.roadEdge; ctx.lineWidth = (G.road + 3.4) * k; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    ctx.strokeStyle = ART.road; ctx.lineWidth = G.road * k; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    const dirs = [...r.allowedDirs.get(sg.id)];
    if (dirs.length === 2) { ctx.strokeStyle = ART.paint; ctx.lineWidth = 1.7 * k; ctx.setLineDash([8 * k, 8 * k]); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.setLineDash([]); }
  }
  // one-way: painted arrows on the road + signs at both ends (white disc with arrow = enter here, red bar = no entry)
  for (const sg of L.segments) {
    const dirs = [...r.allowedDirs.get(sg.id)]; if (dirs.length !== 1) continue;
    const a = P(sg.a), b = P(sg.b), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, sgn = dirs[0] === 'ab' ? 1 : -1, ang = Math.atan2(uy * sgn, ux * sgn);
    for (const f of [0.38, 0.62]) { ctx.save(); ctx.translate(a[0] + dx * f, a[1] + dy * f); ctx.rotate(ang); ctx.fillStyle = 'rgba(230,237,248,0.92)'; ctx.beginPath(); ctx.moveTo(-7 * k, -2.4 * k); ctx.lineTo(1 * k, -2.4 * k); ctx.lineTo(1 * k, -6 * k); ctx.lineTo(8 * k, 0); ctx.lineTo(1 * k, 6 * k); ctx.lineTo(1 * k, 2.4 * k); ctx.lineTo(-7 * k, 2.4 * k); ctx.closePath(); ctx.fill(); ctx.restore(); }
    const nx = -uy, ny = ux, inside = (p0, s) => [p0[0] + ux * s * 44 * k + nx * 26 * k, p0[1] + uy * s * 44 * k + ny * 26 * k];
    const entry = dirs[0] === 'ab' ? a : b, closed = dirs[0] === 'ab' ? b : a, es = dirs[0] === 'ab' ? 1 : -1;
    const pe = inside(entry, es), pc = inside(closed, -es);
    drawOneWaySign(ctx, pe[0], pe[1], ang, k); drawNoEntrySign(ctx, pc[0], pc[1], k);
  }
  // previewed route of the focused vehicle (dotted line in the vehicle's own colour)
  if (S.routeFocus) {
    const v = L.vehicles.find((x) => x.id === S.routeFocus), route = v && plannedRoute(v);
    if (route) { ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 7 * k; ctx.setLineDash([0.1, 10 * k]); for (const eid of route) { const g = edgeGeom(graph.edges.get(eid)); ctx.beginPath(); ctx.moveTo(g.a[0] + g.off[0], g.a[1] + g.off[1]); ctx.lineTo(g.b[0] + g.off[0], g.b[1] + g.off[1]); ctx.stroke(); }
      ctx.strokeStyle = vi[v.id].color === '#ffffff' ? '#ff6b6b' : vi[v.id].color; ctx.lineWidth = 5 * k; for (const eid of route) { const g = edgeGeom(graph.edges.get(eid)); ctx.beginPath(); ctx.moveTo(g.a[0] + g.off[0], g.a[1] + g.off[1]); ctx.lineTo(g.b[0] + g.off[0], g.b[1] + g.off[1]); ctx.stroke(); } ctx.setLineDash([]); }
  }
  // junctions: box, zebra crossings, stop lines, then rule furniture (priority sign, signals)
  for (const n of L.nodes) if (n.kind === 'intersection') {
    const [x, y] = P(n.id), h = G.box * k, legal = isLegalTarget('junction', n.id), chosen = isChosenTarget('junction', n.id);
    ctx.fillStyle = ART.roadEdge; ctx.beginPath(); ctx.roundRect(x - h - 1.7 * k, y - h - 1.7 * k, 2 * h + 3.4 * k, 2 * h + 3.4 * k, 8 * k); ctx.fill();
    ctx.fillStyle = ART.road; ctx.beginPath(); ctx.roundRect(x - h, y - h, 2 * h, 2 * h, 6 * k); ctx.fill();
    if (legal) { ctx.strokeStyle = ART.accent; ctx.lineWidth = (chosen ? 4.2 : 2.6) * k; ctx.beginPath(); ctx.roundRect(x - h - 5 * k, y - h - 5 * k, 2 * h + 10 * k, 2 * h + 10 * k, 10 * k); ctx.stroke(); }
    const pr = r.priority.get(n.id);
    for (const sg of L.segments) {
      if (sg.a !== n.id && sg.b !== n.id) continue;
      const other = P(otherEnd(sg, n.id)), dx = other[0] - x, dy = other[1] - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, px = -uy, py = ux;
      ctx.strokeStyle = 'rgba(230,237,248,0.9)'; ctx.lineWidth = 2.1 * k; ctx.lineCap = 'butt';
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + ux * G.zebraIn * k + px * i * 5 * k, y + uy * G.zebraIn * k + py * i * 5 * k); ctx.lineTo(x + ux * G.zebraOut * k + px * i * 5 * k, y + uy * G.zebraOut * k + py * i * 5 * k); ctx.stroke(); }
      ctx.strokeStyle = ART.stop; ctx.lineWidth = 2 * k; const sx = x + ux * G.stop * k, sy = y + uy * G.stop * k; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - px * 13.4 * k, sy - py * 13.4 * k); ctx.stroke(); ctx.lineCap = 'round'; // stop line on the incoming lane only
      if (pr === sg.id) { // priority road: amber edge lines + the yellow diamond sign
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(uy, ux)); ctx.strokeStyle = ART.accent; ctx.lineWidth = 2.4 * k; ctx.lineCap = 'butt'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(G.stop * k + 3 * k, sd * (G.road / 2 - 2.2) * k); ctx.lineTo(56 * k, sd * (G.road / 2 - 2.2) * k); ctx.stroke(); } ctx.restore(); ctx.lineCap = 'round';
        drawPrioritySign(ctx, x + ux * 29 * k + px * 25 * k, y + uy * 29 * k + py * 25 * k, k);
      }
    }
    ctx.fillStyle = legal ? ART.accent : ART.paint; ctx.strokeStyle = legal ? ART.ink : ART.ink; ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.arc(x, y, 7.6 * k, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ART.ink; ctx.font = `700 ${FS(9.6)}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n.id, x, y + 0.6 * k);
    const sgn = sgnAt(n.id);
    if (sgn) { drawBadge(ctx, x + 12.5 * k, y - 13.5 * k, String(sgn.period), k, ART.ink, ART.text, 5.6); }
  }
  for (const sg of L.segments) if (isLegalTarget('road', sg.id)) { const a = P(sg.a), b = P(sg.b); pill((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, `${sg.a}-${sg.b}`, k, isChosenTarget('road', sg.id)); }
  // terminals: gate pads, destination pennants
  const flagsBy = {};
  for (const v of L.vehicles) { const g = (flagsBy[v.destination] = flagsBy[v.destination] || {}); (g[vi[v.id].gkey] = g[vi[v.id].gkey] || []).push(v); }
  for (const n of L.nodes) if (n.kind === 'terminal') {
    const [x, y] = P(n.id), sg = L.segments.find((q) => q.a === n.id || q.b === n.id), o = P(otherEnd(sg, n.id)), dx = o[0] - x, dy = o[1] - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, px = -uy, py = ux;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(x + 1.2 * k, y + 2.2 * k, 13.4 * k, 0, 7); ctx.fill();
    ctx.fillStyle = ART.roadEdge; ctx.beginPath(); ctx.arc(x, y, 13.6 * k, 0, 7); ctx.fill(); ctx.fillStyle = ART.pad; ctx.beginPath(); ctx.arc(x, y, 11.6 * k, 0, 7); ctx.fill();
    ctx.fillStyle = ART.text2; ctx.font = `700 ${FS(8.6)}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n.id.length > 3 ? n.id.slice(0, 3) : n.id, x, y + 0.5 * k);
    const groups = Object.values(flagsBy[n.id] || {});
    groups.forEach((gv, i) => { const col = vi[gv[0].id].color, lab = gv.length > 1 ? `x${gv.length}` : vi[gv[0].id].num; drawFlag(ctx, x + px * 25 * k + ux * (8 + i * 12) * k, y + py * 25 * k + uy * (8 + i * 12) * k, col === '#ffffff' ? '#ff6b6b' : col, lab, k); });
  }
  drawLights(tNow);
  drawVehicles(tNow);
  if (S.pulse && S.pulse.ix) { const [x, y] = P(S.pulse.ix), ph = REDUCED ? 0.35 : (Date.now() % 1000) / 1000; ctx.strokeStyle = `rgba(255,176,32,${1 - ph})`; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.arc(x, y, (24 + ph * 20) * k, 0, 7); ctx.stroke(); }
}
function drawLights(t) { // real signal heads at each approach: red lamp on top, green below (position + colour)
  const step = Math.max(1, Math.floor(t === undefined ? 1 : t)), r = rules(), k = K;
  for (const [ixId, sg] of r.signals) {
    const ix = graph.intersections.get(ixId); if (!ix.signalGroups) continue;
    for (const grp of ix.signalGroups) for (const sid of grp) {
      const seg = level().segments.find((x) => x.id === sid), [cx, cy] = P(ixId), [ox, oy] = P(seg.a === ixId ? seg.b : seg.a), d = Math.hypot(ox - cx, oy - cy) || 1, ux = (ox - cx) / d, uy = (oy - cy) / d;
      drawSignal(ctx, cx + ux * 27 * k + uy * 24 * k, cy + uy * 27 * k - ux * 24 * k, signalGreen(ix, sg, sid, step), k);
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
const lenOf = (type) => VEH_LEN[type] * K, shiftOf = (type, p) => ((VEH_LEN[type] - G.carLen) / 2) * K * p; // longer vehicles stop further back so their nose meets the stop line
const lerp2 = (a, b, q) => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
function vehiclePose(tk, t) {
  if (tk.spawn === null || t < tk.spawn) return null;
  if (tk.arrive !== null && t >= tk.arrive + 0.4) return null;
  let idx = -1; tk.moves.forEach((mv, i) => { if (mv.step <= t) idx = i; });
  if (idx < 0) return { queued: true };
  const m = tk.moves[idx], e = graph.edges.get(m.to), g = edgeGeom(e), start = [g.a[0] + g.off[0], g.a[1] + g.off[1]], type = tk.v.type;
  if (idx > 0 && t - m.step < CROSS) { // smooth curved crossing of the junction box (quadratic curve through the junction centre)
    const pe = graph.edges.get(tk.moves[idx - 1].to), pg = edgeGeom(pe), from = [pg.b[0] + pg.off[0], pg.b[1] + pg.off[1]], c = P(e.from), q = (t - m.step) / CROSS, iq = 1 - q;
    const x = iq * iq * from[0] + 2 * iq * q * c[0] + q * q * start[0], y = iq * iq * from[1] + 2 * iq * q * c[1] + q * q * start[1];
    const hx = 2 * iq * (c[0] - from[0]) + 2 * q * (start[0] - c[0]), hy = 2 * iq * (c[1] - from[1]) + 2 * q * (start[1] - c[1]), hl = Math.hypot(hx, hy) || 1;
    return { x, y, hx: hx / hl, hy: hy / hl, waiting: false, edge: m.to, crossing: true, moveStep: m.step, g };
  }
  const p = Math.max(0, Math.min(1, (t - m.step) / e.duration)), done = tk.arrive !== null && t >= tk.arrive;
  return { p, hx: g.ux, hy: g.uy, waiting: p >= 1 && !done, edge: m.to, moveStep: m.step, g, fade: done ? Math.max(0, 1 - (t - tk.arrive) / 0.4) : 1, start };
}
function drawVehicles(t) {
  const L = level(), vi = vinfo(L), k = K, tracks = S.anim ? S.anim.tracks : null, poses = [], queues = {};
  for (const v of L.vehicles) {
    const tk = tracks ? tracks[v.id] : null, p = tk ? vehiclePose(tk, t) : { queued: true };
    if (!p) continue; if (p.queued) { (queues[v.origin] = queues[v.origin] || []).push({ id: v.id, v, p, spawn: tk ? tk.spawn : 0 }); continue; }
    poses.push({ id: v.id, v, p });
  }
  const byEdge = {}, qbadges = [];
  for (const q of poses) if (q.p.edge && !q.p.crossing) (byEdge[q.p.edge] = byEdge[q.p.edge] || []).push(q);
  for (const key in byEdge) { // queue on a road: front vehicle first, each behind the one ahead by the lengths of both
    let prevC = null, prevL = 0; const list = byEdge[key].sort((a, b) => b.p.p - a.p.p || a.p.moveStep - b.p.moveStep || (a.id < b.id ? -1 : 1));
    list.forEach((q, i) => {
      const g = q.p.g, Lv = lenOf(q.v.type); let along = q.p.p * g.len - shiftOf(q.v.type, q.p.p);
      if (prevC !== null) { // keep a proper gap; on a short road compress the queue into the room there is instead of spilling off the map
        const room = (prevC + 0.2 * g.len) / (list.length - i), gap = Math.min((prevL + Lv) / 2 + 3 * k, Math.max(6 * k, room));
        along = Math.min(along, prevC - gap);
      } else along = Math.min(along, g.len - shiftOf(q.v.type, 1));
      prevC = along; prevL = Lv; q.p.x = g.a[0] + g.off[0] + g.ux * along; q.p.y = g.a[1] + g.off[1] + g.uy * along;
    });
  }
  // vehicles still waiting at their start gate sit stacked on the gate pad (front one leaves first)
  for (const o in queues) {
    const n = queues[o].sort((a, b) => (a.id < b.id ? -1 : 1)), sg = L.segments.find((q) => q.a === o || q.b === o), [gx, gy] = P(o), [ox, oy] = P(otherEnd(sg, o)), d = Math.hypot(ox - gx, oy - gy) || 1, ux = (ox - gx) / d, uy = (oy - gy) / d;
    n.slice(0, 1).forEach((q, i) => { q.p = { x: gx - uy * G.lane * k, y: gy + ux * G.lane * k, hx: ux, hy: uy, waiting: false, idle: true, z: -i }; }); // only the front vehicle is drawn at the gate; the others are counted by the badge
    if (n.length > 1) qbadges.push([o, n.length, gx, gy, ux, uy]);
    for (const q of n.slice(0, 1)) poses.push(q);
  }
  // draw order: gate stacks first, then on-road vehicles by y so overlaps look natural
  poses.sort((a, b) => (a.p.idle ? 0 : 1) - (b.p.idle ? 0 : 1) || (a.p.idle ? a.p.z - b.p.z : a.p.y - b.p.y));
  for (const q of poses) drawOne(q.p, q.v, vi[q.id], t);
  for (const b of qbadges) q_count(...b);
  drawBursts(t);
}
function q_count(o, n, gx, gy, ux, uy) { const k = K, px = gx - ux * 13 * k - uy * 17 * k, py = gy - uy * 13 * k + ux * 17 * k; ctx.fillStyle = ART.ink; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4 * k; ctx.beginPath(); ctx.roundRect(px - 8 * k, py - 5.6 * k, 16 * k, 11.2 * k, 5.6 * k); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = `700 ${FS(8)}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`×${n}`, px, py + 0.5 * k); }
function drawOne(p, v, info, t) {
  const k = K, scale = p.fade === undefined ? 1 : p.fade, ang = Math.atan2(p.hy, p.hx), popIn = S.anim && S.anim.tracks[v.id] && S.anim.tracks[v.id].spawn !== null ? Math.min(1, 0.55 + (t - S.anim.tracks[v.id].spawn) * 3) : 1;
  ctx.save(); ctx.translate(p.x, p.y); const sc = Math.max(0.01, scale * (p.idle ? 1 : popIn)); ctx.scale(sc, sc); ctx.globalAlpha = Math.max(0.2, scale);
  ctx.save(); ctx.rotate(ang); drawVehicle(ctx, v.type, info.color, k, { waiting: p.waiting, t: REDUCED ? 0 : t }); ctx.restore();
  if (v.type !== 'emergency') drawBadge(ctx, 0, 0, info.num, k * 0.9, ART.ink, '#fff', 5.6);
  ctx.restore();
  if (p.waiting) { const bx = p.x, by = p.y - 17 * k; ctx.fillStyle = '#e5484d'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.arc(bx, by, 6 * k, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(bx - 2.6 * k, by - 2.6 * k, 1.9 * k, 5.2 * k); ctx.fillRect(bx + 0.7 * k, by - 2.6 * k, 1.9 * k, 5.2 * k); }
}
function drawBursts(t) { // little celebration at a gate when a vehicle arrives
  if (!S.anim || REDUCED) return; const k = K, vi = vinfo(level());
  for (const id in S.anim.tracks) {
    const tk = S.anim.tracks[id]; if (tk.arrive === null || t < tk.arrive || t > tk.arrive + 0.8) continue;
    const q = (t - tk.arrive) / 0.8, [x, y] = P(tk.v.destination), col = vi[id].color === '#ffffff' ? '#ff6b6b' : vi[id].color;
    ctx.strokeStyle = col; ctx.globalAlpha = 1 - q; ctx.lineWidth = 3.2 * k * (1 - q * 0.5); ctx.beginPath(); ctx.arc(x, y, (12 + q * 22) * k, 0, 7); ctx.stroke();
    ctx.fillStyle = col; for (let i = 0; i < 7; i++) { const a = i * 0.898 + id.length; ctx.beginPath(); ctx.arc(x + Math.cos(a) * (10 + q * 26) * k, y + Math.sin(a) * (10 + q * 26) * k, (3.2 - q * 2) * k, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
  }
}

// ---------- intervention catalogue (names and effects; legal values always come from the canonical definitions in the engine) ----------
const INT_INFO = {
  priority: { name: 'Priority', icon: 'priority', kind: 'junction', short: 'Choose which road\'s vehicles go first at a crossing.', effect: 'The road you choose goes first at this junction, ahead of the usual vehicle-class order (ambulances still win).' },
  signal: { name: 'Signal', icon: 'signal', kind: 'junction', short: 'A traffic light: the roads take turns to go.', effect: 'The roads take turns: one group is green while the other waits. Short phases are fair; long phases let a platoon clear.' },
  one_way: { name: 'One-way', icon: 'oneway', kind: 'road', short: 'Close one direction of a road, so vehicles choose another way.', effect: 'Only one direction of this road stays open. Everyone re-plans before the run; a vehicle with no route left fails.' },
};
const otherEnd = (seg, node) => (seg.a === node ? seg.b : seg.a);
const segOf = (id) => level().segments.find((x) => x.id === id);
const targetLabel = (type, id) => (INT_INFO[type].kind === 'junction' ? `junction ${id}` : `road ${segOf(id).a}-${segOf(id).b}`);
const plainErr = (m) => String(m).replace(/^Intervention #\d+ \([^)]*\):\s*/, '');
function axisOf(ixId, segIds) {
  const [cx, cy] = level().layout[ixId], seg = segOf(segIds[0]), [ox, oy] = level().layout[otherEnd(seg, ixId)];
  return Math.abs(oy - cy) >= Math.abs(ox - cx) ? 'Vertical' : 'Horizontal';
}
function describeIv(iv) {
  const L = level();
  if (iv.type === 'priority') { const seg = segOf(iv.params.approach); return `Priority at junction ${iv.target}: the road from ${otherEnd(seg, iv.target)} goes first`; }
  if (iv.type === 'signal') { const ix = L.intersections.find((i) => i.id === iv.target); return `Signal at junction ${iv.target}: phases of ${iv.params.period} step${iv.params.period > 1 ? 's' : ''}, ${axisOf(iv.target, ix.signalGroups[iv.params.first]).toLowerCase()} roads green first`; }
  const seg = segOf(iv.target), from = iv.params.direction === 'ab' ? seg.a : seg.b, to = iv.params.direction === 'ab' ? seg.b : seg.a;
  return `One-way on road ${seg.a}-${seg.b}: traffic only from ${from} to ${to}`;
}
const legalTargets = (type) => { const L = level(), av = L.interventions.available.find((a) => a.type === type); return av ? av.targets.filter((t) => INTERVENTION_DEFS[type].enumerate(L, t).length > 0) : []; };
const budget = () => level().interventions.budget;
const used = () => state.ivs.length;
const running = () => state.phase === 'running';

// ---------- sheets (dialog focus management) ----------
const sheets = ['cfg', 'settings'];
const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
let lastFocus = null;
const sheetOpen = () => sheets.find((id) => $(id).style.display === 'flex');
const BGIDS = ['app', 'home', 'campaign', 'briefing', 'resultView', 'help', 'about'];
function setBackgroundInert(on) { for (const id of BGIDS) { const e = $(id); if (!e) continue; if (on) { e.setAttribute('inert', ''); e.setAttribute('aria-hidden', 'true'); } else { e.removeAttribute('inert'); e.removeAttribute('aria-hidden'); } } }
function openSheet(id, invoker) {
  if (!sheetOpen()) lastFocus = invoker || (document.activeElement && document.activeElement !== document.body ? document.activeElement : null);
  $(id).style.display = 'flex'; setBackgroundInert(true);
  const box = $(id).querySelector('.box'); if (box) box.focus({ preventScroll: true });
}
function closeSheet(id) {
  if ($(id).style.display !== 'flex') return;
  $(id).style.display = 'none';
  if (!sheetOpen()) { setBackgroundInert(false); const t = lastFocus && document.contains(lastFocus) && lastFocus.offsetParent !== null ? lastFocus : null; lastFocus = null; if (t) { try { t.focus({ preventScroll: true }); } catch (e) {} } }
}
const closeSheets = () => sheets.forEach(closeSheet);
document.addEventListener('keydown', (e) => { // keep Tab inside the open dialog
  if (e.key !== 'Tab') return;
  const open = sheetOpen(); if (!open) return; const root = $(open);
  const items = [...root.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null); if (!items.length) { e.preventDefault(); return; }
  const first = items[0], last = items[items.length - 1], active = document.activeElement;
  if (!root.contains(active) || (e.shiftKey && (active === first || active === root.querySelector('.box')))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
});
function announce(m) { const el = $('announce'); el.textContent = ''; setTimeout(() => { el.textContent = m; }, 40); }
function say(m) { $('msg').textContent = m || ''; resize(); }

// ---------- goals strip, briefing text ----------
function goalShort(o) { return ({ all_arrive: 'Every vehicle reaches its flag', completes_by: `All done by step ${o.step}`, vehicle_arrives_by: `${vname(o.vehicle)} by step ${o.step}`, max_total_delay: `Total waiting at most ${o.value}`, max_wait: `No wait over ${o.value}`, interventions_at_most: `At most ${o.value} changes`, no_deadlock: 'No deadlock' })[o.type]; }
function objText(o) { return ({ all_arrive: 'Every vehicle reaches its flag', completes_by: `Everyone has arrived by step ${o.step}`, vehicle_arrives_by: `${vname(o.vehicle)} arrives by step ${o.step}`, max_total_delay: `Total waiting is at most ${o.value}`, max_wait: `Nobody waits more than ${o.value} steps in a row`, interventions_at_most: `Use at most ${o.value} change(s)`, no_deadlock: 'No deadlock' })[o.type]; }
function goalChips(L, ev) { // one chip per distinct goal; vehicles sharing a deadline share a chip. State is icon + colour + text.
  const vi = vinfo(L), out = [], byStep = {}, order = [];
  L.objectives.primary.forEach((o, i) => {
    const pass = ev ? ev.primary[i].passed : null;
    if (o.type === 'vehicle_arrives_by') { if (!byStep[o.step]) { byStep[o.step] = { step: o.step, vs: [], pass: true }; order.push({ g: byStep[o.step] }); } const g = byStep[o.step]; g.vs.push(o.vehicle); if (pass === false) g.pass = false; if (pass === null) g.pass = null; }
    else order.push({ o, pass });
  });
  const mk = (pass, inner, label) => `<span class="gchip ${pass === null ? '' : pass ? 'ok' : 'bad'}">${pass === null ? '' : ico(pass ? 'check' : 'x')}${inner}<span class="sr">${pass === null ? '' : pass ? ' (met)' : ' (not met)'}</span></span>`;
  for (const it of order) {
    if (it.g) out.push(mk(it.g.pass, `${it.g.vs.map((id) => vIcon(vi[id].type, vi[id].color, 14)).join('')}${ico('clock')}by step ${it.g.step}`));
    else { const o = it.o; out.push(mk(it.pass, o.type === 'all_arrive' ? `${ico('flag')}<span class="gl">Every vehicle reaches its flag</span><span class="gs">All reach their flags</span>` : o.type === 'completes_by' ? `${ico('clock')}All by step ${o.step}` : goalShort(o))); }
  }
  return out.join('');
}
function renderGoals(ev) {
  const L = level(), b = budget(), full = used() >= b;
  $('goals').innerHTML = `${goalChips(L, ev)}<span class="gchip bud num ${full ? 'full' : ''}" id="budget">Changes used ${used()} / ${b}</span><span class="sr">Goals in full: ${L.objectives.primary.map(objText).join('; ')}. Changes used ${used()} of ${b}.</span>`;
}
function renderBriefing() {
  const L = level(), i = state.levelIdx, best = state.progress.best[L.id], n = L.vehicles.length;
  $('briefTitle').textContent = `Level ${i + 1} - ${L.title}`;
  const bonus = L.objectives.secondary.map((o) => `<li>${ico('star')}<span><span class="tier">${o.tier} stars</span> ${objText(o)}</span></li>`).join('');
  const ctl = L.interventions.available.map((a) => { const k = legalTargets(a.type).length; return `<li class="ctl">${ico(INT_INFO[a.type].icon)}<span><b>${INT_INFO[a.type].name}</b>: ${INT_INFO[a.type].short} <span class="muted">(${k} place${k === 1 ? '' : 's'} to use it)</span></span></li>`; }).join('');
  $('briefBody').innerHTML = `<div class="card"><h2>Your mission</h2><p><b>Get ${n === 1 ? 'the vehicle' : `all ${n} vehicles`} to ${n === 1 ? 'its flag' : 'their flags'}.</b> Each vehicle has a coloured flag with the same colour and number: that is where it is going.</p></div>
    <div class="card"><h2>What is going wrong</h2><p>${vtext(L.scenario)}</p></div>
    <div class="card"><h2>To win, all of this must be true</h2><ul class="goalist">${L.objectives.primary.map((o) => `<li>${ico('flag')}<span>${objText(o)}</span></li>`).join('')}</ul><p class="muted" style="margin:8px 0 0">A step is one tick of the clock. A counter shows it while the simulation runs.</p></div>
    <div class="card"><h2>What you can change</h2><ul>${ctl}</ul><p style="margin:8px 0 0"><b>You can make up to ${budget()} change${budget() > 1 ? 's' : ''}.</b> You can press Run as many times as you like.</p></div>
    ${bonus ? `<div class="card"><h2>Optional: earn more stars</h2><ul class="goalist">${bonus}</ul></div>` : ''}
    ${best ? `<p class="muted num" style="margin:12px 0 0">Your best: ${best.stars} of 3 stars with ${best.changes} change${best.changes === 1 ? '' : 's'}.</p>` : ''}`;
}

// ---------- plan summary, tray, text view ----------
function renderTray() {
  const L = level(), tr = $('tray'), full = used() >= budget(), tg = state.target;
  tr.innerHTML = '';
  for (const a of L.interventions.available) {
    const t = a.type, info = INT_INFO[t], has = state.ivs.some((i) => i.type === t), b = document.createElement('button');
    b.className = 'tool'; b.id = `tool-${t}`; b.dataset.type = t; b.setAttribute('aria-pressed', !!(tg && tg.type === t && state.phase === 'targeting'));
    const blocked = running() || (full && !has); if (blocked) { b.disabled = true; }
    b.innerHTML = `${ico(info.icon)}<span>${info.name}</span>${full && !has && !running() ? '<span class="sr"> (no changes left)</span>' : ''}`;
    b.setAttribute('aria-label', `${info.name}${full && !has && !running() ? ', no changes left' : ''}`);
    b.onclick = () => { Sfx.click(); if (state.phase === 'targeting' && tg && tg.type === t) cancelTargeting(); else startTargeting(t, b); };
    tr.appendChild(b);
  }
}
function renderPlan() {
  const list = $('planList'), b = budget(); $('planTitle').innerHTML = `Your changes <span class="num">${used()} of ${b}</span>`;
  if (!state.ivs.length) list.innerHTML = '<div class="empty">No changes yet. Pick a tool above, then tap the crossing or road on the map.</div>';
  else {
    list.innerHTML = '';
    state.ivs.forEach((iv, idx) => {
      const row = document.createElement('div'); row.className = 'prow'; row.innerHTML = `${ico(INT_INFO[iv.type].icon)}<div class="tx">${describeIv(iv)}</div>`;
      const edit = document.createElement('button'); edit.className = 'sm'; edit.textContent = 'Edit'; edit.setAttribute('aria-label', `Edit ${INT_INFO[iv.type].name} at ${targetLabel(iv.type, iv.target)}`); edit.disabled = running(); edit.dataset.edit = `${iv.type}|${iv.target}`; edit.onclick = () => { Sfx.click(); openCfg(iv.type, iv.target, edit); };
      const rm = document.createElement('button'); rm.className = 'sm danger'; rm.innerHTML = `${ico('trash')}Remove`; rm.setAttribute('aria-label', `Remove ${INT_INFO[iv.type].name} at ${targetLabel(iv.type, iv.target)}`); rm.disabled = running(); rm.onclick = () => { Sfx.click(); removeIv(iv.type, iv.target); };
      const act = document.createElement('div'); act.className = 'pact'; act.append(edit, rm); row.append(act); list.appendChild(row);
    });
    if (used() >= b) list.insertAdjacentHTML('beforeend', '<div class="empty">No changes left. Remove one to try another.</div>');
  }
  const pb = state.progress.best[level().id], same = pb && pb.ivs && JSON.stringify(pb.ivs) === JSON.stringify(state.ivs), lb = $('loadBest');
  lb.hidden = !(pb && pb.ivs && pb.ivs.length && !same && !running()); lb.disabled = running();
}
function renderTextView() { // non-visual representation of the board and the legal interventions
  const L = level(), vi = vinfo(L), box = $('textView');
  const junctions = L.nodes.filter((n) => n.kind === 'intersection').map((n) => `<li><b>Junction ${n.id}</b>: roads to ${L.segments.filter((s) => s.a === n.id || s.b === n.id).map((s) => otherEnd(s, n.id)).join(', ')}</li>`).join('');
  const roads = L.segments.filter((s) => !s.id.startsWith('t') || L.nodes.find((n) => n.id === s.a).kind === 'intersection' && L.nodes.find((n) => n.id === s.b).kind === 'intersection').map((s) => `<li>Road ${s.a}-${s.b}: capacity ${s.capacity}, ${s.duration} step${s.duration > 1 ? 's' : ''}</li>`).join('');
  const veh = L.vehicles.map((v) => `<li class="vrow"><span>${vIcon(v.type, vi[v.id].color, 14)}</span><span style="flex:1"><b>${vi[v.id].name}</b>: from ${v.origin} to ${v.destination}${v.spawnStep ? `, starts at step ${v.spawnStep}` : ''}</span><button class="sm" data-route="${v.id}" aria-pressed="${state.routeFocus === v.id}" aria-label="${state.routeFocus === v.id ? 'Hide' : 'Show'} route of ${vi[v.id].name}">${state.routeFocus === v.id ? 'Hide' : 'Show'} route</button></li>`).join('');
  const legal = L.interventions.available.map((a) => `<li><b>${INT_INFO[a.type].name}</b> at ${legalTargets(a.type).map((t) => targetLabel(a.type, t)).join(', ')}</li>`).join('');
  box.innerHTML = `<h3>Junctions</h3><ul>${junctions}</ul><h3>Roads between junctions</h3><ul>${roads || '<li>None</li>'}</ul><h3>Vehicles</h3><ul>${veh}</ul><h3>Legal interventions (up to ${budget()})</h3><ul>${legal}</ul><h3>Current plan</h3><ul>${state.ivs.length ? state.ivs.map((i) => `<li>${describeIv(i)}</li>`).join('') : '<li>No changes</li>'}</ul>`;
  box.querySelectorAll('[data-route]').forEach((b) => { b.onclick = () => { const id = b.dataset.route; state.routeFocus = state.routeFocus === id ? null : id; Sfx.click(); renderTextView(); draw(); }; });
}
function renderAll(ev) { // re-renders rebuild the tray and plan, so keyboard focus is restored to the same control afterwards
  const ae = document.activeElement, sel = ae && ae !== document.body && !ae.closest('.sheet') ? (ae.id ? `#${ae.id}` : ae.dataset && ae.dataset.edit ? `[data-edit="${ae.dataset.edit}"]` : null) : null;
  document.body.dataset.phase = state.phase; renderGoals(ev); renderTray(); renderPlan(); renderTextView(); renderTargets(); resize();
  if (sel && (!document.activeElement || document.activeElement === document.body)) { const t = document.querySelector(sel); if (t && !t.disabled) t.focus({ preventScroll: true }); }
}

// ---------- planning state machine: PLAN -> TARGETING -> CONFIGURING -> PLAN ----------
function clearTargeting() { state.target = null; state.draft = null; if (state.phase !== 'running') state.phase = 'plan'; }
function startTargeting(type, invoker) {
  if (running()) return;
  const legal = legalTargets(type); if (!legal.length) { say('This tool cannot be used anywhere in this level.'); return; }
  if (used() >= budget() && !state.ivs.some((i) => i.type === type)) { say(`No changes left (${budget()}). Remove one first.`); return; }
  state.phase = 'targeting'; state.target = { type, kind: INT_INFO[type].kind, legal: new Set(legal), selected: null }; state.draft = null; state.routeFocus = null; say('');
  renderAll(); draw(); announce(`${INT_INFO[type].name} tool selected. Choose a ${INT_INFO[type].kind} on the board or from the list.`); tutEvent('targeting', { type });
}
function cancelTargeting() { if (state.phase !== 'targeting') return; clearTargeting(); renderAll(); draw(); announce('Cancelled. Your plan is unchanged.'); }
function renderTargets() {
  const box = $('targets'), tg = state.target;
  if (!tg || state.phase !== 'targeting') { box.style.display = 'none'; box.innerHTML = ''; return; }
  box.style.display = 'flex';
  box.innerHTML = `<span style="flex-basis:100%;font-size:14px"><b>${INT_INFO[tg.type].name}</b>: ${INT_INFO[tg.type].short} Now choose a ${tg.kind === 'junction' ? 'junction' : 'road'} on the board, or here:</span>`;
  for (const id of tg.legal) { const b = document.createElement('button'); b.className = 'sm'; b.textContent = tg.kind === 'junction' ? `Junction ${id}` : `Road ${segOf(id).a}-${segOf(id).b}`; b.onclick = () => { Sfx.click(); chooseTarget(id, b); }; box.appendChild(b); }
  const c = document.createElement('button'); c.className = 'sm ghost'; c.id = 'tgtCancel'; c.textContent = 'Cancel'; c.onclick = () => { Sfx.click(); cancelTargeting(); }; box.appendChild(c);
}
function chooseTarget(id, invoker) { const tg = state.target; if (!tg || !tg.legal.has(id)) return; openCfg(tg.type, id, invoker); }

// configuration sheet
let cfg = null; // { type, target, existing, draft: {...params so far}, invoker }
function openCfg(type, target, invoker) {
  if (running()) return;
  const existing = state.ivs.find((i) => i.type === type && i.target === target) || null;
  const returnSel = invoker && invoker.dataset && invoker.dataset.edit ? `[data-edit="${invoker.dataset.edit}"]` : `#tool-${type}`;
  cfg = { type, target, existing, draft: existing ? JSON.parse(JSON.stringify(existing.params)) : {}, invoker, returnSel };
  state.phase = 'configuring'; state.target = state.target && state.target.type === type ? { ...state.target, selected: target } : { type, kind: INT_INFO[type].kind, legal: new Set(legalTargets(type)), selected: target };
  state.draft = cfgParamsComplete() ? { type, target, params: cfgParams() } : null;
  renderCfg(); openSheet('cfg', invoker); draw(); announce(`Configuring ${INT_INFO[type].name} at ${targetLabel(type, target)}. ${INT_INFO[type].effect}`); tutEvent('cfg-open', { type, target });
}
function cfgParamsComplete() {
  if (!cfg) return false; const d = cfg.draft;
  if (cfg.type === 'priority') return typeof d.approach === 'string';
  if (cfg.type === 'signal') return Number.isInteger(d.period) && (d.first === 0 || d.first === 1);
  return d.direction === 'ab' || d.direction === 'ba';
}
const cfgParams = () => JSON.parse(JSON.stringify(cfg.draft));
function cfgProblem() { // returns '' when the draft can be applied
  if (!cfgParamsComplete()) return '';
  const others = state.ivs.filter((i) => !(i.type === cfg.type && i.target === cfg.target));
  if (!cfg.existing && others.length >= budget()) return `No changes left (${budget()}). Remove one first.`;
  const chk = applyInterventions(level(), [...others, { type: cfg.type, target: cfg.target, params: cfgParams() }]);
  return chk.errors.length ? plainErr(chk.errors[0]) : '';
}
function cfgChanged() { return !cfg.existing || JSON.stringify(cfg.existing.params) !== JSON.stringify(cfgParams()); }
function renderCfg() {
  const L = level(), { type, target } = cfg, info = INT_INFO[type], opts = $('cfgOpts'); opts.innerHTML = '';
  $('cfgTitle').textContent = `${info.name} at ${targetLabel(type, target)}`; $('cfgEffect').textContent = info.effect;
  const radio = (group, label, checked, onSel) => { const b = document.createElement('button'); b.className = 'opt'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', !!checked); b.innerHTML = `<span style="flex:1">${label}</span>${ico('check')}`; b.onclick = () => { Sfx.click(); onSel(); cfgUpdate(); }; group.appendChild(b); return b; };
  if (type === 'priority') {
    const ix = L.intersections.find((i) => i.id === target); opts.insertAdjacentHTML('beforeend', '<div class="optgroup">Who goes first</div>');
    for (const ap of [...new Set(ix.movements.map((m) => m.from))].sort()) radio(opts, `The road from ${otherEnd(segOf(ap), target)}`, cfg.draft.approach === ap, () => { cfg.draft = { approach: ap }; });
  } else if (type === 'signal') {
    const ix = L.intersections.find((i) => i.id === target); opts.insertAdjacentHTML('beforeend', '<div class="optgroup">Steps per phase</div>');
    for (const p of RULES.signal.periods) radio(opts, `${p} step${p > 1 ? 's' : ''}`, cfg.draft.period === p, () => { cfg.draft.period = p; });
    opts.insertAdjacentHTML('beforeend', '<div class="optgroup">Green first</div>');
    for (const f of RULES.signal.firstValues) radio(opts, `${axisOf(target, ix.signalGroups[f])} roads`, cfg.draft.first === f, () => { cfg.draft.first = f; });
  } else {
    const s = segOf(target); opts.insertAdjacentHTML('beforeend', '<div class="optgroup">Open direction</div>');
    radio(opts, `Only from ${s.a} to ${s.b}`, cfg.draft.direction === 'ab', () => { cfg.draft = { direction: 'ab' }; });
    radio(opts, `Only from ${s.b} to ${s.a}`, cfg.draft.direction === 'ba', () => { cfg.draft = { direction: 'ba' }; });
  }
  $('cfgRemove').hidden = !cfg.existing; cfgUpdate(true);
}
function cfgUpdate(initial) {
  const opts = $('cfgOpts'), btns = [...opts.querySelectorAll('.opt')]; // refresh checked state from the draft
  const L = level(), { type, target } = cfg; let idx = 0;
  const set = (val) => { btns[idx++].setAttribute('aria-checked', !!val); };
  if (type === 'priority') { const ix = L.intersections.find((i) => i.id === target); for (const ap of [...new Set(ix.movements.map((m) => m.from))].sort()) set(cfg.draft.approach === ap); }
  else if (type === 'signal') { for (const p of RULES.signal.periods) set(cfg.draft.period === p); for (const f of RULES.signal.firstValues) set(cfg.draft.first === f); }
  else { set(cfg.draft.direction === 'ab'); set(cfg.draft.direction === 'ba'); }
  const problem = cfgProblem(), complete = cfgParamsComplete();
  $('cfgErr').innerHTML = problem ? `${ico('x')}<span>${problem}</span>` : (complete && !cfgChanged() ? `<span class="muted">This is already applied.</span>` : '');
  $('cfgApply').disabled = !complete || !!problem || !cfgChanged();
  $('cfgApply').setAttribute('aria-label', !complete ? 'Apply (choose every option first)' : 'Apply');
  state.draft = complete ? { type, target, params: cfgParams() } : null; draw(); drawCfgDiagram();
  if (!initial && complete && !problem) announce(`${describeIv({ type, target, params: cfgParams() })}. Press Apply to add it to your plan.`);
}
let pendingFocus = null;
function focusSel(sel) { const t = sel && document.querySelector(sel); ((t && !t.disabled) ? t : $('run')).focus({ preventScroll: true }); }
function closeCfg(thenCommit) { pendingFocus = cfg && cfg.returnSel; cfg = null; closeSheet('cfg'); clearTargeting(); renderAll(); draw(); focusSel(pendingFocus); if (!thenCommit) pendingFocus = null; }
function cfgDiagramPoints() { return null; }
function drawCfgDiagram() { // small accurate diagram of the selected target (junction arms or a road), highlighting the current choice
  const cv = $('cfgDiagram'), c = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2), S0 = 112; cv.width = S0 * dpr; cv.height = S0 * dpr; cv.style.width = cv.style.height = S0 + 'px'; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const L = level(), { type, target } = cfg; c.fillStyle = ART.ground; c.fillRect(0, 0, S0, S0); c.lineCap = 'round'; c.lineJoin = 'round';
  const arrow = (x1, y1, x2, y2, col, w = 3) => { const a = Math.atan2(y2 - y1, x2 - x1); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - 7 * Math.cos(a - 0.5), y2 - 7 * Math.sin(a - 0.5)); c.lineTo(x2 - 7 * Math.cos(a + 0.5), y2 - 7 * Math.sin(a + 0.5)); c.closePath(); c.fill(); };
  const label = (t, x, y, col = ART.text2) => { c.fillStyle = col; c.font = '700 11px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y); };
  if (INT_INFO[type].kind === 'junction') {
    const ix = L.intersections.find((i) => i.id === target), [cx0, cy0] = L.layout[target], C = S0 / 2, arms = [...new Set(ix.movements.map((m) => m.from))].map((ap) => { const s = segOf(ap), [ox, oy] = L.layout[otherEnd(s, target)], dx = ox - cx0, dy = oy - cy0, d = Math.hypot(dx, dy) || 1; return { ap, s, ux: dx / d, uy: dy / d, other: otherEnd(s, target) }; });
    for (const a of arms) { c.strokeStyle = ART.roadEdge; c.lineWidth = 16; c.beginPath(); c.moveTo(C, C); c.lineTo(C + a.ux * 36, C + a.uy * 36); c.stroke(); c.strokeStyle = ART.road; c.lineWidth = 13; c.beginPath(); c.moveTo(C, C); c.lineTo(C + a.ux * 36, C + a.uy * 36); c.stroke(); }
    c.fillStyle = ART.road; c.strokeStyle = ART.roadEdge; c.lineWidth = 2; c.beginPath(); c.roundRect(C - 12, C - 12, 24, 24, 5); c.fill(); c.stroke();
    for (const a of arms) {
      const chosen = type === 'priority' && cfg.draft.approach === a.ap, g = type === 'signal' && cfg.draft.first !== undefined ? ix.signalGroups[cfg.draft.first].includes(a.ap) : false, other = type === 'signal' ? ix.signalGroups.flat().includes(a.ap) : false;
      if (chosen) arrow(C + a.ux * 35, C + a.uy * 35, C + a.ux * 15, C + a.uy * 15, ART.accent, 4);
      if (type === 'signal' && cfg.draft.first !== undefined) { c.strokeStyle = g ? ART.ok : ART.bad; c.lineWidth = 3; c.beginPath(); c.arc(C + a.ux * 25, C + a.uy * 25, 4.5, 0, 7); c.stroke(); if (g) { c.fillStyle = ART.ok; c.beginPath(); c.arc(C + a.ux * 25, C + a.uy * 25, 2, 0, 7); c.fill(); } }
      label(a.other.length > 3 ? a.other.slice(0, 3) : a.other, C + a.ux * 46, C + a.uy * 46, chosen ? ART.accent : ART.text2);
    }
    label(target, C, C, ART.text);
  } else {
    const s = segOf(target), ab = cfg.draft.direction; c.strokeStyle = ART.roadEdge; c.lineWidth = 20; c.beginPath(); c.moveTo(16, 56); c.lineTo(96, 56); c.stroke(); c.strokeStyle = ART.road; c.lineWidth = 16; c.beginPath(); c.moveTo(16, 56); c.lineTo(96, 56); c.stroke();
    c.fillStyle = ART.pad; c.strokeStyle = ART.roadEdge; c.lineWidth = 2; for (const x of [16, 96]) { c.beginPath(); c.arc(x, 56, 13, 0, 7); c.fill(); c.stroke(); }
    label(s.a.length > 3 ? s.a.slice(0, 3) : s.a, 16, 56); label(s.b.length > 3 ? s.b.slice(0, 3) : s.b, 96, 56);
    if (ab === 'ab') arrow(34, 56, 78, 56, ART.accent, 4); else if (ab === 'ba') arrow(78, 56, 34, 56, ART.accent, 4); else { c.strokeStyle = ART.paint; c.setLineDash([6, 6]); c.lineWidth = 2; c.beginPath(); c.moveTo(30, 56); c.lineTo(82, 56); c.stroke(); c.setLineDash([]); }
  }
}
function commitPlan(next, text) { state.ivs = next; state.result = null; say(''); renderAll(); draw(); if (pendingFocus) { focusSel(pendingFocus); pendingFocus = null; } announce(`${text} Changes used ${used()} of ${budget()}.`); }
function applyCfg() {
  if (!cfg || !cfgParamsComplete() || cfgProblem() || !cfgChanged()) return;
  const { type, target } = cfg, params = cfgParams(), next = [...state.ivs.filter((i) => !(i.type === type && i.target === target)), { type, target, params }];
  Sfx.place(); buzz(15); const text = `Applied: ${describeIv({ type, target, params })}.`; closeCfg(true); commitPlan(next, text); tutEvent('plan', { type, target, params });
}
function removeIv(type, target) { const next = state.ivs.filter((i) => !(i.type === type && i.target === target)); Sfx.click(); commitPlan(next, `Removed the ${INT_INFO[type].name} change at ${targetLabel(type, target)}.`); }
function cancelCfg() { if (!cfg) return; closeCfg(); announce('Cancelled. Your plan is unchanged.'); }
$('cfgApply').onclick = applyCfg; $('cfgCancel').onclick = () => { Sfx.click(); cancelCfg(); };
$('cfgRemove').onclick = () => { if (!cfg || !cfg.existing) return; const { type, target } = cfg; closeCfg(true); removeIv(type, target); };
$('cfg').addEventListener('click', (e) => { if (e.target === $('cfg')) cancelCfg(); });
$('loadBest').onclick = () => { const pb = state.progress.best[level().id]; if (!pb || !pb.ivs || running()) return; const r = applyInterventions(level(), pb.ivs); if (r.errors.length) { say('That saved plan no longer fits this level.'); return; } Sfx.click(); commitPlan(JSON.parse(JSON.stringify(pb.ivs)), 'Your best plan is loaded. Press Run Simulation to try it.'); };

// board taps
canvas.addEventListener('click', (ev) => {
  if (running()) return;
  const rc = canvas.getBoundingClientRect(), x = (ev.clientX - rc.left) * (W / rc.width), y = (ev.clientY - rc.top) * (H / rc.height), L = level(), k = K;
  const nearJunction = () => { for (const n of L.nodes) if (n.kind === 'intersection') { const [nx, ny] = P(n.id); if (Math.abs(x - nx) < 30 * k && Math.abs(y - ny) < 30 * k) return n.id; } return null; };
  const nearRoad = () => { let best = null, bd = 24 * k; for (const s of L.segments) { const d = distToSeg(x, y, P(s.a), P(s.b)); if (d < bd) { bd = d; best = s.id; } } return best; };
  if (state.phase === 'targeting' && state.target) {
    const tg = state.target, id = tg.kind === 'junction' ? nearJunction() : nearRoad();
    if (id && tg.legal.has(id)) { Sfx.click(); chooseTarget(id, canvas); } else say(`Tap a highlighted ${tg.kind}, or choose one from the list.`); return;
  }
  if (state.phase !== 'plan') return;
  const jn = nearJunction(), rd = nearRoad();
  for (const iv of state.ivs) if ((INT_INFO[iv.type].kind === 'junction' && iv.target === jn) || (INT_INFO[iv.type].kind === 'road' && iv.target === rd)) { Sfx.click(); openCfg(iv.type, iv.target, canvas); return; } // tapping an applied change edits it
  for (const n of L.nodes) if (n.kind === 'terminal') { const [nx, ny] = P(n.id); if (Math.hypot(x - nx, y - ny) < 22 * k) { const vs = L.vehicles.filter((v) => v.origin === n.id); if (vs.length) { const i = vs.findIndex((v) => v.id === state.routeFocus); state.routeFocus = i === vs.length - 1 ? null : vs[i + 1].id; Sfx.click(); renderTextView(); draw(); return; } } }
});

// ---------- tutorial (guided level 1; banner with Back / Next / Skip; completion only by the named action) ----------
const tut = { active: false, step: 0, done: false };
const TUT = [
  { text: 'Every car is driving to the flag of its colour. Press <b>Run Simulation</b> to watch what happens when you change nothing.', target: 'run', on: (n) => n === 'run-finished' },
  { text: 'The two cars were late: at the crossing the buses went first. Press the <b>Priority</b> tool, it lets you choose who goes first.', target: 'tool-priority', on: (n, d) => n === 'targeting' && d.type === 'priority' },
  { text: 'Now tap the crossing marked <b>C</b> on the map (or press "Junction C" in the list).', pulse: 'C', on: (n, d) => n === 'cfg-open' && d.target === 'C' && d.type === 'priority' },
  { text: 'Choose <b>The road from E</b> (or W): its cars will go first. Then press <b>Apply</b>.', target: 'cfgApply', on: (n, d) => n === 'plan' && d.type === 'priority' && d.target === 'C' && ['sE', 'sW'].includes(d.params.approach) },
  { text: 'Press <b>Run Simulation</b> again. If every vehicle reaches its flag in time, you win the level.', target: 'run', on: (n, d) => n === 'run-finished' && d.valid },
];
function tutShow() {
  const box = $('banner'), st = TUT[tut.step];
  document.querySelectorAll('.hintring').forEach((b) => b.classList.remove('hintring'));
  if (!tut.active) { box.style.display = 'none'; box.innerHTML = ''; state.pulse = null; resize(); return; }
  box.style.display = 'block';
  box.innerHTML = `<div><b class="num">Tutorial ${tut.step + 1} of ${TUT.length}</b> ${tut.done ? (tut.step === TUT.length - 1 ? 'Well done!' : 'Done. Press <b>Next</b> to continue.') : st.text}</div><div class="acts"><button id="tutBack" class="sm" ${tut.step === 0 ? 'disabled' : ''}>Back</button><button id="tutNext" class="sm" ${tut.done && tut.step < TUT.length - 1 ? '' : 'disabled'}>Next</button><button id="tutSkip" class="sm ghost">Skip tutorial</button></div>`;
  $('tutSkip').onclick = tutEnd; $('tutBack').onclick = tutBack; $('tutNext').onclick = tutNext;
  state.pulse = !tut.done && st.pulse ? { ix: st.pulse } : null;
  if (!tut.done && st.target && $(st.target)) $(st.target).classList.add('hintring');
  resize(); draw();
}
function tutEnd() { tut.active = false; writeJSON(TUT_KEY, 'done'); tutShow(); }
function tutStart() { tut.active = true; tut.step = 0; tut.done = false; tutShow(); }
function tutBack() { if (tut.step === 0) return; if (state.phase === 'targeting') cancelTargeting(); if (cfg) cancelCfg(); tut.step--; tut.done = false; tutShow(); }
function tutNext() { if (!tut.done || tut.step >= TUT.length - 1) return; tut.step++; tut.done = false; tutShow(); }
function tutEvent(name, data) {
  if (!tut.active || tut.done) return;
  if (TUT[tut.step].on(name, data || {})) { tut.done = true; if (tut.step === TUT.length - 1) { writeJSON(TUT_KEY, 'done'); tut.active = false; } tutShow(); if (!tut.active) return; announce(`Step ${tut.step + 1} done. Press Next.`); }
}

// ---------- run / playback ----------
function setBar(playing) { $('controls').style.display = playing ? 'none' : 'block'; $('playback').style.display = playing ? 'flex' : 'none'; resize(); }
function run() {
  if (running()) return;
  if (state.phase === 'targeting') cancelTargeting();
  const r = rules(); if (r.errors.length) { say(plainErr(r.errors[0])); return; }
  Sfx.unlock(); Sfx.click(); closeSheets(); announce('Simulation running.');
  state.phase = 'running'; state.draft = null; state.target = null; state.routeFocus = null;
  state.result = simulate(level(), state.ivs);
  state.anim = { t: 0.0, playing: !REDUCED, speed: 1, tracks: buildTracks(state.result), last: performance.now(), soundedStep: 0 };
  setBar(true); $('pause').textContent = REDUCED ? 'Resume' : 'Pause'; $('speed').textContent = '1x'; renderAll(); say('');
  if (REDUCED) { say('Reduced motion: use Step to advance one step at a time.'); caption(); draw(); } else requestAnimationFrame(tick);
}
function stopAnim() { state.anim = null; if (state.phase === 'running') state.phase = 'plan'; setBar(false); $('caption').textContent = ''; renderAll(); draw(); }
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
  if (a.t >= end) { a.t = end; a.playing = false; stepSounds(a); finish(); return; }
  stepSounds(a); caption(); draw();
  if (state.anim && state.anim.playing) requestAnimationFrame(tick);
}
function roadName(segId) { const s = segOf(segId); if (!s) return segId; const A = level().nodes.find((n) => n.id === s.a), B = level().nodes.find((n) => n.id === s.b); return A.kind === 'terminal' ? `the road from gate ${A.id}` : B.kind === 'terminal' ? `the road to gate ${B.id}` : `road ${s.a}-${s.b}`; }
function describeWait(e) { const r = e.reason, n = vname(e.vehicle); return r.type === 'red' ? `${n} waits at ${e.node}: red signal` : r.type === 'conflict' ? `${n} waits at ${e.node}: ${vname(r.with)} goes first` : r.type === 'capacity' ? `${n} waits at ${e.node}: ${roadName(r.edge.split(':')[0])} is full` : `${n} waits at ${e.node}`; }
function caption() {
  const a = state.anim; if (!a) return; const s = Math.floor(a.t), total = state.result.steps;
  const evs = state.result.events.filter((e) => e.step === s && ['wait', 'arrive', 'deadlock', 'no_route'].includes(e.type));
  $('caption').innerHTML = `<b class="num">Step ${Math.min(s, total)} of ${total}</b> - ` + (evs.map((e) => (e.type === 'wait' ? describeWait(e) : e.type === 'arrive' ? `${vname(e.vehicle)} arrives` : e.type === 'deadlock' ? 'DEADLOCK' : '')).filter(Boolean).slice(0, 2).join(' - ') || 'moving');
}
function explainRun(L, res, ev) { // the first decisive failure (or the satisfied goals), grounded in the event trace
  if (ev.valid) return `Every goal was met, earning ${ev.stars} of 3 stars.`;
  if (res.outcome === 'deadlock') return `The run ended in a deadlock at step ${res.steps}: ${(res.stuck || []).map(vname).join(', ')} were waiting on each other and nothing could move.`;
  const fo = ev.primary.find((o) => !o.passed); let vid = null;
  const spec = L.objectives.primary[ev.primary.indexOf(fo)];
  if (spec.type === 'vehicle_arrives_by') vid = spec.vehicle;
  else if (spec.type === 'completes_by') vid = [...res.vehicles].filter((v) => v.arrivedStep !== null).sort((a, b) => b.arrivedStep - a.arrivedStep)[0]?.id;
  else if (spec.type === 'max_wait') vid = [...res.vehicles].sort((a, b) => b.maxWait - a.maxWait)[0]?.id;
  else vid = res.vehicles.find((v) => v.state !== 'ARRIVED')?.id;
  const waits = vid ? res.events.filter((e) => e.type === 'wait' && e.vehicle === vid) : [];
  let why = '';
  if (waits.length) { const first = waits[0], same = waits.filter((e) => e.node === first.node && e.reason.type === first.reason.type); why = ` ${describeWait(first)} in step${same.length > 1 ? 's' : ''} ${same[0].step}${same.length > 1 ? ` to ${same[same.length - 1].step}` : ''}.`; }
  else if (vid) why = ` ${vname(vid)} never waited, so its route is simply too long for this goal.`;
  return `First decisive failure: ${vtext(fo.detail)}${why}`;
}
function finish() {
  const a0 = state.anim; if (!a0 || a0.finished) return; // idempotent: Skip/Step/animation end can all reach here for one run
  a0.finished = true;
  const L = level(), res = state.result, ev = evaluateObjectives(L, res), prev = state.progress.best[L.id];
  let improved = false;
  if (ev.valid) { improved = !prev || ev.stars > prev.stars || (ev.stars === prev.stars && state.ivs.length < prev.changes); if (improved) state.progress.best[L.id] = { stars: ev.stars, changes: state.ivs.length, ivs: JSON.parse(JSON.stringify(state.ivs)) }; }
  else state.progress.attempts[L.id] = (state.progress.attempts[L.id] || 0) + 1;
  saveProgress(); if (saveFailed) say("Couldn't save your progress (storage is full or blocked). You can keep playing.");
  renderResult(ev, res, improved);
  if (ev.valid) { Sfx.win(ev.stars); buzz([30, 60, 30]); } else { Sfx.fail(); buzz(60); }
  const tries = state.progress.attempts[L.id] || 0;
  announce(ev.valid ? `Success. Level ${state.levelIdx + 1} solved, ${ev.stars} of 3 stars. ${res.outcome === 'completed' ? `Finished in ${res.steps} steps.` : ''}` : `Plan failed. ${vtext(explainRun(L, res, ev))} Hint ${Math.min(tries, 3)} of 3: ${vtext(L.hints[Math.min(tries, 3) - 1])}`);
  tutEvent('run-finished', { valid: ev.valid });
}
function renderResult(ev, res, improved) {
  const L = level(), i = state.levelIdx, tries = state.progress.attempts[L.id] || 0, next = i + 1 < LEVELS.length ? i + 1 : null, canNext = ev.valid && next !== null && unlocked(next);
  const li = (o, label) => `<li class="${o.passed ? 'met' : 'unmet'}">${ico(o.passed ? 'check' : 'x')}<span><b>${label ? `${label}: ` : ''}${o.passed ? 'Met' : 'Not met'}:</b> ${vtext(o.detail)}</span></li>`;
  const lines = ev.primary.map((o) => li(o, '')).join('');
  // one line per star: 1 star = the level is completed; stars 2 and 3 come from the level's own tiered goals, so the player sees exactly what earned each
  const starLines = `<li class="${ev.valid ? 'met' : 'unmet'}">${ico(ev.valid ? 'check' : 'x')}<span><b>1 star:</b> ${ev.valid ? 'Earned' : 'Not earned'}: every goal above is met.</span></li>` + [2, 3].map((t) => ev.secondary.filter((o) => o.objective.tier === t).map((o) => li(o, `${t} stars`)).join('')).join('');
  const noRoute = res.vehicles.filter((v) => v.failReason === 'no_route').map((v) => `${vname(v.id)} has no legal route`).join(', ');
  $('resultBody').innerHTML = `<div class="rhead ${ev.valid ? 'win' : 'lose'}">${ico(ev.valid ? 'check' : 'x')}<h1 id="resultTitle" tabindex="-1">${ev.valid ? 'SUCCESS' : 'PLAN FAILED'}</h1></div>
    <p class="muted" style="margin:0 0 12px">Level ${i + 1} - ${L.title}</p>
    <div class="card"><h2>Goals</h2><ul class="checklist">${lines}</ul></div>
    <div class="card"><h2>${ev.valid ? `${ev.stars} of 3 stars${improved ? ' - new best' : ''}` : 'Stars'}</h2>${ev.valid ? `<ul class="checklist">${starLines}</ul>` : '<p class="muted" style="margin:0">Stars are awarded once every goal above is met.</p>'}</div>
    <div class="card"><h2>What happened</h2><p>${explainRun(L, res, ev)}${noRoute ? ` ${noRoute}.` : ''}</p></div>
    ${!ev.valid && tut.active ? '<div class="card tutnote"><h2>What to do next</h2><p>The cars were late because the buses went first. Press <b>RETRY</b>, then use the <b>Priority</b> tool so the cars go first.</p></div>' : ''}
    <div class="card"><h2>This run</h2><p class="num">Steps: ${res.steps}. Changes: ${state.ivs.length} of ${budget()}. Total waiting: ${res.metrics.totalDelay}.</p></div>
    ${ev.valid ? '' : `<div class="card"><h2>Hint ${Math.min(tries, 3)} of 3</h2><p>${vtext(L.hints[Math.min(tries, 3) - 1])}</p></div>`}`;
  $('resultFoot').innerHTML = `${canNext ? '<button id="nextBtn" class="primary">NEXT LEVEL</button>' : ''}<div class="pair"><button id="retryBtn" ${canNext ? '' : 'class="primary"'}>RETRY</button><button id="levelsBtn">LEVELS</button></div>${!ev.valid && next !== null && tries >= 3 && !isSolved(L.id) ? `<p class="muted" style="margin:0;font-size:13px">Stuck? Level ${next + 1} is unlocked: you can come back to this one.</p>` : ''}`;
  if (!canNext) { $('retryBtn').classList.add('primary'); }
  $('retryBtn').onclick = () => { Sfx.click(); stopAnim(); showView('game'); };
  $('levelsBtn').onclick = () => { Sfx.click(); stopAnim(); showView('campaign'); };
  const nb = $('nextBtn'); if (nb) nb.onclick = () => { Sfx.click(); stopAnim(); openBriefing(next); };
  showView('result');
}
$('run').onclick = run;
$('pause').onclick = () => { const a = state.anim; if (!a) return; a.playing = !a.playing; $('pause').textContent = a.playing ? 'Pause' : 'Resume'; if (a.playing) { a.last = performance.now(); requestAnimationFrame(tick); } };
$('step').onclick = () => { const a = state.anim; if (!a) return; a.playing = false; $('pause').textContent = 'Resume'; a.t = Math.min(state.result.steps + 0.6, Math.floor(a.t) + 1); stepSounds(a); caption(); draw(); if (a.t >= state.result.steps + 0.6) finish(); };
$('speed').onclick = () => { const a = state.anim; if (!a) return; a.speed = a.speed === 1 ? 2 : a.speed === 2 ? 4 : 1; $('speed').textContent = a.speed + 'x'; };
$('skip').onclick = () => { const a = state.anim; if (!a) return; a.t = state.result.steps + 0.6; a.playing = false; caption(); draw(); finish(); };
document.addEventListener('visibilitychange', () => { const a = state.anim; if (document.hidden && a && a.playing) { a.playing = false; $('pause').textContent = 'Resume'; } if (!document.hidden && document.body.dataset.view === 'home') heroStart(); });

// ---------- settings ----------
function renderSettings() {
  const set = (id, on, label) => { const b = $(id); b.textContent = on ? `${label}: On` : `${label}: Off`; b.setAttribute('aria-pressed', on); };
  set('optSound', settings.sound, 'Sound'); set('optHaptics', settings.haptics, 'Vibration');
  $('settingsAbout').textContent = `Simulation engine v${SIM_VERSION} - ${LEVELS.length} levels - progress is stored only on this device.`;
}
let resetArmed = false;
function openSettings(invoker) { renderSettings(); openSheet('settings', invoker); $('closeSettings').focus(); }
function closeSettings() { closeSheet('settings'); $('optReset').textContent = 'Reset...'; resetArmed = false; }
$('homeSettings').onclick = () => { Sfx.unlock(); openSettings($('homeSettings')); };
$('closeSettings').onclick = closeSettings;
$('settings').addEventListener('click', (e) => { if (e.target === $('settings')) closeSettings(); });
$('optSound').onclick = () => { settings.sound = !settings.sound; saveSettings(); Sfx.unlock(); Sfx.click(); renderSettings(); };
$('optHaptics').onclick = () => { settings.haptics = !settings.haptics; saveSettings(); buzz(20); renderSettings(); };
$('optAbout').onclick = () => { closeSettings(); showView('about'); };
$('optTutorial').onclick = () => { closeSettings(); try { localStorage.removeItem(TUT_KEY); } catch (e) {} openBriefing(0); };
$('optReset').onclick = () => {
  if (!resetArmed) { resetArmed = true; $('optReset').textContent = 'Tap again to erase'; return; }
  state.progress = { v: 3, best: {}, attempts: {} }; saveProgress(); try { localStorage.removeItem(TUT_KEY); } catch (e) {}
  closeSettings(); showView('home');
};

// ---------- levels ----------
function loadLevel(i) {
  if (state.anim) { state.anim = null; setBar(false); }
  state.levelIdx = i; state.ivs = []; state.result = null; state.routeFocus = null; state.draft = null; state.target = null; state.phase = 'plan'; cfg = null;
  graph = buildGraph(level()); say('');
  $('levelName').textContent = `Level ${i + 1} - ${level().title}`;
  canvas.setAttribute('aria-label', `Road network for ${level().title}: ${level().nodes.filter((n) => n.kind === 'intersection').length} junction(s) and ${level().vehicles.length} vehicles. The same information is listed under Board as text.`);
  renderAll(); draw();
}
function openBriefing(i) { loadLevel(i); renderBriefing(); showView('briefing'); }
function startLevel() { showView('game'); if (readJSON(TUT_KEY) !== 'done' && state.levelIdx === 0 && !tut.active) tutStart(); else tutShow(); announce(`Level ${state.levelIdx + 1} of ${LEVELS.length}: ${level().title}. You may apply up to ${budget()} change${budget() > 1 ? 's' : ''}.`); }
$('startBtn').onclick = () => { Sfx.unlock(); Sfx.click(); startLevel(); };
function sizeSoon() { resize(); setTimeout(resize, 150); if (document.body.dataset.view === 'home') { hero.sc = null; heroStart(); } }
window.addEventListener('resize', sizeSoon); window.addEventListener('orientationchange', sizeSoon);

// ---------- views and navigation ----------
let returnView = 'home';
const storageOk = (() => { try { localStorage.setItem('rowProbe', '1'); localStorage.removeItem('rowProbe'); return true; } catch (e) { return false; } })();
function continueIndex() { const i = LEVELS.findIndex((l) => !isSolved(l.id)); return i < 0 ? LEVELS.length - 1 : i; }
const solvedCount = () => LEVELS.filter((l) => isSolved(l.id)).length;
function renderHome() {
  const idx = continueIndex(), started = Object.keys(state.progress.best).length > 0 || Object.keys(state.progress.attempts).length > 0;
  $('homePlay').innerHTML = started ? `<span style="display:flex;flex-direction:column;align-items:center;line-height:1.2">CONTINUE<small style="font-size:12px;font-weight:500;letter-spacing:0;text-transform:none">Level ${idx + 1} - ${LEVELS[idx].title}</small></span>` : 'PLAY';
  $('homeProgress').textContent = solvedCount() > 0 ? `${solvedCount()} of ${LEVELS.length} levels completed` : '';
  $('storageNotice').hidden = storageOk && !saveFailed; $('saveNotice').hidden = !saveNotice; $('saveNotice').textContent = saveNotice; $('aboutVersion').textContent = `Version ${APP_VERSION} - simulation ruleset ${SIM_VERSION} - ${LEVELS.length} levels`;
}
function renderCampaign() {
  const box = $('campaignBody'), cur = continueIndex(); box.innerHTML = '';
  for (const ch of ['C1', 'C2', 'C3', 'C4']) {
    const idxs = LEVELS.map((l, i) => i).filter((i) => LEVELS[i].chapter === ch); if (!idxs.length) continue;
    const sec = document.createElement('section'); sec.className = 'chapter'; sec.innerHTML = `<h2>Chapter ${ch.slice(1)} - ${LEVELS[idxs[0]].campaign.chapterName}</h2>`;
    for (const i of idxs) {
      const l = LEVELS[i], b = state.progress.best[l.id], lock = !unlocked(i), done = !!(b && b.stars >= 1), btn = document.createElement('button'); btn.className = 'lrow'; btn.disabled = lock;
      const stateText = lock ? `Locked: complete level ${i} first` : done ? `Completed - best ${b.stars} of 3 stars, ${b.changes} change${b.changes === 1 ? '' : 's'}` : i === cur ? 'Next up' : 'Available';
      btn.innerHTML = `<span class="n num">${i + 1}</span> <span class="t"><b>${l.title}</b> <span>${stateText}</span></span><span class="st ${done ? 'done' : ''}">${lock ? ico('lock') : done ? ico('check') : ''}</span>`;
      if (i === cur && !lock) btn.setAttribute('aria-current', 'true'); // the accessible name is the visible text (number, title, state), so voice control can say what it reads
      btn.onclick = () => { Sfx.click(); openBriefing(i); }; sec.appendChild(btn);
    }
    box.appendChild(sec);
  }
}
// ---------- Home hero: the real renderer running a looping demo of level 1 ----------
const hero = { cv: $('heroCanvas'), sc: null, t: 0, raf: 0, last: 0, res: null };
function heroSetup() {
  const L = LEVELS[0], cv = hero.cv, w = Math.max(220, Math.min(($('home').clientWidth || 360) - 34, 420, Math.floor(innerHeight * 0.46))), f = sceneFit(L, w), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(f.W * dpr); cv.height = Math.round(f.H * dpr); cv.style.width = f.W + 'px'; cv.style.height = f.H + 'px';
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  hero.sc = { ctx: c, W: f.W, H: f.H, OY: f.OY, K: f.K, DPR: dpr, graph: buildGraph(L), LV: L, S: { ivs: L.referenceSolution, anim: null, selected: null, routeFocus: null, pulse: null, draft: null, target: null } };
  hero.res = simulate(L, L.referenceSolution); hero.sc.S.anim = { t: 0, tracks: withScene(hero.sc, () => buildTracks(hero.res)) };
}
function heroFrame(now) {
  hero.raf = 0; if (document.body.dataset.view !== 'home' || document.hidden) return;
  hero.t += Math.min(0.05, (now - hero.last) / 1000) / 0.7 * 0.85; hero.last = now; if (hero.t > hero.res.steps + 1.8) hero.t = 0;
  hero.sc.S.anim.t = hero.t; withScene(hero.sc, draw); hero.raf = requestAnimationFrame(heroFrame);
}
function heroStart() {
  if (!hero.sc) heroSetup();
  if (REDUCED) { hero.sc.S.anim.t = 2.2; withScene(hero.sc, draw); return; }
  if (!hero.raf) { hero.last = performance.now(); hero.raf = requestAnimationFrame(heroFrame); }
}
function showView(v) {
  if (state.anim && v !== 'result' && v !== 'game') stopAnim(); closeSheets(); document.body.dataset.view = v;
  if (v === 'home') { renderHome(); heroStart(); } if (v === 'campaign') renderCampaign(); if (v === 'game') { if (state.anim) { /* keep */ } else { setBar(false); } renderAll(); sizeSoon(); tutShow(); }
  const h = document.querySelector(v === 'game' ? '#levelName' : `#${v} h1`); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  window.scrollTo(0, 0);
}
function openHelp(from) { returnView = from; showView('help'); }
// first-time players get the four-panel intro once (skipped when they already have progress); it can be reopened from How to play
let introNext = null, introFrom = 'home';
const introSeen = () => readJSON(INTRO_KEY) === 'done' || Object.keys(state.progress.best).length > 0;
function openIntro(next, from) { introNext = next || null; introFrom = from || 'home'; showView('intro'); }
$('introGo').onclick = () => { Sfx.click(); writeJSON(INTRO_KEY, 'done'); const n = introNext; introNext = null; if (n) n(); else showView(introFrom); };
$('introBack').onclick = () => { Sfx.click(); window.__rowBack(); };
$('helpIntro').onclick = () => { Sfx.click(); openIntro(null, 'help'); };
$('homePlay').onclick = () => { Sfx.unlock(); Sfx.click(); if (!introSeen()) openIntro(() => openBriefing(continueIndex()), 'home'); else openBriefing(continueIndex()); };
$('homeLevels').onclick = () => { Sfx.click(); showView('campaign'); };
$('homeHelp').onclick = () => { Sfx.click(); openHelp('home'); };
$('gameHelp').onclick = () => { Sfx.click(); if (state.anim && state.anim.playing) { state.anim.playing = false; $('pause').textContent = 'Resume'; } openHelp('game'); };
$('helpBack').onclick = () => { Sfx.click(); showView(returnView); };
$('aboutBack').onclick = () => { Sfx.click(); showView('home'); };
$('campBack').onclick = () => { Sfx.click(); showView('home'); };
$('briefBack').onclick = () => { Sfx.click(); showView('campaign'); };
$('gameBack').onclick = () => { Sfx.click(); window.__rowBack(); };
// deterministic Back order (Android back button, Escape): dialog > targeting > running > tutorial > screen > Home; false only on Home so the app may exit
window.__rowBack = () => {
  if (cfg) { cancelCfg(); return true; }
  const o = sheetOpen(); if (o === 'settings') { closeSettings(); return true; } if (o) { closeSheet(o); return true; }
  const v = document.body.dataset.view;
  if (state.phase === 'targeting') { cancelTargeting(); return true; }
  if (state.anim) { stopAnim(); return true; }
  if (v === 'game') { showView('campaign'); return true; }
  if (v === 'result' || v === 'briefing') { showView('campaign'); return true; }
  if (v === 'intro') { introNext = null; writeJSON(INTRO_KEY, 'done'); showView(introFrom); return true; }
  if (v === 'help') { showView(returnView); return true; }
  if (v === 'splash') { skipSplash(); return true; }
  if (v !== 'home') { showView('home'); return true; }
  return false;
};
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (sheetOpen() || cfg || state.phase === 'targeting' || state.anim || !['home'].includes(document.body.dataset.view)) window.__rowBack(); } });
window.__row = { state, loadLevel, openBriefing, startLevel, run, draw, vinfo, get level() { return level(); }, settings, get cfg() { return cfg; }, tut, startTargeting, chooseTarget, applyCfg, showView, planWith, openCfg,
  pt(id) { const [x, y] = P(id), r = canvas.getBoundingClientRect(); return [r.left + x * (r.width / W), r.top + y * (r.height / H)]; }, // page coordinates of a node (tests tap the real canvas)
  labelsFor(iv) { const L = level(); if (iv.type === 'priority') return [`The road from ${otherEnd(segOf(iv.params.approach), iv.target)}`]; if (iv.type === 'signal') { const ix = L.intersections.find((i) => i.id === iv.target); return [`${iv.params.period} step${iv.params.period > 1 ? 's' : ''}`, `${axisOf(iv.target, ix.signalGroups[iv.params.first])} roads`]; } const s = segOf(iv.target); return [iv.params.direction === 'ab' ? `Only from ${s.a} to ${s.b}` : `Only from ${s.b} to ${s.a}`]; }, describeIv };

if (!REDUCED) setInterval(() => { if (state.pulse && !state.anim && document.body.dataset.view === 'game') draw(); }, 90); // tutorial pulse (static ring under reduced motion)

// ---------- boot ----------
loadLevel(continueIndex()); // game state is ready behind the home screen
// Studio opening screen: once per launch (per browser session / app start), skippable by tap, key, Skip button or Back; shorter and static under reduced motion.
let splashTimer = 0;
function skipSplash() { if (document.body.dataset.view !== 'splash') return; clearTimeout(splashTimer); try { sessionStorage.setItem('rowSplash', '1'); } catch (e) {} showView('home'); }
$('splash').onclick = () => { Sfx.click(); skipSplash(); };
$('splashSkip').onclick = (e) => { e.stopPropagation(); Sfx.click(); skipSplash(); };
let splashSeen = false; try { splashSeen = sessionStorage.getItem('rowSplash') === '1'; } catch (e) {}
if (splashSeen) showView('home'); else { showView('splash'); splashTimer = setTimeout(skipSplash, REDUCED ? 1400 : 2600); }
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
