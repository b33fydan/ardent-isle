import type { CombatAudioCueToken, CombatAudioEvent } from '../audio/GrappleAudio.ts';
import {
  createEnemyStrikeHitVolume,
  createPlayerStrikeHitVolume,
} from '../combat/hitVolumes.ts';
import type {
  CombatEvent,
  CombatThreatSnapshot,
  GroundedEncounterDefinition,
  PlayerCombatIntent,
  PlayerStrikeIntent,
} from '../combat/types.ts';
import type {
  CombatReceiptAttackInput,
  CombatReceiptHitInput,
  CombatReceiptInputEdges,
  CombatReceiptInputSource,
  CombatReceiptResidentIntegritySnapshot,
} from '../perf/CombatReceiptLedger.ts';
import type { PlayerInputSnapshot } from '../player/Input.ts';
import {
  CINDER_ROAD_ENCOUNTER,
  chunkKey,
} from '../world/index.ts';
import type { LiveEncounterEvidence } from './EncounterResidentEvidence.ts';
import type { WorldViewStats } from './WorldView.ts';

export const COMBAT_PLAYER_ENTITY_ID = 'player' as const;

export interface CombatReceiptRuntimeInput {
  readonly inputSource: CombatReceiptInputSource;
  readonly edges: CombatReceiptInputEdges;
}

export interface CombatReceiptActionEvidence {
  readonly attacks: readonly CombatReceiptAttackInput[];
  readonly hits: readonly CombatReceiptHitInput[];
}

export interface CombatEventAudioCue {
  readonly event: CombatAudioEvent;
  readonly cueToken: CombatAudioCueToken;
}

type CombatWorldResidencyStats = Pick<WorldViewStats, 'residentChunks' | 'residentKeys'>;

/**
 * Captures live encounter ownership without repairing invalid evidence. The
 * residency count is independently falsifiable from both the stats count and
 * the presence of metadata while its authored owner is absent.
 */
export function captureCombatResidentIntegrity(
  evidence: LiveEncounterEvidence,
  stats: CombatWorldResidencyStats,
  revision: number,
  expected: GroundedEncounterDefinition = CINDER_ROAD_ENCOUNTER,
): CombatReceiptResidentIntegritySnapshot {
  if (!Number.isSafeInteger(revision) || revision < 0) {
    throw new RangeError('Encounter evidence revision must be a nonnegative safe integer');
  }
  const ownerChunkKey = chunkKey(expected.ownerChunk);
  const uniqueResidentKeys = new Set(stats.residentKeys);
  const ownerResident = uniqueResidentKeys.has(ownerChunkKey);
  const duplicateResidentKeys = Math.max(0, stats.residentKeys.length - uniqueResidentKeys.size);
  const residentCountMismatch = Math.abs(stats.residentChunks - uniqueResidentKeys.size);
  const staleMetadataCount = ownerResident ? 0 : evidence.integrity.inspectedRecordCount;

  return Object.freeze({
    revision,
    ownerChunkKey,
    ownerResident,
    definitionDigest: evidence.definition?.digest ?? null,
    inspectedRecordCount: evidence.integrity.inspectedRecordCount,
    duplicateCount: evidence.integrity.duplicateCount,
    missingCount: evidence.integrity.missingCount,
    sourceOwnershipMismatchCount: evidence.integrity.sourceOwnershipMismatchCount,
    definitionMismatchCount: evidence.integrity.definitionMismatchCount,
    metadataDigestMismatchCount: evidence.integrity.metadataDigestMismatchCount,
    geometryDigestMismatchCount: evidence.integrity.geometryDigestMismatchCount,
    residencyMismatchCount: duplicateResidentKeys + residentCountMismatch + staleMetadataCount,
    transformMismatchCount: evidence.integrity.transformMismatchCount,
  });
}

/** Returns null for a frame with no production keyboard/gamepad authority. */
export function captureCombatInput(
  input: PlayerInputSnapshot,
): CombatReceiptRuntimeInput | null {
  if (input.source !== 'keyboard' && input.source !== 'gamepad') return null;
  return Object.freeze({
    inputSource: input.source,
    edges: Object.freeze({
      primary: cloneButton(input.primary),
      dodge: cloneButton(input.dodge),
      grapple: cloneButton(input.grapple),
    }),
  });
}

/**
 * Converts controller/encounter truth into the ledger's closed attack and hit
 * evidence. Every resolved player event must have its same-update strike
 * intent, and every enemy contact must match the pre-commit threat.
 */
export function deriveCombatReceiptActionEvidence(
  intents: readonly PlayerCombatIntent[],
  events: readonly CombatEvent[],
  threat: CombatThreatSnapshot,
  expected: GroundedEncounterDefinition = CINDER_ROAD_ENCOUNTER,
): CombatReceiptActionEvidence {
  validateThreatIdentity(threat, expected);
  const strikes = new Map<string, PlayerStrikeIntent>();
  const attacks: CombatReceiptAttackInput[] = [];
  const hits: CombatReceiptHitInput[] = [];

  for (const intent of intents) {
    if (intent.kind !== 'player-strike') continue;
    const key = strikeKey(intent.sequenceId, intent.stepIndex);
    if (strikes.has(key)) throw new RangeError(`Duplicate player strike evidence: ${key}`);
    strikes.set(key, intent);
    attacks.push(freezeAttack({
      kind: 'player-primary',
      sourceId: COMBAT_PLAYER_ENTITY_ID,
      targetId: expected.enemy.id,
      sequenceId: intent.sequenceId,
      stepIndex: intent.stepIndex,
      lockedFacing: intent.lockedFacing,
      hitVolume: createPlayerStrikeHitVolume(intent.origin, intent.lockedFacing),
    }));
  }

  for (const event of events) {
    validateEventIdentity(event, threat, expected);
    switch (event.kind) {
      case 'enemy-attack-started':
        attacks.push(freezeAttack({
          kind: 'enemy-close-strike',
          sourceId: expected.enemy.id,
          targetId: COMBAT_PLAYER_ENTITY_ID,
          sequenceId: event.sequenceId,
          stepIndex: null,
          lockedFacing: threat.enemy.facing,
          hitVolume: createEnemyStrikeHitVolume(threat.enemy.position, threat.enemy.facing),
        }));
        break;
      case 'enemy-contact': {
        const contact = threat.enemyContact;
        if (
          contact === null
          || contact.sourceId !== event.sourceId
          || contact.sequenceId !== event.sequenceId
        ) {
          throw new RangeError('Enemy contact event lacks matching planned hit volume');
        }
        hits.push(freezeHit({
          sourceId: expected.enemy.id,
          targetId: COMBAT_PLAYER_ENTITY_ID,
          sequenceId: event.sequenceId,
          stepIndex: null,
          hitVolume: contact.volume,
          result: event.outcome === 'hit'
            ? 'damage'
            : event.outcome === 'invulnerable'
              ? 'invulnerable'
              : 'outside-volume',
          dodgeInvulnerable: event.outcome === 'invulnerable',
          healthBefore: event.healthBefore,
          healthAfter: event.healthAfter,
        }));
        break;
      }
      case 'player-strike-miss': {
        const strike = requireStrike(strikes, event.sequenceId, event.stepIndex);
        hits.push(freezeHit({
          sourceId: COMBAT_PLAYER_ENTITY_ID,
          targetId: expected.enemy.id,
          sequenceId: event.sequenceId,
          stepIndex: event.stepIndex,
          hitVolume: createPlayerStrikeHitVolume(strike.origin, strike.lockedFacing),
          result: event.reason,
          dodgeInvulnerable: false,
          healthBefore: threat.enemy.health,
          healthAfter: threat.enemy.health,
        }));
        break;
      }
      case 'enemy-damaged': {
        const strike = requireStrike(strikes, event.sequenceId, event.stepIndex);
        hits.push(freezeHit({
          sourceId: COMBAT_PLAYER_ENTITY_ID,
          targetId: expected.enemy.id,
          sequenceId: event.sequenceId,
          stepIndex: event.stepIndex,
          hitVolume: createPlayerStrikeHitVolume(strike.origin, strike.lockedFacing),
          result: 'damage',
          dodgeInvulnerable: false,
          healthBefore: event.healthBefore,
          healthAfter: event.healthAfter,
        }));
        break;
      }
      case 'ward-block': {
        const strike = requireStrike(strikes, event.sequenceId, event.stepIndex);
        hits.push(freezeHit({
          sourceId: COMBAT_PLAYER_ENTITY_ID,
          targetId: expected.enemy.id,
          sequenceId: event.sequenceId,
          stepIndex: event.stepIndex,
          hitVolume: createPlayerStrikeHitVolume(strike.origin, strike.lockedFacing),
          result: 'ward-block',
          dodgeInvulnerable: false,
          healthBefore: threat.enemy.health,
          healthAfter: threat.enemy.health,
        }));
        break;
      }
      case 'encounter-aggro':
      case 'enemy-phase-changed':
      case 'grapple-interrupt':
      case 'grounding-pulse':
      case 'enemy-defeated':
      case 'encounter-reset':
      case 'persistence-quarantined':
        break;
    }
  }

  return Object.freeze({
    attacks: Object.freeze(attacks),
    hits: Object.freeze(hits),
  });
}

/** Maps each combat event to its single presentation cue, if it owns one. */
export function resolveCombatEventAudioCue(event: CombatEvent): CombatEventAudioCue | null {
  switch (event.kind) {
    case 'enemy-phase-changed':
      return event.to === 'Telegraph'
        ? cue('telegraph', eventToken(event, event.enemyId, event.to))
        : null;
    case 'enemy-attack-started':
      return cue('attack', eventToken(event, event.sourceId, event.sequenceId));
    case 'enemy-contact':
      if (event.outcome === 'hit') {
        return cue('hit', eventToken(event, event.sourceId, event.sequenceId, event.outcome));
      }
      if (event.outcome === 'invulnerable') {
        return cue('dodge', eventToken(event, event.sourceId, event.sequenceId, event.outcome));
      }
      return null;
    case 'enemy-damaged':
      return cue('hit', eventToken(event, event.targetId, event.sequenceId, event.stepIndex));
    case 'ward-block':
      return cue('ward-block', eventToken(event, event.targetId, event.sequenceId, event.stepIndex));
    case 'grapple-interrupt':
      return cue('interrupt', eventToken(event, event.enemyId, event.attemptId, event.targetDigest));
    case 'enemy-defeated':
      return cue('defeat', eventToken(event, event.enemyId));
    case 'encounter-aggro':
    case 'grounding-pulse':
    case 'player-strike-miss':
    case 'encounter-reset':
    case 'persistence-quarantined':
      return null;
  }
}

function cloneButton(input: Readonly<{
  held: boolean;
  pressed: boolean;
  released: boolean;
}>): Readonly<{ held: boolean; pressed: boolean; released: boolean }> {
  return Object.freeze({
    held: input.held === true,
    pressed: input.pressed === true,
    released: input.released === true,
  });
}

function validateThreatIdentity(
  threat: CombatThreatSnapshot,
  expected: GroundedEncounterDefinition,
): void {
  if (
    threat.encounterId !== expected.id
    || threat.definitionDigest !== expected.digest
    || threat.enemy.id !== expected.enemy.id
  ) {
    throw new TypeError('Combat threat does not match authored encounter identity');
  }
}

function validateEventIdentity(
  event: CombatEvent,
  threat: CombatThreatSnapshot,
  expected: GroundedEncounterDefinition,
): void {
  if (
    event.encounterId !== expected.id
    || event.definitionDigest !== expected.digest
    || event.fixedUpdate !== threat.fixedUpdate
  ) {
    throw new TypeError('Combat event does not match current authored encounter truth');
  }
}

function requireStrike(
  strikes: ReadonlyMap<string, PlayerStrikeIntent>,
  sequenceId: number,
  stepIndex: 1 | 2,
): PlayerStrikeIntent {
  const key = strikeKey(sequenceId, stepIndex);
  const strike = strikes.get(key);
  if (!strike) throw new RangeError(`Resolved player event lacks strike intent: ${key}`);
  return strike;
}

function strikeKey(sequenceId: number, stepIndex: 1 | 2): string {
  return `${sequenceId}:${stepIndex}`;
}

function freezeAttack(input: CombatReceiptAttackInput): CombatReceiptAttackInput {
  return Object.freeze({
    ...input,
    lockedFacing: Object.freeze({ ...input.lockedFacing }),
  });
}

function freezeHit(input: CombatReceiptHitInput): CombatReceiptHitInput {
  return Object.freeze({ ...input });
}

function cue(event: CombatAudioEvent, cueToken: string): CombatEventAudioCue {
  return Object.freeze({ event, cueToken });
}

function eventToken(event: CombatEvent, ...parts: readonly (string | number)[]): string {
  return [event.kind, event.encounterId, event.fixedUpdate, ...parts].join(':');
}
