// Generates data/levels/*.json. Levels are plain data with explicit movements and conflicts;
// this script only derives geometry-based conflicts so they are not hand-typed.
// usage: node tools/build-levels.mjs [outDir]
import { writeFileSync, mkdirSync } from 'node:fs';
import { junction, grid2x2, grid2x3 } from './lib.mjs';

const outDir = process.argv[2] ? new URL(`file://${process.argv[2]}/`) : new URL('../data/levels/', import.meta.url);
mkdirSync(outDir, { recursive: true });
// Nudges shown after a failed run: they point at the mechanic, never at the answer.
const HINTS = {
  L011: ["Most junctions on a big map are quiet - the \"why traffic waited\" list names the few fights that matter.", "The last vehicle to arrive is the one being held up: follow its route and see which junction it loses at.", "Priority at A for the road from B, or at D for the road from E, reorders the fights that cost a step."],
  L012: ["The wait list shows who loses at junction B - and everyone takes their quickest road, so crowded roads stay crowded.", "Close a road so one of the vehicles that loses at B plans a different route (you can see routes with the start-circle preview).", "Two closures work: road A-B running only A to B, or road B-E running only B to E."],
  L013: ["More than one junction is costing steps - the wait list names them.", "Fix one fight, run again, and see which fight remains: each change can move a conflict to the next junction.", "Give priority at C to the road from F; the second change is at D (the road from the west) or at B (the road from C)."],
  L014: ["The wait list shows full roads at B and F: queues form because vehicles arrive in a clump.", "A signal turns a clump into turns. Try a long phase at one junction and a short one at the next.", "A signal at B with 3-step phases (vertical roads first) plus one at F with 1 or 2 steps (vertical first); a 3-step signal at E (horizontal first) can replace the one at B."],
  L015: ["Read the wait reasons: the ambulance is held up by a full road, not by another vehicle.", "Several vehicles share the narrow road A-B; close roads so some of them - including the ambulance - plan another way.", "Close B-C so it runs only C to B and A-D so it runs only A to D: the queue never forms and nobody waits."],
  L016: ["The ambulance and several others queue on the narrow road A-B.", "Re-route the vehicles that use it, then check what the re-route leaves behind: a second lever tidies the rest.", "Close A-D so it runs only D to A; then B-E running only B to E is the cleanest second change (3 stars). A priority or a 2-step signal at B also works."],
  L001: ['When two vehicles want to cross each other\'s path, only one goes.', 'Buses beat cars by default - so which vehicles are being held back?', 'Give priority to the road the late commuter cars come from (east or west).'],
  L002: ['Vehicles always take the quickest road.', 'Closing a road in one direction forces everyone who used it to find another way - and the four cars from gate CW share one narrow road with the three cars from gate AW.', 'Two roads work: A-C toward C (sends the four CW cars round the back) or A-B toward A.'],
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
const FINAL = { L001: ['L001', 'C1', 1], L002: ['L002', 'C1', 2], L003: ['L003', 'C1', 2], L008: ['L004', 'C1', 3], L007: ['L005', 'C1', 3], L010: ['L006', 'C1', 4], L009: ['L007', 'C1', 4], L004: ['L008', 'C1', 5], L005: ['L009', 'C1', 5], L006: ['L010', 'C1', 6], L011: ['L011', 'C2', 4], L012: ['L012', 'C2', 5], L013: ['L013', 'C2', 5], L014: ['L014', 'C2', 6], L015: ['L015', 'C2', 7], L016: ['L016', 'C2', 8] };
// The 12-level representative campaign (execution brief section 8): 4 chapters x 3 levels. Each level introduces at most one new mechanic and uses only
// mechanics introduced by itself or its prerequisites. Levels not listed here (L003, L007, L008, L009) stay in data/levels as HELD-BACK practice levels:
// they pass every check but are not part of the campaign until the internal gate passes (decision record: docs/DECISIONS.md).
const CHAPTER_NAMES = { C1: 'Foundations', C2: 'Network thinking', C3: 'Control mastery', C4: 'Traffic crisis', X: 'Held back' };
const CAMPAIGN = {
  L001: [1, 'C1', ['priority'], [], 'Get all four vehicles home, with the two commuter cars arriving by step 5 and the two buses by step 6.', 'Leaving the defaults: buses win the crossing, so the commuter cars wait a step and arrive late.'],
  L002: [2, 'C1', ['one_way'], [], 'Get all seven cars home by step 16 by closing one road so some of them take another way.', 'Closing a road in the wrong direction, or one nobody was using, so the queue on the narrow road stays exactly the same.'],
  L004: [3, 'C1', ['emergency'], ['L002'], 'Get the ambulance home by step 9 and every other vehicle home too.', 'Trying to give the ambulance priority: ambulances already win junctions, and what delays it is a queue on its own road.'],
  L011: [4, 'C2', ['big_map'], ['L001'], 'Get all six vehicles home by step 9 by giving priority at the one junction that is holding the buses back.', 'Changing a quiet junction: most junctions on a big map have no conflict, so nothing improves.'],
  L012: [5, 'C2', [], ['L002', 'L011'], 'Get all seven vehicles home by step 7 by closing the road whose detour is empty.', 'Closing a road whose detour is also crowded, which moves the queue instead of removing it.'],
  L013: [6, 'C2', ['multi_change'], ['L011'], 'Get all six vehicles home by step 9 with two coordinated priority changes.', 'Fixing only the first junction: the conflict simply moves to the next one downstream.'],
  L005: [7, 'C3', ['signal'], ['L001'], 'Get all twelve vehicles home without anyone waiting more than 7 steps in a row, by making the two streams take turns.', 'Giving priority to one road: the other stream then waits far too long, so the streams need to take turns.'],
  L006: [8, 'C3', ['signal_timing'], ['L005'], 'Get everyone home by step 8 by choosing how long each signal phase lasts.', 'A signal that switches too often: each stream is a platoon that needs several steps to clear.'],
  L014: [9, 'C3', ['signal_coordination'], ['L006', 'L011', 'L013'], 'Get all eight vehicles home by step 10 by timing two signals against each other.', 'Timing only one signal: the clump of vehicles simply reforms at the next crossing.'],
  L010: [10, 'C4', [], ['L004', 'L013'], 'Get the ambulance home by step 7 and everyone home by step 10, using up to three changes.', 'Giving the ambulance priority does nothing: it is stuck in a queue, so clear or avoid the road it queues on.'],
  L015: [11, 'C4', [], ['L010', 'L011'], 'Get the ambulance home by step 8 and everyone home by step 13 by clearing the road it queues on.', 'Closing roads in the wrong direction, so the ambulance route still passes the crowded road.'],
  L016: [12, 'C4', [], ['L014', 'L015'], 'Get the ambulance home by step 10 and everyone home by step 13, using up to three changes.', 'Re-routing traffic without checking what the new routes leave behind: the conflict reappears at another junction.'],
  L003: [null, 'X', [], [], 'Get all four vehicles home, with the first vehicle arriving by step 7.', 'Giving priority to the wrong approach, so the late vehicle still waits.'],
  L007: [null, 'X', [], [], 'Get all five vehicles home by step 8 with two coordinated priority changes.', 'Fixing only one junction, so the wait reappears at the next.'],
  L008: [null, 'X', [], [], 'Get every vehicle home while keeping the two marked vehicles on time.', 'A single change that only shifts the conflict to the next junction.'],
  L009: [null, 'X', [], [], 'Get all six vehicles home by step 11 using up to two changes.', 'Re-routing one stream without settling the junction fight that the re-route creates.'],
};
const write = (_name, level) => {
  const [id, , difficulty] = FINAL[level.id], [position, chapter, introduces, prerequisites, objective, commonFailure] = CAMPAIGN[id];
  const campaign = { chapterId: chapter, chapterName: CHAPTER_NAMES[chapter], position, introduces, prerequisites, objective, commonFailure };
  writeFileSync(new URL(`level-${id.slice(1)}.json`, outDir), JSON.stringify({ schemaVersion: 1, ...level, id, chapter, difficulty, campaign, hints: HINTS[level.id] }, null, 2) + '\n');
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
write('level-002.json', base('L002', 'C1', 'Detour', 'Seven cars squeeze onto one narrow road: four start at gate CW, three at gate AW. Close a road so some of them take the long way round.',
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
write('level-006.json', base('L006', 'C8', 'Crisis', 'An ambulance must cross town while the network is jammed. Ambulances always go first, but still queue behind traffic on a road. You have three changes - the best answers use two.',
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
  'Emergency vehicles go first at junctions, but still wait in a queue. Close a road so their route avoids the queue.', 3, {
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

// =====================================================================================================
// Chapter 2 - Network thinking: a 2x3 grid of six junctions (A B C / D E F). Found with tools/search-chapter.mjs, then audited.
// =====================================================================================================
const base3 = (id, title, scenario, learningOutcome, difficulty, extra) => ({ id, chapter: 'C2', title, scenario, learningOutcome, difficulty, ...grid2x3(extra.grid ?? {}), ...extra.body });
const INTERNAL3 = ['AB', 'BC', 'DE', 'EF', 'AD', 'BE', 'CF'];
const J6 = ['A', 'B', 'C', 'D', 'E', 'F'];

write('level-011.json', base3('L011', 'Wide Map', 'The city has doubled in size. Six junctions, one fight that matters: find the junction where the bus line is losing time.',
  'On a bigger map most junctions are fine; read the wait list to find the one that matters.', 4, {
    grid: { capacities: { AB: 2, BC: 2, DE: 2, EF: 2 } },
    body: {
      vehicles: [v('V1', 'bus', 'DS', 'AN', 3), v('V2', 'car', 'DW', 'AW', 4), v('V3', 'bus', 'ES', 'DW'), v('V4', 'bus', 'CE', 'DS'), v('V5', 'bus', 'AW', 'CE', 2), v('V6', 'bus', 'FE', 'ES', 4)],
      interventions: { budget: 1, available: [{ type: 'priority', targets: J6 }] },
      objectives: { primary: [{ type: 'all_arrive' }, { type: 'completes_by', step: 9 }], secondary: [{ type: 'max_total_delay', value: 3, tier: 2 }, { type: 'max_total_delay', value: 2, tier: 3 }] },
      maxSteps: 60, referenceSolution: [{ type: 'priority', target: 'D', params: { approach: 'DE' } }],
    },
  }));

write('level-012.json', base3('L012', 'Two Routes', 'Seven vehicles cram into the same central roads. The map has other ways round - make the traffic use them.',
  'Closing one road re-routes everyone who used it; choose the closure whose detour is empty.', 5, {
    grid: { capacities: { BE: 1, DE: 2 } },
    body: {
      vehicles: [v('V1', 'car', 'DS', 'FS'), v('V2', 'car', 'ES', 'AN'), v('V3', 'car', 'DS', 'ES'), v('V4', 'car', 'DW', 'DS', 2), v('V5', 'car', 'BN', 'DS'), v('V6', 'car', 'CE', 'BN'), v('V7', 'bus', 'AW', 'BN')],
      interventions: { budget: 1, available: [{ type: 'one_way', targets: INTERNAL3 }] },
      objectives: { primary: [{ type: 'all_arrive' }, { type: 'completes_by', step: 7 }], secondary: [{ type: 'max_total_delay', value: 2, tier: 2 }, { type: 'max_wait', value: 1, tier: 3 }] },
      maxSteps: 60, referenceSolution: [{ type: 'one_way', target: 'AB', params: { direction: 'ab' } }],
    },
  }));

write('level-013.json', base3('L013', 'Domino', 'Buses from the north-east and the south-west meet at two junctions in a row. Fix one fight and the next one appears.',
  'A priority change moves the conflict downstream; plan the pair together.', 5, {
    grid: { capacities: { AB: 2, BC: 2, DE: 2, EF: 2 } },
    body: {
      vehicles: [v('V1', 'bus', 'CN', 'BN', 2), v('V2', 'bus', 'DS', 'BN'), v('V3', 'car', 'DW', 'ES'), v('V4', 'bus', 'CN', 'FS', 2), v('V5', 'bus', 'DW', 'ES', 2), v('V6', 'bus', 'FE', 'AN')],
      interventions: { budget: 2, available: [{ type: 'priority', targets: J6 }] },
      objectives: { primary: [{ type: 'all_arrive' }, { type: 'completes_by', step: 9 }], secondary: [{ type: 'max_total_delay', value: 5, tier: 2 }, { type: 'max_total_delay', value: 4, tier: 3 }] },
      maxSteps: 60, referenceSolution: [{ type: 'priority', target: 'C', params: { approach: 'CF' } }, { type: 'priority', target: 'D', params: { approach: 'tDW' } }],
    },
  }));

write('level-014.json', base3('L014', 'Green Wave', 'Cars and buses cross the east side in waves. One signal is not enough: two crossings must be timed against each other.',
  'Signals at neighbouring junctions interact: a long phase at one and a short phase at the next can clear a platoon.', 6, {
    grid: { capacities: { AB: 2, BC: 2, DE: 2, EF: 2 } },
    body: {
      vehicles: [v('V1', 'car', 'FE', 'CN'), v('V2', 'car', 'AW', 'CN'), v('V3', 'car', 'FE', 'DS'), v('V4', 'car', 'FS', 'FE', 2), v('V5', 'bus', 'FS', 'CE'), v('V6', 'car', 'ES', 'CE'), v('V7', 'bus', 'FS', 'CN'), v('V8', 'car', 'AW', 'FE', 2)],
      interventions: { budget: 2, available: [{ type: 'signal', targets: ['B', 'E', 'C', 'F'] }] },
      objectives: { primary: [{ type: 'all_arrive' }, { type: 'completes_by', step: 10 }], secondary: [{ type: 'max_total_delay', value: 13, tier: 2 }, { type: 'max_total_delay', value: 12, tier: 3 }] },
      maxSteps: 60, referenceSolution: [{ type: 'signal', target: 'B', params: { period: 3, first: 0 } }, { type: 'signal', target: 'F', params: { period: 2, first: 0 } }],
    },
  }));

write('level-015.json', base3('L015', 'Cross-Town Run', 'An ambulance crosses the city from the west to the north while buses and cars jam the middle. It will win every junction - but only if you clear a road for it.',
  'Combine the ambulance rule with network thinking: close the roads that put its route behind a queue.', 7, {
    grid: { capacities: { BE: 1, AB: 1 } },
    body: {
      vehicles: [v('V1', 'emergency', 'DW', 'BN', 2), v('V2', 'bus', 'DW', 'CN'), v('V3', 'bus', 'CN', 'CE', 2), v('V4', 'car', 'CN', 'DS', 3), v('V5', 'car', 'AW', 'CE', 3), v('V6', 'car', 'ES', 'DW'), v('V7', 'car', 'FS', 'DS')],
      interventions: { budget: 2, available: [{ type: 'one_way', targets: INTERNAL3 }, { type: 'priority', targets: ['A', 'B', 'D', 'E'] }] },
      objectives: { primary: [{ type: 'all_arrive' }, arrBy('V1', 8), { type: 'completes_by', step: 13 }], secondary: [{ type: 'max_total_delay', value: 1, tier: 2 }, { type: 'max_total_delay', value: 0, tier: 3 }] },
      maxSteps: 80, referenceSolution: [{ type: 'one_way', target: 'BC', params: { direction: 'ba' } }, { type: 'one_way', target: 'AD', params: { direction: 'ab' } }],
    },
  }));

write('level-016.json', base3('L016', 'City Exam', 'Rush hour across the whole city with an ambulance in the middle of it. Every lever is available and three changes are allowed - the best answers use two.',
  'Chapter exam: choose a reroute, then the right second lever (road, priority or signal) for what it leaves behind.', 8, {
    grid: { capacities: { BE: 1, AB: 1, EF: 1 } },
    body: {
      vehicles: [v('V1', 'emergency', 'CN', 'DW', 2), v('V2', 'bus', 'CE', 'AW'), v('V3', 'car', 'CN', 'AN', 2), v('V4', 'car', 'ES', 'AW'), v('V5', 'car', 'ES', 'DS', 4), v('V6', 'bus', 'DS', 'DW'), v('V7', 'bus', 'ES', 'FE'), v('V8', 'car', 'CN', 'DS', 3), v('V9', 'car', 'FE', 'CN', 3)],
      interventions: { budget: 3, available: [{ type: 'one_way', targets: ['AB', 'BE', 'DE', 'AD'] }, { type: 'priority', targets: ['B', 'E', 'A'] }, { type: 'signal', targets: ['B', 'E'] }] },
      objectives: { primary: [{ type: 'all_arrive' }, arrBy('V1', 10), { type: 'completes_by', step: 13 }], secondary: [{ type: 'max_total_delay', value: 11, tier: 2 }, { type: 'max_total_delay', value: 6, tier: 3 }] },
      maxSteps: 80, referenceSolution: [{ type: 'one_way', target: 'BE', params: { direction: 'ab' } }, { type: 'one_way', target: 'AD', params: { direction: 'ba' } }],
    },
  }));
