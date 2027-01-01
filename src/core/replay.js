// ReplayRecorder / verifier (GDD §13). A replay stores inputs + the resulting event stream; it is
// versioned so simulation changes cannot silently invalidate or reinterpret old replays.
// verifyReplay NEVER throws: any malformed, truncated, tampered, old or unsupported file yields { ok: false, reason }.

import { simulate, SIM_VERSION, fnv1a } from './simulation.js';
import { normalizeInterventions } from './rules.js';

export const REPLAY_FORMAT = 1;
// Every persisted field. verifyReplay rejects unknown fields and checks each of these against an independent re-simulation.
export const REPLAY_FIELDS = ['format', 'simVersion', 'levelId', 'levelFingerprint', 'interventions', 'outcome', 'steps', 'hash', 'events'];
/** Stable machine-readable error codes returned by verifyReplay (never change a code's meaning; add new ones instead). */
export const REPLAY_ERRORS = ['E_REPLAY_NOT_OBJECT', 'E_REPLAY_UNKNOWN_FIELD', 'E_REPLAY_FORMAT', 'E_REPLAY_SIM_VERSION', 'E_REPLAY_LEVEL_IDENTITY', 'E_REPLAY_LEVEL_MISMATCH', 'E_REPLAY_LEVEL_CHANGED',
  'E_REPLAY_INTERVENTIONS_TYPE', 'E_REPLAY_INTERVENTIONS_ILLEGAL', 'E_REPLAY_INTERVENTIONS_NOT_NORMALIZED', 'E_REPLAY_EVENTS_MISSING', 'E_REPLAY_HASH_MISSING', 'E_REPLAY_EVENTS_TAMPERED', 'E_REPLAY_NO_END_EVENT',
  'E_REPLAY_RESIM_MISMATCH', 'E_REPLAY_OUTCOME_MISMATCH', 'E_REPLAY_STEPS_MISMATCH', 'E_REPLAY_UNVERIFIABLE'];

export function levelFingerprint(level) {
  return fnv1a(JSON.stringify(level));
}

export function recordReplay(level, interventions, result) {
  return {
    format: REPLAY_FORMAT,
    simVersion: result.simVersion,
    levelId: level.id,
    levelFingerprint: levelFingerprint(level),
    interventions: normalizeInterventions(interventions),
    outcome: result.outcome,
    steps: result.steps,
    hash: result.hash,
    events: result.events,
  };
}

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const fail = (code, reason, field) => ({ ok: false, code, reason, ...(field ? { field } : {}) });

/** Re-simulate and compare every persisted field. Returns { ok: true } or { ok: false, code, reason, field? }. Never throws. */
export function verifyReplay(level, replay) {
  try {
    if (!isObj(replay)) return fail('E_REPLAY_NOT_OBJECT', 'Replay is not an object.');
    for (const k of Object.keys(replay)) if (!REPLAY_FIELDS.includes(k)) return fail('E_REPLAY_UNKNOWN_FIELD', `Replay has an unknown field "${k}". Known fields: ${REPLAY_FIELDS.join(', ')}.`, k);
    if (replay.format !== REPLAY_FORMAT) return fail('E_REPLAY_FORMAT', `Unsupported replay format ${JSON.stringify(replay.format)} (this build reads format ${REPLAY_FORMAT}).`, 'format');
    if (replay.simVersion !== SIM_VERSION) return fail('E_REPLAY_SIM_VERSION', `Replay made with simulation ${replay.simVersion}, current is ${SIM_VERSION}. It cannot be reinterpreted; re-play the level to record a new replay.`, 'simVersion');
    if (typeof replay.levelId !== 'string' || typeof replay.levelFingerprint !== 'string') return fail('E_REPLAY_LEVEL_IDENTITY', 'Replay is missing its level identity.', 'levelId');
    if (replay.levelId !== level.id) return fail('E_REPLAY_LEVEL_MISMATCH', `Replay is for level ${replay.levelId}, not ${level.id}.`, 'levelId');
    if (replay.levelFingerprint !== levelFingerprint(level)) return fail('E_REPLAY_LEVEL_CHANGED', 'Level data changed since the replay was recorded.', 'levelFingerprint');
    if (!Array.isArray(replay.interventions) || !replay.interventions.every((iv) => isObj(iv) && typeof iv.type === 'string' && typeof iv.target === 'string' && isObj(iv.params))) return fail('E_REPLAY_INTERVENTIONS_TYPE', 'Replay interventions are missing or malformed.', 'interventions');
    if (!Array.isArray(replay.events) || replay.events.length === 0) return fail('E_REPLAY_EVENTS_MISSING', 'Replay events are missing or empty (truncated file?).', 'events');
    if (typeof replay.hash !== 'string') return fail('E_REPLAY_HASH_MISSING', 'Replay hash is missing.', 'hash');
    if (fnv1a(JSON.stringify(replay.events)) !== replay.hash) return fail('E_REPLAY_EVENTS_TAMPERED', 'Replay events were modified or truncated.', 'events');
    const last = replay.events[replay.events.length - 1];
    if (!isObj(last) || last.type !== 'end') return fail('E_REPLAY_NO_END_EVENT', 'Replay does not end with an end event (truncated file?).', 'events');
    const result = simulate(level, replay.interventions);
    if (result.outcome === 'invalid_interventions') return fail('E_REPLAY_INTERVENTIONS_ILLEGAL', `Replay interventions are not legal for this level: ${result.errors.join(' ')}`, 'interventions');
    if (JSON.stringify(normalizeInterventions(replay.interventions)) !== JSON.stringify(replay.interventions)) return fail('E_REPLAY_INTERVENTIONS_NOT_NORMALIZED', 'Replay interventions are not in canonical order; the same plan must always serialise identically.', 'interventions');
    if (result.hash !== replay.hash) return fail('E_REPLAY_RESIM_MISMATCH', 'Re-simulation produced different events.', 'events');
    if (result.outcome !== replay.outcome) return fail('E_REPLAY_OUTCOME_MISMATCH', `Replay says outcome "${replay.outcome}" but re-simulation gives "${result.outcome}".`, 'outcome');
    if (result.steps !== replay.steps) return fail('E_REPLAY_STEPS_MISMATCH', `Replay says ${replay.steps} steps but re-simulation gives ${result.steps}.`, 'steps');
    return { ok: true };
  } catch (e) {
    return fail('E_REPLAY_UNVERIFIABLE', `Replay could not be verified (${e.message}).`);
  }
}
