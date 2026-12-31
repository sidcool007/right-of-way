// ReplayRecorder / verifier (GDD §13). A replay stores inputs + the resulting event stream; it is
// versioned so simulation changes cannot silently invalidate or reinterpret old replays.
// verifyReplay NEVER throws: any malformed, truncated, tampered, old or unsupported file yields { ok: false, reason }.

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

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** Re-simulate and compare. Returns { ok, reason? }. Never throws. */
export function verifyReplay(level, replay) {
  try {
    if (!isObj(replay)) return { ok: false, reason: 'Replay is not an object.' };
    if (replay.format !== REPLAY_FORMAT) return { ok: false, reason: `Unsupported replay format ${JSON.stringify(replay.format)} (this build reads format ${REPLAY_FORMAT}).` };
    if (replay.simVersion !== SIM_VERSION) return { ok: false, reason: `Replay made with simulation ${replay.simVersion}, current is ${SIM_VERSION}. It cannot be reinterpreted; re-play the level to record a new replay.` };
    if (typeof replay.levelId !== 'string' || typeof replay.levelFingerprint !== 'string') return { ok: false, reason: 'Replay is missing its level identity.' };
    if (replay.levelId !== level.id) return { ok: false, reason: `Replay is for level ${replay.levelId}, not ${level.id}.` };
    if (replay.levelFingerprint !== levelFingerprint(level)) return { ok: false, reason: 'Level data changed since the replay was recorded.' };
    if (!Array.isArray(replay.interventions)) return { ok: false, reason: 'Replay interventions are missing or malformed.' };
    if (!Array.isArray(replay.events) || replay.events.length === 0) return { ok: false, reason: 'Replay events are missing or empty (truncated file?).' };
    if (typeof replay.hash !== 'string') return { ok: false, reason: 'Replay hash is missing.' };
    if (fnv1a(JSON.stringify(replay.events)) !== replay.hash) return { ok: false, reason: 'Replay events were modified or truncated.' };
    const last = replay.events[replay.events.length - 1];
    if (!isObj(last) || last.type !== 'end') return { ok: false, reason: 'Replay does not end with an end event (truncated file?).' };
    const result = simulate(level, replay.interventions);
    if (result.outcome === 'invalid_interventions') return { ok: false, reason: `Replay interventions are not legal for this level: ${result.errors.join(' ')}` };
    if (result.hash !== replay.hash) return { ok: false, reason: 'Re-simulation produced different events.' };
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: `Replay could not be verified (${e.message}).` };
  }
}
