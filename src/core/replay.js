// ReplayRecorder / verifier (GDD §13). A replay stores inputs + the resulting event stream; it is
// versioned so simulation changes cannot silently invalidate old replays.

import { simulate, SIM_VERSION, fnv1a } from './simulation.js';

export const REPLAY_FORMAT = 1;

export function levelFingerprint(level) {
  return fnv1a(JSON.stringify(level));
}

export function recordReplay(level, interventions, result) {
  return {
    format: REPLAY_FORMAT,
    simVersion: result.simVersion,
    levelId: level.id,
    levelFingerprint: levelFingerprint(level),
    interventions,
    outcome: result.outcome,
    steps: result.steps,
    hash: result.hash,
    events: result.events,
  };
}

/** Re-simulate and compare. Returns { ok, reason? }. */
export function verifyReplay(level, replay) {
  if (replay.format !== REPLAY_FORMAT) return { ok: false, reason: `Unsupported replay format ${replay.format}.` };
  if (replay.simVersion !== SIM_VERSION) return { ok: false, reason: `Replay made with simulation ${replay.simVersion}, current is ${SIM_VERSION}.` };
  if (replay.levelFingerprint !== levelFingerprint(level)) return { ok: false, reason: 'Level data changed since the replay was recorded.' };
  if (fnv1a(JSON.stringify(replay.events)) !== replay.hash) return { ok: false, reason: 'Replay events were modified.' };
  const result = simulate(level, replay.interventions);
  if (result.hash !== replay.hash) return { ok: false, reason: 'Re-simulation produced different events.' };
  return { ok: true };
}
