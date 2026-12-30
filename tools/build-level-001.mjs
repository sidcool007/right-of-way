// Generates data/levels/level-001.json. Conflict data is written out explicitly in the level file
// (it is data, validated at load); this script only derives it from junction geometry so it is not hand-typed.
//
// Geometry (right-hand traffic): points around the junction circle, clockwise from the north arm:
//   N_in0 N_out1 E_in2 E_out3 S_in4 S_out5 W_in6 W_out7.
// A movement is a chord from its entry point to its exit point. Two movements conflict if their chords
// properly cross, or if they share an exit point (merge).
import { writeFileSync } from 'node:fs';

const arms = ['N', 'E', 'S', 'W'];
const pos = (arm, kind) => arms.indexOf(arm) * 2 + (kind === 'out' ? 1 : 0);
const movements = [];
for (const from of arms) for (const to of arms) if (from !== to) {
  movements.push({ id: `C:${from}>${to}`, from: `s${from}`, to: `s${to}`, a: pos(from, 'in'), b: pos(to, 'out') });
}
const crosses = (m, n) => {
  const [a, b] = [Math.min(m.a, m.b), Math.max(m.a, m.b)];
  const inside = (x) => x > a && x < b;
  const ends = [n.a, n.b];
  if (ends.includes(a) || ends.includes(b)) return false;
  return inside(n.a) !== inside(n.b);
};
const conflicts = [];
for (let i = 0; i < movements.length; i++) for (let j = i + 1; j < movements.length; j++) {
  const m = movements[i], n = movements[j];
  if (m.b === n.b || crosses(m, n)) conflicts.push([m.id, n.id]);
}

const level = {
  id: 'L001', chapter: 'C1', title: 'First Junction',
  scenario: 'An ambulance and two buses reach a crossing at the same moment. The bus line must stay on time without delaying the ambulance.',
  learningOutcome: 'Priority decides who goes first when movements conflict.',
  difficulty: 1,
  nodes: [
    ...arms.map((a) => ({ id: a, kind: 'terminal' })),
    { id: 'C', kind: 'intersection' },
  ],
  segments: arms.map((a) => ({ id: `s${a}`, a, b: 'C', capacity: 3, duration: 2, allowed: 'both' })),
  intersections: [{
    id: 'C',
    movements: movements.map(({ id, from, to }) => ({ id, from, to })),
    conflicts,
  }],
  vehicles: [
    { id: 'V1', type: 'emergency', origin: 'E', destination: 'W' },
    { id: 'V2', type: 'bus', origin: 'N', destination: 'S' },
    { id: 'V3', type: 'bus', origin: 'S', destination: 'N' },
    { id: 'V4', type: 'car', origin: 'W', destination: 'E' },
  ],
  interventions: { budget: 1, available: [{ type: 'priority', targets: ['C'] }] },
  objectives: {
    primary: [
      { type: 'all_arrive' },
      { type: 'vehicle_arrives_by', vehicle: 'V1', step: 6 },
      { type: 'vehicle_arrives_by', vehicle: 'V2', step: 5 },
      { type: 'vehicle_arrives_by', vehicle: 'V3', step: 5 },
    ],
    secondary: [
      { type: 'max_total_delay', value: 3, tier: 2 },
      { type: 'interventions_at_most', value: 1, tier: 3 },
    ],
  },
  maxSteps: 40,
  referenceSolution: [{ type: 'priority', target: 'C', params: { approach: 'sN' } }],
};
writeFileSync(new URL('../data/levels/level-001.json', import.meta.url), JSON.stringify(level, null, 2) + '\n');
console.log(`wrote L001: ${movements.length} movements, ${conflicts.length} conflict pairs`);
