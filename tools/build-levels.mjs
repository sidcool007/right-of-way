// Generates data/levels/*.json. Levels are plain data with explicit movements and conflicts;
// this script only derives geometry-based conflicts so they are not hand-typed.
// usage: node tools/build-levels.mjs [outDir]
import { writeFileSync, mkdirSync } from 'node:fs';
import { junction, grid2x2 } from './lib.mjs';

const outDir = process.argv[2] ? new URL(`file://${process.argv[2]}/`) : new URL('../data/levels/', import.meta.url);
mkdirSync(outDir, { recursive: true });
// Nudges shown after a failed run: they point at the mechanic, never at the answer.
const HINTS = {
  L001: 'When two vehicles want to cross each other\'s path, only one goes. Buses beat cars by default - a priority change overrides that.',
  L002: 'Vehicles always take the quickest road. If you close a road in one direction, everyone who used it must find another way.',
  L003: 'Look at the "why traffic waited" list: the junction where your vehicle waited is the one to change.',
  L004: 'A change at one junction shifts when vehicles reach the next one. Try fixing the first delay and re-run.',
  L005: 'Fixing a jam can create a new fight further on. Use the vehicle chips to compare routes before and after.',
  L007: 'Priority only decides who waits - it never makes the waiting fair. Think about taking turns.',
  L006: 'Several answers work. Fewer changes earn more stars - try to solve it with two.',
};
// Working ids (used while authoring) are mapped to the final teaching order: new mechanics first, finale last.
const FINAL = { L001: ['L001', 'C1', 1], L002: ['L002', 'C1', 2], L003: ['L003', 'C2', 2], L007: ['L004', 'C2', 3], L004: ['L005', 'C2', 3], L005: ['L006', 'C3', 4], L006: ['L007', 'C8', 5] };
const write = (_name, level) => {
  const [id, chapter, difficulty] = FINAL[level.id];
  writeFileSync(new URL(`level-${id.slice(1)}.json`, outDir), JSON.stringify({ schemaVersion: 1, ...level, id, chapter, difficulty, hint: HINTS[level.id] }, null, 2) + '\n');
};
const v = (id, type, origin, destination, spawnStep = 1) => ({ id, type, origin, destination, ...(spawnStep !== 1 ? { spawnStep } : {}) });
const ALL_INTERNAL = ['AB', 'CD', 'AC', 'BD'];
const arrBy = (vehicle, step, tier) => ({ type: 'vehicle_arrives_by', vehicle, step, ...(tier ? { tier } : {}) });

// ---- L001 First Junction: priority -----------------------------------------------------------
// Rule taught: when paths cross only one vehicle goes; buses beat cars by default; a priority change overrides that for ordinary traffic.
// (Emergency vehicles are protected and are introduced later, so this level deliberately has none.)
{
  const arms = { N: 'sN', E: 'sE', S: 'sS', W: 'sW' };
  write('level-001.json', {
    id: 'L001', chapter: 'C1', title: 'First Junction',
    scenario: 'Two buses win every crossing against the commuter cars, so the commuters always arrive late. Give the commuters the way through - the buses can spare a step.',
    learningOutcome: 'When paths cross only one vehicle goes. Buses win by default; a priority change overrides that.',
    difficulty: 1,
    nodes: [...['N', 'E', 'S', 'W'].map((id) => ({ id, kind: 'terminal' })), { id: 'C', kind: 'intersection' }],
    segments: ['N', 'E', 'S', 'W'].map((a) => ({ id: `s${a}`, a, b: 'C', capacity: 3, duration: 2, allowed: 'both' })),
    intersections: [junction('C', arms)],
    layout: { C: [0.5, 0.5], N: [0.5, 0.1], E: [0.9, 0.5], S: [0.5, 0.9], W: [0.1, 0.5] },
    vehicles: [v('V1', 'car', 'E', 'W'), v('V2', 'bus', 'N', 'S'), v('V3', 'bus', 'S', 'N'), v('V4', 'car', 'W', 'E')],
    interventions: { budget: 1, available: [{ type: 'priority', targets: ['C'] }] },
    objectives: {
      primary: [{ type: 'all_arrive' }, arrBy('V1', 5), arrBy('V4', 5), arrBy('V2', 6), arrBy('V3', 6)],
      secondary: [{ type: 'max_total_delay', value: 2, tier: 2 }, { type: 'interventions_at_most', value: 1, tier: 3 }],
    },
    maxSteps: 40,
    referenceSolution: [{ type: 'priority', target: 'C', params: { approach: 'sE' } }],
  });
}

const base = (id, chapter, title, scenario, learningOutcome, difficulty, extra) => {
  const g = grid2x2(extra.grid ?? {});
  return { id, chapter, title, scenario, learningOutcome, difficulty, ...g, ...extra.body };
};

// ---- L002 Detour: one_way --------------------------------------------------------------------
write('level-002.json', base('L002', 'C1', 'Detour', 'Four vans and three cabs all want the same narrow road. Close a road so some traffic takes the long way round.',
  'One-way closes a road in one direction; traffic that used it re-routes, freeing capacity for others.', 2, {
    grid: { capacities: { AB: 1 } },
    body: {
      vehicles: [v('K1', 'car', 'CW', 'BN'), v('K2', 'car', 'CW', 'BN'), v('K3', 'car', 'CW', 'BN'), v('K4', 'car', 'CW', 'BN'),
        v('T1', 'car', 'AW', 'BE'), v('T2', 'car', 'AW', 'BE'), v('T3', 'car', 'AW', 'BE')],
      interventions: { budget: 1, available: [{ type: 'one_way', targets: ALL_INTERNAL }] },
      objectives: { primary: [{ type: 'all_arrive' }, { type: 'completes_by', step: 16 }], secondary: [{ type: 'completes_by', step: 13, tier: 2 }, { type: 'max_total_delay', value: 19, tier: 3 }] },
      maxSteps: 80, referenceSolution: [{ type: 'one_way', target: 'AC', params: { direction: 'ab' } }],
    },
  }));

// ---- L003 Crossroads: one priority change on the grid (bridge between L002 and L004) ---------------
write('level-003.json', base('L003', 'C2', 'Crossroads', 'Your commuter car meets two buses at the same junction. One change gives it the way through.',
  'Priority at a single junction on a larger map: find which junction matters.', 2, {
    body: {
      vehicles: [v('V1', 'car', 'AN', 'DS'), v('V2', 'bus', 'BE', 'DS', 3), v('V3', 'bus', 'DS', 'AW'), v('V4', 'car', 'BE', 'DE', 4)],
      interventions: { budget: 1, available: [{ type: 'priority', targets: ['A', 'B', 'C', 'D'] }] },
      objectives: { primary: [{ type: 'all_arrive' }, arrBy('V1', 7)], secondary: [{ type: 'max_total_delay', value: 4, tier: 2 }, { type: 'max_total_delay', value: 3, tier: 3 }] },
      maxSteps: 40, referenceSolution: [{ type: 'priority', target: 'B', params: { approach: 'AB' } }],
    },
  }));

// ---- L004 Commuters and Buses: priority at two junctions ---------------------------------------
write('level-004.json', base('L004', 'C2', 'Commuters and Buses', 'A bus convoy runs down the avenue and always wins right-of-way. Two commuters must still get through on time.',
  'Explicit priority overrides vehicle class; a change at one junction changes timing downstream.', 3, {
    body: {
      vehicles: [v('X1', 'bus', 'AN', 'CS'), v('X2', 'bus', 'AN', 'CS', 2), v('X3', 'bus', 'BN', 'DS', 3), v('P1', 'car', 'AW', 'BE'), v('P2', 'car', 'CW', 'DE', 3)],
      interventions: { budget: 2, available: [{ type: 'priority', targets: ['A', 'B', 'C', 'D'] }] },
      objectives: { primary: [{ type: 'all_arrive' }, arrBy('P1', 6), arrBy('P2', 7)], secondary: [{ type: 'max_total_delay', value: 3, tier: 2 }, { type: 'max_wait', value: 1, tier: 3 }] },
      maxSteps: 60, referenceSolution: [{ type: 'priority', target: 'A', params: { approach: 'tAW' } }, { type: 'priority', target: 'B', params: { approach: 'AB' } }],
    },
  }));

// ---- L005 Rush Hour: one_way + priority --------------------------------------------------------
write('level-005.json', base('L005', 'C3', 'Rush Hour', 'Two bottleneck roads clog at rush hour. Re-route some traffic, then settle the junction fight that creates.',
  'Combine a reroute with a priority change: fixing one problem can create another.', 4, {
    grid: { capacities: { AB: 1, CD: 1 } },
    body: {
      vehicles: [v('V1', 'car', 'BN', 'DS'), v('V2', 'bus', 'DE', 'AN', 2), v('V3', 'car', 'BE', 'DE'), v('V4', 'car', 'AN', 'BN', 2), v('V5', 'car', 'CW', 'BN'), v('V6', 'bus', 'AW', 'DS', 3)],
      interventions: { budget: 2, available: [{ type: 'one_way', targets: ALL_INTERNAL }, { type: 'priority', targets: ['A', 'B', 'C', 'D'] }] },
      objectives: { primary: [{ type: 'all_arrive' }, { type: 'completes_by', step: 11 }], secondary: [{ type: 'max_total_delay', value: 6, tier: 2 }, { type: 'max_total_delay', value: 5, tier: 3 }] },
      maxSteps: 80, referenceSolution: [{ type: 'one_way', target: 'AB', params: { direction: 'ba' } }, { type: 'priority', target: 'D', params: { approach: 'CD' } }],
    },
  }));

// ---- L006 Crisis: emergency + deadline, three slots ---------------------------------------------
write('level-006.json', base('L006', 'C8', 'Crisis', 'An ambulance must cross town while the network is jammed. Ambulances always go first and ignore signals, but still queue behind traffic on a road. You have three changes - the best answers use two.',
  'Multiple objectives under a limited intervention budget; mastery is solving it with fewer changes.', 5, {
    grid: { capacities: { AB: 1 } },
    body: {
      vehicles: [v('EM', 'emergency', 'DE', 'AN'), v('V2', 'bus', 'AN', 'CS', 4), v('V3', 'bus', 'AW', 'CS'), v('V4', 'car', 'DE', 'AN', 4), v('V5', 'car', 'AW', 'DE', 4), v('V6', 'car', 'BE', 'CS'), v('V7', 'car', 'CS', 'CW')],
      interventions: { budget: 3, available: [{ type: 'one_way', targets: ALL_INTERNAL }, { type: 'priority', targets: ['A', 'B', 'C', 'D'] }] },
      objectives: { primary: [{ type: 'all_arrive' }, arrBy('EM', 7), { type: 'completes_by', step: 10 }], secondary: [{ type: 'interventions_at_most', value: 2, tier: 2 }, { type: 'max_total_delay', value: 1, tier: 3 }] },
      maxSteps: 80, referenceSolution: [{ type: 'one_way', target: 'AB', params: { direction: 'ab' } }, { type: 'priority', target: 'A', params: { approach: 'tAW' } }],
    },
  }));

// ---- L007 Fair Share: signal timing ------------------------------------------------------------
write('level-007.json', base('L007', 'C4', 'Fair Share', 'Buses and commuters stream through the same crossing. Buses win by default, so commuters pile up - and giving commuters priority just starves the buses. Nobody should wait more than 7 steps in a row.',
  'A signal makes flows take turns; no one waits too long.', 4, {
    body: {
      vehicles: [...[1, 2, 3, 4, 5, 6].map((i) => v(`B${i}`, 'bus', 'AN', 'CS')), ...[1, 2, 3, 4, 5, 6].map((i) => v(`C${i}`, 'car', 'AW', 'BE'))],
      interventions: { budget: 1, available: [{ type: 'signal', targets: ['A'] }, { type: 'priority', targets: ['A'] }] },
      objectives: { primary: [{ type: 'all_arrive' }, { type: 'max_wait', value: 7 }], secondary: [{ type: 'completes_by', step: 16, tier: 2 }, arrBy('B6', 15, 3)] },
      maxSteps: 60, referenceSolution: [{ type: 'signal', target: 'A', params: { period: 1, first: 1 } }],
    },
  }));
