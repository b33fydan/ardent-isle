import type { ChunkCoord, WorldPoint3 } from "../world/types.ts";

export type CombatVec3 = WorldPoint3;

export interface PlanarDirection {
  readonly x: number;
  readonly z: number;
}

export interface HalfOpenVolume3 {
  readonly min: CombatVec3;
  readonly max: CombatVec3;
}

export interface HalfOpenPlanarBounds {
  readonly min: PlanarDirection;
  readonly max: PlanarDirection;
}

export interface CombatFloorCell {
  readonly x: number;
  readonly z: number;
}

export interface GroundedEnemyDefinition {
  readonly id: string;
  readonly spawn: CombatVec3;
  readonly facing: PlanarDirection;
  readonly aggro: Readonly<{
    readonly enter: number;
    readonly retain: number;
  }>;
  readonly attack: Readonly<{
    readonly acquire: number;
    readonly hit: number;
    readonly cancelBeyond: number;
  }>;
  /** Null means this grounded enemy has no ward, socket, or grapple target. */
  readonly grappleSocketHeight: number | null;
}

/** Canonical authored data. The derived digest is stored beside, not inside, it. */
export interface GroundedEncounterCanonicalDefinition {
  readonly id: string;
  readonly title: string;
  readonly ownerChunk: ChunkCoord;
  readonly entryVolume: HalfOpenVolume3;
  readonly floorY: number;
  readonly bodyCenterBounds: HalfOpenPlanarBounds;
  readonly floorCells: readonly CombatFloorCell[];
  readonly reset: CombatVec3;
  readonly enemy: GroundedEnemyDefinition;
}

/** Resident world descriptor: canonical facts plus their immutable derived digest. */
export interface GroundedEncounterDefinition extends GroundedEncounterCanonicalDefinition {
  readonly digest: string;
}

export const ENEMY_PHASES = Object.freeze([
  "Dormant",
  "Alert",
  "Approach",
  "Telegraph",
  "Active",
  "Recovery",
  "Staggered",
  "Defeated",
] as const);

export type EnemyPhase = (typeof ENEMY_PHASES)[number];

export const ENCOUNTER_TIMING = Object.freeze({
  alertUpdates: 18,
  telegraphUpdates: 42,
  activeUpdates: 6,
  activeContactUpdate: 2,
  recoveryUpdates: 28,
  staggeredUpdates: 54,
  wardWindowFirstUpdate: 6,
  wardWindowLastUpdate: 35,
  playerHitstopUpdates: 2,
  interruptHitstopUpdates: 3,
  enemyApproachUnitsPerSecond: 1.6,
});

export interface CombatSocketDefinition {
  readonly kind: "fixed-combat-socket";
  readonly id: string;
  readonly encounterId: string;
  readonly encounterDigest: string;
  readonly enemyId: string;
  readonly digest: string;
  readonly socket: CombatVec3;
  readonly ownerChunk: ChunkCoord;
  readonly maxRange: 7;
  readonly minAimDot: 0.82;
  readonly maximumSocketAbove: 8;
  readonly maximumSocketBelow: 3;
  readonly enabled: true;
  readonly telegraphUpdate: number;
  readonly windowFirstUpdate: 6;
  readonly windowLastUpdate: 35;
}

export interface DirectionalHitVolume {
  readonly origin: CombatVec3;
  readonly facing: PlanarDirection;
  readonly forwardReach: number;
  readonly halfWidth: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface EnemyRuntimeSnapshot {
  readonly id: string;
  readonly phase: EnemyPhase;
  readonly phaseUpdate: number;
  readonly position: CombatVec3;
  readonly facing: PlanarDirection;
  readonly health: number;
  readonly maxHealth: 3;
  readonly attackSequenceId: number;
  readonly contactConsumed: boolean;
  readonly defeated: boolean;
}

export type EncounterPersistenceStatus = "fresh" | "matched" | "quarantined";

export interface EncounterPersistenceSnapshot {
  readonly status: EncounterPersistenceStatus;
  readonly defeated: boolean;
  readonly quarantinedDigest: string | null;
}

export interface GroundedEncounterSnapshot {
  readonly encounterId: string;
  readonly definitionDigest: string;
  readonly active: boolean;
  readonly enemy: EnemyRuntimeSnapshot;
  readonly combatSocket: CombatSocketDefinition | null;
  /** Present only for an encounter explicitly configured for one Beacon pulse. */
  readonly groundingPulseAttempt?: GroundingPulseAttemptSnapshot;
  readonly hitstopRemainingUpdates: number;
  readonly persistence: EncounterPersistenceSnapshot;
  readonly stateDigest: string;
}

export interface EnemyContactThreat {
  readonly sourceId: string;
  readonly sequenceId: number;
  readonly activeUpdate: 2;
  readonly volume: DirectionalHitVolume;
}

/** Immutable pre-player-update truth planned by the encounter. */
export interface CombatThreatSnapshot {
  readonly encounterId: string;
  readonly definitionDigest: string;
  readonly fixedUpdate: number;
  readonly resident: boolean;
  readonly entryEligible: boolean;
  readonly hitstopActive: boolean;
  readonly hitstopRemainingUpdates: number;
  readonly enemy: EnemyRuntimeSnapshot;
  readonly enemyContact: EnemyContactThreat | null;
  readonly combatSocket: CombatSocketDefinition | null;
  /** Present only for an encounter explicitly configured for one Beacon pulse. */
  readonly groundingPulseAttempt?: GroundingPulseAttemptSnapshot;
  readonly stateDigest: string;
}

export interface GroundingPulseAuthority {
  readonly sourceId: string;
  readonly sourceDigest: string;
  readonly sourcePosition: CombatVec3;
  readonly radius: number;
}

export interface GroundingPulseAttemptSnapshot extends GroundingPulseAuthority {
  readonly attemptId: number;
  readonly spent: boolean;
}

/**
 * Closed, pre-phase world intent. It is intentionally separate from PAC-owned
 * player combat intents and must match the controller's immutable authority.
 */
export interface GroundingPulseIntent extends GroundingPulseAuthority {
  readonly kind: "grounding-pulse";
  readonly fixedUpdate: number;
  readonly attemptId: number;
  readonly targetId: string;
  readonly targetDigest: string;
}

export interface PlayerStrikeIntent {
  readonly kind: "player-strike";
  readonly fixedUpdate: number;
  readonly sequenceId: number;
  readonly stepIndex: 1 | 2;
  readonly origin: CombatVec3;
  readonly lockedFacing: PlanarDirection;
}

/** PAC resolution of an encounter-planned contact; it is not an enemy action. */
export interface EnemyContactResolutionIntent {
  readonly kind: "enemy-contact-resolution";
  readonly fixedUpdate: number;
  readonly sourceId: string;
  readonly sequenceId: number;
  readonly outcome: "hit" | "miss" | "invulnerable";
  readonly position: CombatVec3;
  readonly healthBefore: number;
  readonly healthAfter: number;
}

export interface GrappleInterruptIntent {
  readonly kind: "grapple-interrupt";
  readonly fixedUpdate: number;
  readonly attemptId: number;
  readonly targetId: string;
  readonly targetDigest: string;
}

export interface PlayerZeroHealthResetIntent {
  readonly kind: "player-zero-health-reset";
  readonly fixedUpdate: number;
}

export type PlayerCombatIntent =
  | PlayerStrikeIntent
  | EnemyContactResolutionIntent
  | GrappleInterruptIntent
  | PlayerZeroHealthResetIntent;

interface CombatEventBase {
  readonly encounterId: string;
  readonly definitionDigest: string;
  readonly fixedUpdate: number;
}

export interface EncounterAggroEvent extends CombatEventBase {
  readonly kind: "encounter-aggro";
  readonly enemyId: string;
}

export interface EnemyPhaseChangedEvent extends CombatEventBase {
  readonly kind: "enemy-phase-changed";
  readonly enemyId: string;
  readonly from: EnemyPhase;
  readonly to: EnemyPhase;
}

export interface EnemyAttackStartedEvent extends CombatEventBase {
  readonly kind: "enemy-attack-started";
  readonly sourceId: string;
  readonly sequenceId: number;
}

export interface EnemyContactEvent extends CombatEventBase {
  readonly kind: "enemy-contact";
  readonly sourceId: string;
  readonly sequenceId: number;
  readonly outcome: "hit" | "miss" | "invulnerable";
  readonly position: CombatVec3;
  readonly healthBefore: number;
  readonly healthAfter: number;
}

export interface PlayerStrikeMissEvent extends CombatEventBase {
  readonly kind: "player-strike-miss";
  readonly targetId: string;
  readonly sequenceId: number;
  readonly stepIndex: 1 | 2;
  readonly reason: "outside-volume" | "phase-immune" | "hitstun-suppressed";
}

export interface EnemyDamagedEvent extends CombatEventBase {
  readonly kind: "enemy-damaged";
  readonly targetId: string;
  readonly sequenceId: number;
  readonly stepIndex: 1 | 2;
  readonly position: CombatVec3;
  readonly healthBefore: number;
  readonly healthAfter: number;
}

export interface WardBlockEvent extends CombatEventBase {
  readonly kind: "ward-block";
  readonly targetId: string;
  readonly sequenceId: number;
  readonly stepIndex: 1 | 2;
}

export interface GrappleInterruptEvent extends CombatEventBase {
  readonly kind: "grapple-interrupt";
  readonly enemyId: string;
  readonly attemptId: number;
  readonly targetId: string;
  readonly targetDigest: string;
}

export interface GroundingPulseEvent extends CombatEventBase {
  readonly kind: "grounding-pulse";
  readonly attemptId: number;
  readonly sourceId: string;
  readonly sourceDigest: string;
  readonly sourcePosition: CombatVec3;
  readonly radius: number;
  readonly targetId: string;
  readonly targetPosition: CombatVec3;
  readonly healthBefore: number;
  readonly healthAfter: number;
}

export interface EnemyDefeatedEvent extends CombatEventBase {
  readonly kind: "enemy-defeated";
  readonly enemyId: string;
}

export interface EncounterResetEvent extends CombatEventBase {
  readonly kind: "encounter-reset";
  readonly reason: "player-zero-health" | "debug";
}

export interface PersistenceQuarantinedEvent extends CombatEventBase {
  readonly kind: "persistence-quarantined";
  readonly storedDigest: string;
}

export type CombatEvent =
  | EncounterAggroEvent
  | EnemyPhaseChangedEvent
  | EnemyAttackStartedEvent
  | EnemyContactEvent
  | PlayerStrikeMissEvent
  | EnemyDamagedEvent
  | WardBlockEvent
  | GrappleInterruptEvent
  | GroundingPulseEvent
  | EnemyDefeatedEvent
  | EncounterResetEvent
  | PersistenceQuarantinedEvent;

export interface EncounterPersistentState {
  readonly version: 2;
  readonly encounterId: string;
  readonly definitionDigest: string;
  readonly defeated: boolean;
  /** Scalar terminal transform; null when the encounter is undefeated. */
  readonly defeatPositionX: number | null;
  readonly defeatPositionY: number | null;
  readonly defeatPositionZ: number | null;
  readonly defeatFacingX: number | null;
  readonly defeatFacingZ: number | null;
}

export interface EncounterPersistenceLoadResult {
  readonly status: EncounterPersistenceStatus;
  readonly applied: boolean;
  readonly quarantinedDigest: string | null;
}

export interface PlanCombatThreatInput {
  readonly fixedUpdate: number;
  readonly playerPosition: CombatVec3;
  readonly playerActionState: string;
  readonly resident: boolean;
}

export interface CommitEncounterInput {
  readonly threat: CombatThreatSnapshot;
  readonly playerPosition: CombatVec3;
  readonly intents: readonly PlayerCombatIntent[];
  /** At most one external world intent, resolved before all combat/phase work. */
  readonly groundingPulse?: GroundingPulseIntent | null;
}

export interface GroundedEncounterStep {
  readonly snapshot: GroundedEncounterSnapshot;
  readonly events: readonly CombatEvent[];
}
