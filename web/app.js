// Presentation layer for the browser prototype. Consumes the engine's event stream; never decides outcomes.
const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'rowProgress', SET_KEY = 'rowSettings', TUT_KEY = 'rowTutorial';
const TYPE_LABEL = { car: 'car', bus: 'bus', emergency: 'ambulance', heavy: 'truck' };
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
  const h = (id) => { const e = $(id); return e && e.offsetParent !== null ? e.getBoundingClientRect().height + 8 : 0; };
  const cap = $('caption').getBoundingClientRect().height + 8; // caption height
  const ratio = sceneFit(level(), 360).ratio;
  let w;
  if (wide) { w = Math.min(lay.clientWidth * 0.55, (lay.clientHeight - cap) / ratio); }
  else {
    const fixed = h('goals') + h('coach') + h('msg') + h('bar') + cap + 16;
    const base = innerHeight < 620 ? 120 : 146, need = state.selected ? $('inspector').scrollHeight + 4 : 0;
    const inspectorMin = Math.min(Math.max(base, need), Math.max(base, Math.floor(innerHeight * 0.36))); // an open rule panel gets the room it needs
    w = Math.min(lay.clientWidth, (lay.clientHeight - fixed - inspectorMin) / ratio);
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
const rules = () => applyInterventions(level(), S.ivs);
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
  g.fillStyle = ART.grass; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,0.10)'; for (let y = 0; y < H; y += 26 * K) g.fillRect(0, y, W, 13 * K); // soft lawn stripes
  const segs = L.segments.map((s) => [P(s.a), P(s.b)]), pts = L.nodes.map((n) => P(n.id)), cells = Math.max(7, Math.round(W / (44 * K)));
  drawScenery(g, W, H, cells, L.id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0), K, (x, y, m) => segs.some(([a, b]) => distToSeg(x, y, a, b) < 22 * K + m) || pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 30 * K + m));
  return (BG[key] = c);
}
const sgnAt = (id) => rules().signals.get(id);
function draw() {
  if (!graph) return;
  const L = level(), r = rules(), k = K, vi = vinfo(L), tNow = S.anim ? S.anim.t : undefined, reduced = REDUCED;
  ctx.clearRect(0, 0, W, H); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.drawImage(bgLayer(L), 0, 0, W, H);
  // roads: sidewalk, asphalt, markings
  for (const sg of L.segments) {
    const a = P(sg.a), b = P(sg.b), sel = S.selected && S.selected.seg === sg.id;
    ctx.strokeStyle = ART.curbLine; ctx.lineWidth = (G.walk + 2.4) * k; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    ctx.strokeStyle = ART.sidewalk; ctx.lineWidth = G.walk * k; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    if (sel) { ctx.strokeStyle = ART.gold; ctx.lineWidth = (G.road + 4) * k; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
    ctx.strokeStyle = sel ? ART.asphaltSel : ART.asphalt; ctx.lineWidth = G.road * k; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    const dirs = [...r.allowedDirs.get(sg.id)];
    if (dirs.length === 2) { ctx.strokeStyle = ART.paint; ctx.lineWidth = 1.7 * k; ctx.setLineDash([8 * k, 8 * k]); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.setLineDash([]); }
  }
  // one-way: painted arrows on the road + the real signs at both ends (blue arrow = enter here, red bar = no entry)
  for (const sg of L.segments) {
    const dirs = [...r.allowedDirs.get(sg.id)]; if (dirs.length !== 1) continue;
    const a = P(sg.a), b = P(sg.b), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, sgn = dirs[0] === 'ab' ? 1 : -1, ang = Math.atan2(uy * sgn, ux * sgn);
    for (const f of [0.38, 0.62]) { ctx.save(); ctx.translate(a[0] + dx * f, a[1] + dy * f); ctx.rotate(ang); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.moveTo(-7 * k, -2.4 * k); ctx.lineTo(1 * k, -2.4 * k); ctx.lineTo(1 * k, -6 * k); ctx.lineTo(8 * k, 0); ctx.lineTo(1 * k, 6 * k); ctx.lineTo(1 * k, 2.4 * k); ctx.lineTo(-7 * k, 2.4 * k); ctx.closePath(); ctx.fill(); ctx.restore(); }
    const nx = -uy, ny = ux, inside = (p0, s) => [p0[0] + ux * s * 44 * k + nx * 26 * k, p0[1] + uy * s * 44 * k + ny * 26 * k];
    const entry = dirs[0] === 'ab' ? a : b, closed = dirs[0] === 'ab' ? b : a, es = dirs[0] === 'ab' ? 1 : -1;
    const pe = inside(entry, es), pc = inside(closed, -es);
    drawOneWaySign(ctx, pe[0], pe[1], ang, k); drawNoEntrySign(ctx, pc[0], pc[1], k);
  }
  // previewed route of the focused vehicle (dotted line in the vehicle's own colour)
  if (S.routeFocus) {
    const v = L.vehicles.find((x) => x.id === S.routeFocus), route = v && plannedRoute(v);
    if (route) { ctx.strokeStyle = 'rgba(29,42,68,0.35)'; ctx.lineWidth = 7 * k; ctx.setLineDash([0.1, 10 * k]); for (const eid of route) { const g = edgeGeom(graph.edges.get(eid)); ctx.beginPath(); ctx.moveTo(g.a[0] + g.off[0], g.a[1] + g.off[1]); ctx.lineTo(g.b[0] + g.off[0], g.b[1] + g.off[1]); ctx.stroke(); }
      ctx.strokeStyle = vi[v.id].color === '#ffffff' ? '#ff5d5d' : vi[v.id].color; ctx.lineWidth = 5 * k; for (const eid of route) { const g = edgeGeom(graph.edges.get(eid)); ctx.beginPath(); ctx.moveTo(g.a[0] + g.off[0], g.a[1] + g.off[1]); ctx.lineTo(g.b[0] + g.off[0], g.b[1] + g.off[1]); ctx.stroke(); } ctx.setLineDash([]); }
  }
  // junctions: box, zebra crossings, stop lines, then rule furniture (priority sign, signals)
  for (const n of L.nodes) if (n.kind === 'intersection') {
    const [x, y] = P(n.id), h = G.box * k, sel = S.selected && S.selected.ix === n.id;
    ctx.fillStyle = ART.curbLine; ctx.beginPath(); ctx.roundRect(x - h - 2.6 * k, y - h - 2.6 * k, 2 * h + 5.2 * k, 2 * h + 5.2 * k, 9 * k); ctx.fill();
    ctx.fillStyle = ART.sidewalk; ctx.beginPath(); ctx.roundRect(x - h - 1.2 * k, y - h - 1.2 * k, 2 * h + 2.4 * k, 2 * h + 2.4 * k, 8 * k); ctx.fill();
    ctx.fillStyle = sel ? ART.asphaltSel : ART.asphalt; ctx.beginPath(); ctx.roundRect(x - h, y - h, 2 * h, 2 * h, 6 * k); ctx.fill();
    if (sel) { ctx.strokeStyle = ART.gold; ctx.lineWidth = 3.2 * k; ctx.beginPath(); ctx.roundRect(x - h - 3 * k, y - h - 3 * k, 2 * h + 6 * k, 2 * h + 6 * k, 10 * k); ctx.stroke(); }
    const pr = r.priority.get(n.id);
    for (const sg of L.segments) {
      if (sg.a !== n.id && sg.b !== n.id) continue;
      const other = P(otherEnd(sg, n.id)), dx = other[0] - x, dy = other[1] - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, px = -uy, py = ux;
      ctx.strokeStyle = 'rgba(255,255,255,0.88)'; ctx.lineWidth = 2.1 * k; ctx.lineCap = 'butt';
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + ux * G.zebraIn * k + px * i * 5 * k, y + uy * G.zebraIn * k + py * i * 5 * k); ctx.lineTo(x + ux * G.zebraOut * k + px * i * 5 * k, y + uy * G.zebraOut * k + py * i * 5 * k); ctx.stroke(); }
      ctx.lineWidth = 2 * k; const sx = x + ux * G.stop * k, sy = y + uy * G.stop * k; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - px * 13.4 * k, sy - py * 13.4 * k); ctx.stroke(); ctx.lineCap = 'round'; // stop line on the incoming lane only
      if (pr === sg.id) { // priority road: soft glow on the road + the yellow diamond sign
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(uy, ux)); ctx.strokeStyle = ART.gold; ctx.lineWidth = 2.4 * k; ctx.lineCap = 'butt'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(G.stop * k + 3 * k, sd * (G.road / 2 - 2.2) * k); ctx.lineTo(56 * k, sd * (G.road / 2 - 2.2) * k); ctx.stroke(); } ctx.restore(); ctx.lineCap = 'round'; // gold edge lines mark the priority road
        drawPrioritySign(ctx, x + ux * 29 * k + px * 25 * k, y + uy * 29 * k + py * 25 * k, k);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.strokeStyle = ART.ink; ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.arc(x, y, 7.4 * k, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ART.ink; ctx.font = `700 ${FS(9.6)}px Fredoka, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n.id, x, y + 0.6 * k);
    const sgn = sgnAt(n.id);
    if (sgn) { drawBadge(ctx, x + 12.5 * k, y - 13.5 * k, String(sgn.period), k, '#2a3447', '#fff', 5.6); }
  }
  // terminals: stone gate pads, destination pennants
  const flagsBy = {};
  for (const v of L.vehicles) { const g = (flagsBy[v.destination] = flagsBy[v.destination] || {}); (g[vi[v.id].gkey] = g[vi[v.id].gkey] || []).push(v); }
  for (const n of L.nodes) if (n.kind === 'terminal') {
    const [x, y] = P(n.id), sg = L.segments.find((q) => q.a === n.id || q.b === n.id), o = P(otherEnd(sg, n.id)), dx = o[0] - x, dy = o[1] - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, px = -uy, py = ux;
    ctx.fillStyle = 'rgba(29,42,68,0.2)'; ctx.beginPath(); ctx.arc(x + 1.2 * k, y + 2.2 * k, 13.4 * k, 0, 7); ctx.fill();
    ctx.fillStyle = ART.stoneEdge; ctx.beginPath(); ctx.arc(x, y, 13.6 * k, 0, 7); ctx.fill(); ctx.fillStyle = ART.stone; ctx.beginPath(); ctx.arc(x, y, 11.6 * k, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(29,42,68,0.42)'; ctx.font = `700 ${FS(8.6)}px Fredoka, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n.id.length > 3 ? n.id.slice(0, 3) : n.id, x, y + 0.5 * k);
    const groups = Object.values(flagsBy[n.id] || {});
    groups.forEach((gv, i) => { const col = vi[gv[0].id].color, lab = gv.length > 1 ? `×${gv.length}` : vi[gv[0].id].num; drawFlag(ctx, x + px * 25 * k + ux * (8 + i * 12) * k, y + py * 25 * k + uy * (8 + i * 12) * k, col === '#ffffff' ? '#ff5d5d' : col, lab, k); });
  }
  drawLights(tNow);
  drawVehicles(tNow);
  if (S.pulse && S.pulse.ix) { const [x, y] = P(S.pulse.ix), ph = REDUCED ? 0.35 : (Date.now() % 1000) / 1000; ctx.strokeStyle = `rgba(255,196,46,${1 - ph})`; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.arc(x, y, (24 + ph * 20) * k, 0, 7); ctx.stroke(); }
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
    n.slice(0, 4).forEach((q, i) => { q.p = { x: gx + ux * 0 - ux * i * 6 * k + -uy * G.lane * k, y: gy - uy * i * 6 * k + ux * G.lane * k, hx: ux, hy: uy, waiting: false, idle: true, z: -i }; });
    if (n.length > 1) qbadges.push([o, n.length, gx, gy, ux, uy]);
    for (const q of n.slice(0, 4).reverse()) poses.push(q);
  }
  // draw order: gate stacks first, then on-road vehicles by y so overlaps look natural
  poses.sort((a, b) => (a.p.idle ? 0 : 1) - (b.p.idle ? 0 : 1) || (a.p.idle ? a.p.z - b.p.z : a.p.y - b.p.y));
  for (const q of poses) drawOne(q.p, q.v, vi[q.id], t);
  for (const b of qbadges) q_count(...b);
  drawBursts(t);
}
function q_count(o, n, gx, gy, ux, uy) { const k = K, px = gx - ux * 13 * k - uy * 17 * k, py = gy - uy * 13 * k + ux * 17 * k; ctx.fillStyle = ART.ink; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4 * k; ctx.beginPath(); ctx.roundRect(px - 8 * k, py - 5.6 * k, 16 * k, 11.2 * k, 5.6 * k); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = `700 ${FS(8)}px Fredoka, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`×${n}`, px, py + 0.5 * k); }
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
    const q = (t - tk.arrive) / 0.8, [x, y] = P(tk.v.destination), col = vi[id].color === '#ffffff' ? '#ff5d5d' : vi[id].color;
    ctx.strokeStyle = col; ctx.globalAlpha = 1 - q; ctx.lineWidth = 3.2 * k * (1 - q * 0.5); ctx.beginPath(); ctx.arc(x, y, (12 + q * 22) * k, 0, 7); ctx.stroke();
    ctx.fillStyle = col; for (let i = 0; i < 7; i++) { const a = i * 0.898 + id.length; ctx.beginPath(); ctx.arc(x + Math.cos(a) * (10 + q * 26) * k, y + Math.sin(a) * (10 + q * 26) * k, (3.2 - q * 2) * k, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
  }
}

// ---------- tutorial (guided first level) ----------
const tut = { active: false, step: 0 };
const TUT = [
  { html: '<b>Welcome.</b> Vehicles drive on their own. Press <b>Run</b> to watch what happens.', btn: 'run' },
  { html: 'The commuter cars were late: the buses win at junction <b>C</b> by default. <b>Tap junction C</b>.', pulse: 'C' },
  { html: 'Choose <b>From E</b> (or W): that road now goes first, even ahead of the buses.' },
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
  else if (name === 'iv-set' && tut.step === 2 && data.type === 'priority' && data.target === 'C') { if (data.params && (data.params.approach === 'sE' || data.params.approach === 'sW')) tut.step = 3; else say('Try the east or west road: From E / From W.'); }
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
function hideResult() { closeSheet('result'); Confetti.stop(); }

// ---------- level chrome ----------
function goalShort(o) { return ({ all_arrive: 'All arrive', completes_by: `All done by ${o.step}`, vehicle_arrives_by: `${vname(o.vehicle)} by ${o.step}`, max_total_delay: `Waiting ≤ ${o.value}`, max_wait: `No wait > ${o.value}`, interventions_at_most: `≤ ${o.value} changes`, no_deadlock: 'No deadlock' })[o.type]; }
function objText(o) { return ({ all_arrive: 'Every vehicle reaches its destination', completes_by: `Everyone has arrived by step ${o.step}`, vehicle_arrives_by: `${vname(o.vehicle)} arrives by step ${o.step}`, max_total_delay: `Total waiting ≤ ${o.value}`, max_wait: `Nobody waits more than ${o.value} in a row`, interventions_at_most: `Use at most ${o.value} change(s)`, no_deadlock: 'No deadlock' })[o.type]; }
function goalChips(L, ev) { // one chip per distinct goal; vehicles sharing a deadline share a chip
  const vi = vinfo(L), out = [], byStep = {}; let order = [];
  L.objectives.primary.forEach((o, i) => {
    const pass = ev ? ev.primary[i].passed : null;
    if (o.type === 'vehicle_arrives_by') { if (!byStep[o.step]) { byStep[o.step] = { step: o.step, vs: [], pass: true }; order.push({ g: byStep[o.step] }); } const g = byStep[o.step]; g.vs.push(o.vehicle); if (pass === false) g.pass = false; if (pass === null) g.pass = null; }
    else order.push({ o, pass });
  });
  const mk = (pass, inner) => `<span class="gchip ${pass === null ? '' : pass ? 'ok' : 'bad'}">${pass === null ? '' : ico(pass ? 'check' : 'x', 'mk')}${inner}</span>`;
  for (const it of order) {
    if (it.g) out.push(mk(it.g.pass, `${it.g.vs.map((id) => vIcon(vi[id].type, vi[id].color, 15)).join('')}${ico('clock')}by ${it.g.step}`));
    else { const o = it.o; out.push(mk(it.pass, o.type === 'all_arrive' ? `${ico('flag')}All arrive` : o.type === 'completes_by' ? `${ico('clock')}All done by ${o.step}` : goalShort(o))); }
  }
  return out.join('');
}
function renderLevels() {
  const box = $('levels'); box.innerHTML = '';
  LEVELS.forEach((l, i) => {
    const b = document.createElement('button'), best = state.progress.best[l.id], lock = !unlocked(i), n = best ? best.stars : 0;
    b.className = i === state.levelIdx ? 'sel' : ''; b.disabled = lock;
    b.innerHTML = `<span class="lv"><b class="num">${lock ? ico('lock') : i + 1}</b> <span>${l.title}</span></span><span class="starrow" aria-hidden="true">${starsHTML(n)}</span>`;
    b.setAttribute('aria-label', `Level ${i + 1} ${l.title}${lock ? ', locked: solve the previous level or try it 3 times' : `, ${n} of 3 stars`}`);
    if (i === state.levelIdx) b.setAttribute('aria-current', 'true');
    b.onclick = () => { Sfx.click(); closeSheet('levelSheet'); loadLevel(i, true); }; box.appendChild(b);
  });
  const best = state.progress.best[level().id], n = best ? best.stars : 0;
  $('levelName').textContent = `${state.levelIdx + 1}. ${level().title}`;
  $('levelStars').innerHTML = starsHTML(n);
  $('levelSr').textContent = `, ${n} of 3 stars. Choose a level`;
}
function renderBrief(ev) {
  const L = level(), used = state.ivs.length, budget = L.interventions.budget;
  const mk = (i) => (ev ? (ev.primary[i].passed ? 'ok' : 'bad') : '');
  $('goals').innerHTML = `<span class="g">${goalChips(L, ev)}<span class="gchip bud" aria-hidden="true">Changes ${Array.from({ length: budget }, (_, i) => `<i class="pip ${i < used ? 'on' : ''}"></i>`).join('')}</span></span><span class="sr">. Goals in full: ${L.objectives.primary.map(objText).join('; ')}. Changes used ${used} of ${budget}. Opens the briefing.</span>`;
  const sec = L.objectives.secondary.map((o) => `<li><span class="tier"><span class="sr">${o.tier} stars: </span>${starsHTML(o.tier, 3, 'sm')}</span>${objText(o)}</li>`).join('');
  $('briefBody').innerHTML = `<div class="tag">Level ${state.levelIdx + 1}</div><h2>${L.title}</h2><div class="tag">${vtext(L.scenario)}</div>
    <ul>${L.objectives.primary.map((o) => `<li><span class="mark">${ico('check')}</span>${objText(o)}</li>`).join('')}</ul>
    <div class="tag" style="margin-top:6px">Bonus stars</div><ul>${sec}</ul>
    <div style="margin-top:8px"><b>You can make up to ${budget} change${budget > 1 ? 's' : ''}.</b></div>${state.progress.best[L.id] ? `<div class="tag" style="margin-top:6px">Your best: <span class="starrow inl">${starsHTML(state.progress.best[L.id].stars)}</span> with ${state.progress.best[L.id].changes} change${state.progress.best[L.id].changes === 1 ? '' : 's'}</div>` : ''}`;
  if (!state.selected) inspect();
}
function say(m) { $('msg').textContent = m || ''; resize(); }
const otherEnd = (seg, node) => (seg.a === node ? seg.b : seg.a);
function axisOf(ixId, segIds) {
  const [cx, cy] = level().layout[ixId], seg = level().segments.find((x) => x.id === segIds[0]), [ox, oy] = level().layout[otherEnd(seg, ixId)];
  return Math.abs(oy - cy) >= Math.abs(ox - cx) ? 'vertical' : 'horizontal';
}
const DIAMOND = '<svg class="dia" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 1.5 22.5 12 12 22.5 1.5 12z" fill="#fff" stroke="#1d2a44" stroke-width="1.6"/><path d="M12 5.2 18.8 12 12 18.8 5.2 12z" fill="#ffc42e"/></svg>';
function chipBtn(parent, label, selected, fn, html) { const b = document.createElement('button'); b.className = 'chip' + (selected ? ' sel' : ''); if (html) { b.innerHTML = html; b.setAttribute('aria-label', label); } else b.textContent = label; b.setAttribute('aria-pressed', !!selected); b.onclick = () => { Sfx.click(); fn(); }; parent.appendChild(b); return b; }
function describeIv(iv) { const L = level(); if (iv.type === 'priority') { const seg = L.segments.find((x) => x.id === iv.params.approach); return `Priority set at junction ${iv.target}: the road from ${otherEnd(seg, iv.target)} goes first.`; } if (iv.type === 'signal') return `Signal set at junction ${iv.target}: ${iv.params.period} step phases.`; return `Road ${iv.target} is now one-way.`; }
function select(sel) { state.selected = sel; if (sel && sel.ix) tutEvent('select-ix', sel.ix); inspect(); resize(); if (sel) announce(sel.ix ? `Junction ${sel.ix} selected. Rule options are below the map.` : `Road ${level().segments.find((x) => x.id === sel.seg).a} to ${level().segments.find((x) => x.id === sel.seg).b} selected. Options are below the map.`); }
function scrollHint() { const e = $('inspector'); e.classList.toggle('more', e.scrollHeight > e.clientHeight + 4 && e.scrollTop + e.clientHeight < e.scrollHeight - 4); }
$('inspector').addEventListener('scroll', scrollHint);

// ---------- inspector: default = vehicles + lists; selected = the rule panel ----------
function defaultPanel(box) {
  const L = level();
  box.innerHTML = '<span class="tag">Tap a junction or road to change a rule. Tap a vehicle to preview its route.</span><div class="chips" id="vchips"></div><details id="targets"><summary>All junctions and roads (list)</summary><div class="chips" id="targetChips"></div></details>';
  const vis = vinfo(L), focus = state.routeFocus && vis[state.routeFocus];
  if (focus) { const fv = L.vehicles.find((v) => v.id === state.routeFocus); box.querySelector('.tag').innerHTML = `<b>${focus.name}</b> · ${fv.origin} → ${fv.destination} · route shown on the map. Tap it again to hide.`; }
  for (const v of L.vehicles) { const b = document.createElement('button'), vi = vis[v.id]; b.className = 'chip vchip' + (state.routeFocus === v.id ? ' sel' : ''); b.innerHTML = `${vIcon(v.type, vi.color, 18)}${v.type === 'emergency' ? '' : `<b>${vi.num}</b>`}`; b.setAttribute('aria-label', `${vi.name}${v.type === 'emergency' ? '' : `, number ${vi.num}`}, from ${v.origin} to ${v.destination}. Preview route`); b.setAttribute('aria-pressed', state.routeFocus === v.id); b.onclick = () => { Sfx.click(); state.routeFocus = state.routeFocus === v.id ? null : v.id; inspect(); draw(); }; $('vchips').appendChild(b); }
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
      wrap.innerHTML = `<b>Junction ${sel.ix} — who goes first?</b><div class="chips seg" id="opts"></div>`;
      box.appendChild(wrap); const opts = wrap.querySelector('#opts');
      chipBtn(opts, 'Default', !cur, () => setIv('priority', sel.ix, null));
      for (const ap of [...new Set(ix.movements.map((m) => m.from))].sort()) { const from = otherEnd(L.segments.find((s) => s.id === ap), sel.ix); chipBtn(opts, `Priority from ${from}`, cur && cur.params.approach === ap, () => setIv('priority', sel.ix, { approach: ap }), `${DIAMOND}<span>From ${from}</span>`); }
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
function describeWait(e) { const r = e.reason, n = vname(e.vehicle); return r.type === 'red' ? `${n} waits at ${e.node}: red signal` : r.type === 'conflict' ? `${n} waits at ${e.node}: its path crosses ${vname(r.with)}'s` : r.type === 'capacity' ? `${n} waits at ${e.node}: road ${r.edge.split(':')[0]} is full` : `${n} waits at ${e.node}`; }
function caption() {
  const a = state.anim; if (!a) return; const s = Math.floor(a.t);
  const evs = state.result.events.filter((e) => e.step === s && ['wait', 'arrive', 'deadlock', 'no_route'].includes(e.type));
  $('caption').innerHTML = `<b>Step ${s}</b> · ` + (evs.map((e) => (e.type === 'wait' ? describeWait(e) : e.type === 'arrive' ? `${vname(e.vehicle)} arrives` : e.type === 'deadlock' ? 'DEADLOCK' : '')).filter(Boolean).slice(0, 3).join(' · ') || 'moving');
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
  const vi = vinfo(L), why = Object.values(groups).sort((x, y) => y.n - x.n).slice(0, 4).map((g) => `<li class="why">${vIcon(vi[g.e.vehicle].type, vi[g.e.vehicle].color, 15)}<span>${describeWait(g.e)} <span class="tag">(${g.n} step${g.n > 1 ? 's' : ''})</span></span></li>`).join('');
  const lines = (ev.valid ? ev.primary.concat(ev.secondary) : ev.primary).map((o) => `<li><span class="mark ${o.passed ? 'ok' : 'bad'}">${ico(o.passed ? 'check' : 'x')}</span>${vtext(o.detail)}</li>`).join('');
  const pb = state.progress.best[L.id], pbLine = pb ? `<div class="tag pbline" id="pbLine">Personal best: <span class="starrow inl">${starsHTML(pb.stars)}</span><span class="sr">${pb.stars} of 3 stars</span> with ${pb.changes} change${pb.changes === 1 ? '' : 's'}${ev.valid && !improved ? ' · this run did not beat it' : ''}</div>` : '';
  const canLoadBest = pb && pb.ivs && JSON.stringify(pb.ivs) !== JSON.stringify(state.ivs);
  const noRoute = res.vehicles.filter((v) => v.failReason === 'no_route').map((v) => `${vname(v.id)} has no legal route`).join(', ');
  const next = state.levelIdx + 1 < LEVELS.length ? state.levelIdx + 1 : null, tries = state.progress.attempts[L.id] || 0;
  const cheer = ev.stars === 3 ? 'Perfect' : ev.stars === 2 ? 'Great work' : 'Nice one';
  const headline = ev.valid
    ? `<div class="rhead win"><div class="rstars" aria-hidden="true">${starsHTML(ev.stars, 3, 'big')}</div><h2 class="rtitle">Solved!${improved ? ' <span class="badge">New best</span>' : ''}</h2><div class="cheer">${cheer}: ${ev.stars} of 3 stars</div></div>`
    : '<div class="rhead lose"><h2 class="rtitle">Not yet</h2><div class="cheer">So close. Read what held traffic up, then adjust.</div></div>';
  let foot = '';
  if (ev.valid && next !== null) foot = `<div class="row" style="margin-top:12px">${ev.stars < 3 ? '<button id="retryBtn">Try for more stars</button>' : ''}<button id="nextBtn" class="primary">Next level ${ico('chev')}</button></div>`;
  else if (ev.valid) foot = `<div class="tag" style="margin-top:8px">That's every level. Replay any of them for 3 stars with fewer changes.</div><div class="row" style="margin-top:8px"><button id="retryBtn">Close</button></div>`;
  else foot = `${next !== null && tries >= 3 && !isSolved(L.id) ? `<div class="tag" style="margin-top:8px">Stuck? Level ${next + 1} is unlocked - you can come back to this one.</div>` : ''}<div class="row" style="margin-top:12px"><button id="retryBtn" class="primary">Adjust rules</button></div>`;
  $('resultBody').innerHTML = `${headline}<div class="tag rstat">${res.outcome === 'completed' ? `Finished in ${res.steps} steps` : `Run ended: ${res.outcome}`} · ${state.ivs.length} change(s) · total waiting ${res.metrics.totalDelay}</div>
    ${pbLine}<ul class="goalist">${lines}</ul>${ev.valid ? '' : '<div class="tag">Bonus stars are judged once the main goals are met.</div>'}${noRoute ? `<div class="bad">${noRoute}</div>` : ''}<div class="tag" style="margin-top:10px"><b>Why traffic waited</b></div><ul>${why || '<li>Nobody waited.</li>'}</ul>${canLoadBest ? `<button id="loadBest" class="chip" style="margin-top:8px">${ico('undo')}Load my best solution</button>` : ''}${ev.valid ? '' : `<div class="hint">${ico('help')}<span>Hint ${Math.min(tries, 3)} of 3: ${vtext(L.hints[Math.min(tries, 3) - 1])}</span></div>`}${foot}`;
  openSheet('result'); $('resultBody').scrollTop = 0;
  if (ev.valid) { Sfx.win(ev.stars); buzz([30, 60, 30]); if (!REDUCED) Confetti.burst(ev.stars === 3 ? 150 : ev.stars === 2 ? 100 : 60); } else { Sfx.fail(); buzz(60); }
  announce(ev.valid ? `Solved with ${ev.stars} of 3 stars. ${res.outcome === 'completed' ? `Finished in ${res.steps} steps.` : ''}` : `Not yet. ${ev.primary.filter((o) => !o.passed).map((o) => vtext(o.detail)).join(' ')} Hint ${Math.min(tries, 3)} of 3: ${vtext(L.hints[Math.min(tries, 3) - 1])}`);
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
document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.dataset.view === 'home') heroStart(); const a = state.anim; if (document.hidden && a && a.playing) { a.playing = false; $('pause').textContent = 'Play'; } });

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
  box.firstElementChild.innerHTML = '<b>How to play</b><ul><li><b>1.</b> Read the goals. Each vehicle has a colour and a number; the flag of its colour marks where it is going. Vehicles drive on their own.</li><li><b>2.</b> Change one or two rules: who goes first, one-way roads, signals.</li><li><b>3.</b> Press Run. A red pause badge marks a waiting vehicle; afterwards the list says why.</li></ul><button id="gotit" class="primary" style="margin-top:10px;width:100%">Got it - guide me through level 1</button>';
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
function sizeSoon() { resize(); setTimeout(resize, 150); if (document.body.dataset.view === 'home') { hero.sc = null; heroStart(); } }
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
window.__row = { state, loadLevel, run, setIv, tut, draw, vinfo, get level() { return level(); }, settings };
// ---------- views: home | chapters | help | about | game ----------
const storageOk = (() => { try { localStorage.setItem('rowProbe', '1'); localStorage.removeItem('rowProbe'); return true; } catch (e) { return false; } })();
function continueIndex() { const i = LEVELS.findIndex((l) => !isSolved(l.id)); return i < 0 ? LEVELS.length - 1 : i; }
function starsTotal() { return LEVELS.reduce((n, l) => n + ((state.progress.best[l.id] || { stars: 0 }).stars), 0); }
function renderHome() {
  const idx = continueIndex(), started = Object.keys(state.progress.best).length > 0 || Object.keys(state.progress.attempts).length > 0, total = starsTotal(), max = 3 * LEVELS.length;
  $('homePlay').innerHTML = `${ico('play', 'f')}<span>${started ? `Continue · ${idx + 1}. ${LEVELS[idx].title}` : 'Play'}</span>`;
  $('homeStars').innerHTML = `${starsHTML(1, 1)}<span class="fr">${total}/${max}</span>`; $('homeStarsSr').textContent = `${total} of ${max} stars earned`;
  $('storageNotice').hidden = storageOk && !saveFailed; $('aboutVersion').textContent = `Version ${APP_VERSION} · simulation ruleset ${SIM_VERSION} · ${LEVELS.length} levels`;
}
const CHAPTERS = { C1: ['Foundations', 'priority, one-way roads and the ambulance rule'], C2: ['Network thinking', 'a six-junction city: find the junction that matters, reroutes, downstream effects'], C3: ['Control mastery', 'signals: taking turns, phase length, coordination'], C4: ['Traffic crisis', 'ambulances and every control combined, across town'] };
function renderChapters() {
  const total = starsTotal(), max = 3 * LEVELS.length, box = $('chapterBody'), cur = continueIndex(); box.innerHTML = '';
  const sum = document.createElement('div'); sum.className = 'tag'; sum.style.margin = '0 0 10px'; sum.innerHTML = `<span class="starrow inl">${starsHTML(1, 1)}</span> <b>${total}/${max}</b> stars · ${LEVELS.length} levels`; box.appendChild(sum);
  for (const ch of Object.keys(CHAPTERS)) {
    const idxs = LEVELS.map((l, i) => i).filter((i) => LEVELS[i].chapter === ch); if (!idxs.length) continue;
    const got = idxs.reduce((n, i) => n + ((state.progress.best[LEVELS[i].id] || { stars: 0 }).stars), 0);
    const card = document.createElement('div'); card.className = 'card chap';
    card.innerHTML = `<h3>Chapter ${ch.slice(1)} · ${CHAPTERS[ch][0]}</h3><div class="tag">${idxs.length} levels · <span class="starrow inl">${starsHTML(1, 1)}</span> ${got}/${3 * idxs.length} · ${CHAPTERS[ch][1]}</div><div class="tiles"></div>`;
    box.appendChild(card);
    for (const i of idxs) {
      const l = LEVELS[i], b = document.createElement('button'), best = state.progress.best[l.id], lock = !unlocked(i), n = best ? best.stars : 0; b.className = 'tile' + (i === cur ? ' cur' : ''); b.disabled = lock;
      b.innerHTML = `<b class="num">${lock ? ico('lock') : i + 1}</b><span class="starrow" aria-hidden="true">${starsHTML(n)}</span>`;
      b.setAttribute('aria-label', `Level ${i + 1}, ${l.title}${lock ? ', locked: solve the previous level or try it 3 times' : `, ${n} of 3 stars`}`);
      b.onclick = () => { Sfx.click(); showView('game'); loadLevel(i, true); }; card.querySelector('.tiles').appendChild(b);
    }
  }
  const more = document.createElement('div'); more.className = 'card chap'; more.innerHTML = '<h3>More chapters</h3><div class="tag">Control mastery, traffic crises and mastery puzzles are in design. They appear here when they meet the same quality checks as the chapters above.</div>'; box.appendChild(more);
}
// ---------- Home hero: the real renderer running a looping demo of level 1 ----------
const hero = { cv: $('heroCanvas'), sc: null, t: 0, raf: 0, last: 0, res: null };
function heroSetup() {
  const L = LEVELS[0], cv = hero.cv, w = Math.max(220, Math.min(($('home').clientWidth || 360) - 42, 380, Math.floor(innerHeight * 0.4))), f = sceneFit(L, w), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(f.W * dpr); cv.height = Math.round(f.H * dpr); cv.style.width = f.W + 'px'; cv.style.height = f.H + 'px';
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  hero.sc = { ctx: c, W: f.W, H: f.H, OY: f.OY, K: f.K, DPR: dpr, graph: buildGraph(L), LV: L, S: { ivs: L.referenceSolution, anim: null, selected: null, routeFocus: null, pulse: null } };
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
  if (state.anim) stopAnim(); closeSheets(); document.body.dataset.view = v;
  if (v === 'home') { renderHome(); heroStart(); } if (v === 'chapters') renderChapters(); if (v === 'game') sizeSoon();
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
