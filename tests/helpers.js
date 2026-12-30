import { readFileSync } from 'node:fs';

export const level001 = () => JSON.parse(readFileSync(new URL('../data/levels/level-001.json', import.meta.url)));

export const priorityOn = (approach) => [{ type: 'priority', target: 'C', params: { approach } }];

/** Seeded LCG so stress tests are reproducible. */
export function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

/** Minimal two-terminal corridor: T1 - X - T2 with a straight movement both ways. */
export function corridor({ capacity = 3, duration = 1, vehicles = [], maxSteps = 50 } = {}) {
  return {
    id: 'T', nodes: [{ id: 'T1', kind: 'terminal' }, { id: 'X', kind: 'intersection' }, { id: 'T2', kind: 'terminal' }],
    segments: [
      { id: 'a', a: 'T1', b: 'X', capacity, duration },
      { id: 'b', a: 'X', b: 'T2', capacity, duration },
    ],
    intersections: [{ id: 'X', movements: [{ id: 'X:a>b', from: 'a', to: 'b' }, { id: 'X:b>a', from: 'b', to: 'a' }], conflicts: [] }],
    vehicles, objectives: { primary: [{ type: 'all_arrive' }] }, maxSteps,
  };
}

/** Two parallel routes T1->T2: via X (short) or via Y (long). Segment ids chosen so X route is lexicographically larger when ties are wanted. */
export function twoRoutes({ shortDur = 1, longDur = 3, interventions } = {}) {
  return {
    id: 'R',
    nodes: [{ id: 'T1', kind: 'terminal' }, { id: 'T2', kind: 'terminal' }, { id: 'X', kind: 'intersection' }, { id: 'Y', kind: 'intersection' }],
    segments: [
      { id: 'x1', a: 'T1', b: 'X', capacity: 3, duration: shortDur }, { id: 'x2', a: 'X', b: 'T2', capacity: 3, duration: shortDur },
      { id: 'y1', a: 'T1', b: 'Y', capacity: 3, duration: longDur }, { id: 'y2', a: 'Y', b: 'T2', capacity: 3, duration: longDur },
    ],
    intersections: [
      { id: 'X', movements: [{ id: 'X:1>2', from: 'x1', to: 'x2' }], conflicts: [] },
      { id: 'Y', movements: [{ id: 'Y:1>2', from: 'y1', to: 'y2' }], conflicts: [] },
    ],
    vehicles: [{ id: 'V1', type: 'car', origin: 'T1', destination: 'T2' }],
    interventions: interventions ?? { budget: 2, available: [{ type: 'one_way', targets: ['x1', 'x2', 'y1', 'y2'] }] },
    objectives: { primary: [{ type: 'all_arrive' }] }, maxSteps: 50,
  };
}

/** Ring A->B->C->D->A of capacity-1 one-way segments; each terminal wants the node two ahead. Deadlocks by construction. */
export function deadlockRing() {
  const ring = ['A', 'B', 'C', 'D'];
  const nodes = [...ring.map((n) => ({ id: n, kind: 'intersection' })), ...ring.map((n) => ({ id: `t${n}`, kind: 'terminal' }))];
  const segments = [];
  const intersections = [];
  ring.forEach((n, i) => {
    const next = ring[(i + 1) % 4];
    const prev = ring[(i + 3) % 4];
    segments.push({ id: `s${n}`, a: `t${n}`, b: n, capacity: 4, duration: 1 });
    segments.push({ id: `r${n}${next}`, a: n, b: next, capacity: 1, duration: 1, allowed: 'a2b' });
    intersections.push({
      id: n,
      movements: [
        { id: `${n}:s>r`, from: `s${n}`, to: `r${n}${next}` },
        { id: `${n}:r>r`, from: `r${prev}${n}`, to: `r${n}${next}` },
        { id: `${n}:r>s`, from: `r${prev}${n}`, to: `s${n}` },
      ],
      conflicts: [],
    });
  });
  const vehicles = ring.map((n, i) => ({ id: `V${n}`, type: 'car', origin: `t${n}`, destination: `t${ring[(i + 2) % 4]}` }));
  return { id: 'D', nodes, segments, intersections, vehicles, objectives: { primary: [{ type: 'all_arrive' }] }, maxSteps: 50 };
}
