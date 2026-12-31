// Generates data/levels/*.json. Levels are plain data with explicit movements and conflicts;
// this script only derives geometry-based conflicts so they are not hand-typed.
// usage: node tools/build-levels.mjs [outDir]
import { writeFileSync, mkdirSync } from 'node:fs';
import { junction, grid2x2 } from './lib.mjs';

const outDir = process.argv[2] ? new URL(`file://${process.argv[2]}/`) : new URL('../data/levels/', import.meta.url);
mkdirSync(outDir, { recursive: true });
// Nudges shown after a failed run: they point at the mechanic, never at the answer.
const HINTS = {
  L001: ['When two vehicles want to cross each other\'s path, only one goes.', 'Buses beat cars by default - so which vehicles are being held back?', 'Give priority to the road the late commuter cars come from (east or west).'],
  L002: ['Vehicles always take the quickest road.', 'Closing a road in one direction forces everyone who used it to find another way - and the vans share one narrow road with the taxis.', 'Two roads work: A-C toward C (sends the vans round the back) or A-B toward A.'],
  L003: ['Look at the "why traffic waited" list: the junction where your car waited is the one to change.', 'Your car keeps losing at junction B. Which road does it arrive on, and who beats it?', 'At junction B, try giving priority to the road from A or the road from D.'],
  L008: ['Ambulances always win junctions - read the wait reasons: what is actually holding the ambulance up?', 'It is queuing behind other traffic on a narrow road, and ambulances cannot overtake. Look for an emptier way round.', 'Its route runs D to B to A. Close one road on it in the direction it needs (B to A on road A-B, or D to B on road B-D) so it plans round the west side.'],
  L007: ['Priority only decides who waits - it never makes the waiting fair.', 'Think about taking turns: a signal alternates the two streams.', 'Put a signal at junction A with a short phase (1 or 2 steps).'],
  L010: ['A signal can make things worse if it switches too often.', 'Look at the southern crossing: each stream is a platoon that needs several steps to clear.', 'Put a signal at junction D with a long phase (3 or 4 steps), vertical roads green first.'],
  L009: ['A single change can shift a conflict to the next junction.', 'Fix the first junction where a vehicle waits, run again, and look for the new wait.', 'Junction D must give priority to its east road; the other change is at A (from the north) or B (from the south).'],
  L004: ['A change at one junction shifts when vehicles reach the next one.', 'Fix the first delay and re-run: the second wait may appear somewhere new.', 'Start with junction A (priority to the road from the west); the second change is at B or D.'],
  L005: ['Fixing a jam can create a new fight further on.', 'Use the vehicle chips to compare routes before and after a change.', 'Both answers re-route one stream with a one-way road and settle the junction fight that creates with a priority (at D or B).'],
  L006: ['Ambulances always go first but still queue behind traffic.', 'Several answers work; fewer changes earn more stars.', 'A one-way on A-B or B-D plus priority from the west at A: two changes are enough.'],
};
// Working ids (used while authoring) are mapped to the final teaching order: new mechanics first, finale last.
const FINAL = { L001: ['L001', 'C1', 1], L002: ['L002', 'C1', 2], L003: ['L003', 'C1', 2], L008: ['L004', 'C1', 3], L007: ['L005', 'C1', 3], L010: ['L006', 'C1', 4], L009: ['L007', 'C1', 4], L004: ['L008', 'C1', 5], L005: ['L009', 'C1', 5], L006: ['L010', 'C1', 6] };
const write = (_name, level) => {
  const [id, chapter, difficulty] = FINAL[level.id];
  writeFileSync(new URL(`level-${id.slice(1)}.json`, outDir), JSON.stringify({ schemaVersion: 1, ...level, id, chapter, difficulty, hints: HINTS[level.id] }, null, 2) + '\n');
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

// ---- Sirens: emergency rule (new) --------------------------------------------------------------
// Taught: an ambulance wins every junction conflict, but it still queues behind traffic on a road. The fix is to clear the road it needs.
write('level-008.json', base('L008', 'C1', 'Sirens', 'An ambulance must reach the north terminal, but a bus queue is holding it up on a narrow road. Ambulances always win at junctions - they just cannot overtake. Send it round another way.',
  'Emergency vehicles go first at junctions and ignore signals, but still wait in a queue. Close a road so their route avoids the queue.', 3, {
    grid: { capacities: { AB: 1 } },
    body: {
      vehicles: [v('V1', 'emergency', 'DS', 'AN', 3), v('V2', 'car', 'DE', 'AN'), v('V3', 'car', 'AW', 'CW', 3), v('V4', 'bus', 'BE', 'CW', 4), v('V5', 'bus', 'AN', 'CW', 3)],
      interventions: { budget: 1, available: [{ type: 'one_way', targets: ALL_INTERNAL }] },
      objectives: { primary: [{ type: 'all_arrive' }, arrBy('V1', 9)], secondary: [{ type: 'completes_by', step: 10, tier: 2 }, { type: 'max_wait', value: 1, tier: 3 }] },
      maxSteps: 60, referenceSolution: [{ type: 'one_way', target: 'AB', params: { direction: 'ab' } }],
    },
  }));

// ---- Two Steps: bridge to the ripple exam (two coordinated changes) -------------------------------
write('level-009.json', base('L009', 'C1', 'Two Steps', 'Buses and cars fight over two junctions on the east side. One change is not enough: fix the first fight, then deal with the one it leaves behind.',
  'A single change can move a conflict downstream. Plan two changes together.', 4, {
    body: {
      vehicles: [v('V1', 'bus', 'DE', 'BE'), v('V2', 'car', 'AN', 'BN'), v('V3', 'bus', 'DS', 'BE'), v('V4', 'car', 'DE', 'AW'), v('V5', 'bus', 'AW', 'AN')],
      interventions: { budget: 2, available: [{ type: 'priority', targets: ['A', 'B', 'C', 'D'] }] },
      objectives: { primary: [{ type: 'all_arrive' }, { type: 'completes_by', step: 8 }], secondary: [{ type: 'max_total_delay', value: 6, tier: 2 }, { type: 'max_total_delay', value: 5, tier: 3 }] },
      maxSteps: 60, referenceSolution: [{ type: 'priority', target: 'A', params: { approach: 'tAN' } }, { type: 'priority', target: 'D', params: { approach: 'tDE' } }],
    },
  }));

// ---- Long Green: long signal phases (new) ---------------------------------------------------------
write('level-010.json', base('L010', 'C1', 'Long Green', 'Two streams share the southern crossing. Switching the signal every step or two keeps cutting both streams short - a longer green lets each platoon clear in one go.',
  'Phase length matters: a long green lets a platoon clear; short phases fragment it.', 4, {
    body: {
      vehicles: [v('V1', 'car', 'BN', 'DS'), v('V2', 'car', 'DS', 'BE'), v('V3', 'car', 'CS', 'AW'), v('V4', 'car', 'CW', 'BN'), v('V5', 'bus', 'DS', 'AW'), v('V6', 'car', 'BN', 'BE'), v('V7', 'bus', 'DE', 'CS'), v('V8', 'bus', 'CW', 'CS')],
      interventions: { budget: 1, available: [{ type: 'signal', targets: ['A', 'B', 'C', 'D'] }] },
      objectives: { primary: [{ type: 'all_arrive' }, { type: 'completes_by', step: 8 }], secondary: [{ type: 'max_total_delay', value: 10, tier: 2 }, { type: 'max_total_delay', value: 8, tier: 3 }] },
      maxSteps: 60, referenceSolution: [{ type: 'signal', target: 'D', params: { period: 4, first: 0 } }],
    },
  }));
