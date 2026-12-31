// Designer tool: seeded random search for level candidates on the 2x2 grid.
// usage: node tools/search-levels.mjs mixed|deadlock [count]
import { grid2x2 } from './lib.mjs';
import { simulate } from '../src/core/simulation.js';
import { candidateInterventions } from '../src/core/validator.js';

const mode = process.argv[2]; // mixed | crisis | deadlock | p1 | siren | p2 | platoon
const N = Number(process.argv[3] ?? 3000);
let s = 12345;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const T = ['AN', 'AW', 'BN', 'BE', 'CW', 'CS', 'DE', 'DS'];

function randomLevel() {
  const caps = mode === 'siren' ? { AB: 1, CD: 2, AC: 2, BD: 2 } : mode === 'platoon' ? { AB: 2, CD: 2, AC: 2, BD: 2 } : mode === 'p1' || mode === 'p2' ? { AB: 2, CD: 2, AC: 2, BD: 2 } : mode === 'crisis' ? { AB: 1, CD: pick([1, 2]), AC: 2, BD: pick([1, 2]) } : mode === 'deadlock' ? { AB: 1, CD: 1, AC: 1, BD: 1 } : { AB: pick([1, 2]), CD: pick([1, 2]), AC: 2, BD: 2 };
  const g = grid2x2({ capacities: caps, internalDuration: mode === 'deadlock' ? 1 : 2 });
  const n = mode === 'siren' ? 5 : mode === 'p2' ? 5 : mode === 'platoon' ? 8 : mode === 'p1' ? 4 + Math.floor(rnd() * 2) : mode === 'crisis' ? 7 : mode === 'deadlock' ? 6 + Math.floor(rnd() * 5) : 5 + Math.floor(rnd() * 2);
  const vehicles = [];
  for (let i = 0; i < n; i++) {
    const o = pick(T);
    const d = pick(T.filter((x) => x !== o));
    const siren = mode === 'siren' && i === 0;
    vehicles.push({ id: `V${i + 1}`, ...(siren ? { spawnStep: 3 + Math.floor(rnd() * 2) } : {}), type: mode === 'siren' ? (i === 0 ? 'emergency' : pick(['car', 'car', 'bus'])) : mode === 'platoon' ? pick(['car', 'bus']) : mode === 'p2' ? pick(['car', 'bus', 'bus']) : mode === 'deadlock' ? 'car' : mode === 'p1' ? pick(['car', 'bus', 'bus', 'emergency']) : mode === 'crisis' ? (i === 0 ? 'emergency' : i < 3 ? 'bus' : 'car') : pick(['car', 'car', 'bus', 'emergency']), origin: o, destination: d, ...(rnd() < 0.4 ? { spawnStep: 2 + Math.floor(rnd() * 3) } : {}) });
  }
  const available = mode === 'siren' ? [{ type: 'one_way', targets: ['AB', 'CD', 'AC', 'BD'] }] : mode === 'platoon' ? [{ type: 'signal', targets: ['A', 'B', 'C', 'D'] }] : mode === 'p2' ? [{ type: 'priority', targets: ['A', 'B', 'C', 'D'] }] : mode === 'p1' ? [{ type: 'priority', targets: ['A', 'B', 'C', 'D'] }] : mode === 'deadlock'
    ? [{ type: 'one_way', targets: ['AB', 'CD', 'AC', 'BD'] }]
    : [{ type: 'one_way', targets: ['AB', 'CD', 'AC', 'BD'] }, { type: 'priority', targets: ['A', 'B', 'C', 'D'] }];
  return { id: 'S', ...g, vehicles, interventions: { budget: mode === 'deadlock' || mode === 'p1' || mode === 'siren' || mode === 'platoon' ? 1 : mode === 'p2' ? 2 : mode === 'crisis' ? 3 : 2, available }, objectives: { primary: [{ type: 'all_arrive' }] }, maxSteps: 80 };
}

const done = (r) => r.outcome === 'completed' && r.vehicles.every((v) => v.state === 'ARRIVED');
const last = (r) => Math.max(...r.vehicles.map((v) => v.arrivedStep ?? 999));
let found = 0; let dl = 0;
for (let i = 0; i < N && found < 4; i++) {
  const level = randomLevel();
  const cands = candidateInterventions(level);
  const sets = [[]];
  for (let a = 0; a < cands.length; a++) { sets.push([cands[a]]); if (level.interventions.budget > 1) for (let b = a + 1; b < cands.length; b++) { sets.push([cands[a], cands[b]]); if (level.interventions.budget > 2) for (let c = b + 1; c < cands.length; c++) sets.push([cands[a], cands[b], cands[c]]); } }
  const res = sets.map((set) => ({ set, r: simulate(level, set) })).filter((x) => x.r.outcome !== 'invalid_interventions');
  const base = res[0].r;
  if (mode === 'siren') {
    // V1 = ambulance (spawn 3+). Lesson: it can only be held up by queue/capacity, and the fix is to clear the road it needs (one-way reroute).
    const em = (r) => r.vehicles.find((v) => v.id === 'V1').arrivedStep ?? 999;
    const ok = res.filter((x) => done(x.r) && x.set.length === 1); if (!ok.length) continue;
    const eT = Math.min(...ok.map((x) => em(x.r))); const pass = ok.filter((x) => em(x.r) <= eT);
    const waitsForCapacity = base.events.some((e) => e.type === 'wait' && e.vehicle === 'V1' && e.reason.type === 'capacity');
    if (em(base) > eT && waitsForCapacity && pass.length >= 2 && pass.length <= 3) { found++; console.log(JSON.stringify({ eT, baseline: em(base), vehicles: level.vehicles, caps: ['AB'], pass: pass.map((x) => `${x.set[0].target}:${x.set[0].params.direction} V1@${em(x.r)} last@${last(x.r)}`) })); }
    continue;
  }
  if (mode === 'p2') {
    const win = (x) => done(x.r) && last(x.r) <= T2;
    const ok = res.filter((x) => done(x.r)); if (!ok.length) continue;
    const pairs = ok.filter((x) => x.set.length === 2); if (!pairs.length) continue;
    const T2 = Math.min(...pairs.map((x) => last(x.r)));
    const passAll = ok.filter((x) => last(x.r) <= T2);
    const singles = passAll.filter((x) => x.set.length <= 1);
    const minimal = passAll.filter((x) => x.set.length === 2);
    if (!singles.length && minimal.length >= 2 && minimal.length <= 4 && last(base) > T2 && base.metrics.totalDelay >= 4) { found++; console.log(JSON.stringify({ T: T2, baseLast: last(base), vehicles: level.vehicles, pass: minimal.map((x) => x.set.map((i) => `${i.target}:${i.params.approach}`).join(' + ')) })); }
    continue;
  }
  if (mode === 'platoon') {
    const ok = res.filter((x) => done(x.r) && x.set.length === 1 && x.set[0].type === 'signal');
    if (!ok.length) continue;
    const longOnes = ok.filter((x) => x.set[0].params.period >= 3), shortOnes = ok.filter((x) => x.set[0].params.period <= 2);
    if (!longOnes.length || !shortOnes.length) continue;
    const T3 = Math.min(...longOnes.map((x) => last(x.r)));
    const shortBest = Math.min(...shortOnes.map((x) => last(x.r)));
    if (T3 < shortBest && last(base) > T3) { found++; console.log(JSON.stringify({ T: T3, shortBest, baseLast: last(base), vehicles: level.vehicles, winners: longOnes.filter((x) => last(x.r) <= T3).map((x) => `${x.set[0].target} p${x.set[0].params.period}/${x.set[0].params.first}`) })); }
    continue;
  }
  if (mode === 'p1') {
    const key = (r) => r.vehicles.find((v) => v.id === 'V1').arrivedStep ?? 999;
    const ok = res.filter((x) => done(x.r) && x.set.length === 1);
    if (!ok.length) continue;
    const eT = Math.min(...ok.map((x) => key(x.r)));
    const pass = ok.filter((x) => key(x.r) <= eT);
    if (key(base) > eT && pass.length >= 2 && pass.length <= 3 && base.metrics.totalDelay >= 3) {
      found++;
      console.log(JSON.stringify({ eT, vehicles: level.vehicles, baseV1: key(base), baseDelay: base.metrics.totalDelay, pass: pass.map((x) => `${x.set[0].target}:${x.set[0].params.approach} delay=${x.r.metrics.totalDelay}`) }));
    }
    continue;
  }
  if (mode === 'crisis') {
    const em = (r) => r.vehicles.find((v) => v.id === 'V1').arrivedStep ?? 999;
    const ok = res.filter((x) => done(x.r));
    if (!ok.length) continue;
    const eT = Math.min(...ok.map((x) => em(x.r)));
    const T0 = Math.min(...ok.filter((x) => em(x.r) === eT).map((x) => last(x.r)));
    const lab = (x) => x.set.map((i) => `${i.type}:${i.target}:${i.params.direction ?? i.params.approach}`);
    const all = ok.filter((x) => em(x.r) <= eT && last(x.r) <= T0);
    const pass = all.filter((x) => !all.some((y) => y !== x && y.set.length < x.set.length && lab(y).every((l) => lab(x).includes(l))));
    const lens = pass.map((x) => x.set.length);
    if (Math.min(...lens) >= 2 && pass.length >= 2 && pass.length <= 8 && !(done(base) && em(base) <= eT && last(base) <= T0)) {
      found++;
      console.log(JSON.stringify({ eT, T: T0, caps: level.segments.filter((x) => x.capacity === 1).map((x) => x.id), vehicles: level.vehicles, baseline: [em(base), last(base)], pass: pass.map((x) => x.set.map((i) => `${i.type}:${i.target}:${i.params.direction ?? i.params.approach}`).join('+')) }));
    }
    continue;
  }
  if (mode === 'deadlock') {
    if (base.outcome !== 'deadlock') continue; dl++;
    const ok = res.filter((x) => x.set.length === 1 && done(x.r));
    if (ok.length >= 2 && ok.length <= 4) {
      found++;
      console.log(JSON.stringify({ vehicles: level.vehicles, solutions: ok.map((x) => x.set[0].target + ':' + x.set[0].params.direction + '@' + last(x.r)) }));
    }
  } else {
    const good = res.filter((x) => x.set.length === 2 && done(x.r));
    if (!good.length) continue;
    const T0 = Math.min(...good.filter((x) => x.set.some((i) => i.type === 'one_way') && x.set.some((i) => i.type === 'priority')).map((x) => last(x.r)));
    if (!Number.isFinite(T0)) continue;
    const pass = res.filter((x) => done(x.r) && last(x.r) <= T0);
    const singles = pass.filter((x) => x.set.length <= 1);
    const mixed = pass.filter((x) => x.set.some((i) => i.type === 'one_way') && x.set.some((i) => i.type === 'priority'));
    if (singles.length === 0 && pass.length >= 2 && pass.length <= 6 && mixed.length >= 1 && (!done(base) || last(base) > T0)) {
      found++;
      console.log(JSON.stringify({ T: T0, caps: level.segments.filter((x) => x.capacity === 1).map((x) => x.id), vehicles: level.vehicles, baseLast: last(base), pass: pass.map((x) => x.set.map((i) => `${i.type}:${i.target}:${i.params.direction ?? i.params.approach}`).join('+')) }));
    }
  }
}
console.log('found', found, 'baseline deadlocks seen', dl);
