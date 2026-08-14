// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  captureCombatInput,
  captureCombatResidentIntegrity,
  deriveCombatReceiptActionEvidence,
  resolveCombatEventAudioCue,
} from '../src/app/CombatRuntimeEvidence.ts';
import {
  createEnemyStrikeHitVolume,
  createPlayerStrikeHitVolume,
} from '../src/combat/hitVolumes.ts';
import { CINDER_ROAD_ENCOUNTER, chunkKey } from '../src/world/index.ts';

const ENCOUNTER = CINDER_ROAD_ENCOUNTER;
const OWNER_KEY = chunkKey(ENCOUNTER.ownerChunk);
const FIXED_UPDATE = 91;
const ENEMY = Object.freeze({
  id: ENCOUNTER.enemy.id,
  phase: 'Active',
  phaseUpdate: 2,
  position: Object.freeze({ x: -31.5, y: 8, z: -28.5 }),
  facing: Object.freeze({ x: 0, z: 1 }),
  health: 3,
  maxHealth: 3,
  attackSequenceId: 8,
  contactConsumed: false,
  defeated: false,
});
const CONTACT_VOLUME = createEnemyStrikeHitVolume(ENEMY.position, ENEMY.facing);
const THREAT = Object.freeze({
  encounterId: ENCOUNTER.id,
  definitionDigest: ENCOUNTER.digest,
  fixedUpdate: FIXED_UPDATE,
  resident: true,
  entryEligible: false,
  hitstopActive: false,
  hitstopRemainingUpdates: 0,
  enemy: ENEMY,
  enemyContact: Object.freeze({
    sourceId: ENEMY.id,
    sequenceId: 8,
    activeUpdate: 2,
    volume: CONTACT_VOLUME,
  }),
  combatSocket: null,
  stateDigest: 'combat-state-fixture',
});

function integrity(overrides = {}) {
  return Object.freeze({
    inspectedRecordCount: 1,
    duplicateCount: 0,
    missingCount: 0,
    sourceOwnershipMismatchCount: 0,
    definitionMismatchCount: 0,
    metadataDigestMismatchCount: 0,
    geometryDigestMismatchCount: 0,
    transformMismatchCount: 0,
    ...overrides,
  });
}

function liveEvidence(overrides = {}) {
  return Object.freeze({
    definition: ENCOUNTER,
    integrity: integrity(),
    ...overrides,
  });
}

function event(kind, fields = {}) {
  return Object.freeze({
    kind,
    encounterId: ENCOUNTER.id,
    definitionDigest: ENCOUNTER.digest,
    fixedUpdate: FIXED_UPDATE,
    ...fields,
  });
}

function strike(sequenceId, stepIndex, origin = { x: -31.5, y: 8, z: -29.5 }) {
  return Object.freeze({
    kind: 'player-strike',
    fixedUpdate: FIXED_UPDATE,
    sequenceId,
    stepIndex,
    origin: Object.freeze({ ...origin }),
    lockedFacing: Object.freeze({ x: 0, z: 1 }),
  });
}

function input(source) {
  return {
    move: { screenX: 0, screenY: 0, active: false },
    grappleAimWorld: { x: 0, z: 1, active: true },
    grapple: {
      held: false,
      pressed: false,
      released: true,
      forcedRelease: 'none',
    },
    primary: { held: true, pressed: true, released: false },
    dodge: { held: false, pressed: false, released: false },
    source,
    gamepadConnected: source === 'gamepad',
  };
}

test('resident integrity maps live evidence, world ownership, and revision exactly', () => {
  const captured = captureCombatResidentIntegrity(
    liveEvidence(),
    { residentChunks: 2, residentKeys: ['-2:-3', OWNER_KEY] },
    17,
  );
  assert.deepEqual(captured, {
    revision: 17,
    ownerChunkKey: OWNER_KEY,
    ownerResident: true,
    definitionDigest: ENCOUNTER.digest,
    inspectedRecordCount: 1,
    duplicateCount: 0,
    missingCount: 0,
    sourceOwnershipMismatchCount: 0,
    definitionMismatchCount: 0,
    metadataDigestMismatchCount: 0,
    geometryDigestMismatchCount: 0,
    residencyMismatchCount: 0,
    transformMismatchCount: 0,
  });
  assert.equal(Object.isFrozen(captured), true);
});

test('resident integrity exposes stale metadata and independent stats mismatches', () => {
  const stale = captureCombatResidentIntegrity(
    liveEvidence({ definition: null, integrity: integrity({ inspectedRecordCount: 2 }) }),
    { residentChunks: 3, residentKeys: ['-2:-3', '-2:-3'] },
    18,
  );
  assert.equal(stale.ownerResident, false);
  assert.equal(stale.definitionDigest, null);
  assert.equal(stale.residencyMismatchCount, 5, 'duplicate + count delta + stale records');
  assert.throws(
    () => captureCombatResidentIntegrity(liveEvidence(), { residentChunks: 1, residentKeys: [OWNER_KEY] }, -1),
    /nonnegative safe integer/,
  );
});

test('input capture keeps only receipt edges and production source', () => {
  const keyboard = input('keyboard');
  const captured = captureCombatInput(keyboard);
  assert.deepEqual(captured, {
    inputSource: 'keyboard',
    edges: {
      primary: { held: true, pressed: true, released: false },
      dodge: { held: false, pressed: false, released: false },
      grapple: { held: false, pressed: false, released: true },
    },
  });
  keyboard.primary.held = false;
  assert.equal(captured.edges.primary.held, true, 'receipt owns a defensive plain copy');
  assert.equal(Object.isFrozen(captured.edges.primary), true);
  assert.equal(captureCombatInput(input('gamepad'))?.inputSource, 'gamepad');
  assert.equal(captureCombatInput(input('none')), null);
});

test('player intents and all player hit results become exact attack/hit evidence', () => {
  const strikes = [strike(1, 1), strike(2, 2), strike(3, 1), strike(4, 2), strike(5, 1)];
  const evidence = deriveCombatReceiptActionEvidence(strikes, [
    event('player-strike-miss', {
      targetId: ENEMY.id,
      sequenceId: 1,
      stepIndex: 1,
      reason: 'outside-volume',
    }),
    event('player-strike-miss', {
      targetId: ENEMY.id,
      sequenceId: 2,
      stepIndex: 2,
      reason: 'phase-immune',
    }),
    event('player-strike-miss', {
      targetId: ENEMY.id,
      sequenceId: 3,
      stepIndex: 1,
      reason: 'hitstun-suppressed',
    }),
    event('enemy-damaged', {
      targetId: ENEMY.id,
      sequenceId: 4,
      stepIndex: 2,
      position: ENEMY.position,
      healthBefore: 3,
      healthAfter: 2,
    }),
    event('ward-block', {
      targetId: ENEMY.id,
      sequenceId: 5,
      stepIndex: 1,
    }),
  ], THREAT);

  assert.equal(evidence.attacks.length, 5);
  assert.deepEqual(evidence.attacks[0], {
    kind: 'player-primary',
    sourceId: 'player',
    targetId: ENEMY.id,
    sequenceId: 1,
    stepIndex: 1,
    lockedFacing: { x: 0, z: 1 },
    hitVolume: createPlayerStrikeHitVolume(strikes[0].origin, strikes[0].lockedFacing),
  });
  assert.deepEqual(evidence.hits.map((hit) => hit.result), [
    'outside-volume',
    'phase-immune',
    'hitstun-suppressed',
    'damage',
    'ward-block',
  ]);
  assert.deepEqual(evidence.hits.map((hit) => [hit.healthBefore, hit.healthAfter]), [
    [3, 3], [3, 3], [3, 3], [3, 2], [3, 3],
  ]);
  assert.equal(JSON.stringify(evidence).includes('undefined'), false);
  assert.deepEqual(JSON.parse(JSON.stringify(evidence)), evidence);
});

test('enemy attack and contact outcomes reuse the planned directional hit volume', () => {
  const started = event('enemy-attack-started', { sourceId: ENEMY.id, sequenceId: 7 });
  const outcomes = [
    ['hit', 'damage', false, 3, 2],
    ['invulnerable', 'invulnerable', true, 2, 2],
    ['miss', 'outside-volume', false, 2, 2],
  ];
  for (const [outcome, result, dodgeInvulnerable, healthBefore, healthAfter] of outcomes) {
    const contact = event('enemy-contact', {
      sourceId: ENEMY.id,
      sequenceId: 8,
      outcome,
      position: { x: -31.5, y: 8, z: -27.25 },
      healthBefore,
      healthAfter,
    });
    const evidence = deriveCombatReceiptActionEvidence([], [started, contact], THREAT);
    assert.deepEqual(evidence.attacks, [{
      kind: 'enemy-close-strike',
      sourceId: ENEMY.id,
      targetId: 'player',
      sequenceId: 7,
      stepIndex: null,
      lockedFacing: ENEMY.facing,
      hitVolume: createEnemyStrikeHitVolume(ENEMY.position, ENEMY.facing),
    }]);
    assert.deepEqual(evidence.hits, [{
      sourceId: ENEMY.id,
      targetId: 'player',
      sequenceId: 8,
      stepIndex: null,
      hitVolume: CONTACT_VOLUME,
      result,
      dodgeInvulnerable,
      healthBefore,
      healthAfter,
    }]);
  }
});

test('receipt derivation rejects orphaned resolutions and wrong encounter truth', () => {
  assert.throws(() => deriveCombatReceiptActionEvidence([], [event('enemy-damaged', {
    targetId: ENEMY.id,
    sequenceId: 1,
    stepIndex: 1,
    position: ENEMY.position,
    healthBefore: 3,
    healthAfter: 2,
  })], THREAT), /lacks strike intent/);
  assert.throws(() => deriveCombatReceiptActionEvidence([], [event('enemy-contact', {
    sourceId: ENEMY.id,
    sequenceId: 99,
    outcome: 'miss',
    position: ENEMY.position,
    healthBefore: 3,
    healthAfter: 3,
  })], THREAT), /lacks matching planned hit volume/);
  assert.throws(() => deriveCombatReceiptActionEvidence([], [], {
    ...THREAT,
    definitionDigest: 'tampered',
  }), /authored encounter identity/);
});

test('every combat event kind has one stable audio cue mapping or explicit silence', () => {
  const allKinds = [
    event('encounter-aggro', { enemyId: ENEMY.id }),
    event('enemy-phase-changed', { enemyId: ENEMY.id, from: 'Approach', to: 'Telegraph' }),
    event('enemy-attack-started', { sourceId: ENEMY.id, sequenceId: 8 }),
    event('enemy-contact', {
      sourceId: ENEMY.id,
      sequenceId: 8,
      outcome: 'hit',
      position: ENEMY.position,
      healthBefore: 3,
      healthAfter: 2,
    }),
    event('player-strike-miss', {
      targetId: ENEMY.id,
      sequenceId: 9,
      stepIndex: 1,
      reason: 'outside-volume',
    }),
    event('enemy-damaged', {
      targetId: ENEMY.id,
      sequenceId: 9,
      stepIndex: 1,
      position: ENEMY.position,
      healthBefore: 3,
      healthAfter: 2,
    }),
    event('ward-block', { targetId: ENEMY.id, sequenceId: 9, stepIndex: 1 }),
    event('grapple-interrupt', {
      enemyId: ENEMY.id,
      attemptId: 4,
      targetId: `${ENEMY.id}:ward`,
      targetDigest: 'socket-v1:fixture',
    }),
    event('enemy-defeated', { enemyId: ENEMY.id }),
    event('encounter-reset', { reason: 'player-zero-health' }),
    event('persistence-quarantined', { storedDigest: 'stale-v0:fixture' }),
  ];
  const mapped = allKinds.map(resolveCombatEventAudioCue);
  assert.deepEqual(mapped.map((cue) => cue?.event ?? null), [
    null,
    'telegraph',
    'attack',
    'hit',
    null,
    'hit',
    'ward-block',
    'interrupt',
    'defeat',
    null,
    null,
  ]);
  assert.deepEqual(allKinds.map(resolveCombatEventAudioCue), mapped, 'tokens are value-stable');
  assert.equal(resolveCombatEventAudioCue(event('enemy-phase-changed', {
    enemyId: ENEMY.id,
    from: 'Telegraph',
    to: 'Active',
  })), null);
  assert.equal(resolveCombatEventAudioCue(event('enemy-contact', {
    sourceId: ENEMY.id,
    sequenceId: 8,
    outcome: 'miss',
    position: ENEMY.position,
    healthBefore: 3,
    healthAfter: 3,
  })), null);
  assert.equal(resolveCombatEventAudioCue(event('enemy-contact', {
    sourceId: ENEMY.id,
    sequenceId: 8,
    outcome: 'invulnerable',
    position: ENEMY.position,
    healthBefore: 3,
    healthAfter: 3,
  }))?.event, 'dodge');
});
