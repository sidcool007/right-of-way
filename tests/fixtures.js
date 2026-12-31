// Junction fixtures for the Phase 2 matrix. Every builder returns a plain level object (not schema-validated; the engine only needs the graph).
import { junction, grid2x2 } from '../tools/lib.mjs';
import { lcg } from './helpers.js';

const ALL_AVAILABLE = (level) => ({
  budget: 3,
  available: [
    { type: 'one_way', targets: level.segments.map((s) => s.id) },
    { type: 'priority', targets: level.intersections.map((i) => i.id) },
    { type: 'signal', targets: level.intersections.map((i) => i.id) },
  ],
});
const finish = (level) => ({ ...level, interventions: ALL_AVAILABLE(level), objectives: { primary: [{ type: 'all_arrive' }] }, maxSteps: 200, vehicles: [] });

/** Single junction C with the given arms (subset of N,E,S,W). opts: durations/capacities/allowed per arm letter. */
export function singleJunction(arms, opts = {}) {
  const segs = {}; for (const a of arms) segs[a] = `s${a}`;
  const level = {
    id: `J-${arms.join('')}`,
    nodes: [...arms.map((a) => ({ id: a, kind: 'terminal' })), { id: 'C', kind: 'intersection' }],
    segments: arms.map((a) => ({ id: `s${a}`, a, b: 'C', capacity: opts.capacities?.[a] ?? 3, duration: opts.durations?.[a] ?? 2, ...(opts.allowed?.[a] ? { allowed: opts.allowed[a] } : {}) })),
    intersections: [junction('C', segs)],
  };
  return finish(level);
}

export const fourWay = () => singleJunction(['N', 'E', 'S', 'W']);
export const tJunction = () => singleJunction(['N', 'E', 'W']);
export const asymmetric = () => singleJunction(['N', 'E', 'S', 'W'], { durations: { N: 1, E: 4, S: 3, W: 2 }, capacities: { N: 1, E: 3, S: 2, W: 1 } });
// E is inbound-only (a2b: terminal -> junction), W is outbound-only (b2a: junction -> terminal)
export const oneWayApproaches = () => singleJunction(['N', 'E', 'S', 'W'], { allowed: { E: 'a2b', W: 'b2a' } });
export const adjacentJunctions = () => finish({ id: 'ADJ', ...grid2x2() });
export const closelySpaced = () => finish({ id: 'CLOSE', ...grid2x2({ internalDuration: 1, internalCapacity: 1 }) });

/** T1 - X - Y - T2 with a short capacity-1 bottleneck between two junctions (downstream congestion). */
export function chainWithBottleneck() {
  const level = {
    id: 'CHAIN',
    nodes: [{ id: 'W', kind: 'terminal' }, { id: 'N1', kind: 'terminal' }, { id: 'E', kind: 'terminal' }, { id: 'N2', kind: 'terminal' }, { id: 'X', kind: 'intersection' }, { id: 'Y', kind: 'intersection' }],
    segments: [
      { id: 'sW', a: 'W', b: 'X', capacity: 4, duration: 1 }, { id: 'sN1', a: 'N1', b: 'X', capacity: 3, duration: 1 },
      { id: 'mid', a: 'X', b: 'Y', capacity: 1, duration: 3 },
      { id: 'sE', a: 'E', b: 'Y', capacity: 4, duration: 1 }, { id: 'sN2', a: 'N2', b: 'Y', capacity: 3, duration: 1 },
    ],
    intersections: [junction('X', { W: 'sW', N: 'sN1', E: 'mid' }), junction('Y', { W: 'mid', N: 'sN2', E: 'sE' })],
  };
  return finish(level);
}

export const MATRIX = {
  'four-way': fourWay, 't-junction': tJunction, asymmetric, 'one-way approaches': oneWayApproaches,
  'adjacent junctions': adjacentJunctions, 'closely spaced junctions': closelySpaced, 'downstream bottleneck': chainWithBottleneck,
};

export const terminalsOf = (level) => level.nodes.filter((n) => n.kind === 'terminal').map((n) => n.id);

/** Seeded random traffic; `destinations` optionally forces everyone to one exit (multiple-merge stress). */
export function withTraffic(level, seed, { n, destinations, types = ['car', 'bus', 'emergency', 'heavy'], spawnSpread = 6 } = {}) {
  const rnd = lcg(seed * 2654435761 >>> 0); const pick = (a) => a[Math.floor(rnd() * a.length)];
  const T = terminalsOf(level);
  const count = n ?? 4 + Math.floor(rnd() * 10);
  const vehicles = [];
  for (let i = 0; i < count; i++) {
    const o = pick(T); const d = pick((destinations ?? T).filter((x) => x !== o));
    vehicles.push({ id: `V${String(i).padStart(2, '0')}`, type: pick(types), origin: o, destination: d, spawnStep: 1 + Math.floor(rnd() * spawnSpread) });
  }
  return { ...level, vehicles };
}
