import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES } from '../src/core/ruleset.js';
import { SIM_VERSION } from '../src/core/simulation.js';

const doc = readFileSync(new URL('../docs/GAMEPLAY_RULES.md', import.meta.url), 'utf8');
const marker = (name) => [...doc.matchAll(new RegExp(`<!-- rules:${name} (.*?) -->`, 'g'))].map((m) => m[1]);

test('GAMEPLAY_RULES.md is machine-checked against ruleset.js (no drift between documentation and code)', () => {
  assert.deepEqual(marker('version'), [RULES.version]);
  assert.equal(SIM_VERSION, RULES.version);
  const vt = Object.fromEntries(marker('vehicle').map((m) => m.split(' ')).map(([t, c]) => [t, Number(c)]));
  assert.deepEqual(vt, Object.fromEntries(Object.entries(RULES.vehicleTypes).map(([t, v]) => [t, v.priorityClass])));
  assert.deepEqual(marker('priority')[0].split(' | '), [...RULES.priorityOrder]);
  assert.deepEqual(marker('emergency'), [`beatsExplicitPriority=${RULES.emergency.beatsExplicitPriority} ignoresSignals=${RULES.emergency.ignoresSignals}`]);
  assert.deepEqual(marker('signal'), [`periods=${RULES.signal.periods.join(',')} first=${RULES.signal.firstValues.join(',')}`]);
});

test('level text does not contradict the emergency policy: no shipped level lets priority delay an ambulance, and L001 has no ambulance', async () => {
  const { readdirSync } = await import('node:fs');
  const { simulate } = await import('../src/core/simulation.js');
  const { candidateInterventions } = await import('../src/core/validator.js');
  const dir = new URL('../data/levels/', import.meta.url);
  for (const f of readdirSync(dir)) {
    const l = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    if (l.id === 'L001') assert.ok(!l.vehicles.some((v) => v.type === 'emergency') && !/ambulance/i.test(l.scenario + l.hints.join(' ')), 'L001 must not mention or contain an ambulance');
    const ems = l.vehicles.filter((v) => v.type === 'emergency').map((v) => v.id);
    if (!ems.length) continue;
    const base = simulate(l, []);
    for (const iv of candidateInterventions(l).filter((c) => c.type === 'priority')) {
      const r = simulate(l, [iv]);
      for (const id of ems) { // a single priority change can reorder other traffic but never make the ambulance wait for ordinary traffic at a conflict
        for (const e of r.events) if (e.type === 'wait' && e.vehicle === id && e.reason.type === 'conflict') assert.ok(l.vehicles.find((x) => x.id === e.reason.with).type === 'emergency', `${l.id}: ${id} waited for ordinary ${e.reason.with} under ${JSON.stringify(iv)}`);
      }
    }
    assert.ok(base.outcome, `${l.id} baseline runs`);
  }
});
