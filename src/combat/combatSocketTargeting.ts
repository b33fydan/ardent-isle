import {
  createLockedCableFlight,
  testGrappleLineOfSight,
  type GrappleAimWorld,
  type GrappleAnchorRecord,
  type GrappleOccupancy,
  type GrappleSelection,
  type GrappleVec3,
  type LockedCableFlight,
} from "../grapple/index.ts";
import type { CombatSocketDefinition, CombatThreatSnapshot } from "./types.ts";

export const COMBAT_SOCKET_TARGETING_DEFAULTS = Object.freeze({
  maximumHorizontalRange: 7,
  minimumAimDot: 0.82,
  maximumSocketAbove: 8,
  maximumSocketBelow: 3,
  lineOfSightStep: 0.25,
});

export const COMBAT_SOCKET_TARGET_REJECTION_REASONS = Object.freeze([
  "no-window",
  "disabled",
  "target-unavailable",
  "out-of-range",
  "outside-cone",
  "vertical-out-of-range",
  "occluded",
] as const);

export type CombatSocketTargetRejectionReason =
  (typeof COMBAT_SOCKET_TARGET_REJECTION_REASONS)[number];

export type CombatSocketScore = readonly [
  negativeAimDot: number,
  roundedHorizontalDistanceSquared: number,
  stableSocketId: string,
];

export interface CombatSocketTargetDiagnostics {
  readonly resident: boolean;
  readonly windowOpen: boolean;
  readonly sourceMatches: boolean;
  readonly digestMatches: boolean;
  readonly currentSnapshotMatches: boolean;
  readonly aimMagnitude: number;
  readonly aimDot: number;
  readonly horizontalDistance: number;
  readonly horizontalDistanceSquared: number;
  readonly distance: number;
  readonly verticalOffset: number;
  readonly lineOfSightStep: number;
  readonly lineOfSightSamples: number;
  readonly blockedVoxel: Readonly<{ x: number; y: number; z: number }> | null;
}

/**
 * Pure, JSON-safe target truth for the encounter's zero-or-one live ward fact.
 * A null definition deliberately carries no diagnostics from a previous window.
 */
export interface CombatSocketEvaluation {
  readonly definition: CombatSocketDefinition | null;
  readonly targetId: string | null;
  readonly targetDigest: string | null;
  readonly eligible: boolean;
  readonly rejectionReasons: readonly CombatSocketTargetRejectionReason[];
  readonly score: CombatSocketScore | null;
  readonly diagnostics: CombatSocketTargetDiagnostics | null;
}

export interface EvaluateCombatSocketTargetInput {
  readonly playerChest: GrappleVec3;
  readonly aimWorld: GrappleAimWorld;
  readonly occupancy: GrappleOccupancy;
  readonly encounter: CombatThreatSnapshot;
}

export type ActionGrappleTarget =
  | { readonly kind: "fixed-anchor"; readonly record: GrappleAnchorRecord }
  | { readonly kind: "fixed-combat-socket"; readonly definition: CombatSocketDefinition };

export interface CombatSocketSelection {
  readonly kind: "fixed-combat-socket";
  readonly definition: CombatSocketDefinition;
  readonly evaluation: CombatSocketEvaluation;
}

export type CombinedGrappleSelection = GrappleSelection | CombatSocketSelection;

export interface LockedCombatCable {
  readonly kind: "fixed-combat-socket";
  readonly targetId: string;
  readonly targetDigest: string;
  readonly encounterId: string;
  readonly encounterDigest: string;
  readonly enemyId: string;
  readonly socket: GrappleVec3;
  readonly flight: LockedCableFlight;
}

export interface CreateLockedCombatCableInput {
  readonly evaluation: CombatSocketEvaluation;
  readonly start: GrappleVec3;
  readonly speed?: number;
}

export const COMBAT_SOCKET_REVALIDATION_FAILURE_REASONS = Object.freeze([
  "none",
  "target-unavailable",
  "occluded",
] as const);

export type CombatSocketRevalidationFailureReason =
  (typeof COMBAT_SOCKET_REVALIDATION_FAILURE_REASONS)[number];

export interface CombatSocketRevalidation {
  readonly failureReason: CombatSocketRevalidationFailureReason;
  readonly lineOfSightSamples: number;
  readonly blockedVoxel: Readonly<{ x: number; y: number; z: number }> | null;
}

export interface RevalidateLockedCombatCableInput {
  readonly lock: LockedCombatCable;
  readonly playerChest: GrappleVec3;
  readonly occupancy: GrappleOccupancy;
  readonly encounter: CombatThreatSnapshot;
}

function finite(label: string, value: number): number {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite, received ${value}`);
  return Object.is(value, -0) ? 0 : value;
}

function point(label: string, value: GrappleVec3): GrappleVec3 {
  return Object.freeze({
    x: finite(`${label}.x`, value.x),
    y: finite(`${label}.y`, value.y),
    z: finite(`${label}.z`, value.z),
  });
}

function cloneCombatSocket(source: CombatSocketDefinition): CombatSocketDefinition {
  return Object.freeze({
    kind: source.kind,
    id: source.id,
    encounterId: source.encounterId,
    encounterDigest: source.encounterDigest,
    enemyId: source.enemyId,
    digest: source.digest,
    socket: point("Combat socket", source.socket),
    ownerChunk: Object.freeze({
      x: finite("Combat socket ownerChunk.x", source.ownerChunk.x),
      z: finite("Combat socket ownerChunk.z", source.ownerChunk.z),
    }),
    maxRange: source.maxRange,
    minAimDot: source.minAimDot,
    maximumSocketAbove: source.maximumSocketAbove,
    maximumSocketBelow: source.maximumSocketBelow,
    enabled: source.enabled,
    telegraphUpdate: finite("Combat socket telegraphUpdate", source.telegraphUpdate),
    windowFirstUpdate: source.windowFirstUpdate,
    windowLastUpdate: source.windowLastUpdate,
  });
}

function exactSocketDescriptor(socket: CombatSocketDefinition): boolean {
  return (
    socket.kind === "fixed-combat-socket"
    && socket.maxRange === COMBAT_SOCKET_TARGETING_DEFAULTS.maximumHorizontalRange
    && socket.minAimDot === COMBAT_SOCKET_TARGETING_DEFAULTS.minimumAimDot
    && socket.maximumSocketAbove === COMBAT_SOCKET_TARGETING_DEFAULTS.maximumSocketAbove
    && socket.maximumSocketBelow === COMBAT_SOCKET_TARGETING_DEFAULTS.maximumSocketBelow
    && socket.windowFirstUpdate === 6
    && socket.windowLastUpdate === 35
    && Number.isInteger(socket.ownerChunk.x)
    && Number.isInteger(socket.ownerChunk.z)
  );
}

function sourceMatches(
  socket: CombatSocketDefinition,
  encounter: CombatThreatSnapshot,
): boolean {
  return (
    socket.encounterId === encounter.encounterId
    && socket.enemyId === encounter.enemy.id
    && socket.id === `${encounter.enemy.id}:ward`
  );
}

function digestMatches(
  socket: CombatSocketDefinition,
  encounter: CombatThreatSnapshot,
): boolean {
  return (
    socket.encounterDigest === encounter.definitionDigest
    && socket.digest.trim().length > 0
  );
}

function windowIsOpen(
  socket: CombatSocketDefinition,
  encounter: CombatThreatSnapshot,
): boolean {
  return (
    encounter.enemy.phase === "Telegraph"
    && socket.telegraphUpdate === encounter.enemy.phaseUpdate
    && socket.telegraphUpdate >= socket.windowFirstUpdate
    && socket.telegraphUpdate <= socket.windowLastUpdate
  );
}

function currentSnapshotMatches(
  socket: CombatSocketDefinition,
  encounter: CombatThreatSnapshot,
): boolean {
  return (
    exactSocketDescriptor(socket)
    && windowIsOpen(socket, encounter)
    && encounter.enemy.health > 0
    && !encounter.enemy.defeated
    && socket.socket.x === encounter.enemy.position.x
    && socket.socket.z === encounter.enemy.position.z
  );
}

function samePoint(a: GrappleVec3, b: GrappleVec3): boolean {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

function freezeRevalidation(
  failureReason: CombatSocketRevalidationFailureReason,
  lineOfSightSamples = 0,
  blockedVoxel: Readonly<{ x: number; y: number; z: number }> | null = null,
): CombatSocketRevalidation {
  return Object.freeze({ failureReason, lineOfSightSamples, blockedVoxel });
}

export function evaluateCombatSocketTarget(
  input: EvaluateCombatSocketTargetInput,
): CombatSocketEvaluation {
  const playerChest = point("Player chest", input.playerChest);
  const aimX = finite("Combat aim x", input.aimWorld.x);
  const aimZ = finite("Combat aim z", input.aimWorld.z);
  const socketFact = input.encounter.combatSocket;

  if (socketFact === null) {
    return Object.freeze({
      definition: null,
      targetId: null,
      targetDigest: null,
      eligible: false,
      rejectionReasons: Object.freeze(["no-window" as const]),
      score: null,
      diagnostics: null,
    });
  }

  const definition = cloneCombatSocket(socketFact);
  const dx = definition.socket.x - playerChest.x;
  const dy = definition.socket.y - playerChest.y;
  const dz = definition.socket.z - playerChest.z;
  const horizontalDistanceSquared = dx * dx + dz * dz;
  const horizontalDistance = Math.sqrt(horizontalDistanceSquared);
  const distance = Math.hypot(dx, dy, dz);
  const aimMagnitude = Math.hypot(aimX, aimZ);
  const aimDot = aimMagnitude > 0 && horizontalDistance > 0
    ? (dx * aimX + dz * aimZ) / (horizontalDistance * aimMagnitude)
    : -1;
  const resident = input.encounter.resident === true;
  const matchingSource = sourceMatches(definition, input.encounter);
  const matchingDigest = digestMatches(definition, input.encounter);
  const openWindow = windowIsOpen(definition, input.encounter);
  const matchingSnapshot = currentSnapshotMatches(definition, input.encounter);
  const lineOfSight = testGrappleLineOfSight(
    playerChest,
    definition.socket,
    input.occupancy,
    COMBAT_SOCKET_TARGETING_DEFAULTS.lineOfSightStep,
  );
  const rejectionReasons: CombatSocketTargetRejectionReason[] = [];

  if (!definition.enabled) rejectionReasons.push("disabled");
  if (!resident || !matchingSource || !matchingDigest || !matchingSnapshot) {
    rejectionReasons.push("target-unavailable");
  }
  if (horizontalDistance > COMBAT_SOCKET_TARGETING_DEFAULTS.maximumHorizontalRange) {
    rejectionReasons.push("out-of-range");
  }
  if (aimDot < COMBAT_SOCKET_TARGETING_DEFAULTS.minimumAimDot) {
    rejectionReasons.push("outside-cone");
  }
  if (
    dy > COMBAT_SOCKET_TARGETING_DEFAULTS.maximumSocketAbove
    || dy < -COMBAT_SOCKET_TARGETING_DEFAULTS.maximumSocketBelow
  ) {
    rejectionReasons.push("vertical-out-of-range");
  }
  if (!lineOfSight.clear) rejectionReasons.push("occluded");

  const score: CombatSocketScore = Object.freeze([
    -Math.round(aimDot * 10_000),
    Math.round(horizontalDistanceSquared * 100),
    definition.id,
  ]);
  const diagnostics: CombatSocketTargetDiagnostics = Object.freeze({
    resident,
    windowOpen: openWindow,
    sourceMatches: matchingSource,
    digestMatches: matchingDigest,
    currentSnapshotMatches: matchingSnapshot,
    aimMagnitude,
    aimDot,
    horizontalDistance,
    horizontalDistanceSquared,
    distance,
    verticalOffset: dy,
    lineOfSightStep: COMBAT_SOCKET_TARGETING_DEFAULTS.lineOfSightStep,
    lineOfSightSamples: lineOfSight.sampleCount,
    blockedVoxel: lineOfSight.blockedVoxel,
  });

  return Object.freeze({
    definition,
    targetId: definition.id,
    targetDigest: definition.digest,
    eligible: rejectionReasons.length === 0,
    rejectionReasons: Object.freeze(rejectionReasons),
    score,
    diagnostics,
  });
}

/**
 * Combat priority is categorical, not a score comparison. The exact fixed
 * selection object is returned whenever combat is not currently eligible.
 */
export function arbitrateGrappleTarget(
  fixedSelection: GrappleSelection,
  combatEvaluation: CombatSocketEvaluation,
): CombinedGrappleSelection {
  if (
    !combatEvaluation.eligible
    || combatEvaluation.definition === null
    || combatEvaluation.diagnostics === null
    || !combatEvaluation.diagnostics.windowOpen
    || !combatEvaluation.diagnostics.currentSnapshotMatches
    || combatEvaluation.rejectionReasons.length !== 0
  ) {
    return fixedSelection;
  }
  return Object.freeze({
    kind: "fixed-combat-socket" as const,
    definition: combatEvaluation.definition,
    evaluation: combatEvaluation,
  });
}

export function createLockedCombatCable(
  input: CreateLockedCombatCableInput,
): LockedCombatCable {
  const evaluation = input.evaluation;
  const definition = evaluation.definition;
  if (
    !evaluation.eligible
    || definition === null
    || evaluation.diagnostics === null
    || !evaluation.diagnostics.windowOpen
    || !evaluation.diagnostics.currentSnapshotMatches
    || evaluation.rejectionReasons.length !== 0
  ) {
    throw new RangeError("Combat cable requires an eligible current-window evaluation");
  }
  const flight = createLockedCableFlight({
    targetId: definition.id,
    start: input.start,
    socket: definition.socket,
    ...(input.speed === undefined ? {} : { speed: input.speed }),
  });
  return Object.freeze({
    kind: "fixed-combat-socket" as const,
    targetId: definition.id,
    targetDigest: definition.digest,
    encounterId: definition.encounterId,
    encounterDigest: definition.encounterDigest,
    enemyId: definition.enemyId,
    socket: flight.socket,
    flight,
  });
}

/** Revalidates only the immutable lock. It performs no selection or retarget. */
export function revalidateLockedCombatCable(
  input: RevalidateLockedCombatCableInput,
): CombatSocketRevalidation {
  const current = input.encounter.combatSocket;
  if (
    current === null
    || !input.encounter.resident
    || !current.enabled
    || !sourceMatches(current, input.encounter)
    || !digestMatches(current, input.encounter)
    || !currentSnapshotMatches(current, input.encounter)
    || current.id !== input.lock.targetId
    || current.digest !== input.lock.targetDigest
    || current.encounterId !== input.lock.encounterId
    || current.encounterDigest !== input.lock.encounterDigest
    || current.enemyId !== input.lock.enemyId
    || !samePoint(current.socket, input.lock.socket)
  ) {
    return freezeRevalidation("target-unavailable");
  }

  const playerChest = point("Player chest", input.playerChest);
  const lineOfSight = testGrappleLineOfSight(
    playerChest,
    input.lock.socket,
    input.occupancy,
    COMBAT_SOCKET_TARGETING_DEFAULTS.lineOfSightStep,
  );
  return lineOfSight.clear
    ? freezeRevalidation("none", lineOfSight.sampleCount)
    : freezeRevalidation("occluded", lineOfSight.sampleCount, lineOfSight.blockedVoxel);
}
