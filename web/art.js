// Shared drawing primitives for the "toy city" look. Pure drawing helpers: no game state, no DOM (except the confetti overlay at the bottom).
// Everything is original vector art drawn in code (see docs/ASSETS.md); the only bundled third-party assets are two OFL fonts.
// Fallback for Android System WebViews older than Chromium 99, which lack CanvasRenderingContext2D.roundRect (without it the whole board would fail to draw).
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { r = Math.max(0, Math.min(typeof r === 'number' ? r : Array.isArray(r) ? r[0] || 0 : 0, Math.abs(w) / 2, Math.abs(h) / 2)); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
const ART = {
  grass: '#b7e58c', grass2: '#a9db7c', grassDark: '#8fc964', sidewalk: '#efe6d0', curbLine: '#d8ccb0',
  asphalt: '#4d586d', asphaltHi: '#5c6982', asphaltSel: '#6a7c99', paint: '#f7f1d6', stop: '#ffffff',
  ink: '#1d2a44', gold: '#ffc42e', goldDark: '#d99a00', ok: '#36c56e', bad: '#e5484d', glass: '#21395f', stone: '#f3ecd9', stoneEdge: '#cbbf9f',
};
const ROOFS = ['#f7b267', '#f28f8f', '#8ecae6', '#b9a4f2', '#ffd966', '#8fe3c0', '#f6a6c9'];
// One colour per vehicle (by position in the level); ambulances are always white/red. Each colour is also told apart by the number on the roof.
const VEH_COLORS = ['#ff5d5d', '#3d8bff', '#ffc928', '#19c3b1', '#9a6bff', '#ff7eb6', '#ff8a2b', '#8bd93a'];
const VEH_NAMES = ['Red', 'Blue', 'Yellow', 'Teal', 'Purple', 'Pink', 'Orange', 'Lime'];

function shade(hex, amt) { // amt -1..1 (negative darkens)
  const n = parseInt(hex.slice(1), 16), f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function hash2(a, b, seed) { let h = (Math.imul(a + 374761393, 668265263) ^ Math.imul(b + 1274126177, 2246822519) ^ Math.imul(seed + 97, 3266489917)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// ---------- vehicles (drawn at the origin, heading +x; the caller translates/rotates) ----------
const VEH_LEN = { car: 22, bus: 34, heavy: 34, emergency: 27 }, VEH_WID = { car: 13, bus: 14.5, heavy: 14.5, emergency: 14 };
function drawVehicle(ctx, type, color, k, o = {}) {
  const L = VEH_LEN[type] * k, Wd = VEH_WID[type] * k, x0 = -L / 2, y0 = -Wd / 2, dark = shade(color, -0.32), light = shade(color, 0.35);
  // soft contact shadow
  ctx.fillStyle = 'rgba(29,42,68,0.24)'; rr(ctx, x0 + 1.2 * k, y0 + 2.4 * k, L, Wd, 4.5 * k); ctx.fill();
  const body = (x, w, c, r = 4.5) => { ctx.fillStyle = c; ctx.strokeStyle = dark; ctx.lineWidth = 1.2 * k; rr(ctx, x, y0, w, Wd, r * k); ctx.fill(); ctx.stroke(); };
  const glass = (x, y, w, h, r = 1.6) => { ctx.fillStyle = ART.glass; rr(ctx, x * k, y * k, w * k, h * k, r * k); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.22)'; rr(ctx, x * k + 0.6 * k, y * k + 0.6 * k, w * k * 0.45, h * k * 0.3, r * k * 0.6); ctx.fill(); };
  const sheen = (x, w) => { ctx.fillStyle = 'rgba(255,255,255,0.28)'; rr(ctx, x + 1.2 * k, y0 + 1 * k, w - 2.4 * k, Wd * 0.28, 3 * k); ctx.fill(); };
  if (type === 'bus') {
    body(x0, L, color, 5); sheen(x0, L);
    for (let i = 0; i < 5; i++) glass(-13 + i * 5.2, -5.2, 3.8, 10.4, 1.1);
    glass(11.2, -5.4, 3.4, 10.8, 1.4); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(x0 + 2 * k, -0.6 * k, 2.6 * k, 1.2 * k);
  } else if (type === 'heavy') {
    ctx.fillStyle = '#eef2f7'; ctx.strokeStyle = '#9fb0c4'; ctx.lineWidth = 1.2 * k; rr(ctx, x0, y0, 22 * k, Wd, 2.5 * k); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.fillRect(x0 + 1.5 * k, -1.4 * k, 19 * k, 2.8 * k);
    body(x0 + 23 * k, L - 23 * k, color, 3.6); glass(x0 / k + 23 + (L / k - 23) - 5.2, -5, 3.4, 10, 1.2); sheen(x0 + 23 * k, L - 23 * k);
  } else if (type === 'emergency') {
    body(x0, L, '#ffffff', 4.6); ctx.fillStyle = '#e5484d'; ctx.fillRect(x0 + 1.6 * k, -1.1 * k, L - 3.2 * k, 2.2 * k);
    ctx.fillRect(-6.4 * k, -1.2 * k, 5 * k, 2.4 * k); ctx.fillRect(-5.1 * k, -2.6 * k, 2.4 * k, 5.2 * k); // cross
    glass(7.6, -5, 4, 10, 1.4);
    const flick = o.t === undefined ? 0 : Math.floor(o.t * 6) % 2; // alternating light bar
    ctx.fillStyle = flick ? '#ff3b3b' : '#ff9a9a'; ctx.fillRect(1.4 * k, -6.2 * k, 3.2 * k, 5 * k); ctx.fillStyle = flick ? '#8ec5ff' : '#2f7fff'; ctx.fillRect(1.4 * k, 1.2 * k, 3.2 * k, 5 * k);
    if (o.t !== undefined) { ctx.fillStyle = flick ? 'rgba(255,60,60,0.22)' : 'rgba(60,130,255,0.22)'; ctx.beginPath(); ctx.arc(3 * k, 0, 17 * k, 0, 7); ctx.fill(); }
  } else { // car
    body(x0, L, color, 5); sheen(x0, L);
    glass(1.4, -4.9, 5.6, 9.8, 1.7); glass(-8.4, -4.3, 3, 8.6, 1.2); // windscreen + rear window
    ctx.fillStyle = light; rr(ctx, -5 * k, -3.8 * k, 5.6 * k, 7.6 * k, 1.6 * k); ctx.fill(); // roof
  }
  // lights: headlights front, brake lights rear (bright when waiting)
  const hx = L / 2 - 1.2 * k, tx = x0 + 0.6 * k, ly = Wd / 2 - 2.2 * k;
  ctx.fillStyle = '#fff6b0'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(hx, s * ly, 1.5 * k, 0, 7); ctx.fill(); }
  ctx.fillStyle = o.waiting ? '#ff2d2d' : '#b33a3a'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(tx, s * ly, 1.5 * k, 0, 7); ctx.fill(); }
  if (o.waiting) { ctx.fillStyle = 'rgba(255,45,45,0.28)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(tx - 1 * k, s * ly, 4.2 * k, 0, 7); ctx.fill(); } }
  return { L, Wd };
}
function drawBadge(ctx, x, y, text, k, fill = ART.ink, fg = '#fff', r = 6.4) { // round number badge, drawn upright
  ctx.fillStyle = fill; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.4 * k; ctx.beginPath(); ctx.arc(x, y, r * k, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = fg; ctx.font = `700 ${Math.round(8.4 * k * 10) / 10}px Fredoka, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 0.6 * k);
}

// ---------- road furniture: real-world signs ----------
function drawPrioritySign(ctx, x, y, k) { // yellow diamond with white border = "priority road"
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = 'rgba(29,42,68,0.25)'; ctx.fillRect(-1 * k, 3.4 * k, 2 * k, 9 * k);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = ART.ink; ctx.lineWidth = 1 * k; ctx.beginPath(); ctx.moveTo(0, -9.5 * k); ctx.lineTo(9.5 * k, 0); ctx.lineTo(0, 9.5 * k); ctx.lineTo(-9.5 * k, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = ART.gold; ctx.beginPath(); ctx.moveTo(0, -7 * k); ctx.lineTo(7 * k, 0); ctx.lineTo(0, 7 * k); ctx.lineTo(-7 * k, 0); ctx.closePath(); ctx.fill(); ctx.restore();
}
function drawOneWaySign(ctx, x, y, ang, k) { // blue disc with a white arrow (ang: arrow heading)
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#fff'; ctx.strokeStyle = ART.ink; ctx.lineWidth = 1 * k; ctx.beginPath(); ctx.arc(0, 0, 8.6 * k, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2b6cd9'; ctx.beginPath(); ctx.arc(0, 0, 7.2 * k, 0, 7); ctx.fill(); ctx.rotate(ang); ctx.fillStyle = '#fff'; ctx.beginPath();
  ctx.moveTo(-4.6 * k, -1.5 * k); ctx.lineTo(0.6 * k, -1.5 * k); ctx.lineTo(0.6 * k, -3.8 * k); ctx.lineTo(5 * k, 0); ctx.lineTo(0.6 * k, 3.8 * k); ctx.lineTo(0.6 * k, 1.5 * k); ctx.lineTo(-4.6 * k, 1.5 * k); ctx.closePath(); ctx.fill(); ctx.restore();
}
function drawNoEntrySign(ctx, x, y, k) { // red disc with a white bar
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#fff'; ctx.strokeStyle = ART.ink; ctx.lineWidth = 1 * k; ctx.beginPath(); ctx.arc(0, 0, 8.6 * k, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e5484d'; ctx.beginPath(); ctx.arc(0, 0, 7.2 * k, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; rr(ctx, -4.6 * k, -1.7 * k, 9.2 * k, 3.4 * k, 1 * k); ctx.fill(); ctx.restore();
}
function drawSignal(ctx, x, y, green, k) { // vertical 2-lamp head: red on top, green below. The lit lamp is the lower/upper one, so colour is never the only cue.
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = 'rgba(29,42,68,0.25)'; rr(ctx, -4.5 * k, -9 * k + 2 * k, 9 * k, 20 * k, 4 * k); ctx.fill();
  ctx.fillStyle = '#2a3447'; ctx.strokeStyle = '#0f1828'; ctx.lineWidth = 1 * k; rr(ctx, -4.6 * k, -10 * k, 9.2 * k, 20 * k, 4 * k); ctx.fill(); ctx.stroke();
  ctx.fillStyle = green ? '#4a2a2d' : '#ff4b4b'; ctx.beginPath(); ctx.arc(0, -4.6 * k, 3 * k, 0, 7); ctx.fill();
  ctx.fillStyle = green ? '#45e58b' : '#1e4a35'; ctx.beginPath(); ctx.arc(0, 4.6 * k, 3 * k, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(0, green ? 4.6 * k : -4.6 * k, 0, 0, green ? 4.6 * k : -4.6 * k, 9 * k); g.addColorStop(0, green ? 'rgba(69,229,139,0.55)' : 'rgba(255,75,75,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, green ? 4.6 * k : -4.6 * k, 9 * k, 0, 7); ctx.fill(); ctx.restore();
}
function drawFlag(ctx, x, y, color, text, k) { // destination pennant
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = 'rgba(29,42,68,0.22)'; ctx.beginPath(); ctx.ellipse(1 * k, 1.5 * k, 3.6 * k, 1.6 * k, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#59627a'; ctx.lineWidth = 1.6 * k; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -15 * k); ctx.stroke();
  ctx.fillStyle = color; ctx.strokeStyle = shade(color, -0.35); ctx.lineWidth = 1.1 * k; ctx.beginPath(); ctx.moveTo(0, -15 * k); ctx.lineTo(10.5 * k, -11.4 * k); ctx.lineTo(0, -7.4 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = ART.ink; ctx.font = `700 ${Math.round(6.2 * k * 10) / 10}px Fredoka, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 3.3 * k, -11.4 * k + 0.4 * k); ctx.restore();
}

// ---------- scenery ----------
function drawTree(ctx, x, y, r) { ctx.fillStyle = 'rgba(29,42,68,0.16)'; ctx.beginPath(); ctx.ellipse(x + r * 0.35, y + r * 0.55, r * 1.05, r * 0.8, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#4fae5a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.fillStyle = '#6fc873'; ctx.beginPath(); ctx.arc(x - r * 0.28, y - r * 0.3, r * 0.62, 0, 7); ctx.fill(); }
function drawBuilding(ctx, x, y, w, h, color, k) {
  ctx.fillStyle = 'rgba(29,42,68,0.2)'; rr(ctx, x + 2 * k, y + 3 * k, w, h, 4 * k); ctx.fill();
  ctx.fillStyle = shade(color, -0.12); rr(ctx, x, y, w, h, 4 * k); ctx.fill();
  ctx.fillStyle = color; rr(ctx, x + 1.2 * k, y + 1.2 * k, w - 2.4 * k, h - 3 * k, 3.2 * k); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; rr(ctx, x + 3 * k, y + 3 * k, w * 0.4, 2.4 * k, 1.2 * k); ctx.fill();
  ctx.fillStyle = shade(color, -0.18); rr(ctx, x + w * 0.58, y + h * 0.5, w * 0.24, h * 0.24, 1.4 * k); ctx.fill();
}
// Decorates the free space between roads (blocks are skipped where a road or gate is near). Deterministic per level.
function drawScenery(ctx, W, H, cells, seed, k, near) {
  const bs = W / cells;
  for (let gx = 0; gx < cells; gx++) for (let gy = 0; gy < Math.ceil(H / bs); gy++) {
    const cx = (gx + 0.5) * bs, cy = (gy + 0.5) * bs; if (near(cx, cy, bs * 0.5)) continue;
    const h = hash2(gx, gy, seed), x = gx * bs + bs * 0.16, y = gy * bs + bs * 0.16, s = bs * 0.68;
    if (h < 0.42) drawBuilding(ctx, x, y, s, s * (0.75 + hash2(gy, gx, seed) * 0.25), ROOFS[Math.floor(hash2(gx + 7, gy + 3, seed) * ROOFS.length)], k);
    else if (h < 0.8) { drawTree(ctx, cx - bs * 0.16, cy - bs * 0.1, bs * 0.2); drawTree(ctx, cx + bs * 0.18, cy + bs * 0.14, bs * 0.16); }
    else { ctx.fillStyle = ART.grass2; rr(ctx, x, y, s, s, 6 * k); ctx.fill(); drawTree(ctx, cx, cy, bs * 0.22); }
  }
}

// ---------- confetti (win celebration overlay; the only DOM-touching helper) ----------
const Confetti = {
  cv: null, parts: [], raf: 0,
  burst(n = 90) {
    if (!this.cv) { this.cv = document.createElement('canvas'); this.cv.setAttribute('aria-hidden', 'true'); this.cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40'; document.body.appendChild(this.cv); }
    const dpr = 1, w = innerWidth, h = innerHeight; // 1x on purpose: confetti is soft motion, and a 2x full-screen canvas costs real frame time on phones this.cv.width = w * dpr; this.cv.height = h * dpr; this.cv.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = ['#ff5d5d', '#3d8bff', '#ffc928', '#19c3b1', '#9a6bff', '#ff7eb6', '#8bd93a'];
    for (let i = 0; i < n; i++) this.parts.push({ x: w * (0.2 + Math.random() * 0.6), y: h * 0.32, vx: (Math.random() - 0.5) * 9, vy: -6 - Math.random() * 8, r: 3 + Math.random() * 4, c: cols[i % cols.length], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, life: 1 });
    if (!this.raf) this.raf = requestAnimationFrame(() => this.tick());
  },
  stop() { this.parts = []; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; if (this.cv) { this.cv.remove(); this.cv = null; } },
  tick() {
    const c = this.cv.getContext('2d'), w = innerWidth, h = innerHeight; c.clearRect(0, 0, w, h);
    this.parts = this.parts.filter((p) => p.life > 0 && p.y < h + 20);
    for (const p of this.parts) { p.vy += 0.32; p.vx *= 0.992; p.x += p.vx; p.y += p.vy; p.a += p.va; p.life -= 0.006; c.save(); c.globalAlpha = Math.max(0, Math.min(1, p.life * 1.6)); c.translate(p.x, p.y); c.rotate(p.a); c.fillStyle = p.c; c.fillRect(-p.r, -p.r * 0.55, p.r * 2, p.r * 1.1); c.restore(); }
    this.raf = this.parts.length ? requestAnimationFrame(() => this.tick()) : 0;
    if (!this.raf) { this.cv.remove(); this.cv = null; } // no idle full-screen layer left behind once the last piece has fallen
  },
};
