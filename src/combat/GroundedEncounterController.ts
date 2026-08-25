import { hashString } from "../world/hash.ts";
import {
  createEnemyStrikeHitVolume,
  createPlayerStrikeHitVolume,
  intersectsDirectionalHitVolume,
  normalizePlanarDirection,
} from "./hitVolumes.ts";
import {
  ENCOUNTER_TIMING,
  type CombatEvent,
  type CombatSocketDefinition,
  type CombatThreatSnapshot,
  type CombatVec3,
  type CommitEncounterInput,
  type EncounterPersistenceLoadResult,
  type EncounterPersistenceSnapshot,
  type EncounterPersistenceStatus,
  type EncounterPersistentState,
  type EnemyContactResolutionIntent,
  type EnemyContactThreat,
  type EnemyPhase,
  type EnemyRuntimeSnapshot,
  type GroundedEncounterDefinition,
  type GroundedEncounterSnapshot,
  type GroundedEncounterStep,
  type GroundingPulseAttemptSnapshot,
  type GroundingPulseAuthority,
  type GroundingPulseIntent,
  type PlanarDirection,
  type PlanCombatThreatInput,
  type PlayerCombatIntent,
  type PlayerStrikeIntent,
} from "./types.ts";

const FIXED_SECONDS = 1 / 60;
const MAX_RESOLVED_STRIKE_KEYS = 32;
const VULNERABLE_PHASES: ReadonlySet<EnemyPhase> = new Set([
  "Alert",
  "Approach",
  "Active",
  "Recovery",
  "Staggered",
]);

function finite(label: string, value: number): number {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite`);
  return value;
}

function fixedUpdate(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError("Combat fixedUpdate must be a nonnegative safe integer");
  }
  return value;
}

function point(value: CombatVec3): CombatVec3 {
  return Object.freeze({
    x: finite("Combat point x", value.x),
    y: finite("Combat point y", value.y),
    z: finite("Combat point z", value.z),
  });
}

function direction(value: PlanarDirection): PlanarDirection {
  return normalizePlanarDirection(value);
}

function distancePlanar(left: CombatVec3, right: CombatVec3): number {
  return Math.hypot(right.x - left.x, right.z - left.z);
}

function samePoint(left: CombatVec3, right: CombatVec3): boolean {
  return left.x === right.x && left.y === right.y && left.z === right.z;
}

function containsHalfOpen(
  value: CombatVec3,
  volume: GroundedEncounterDefinition["entryVolume"],
): boolean {
  return (
    Number.isFinite(value.x)
    && Number.isFinite(value.y)
    && Number.isFinite(value.z)
    && value.x >= volume.min.x
    && value.x < volume.max.x
    && value.y >= volume.min.y
    && value.y < volume.max.y
    && value.z >= volume.min.z
    && value.z < volume.max.z
  );
}

function eventBase(
  definition: GroundedEncounterDefinition,
  update: number,
): Readonly<{
  encounterId: string;
  definitionDigest: string;
  fixedUpdate: number;
}> {
  return {
    encounterId: definition.id,
    definitionDigest: definition.digest,
    fixedUpdate: update,
  };
}

function freezeEvents(events: CombatEvent[]): readonly CombatEvent[] {
  return Object.freeze(events.map((event) => Object.freeze(event)));
}

function validateDefinition(definition: GroundedEncounterDefinition): void {
  if (!definition.id.trim()) throw new TypeError("Encounter ID cannot be empty");
  if (!definition.digest.trim()) throw new TypeError("Encounter digest cannot be empty");
  if (definition.enemy.spawn.y !== definition.floorY) {
    throw new RangeError("Enemy spawn must be on the authored encounter floor");
  }
  if (definition.enemy.attack.hit > definition.enemy.attack.acquire) {
    throw new RangeError("Enemy hit range cannot exceed acquire range");
  }
  if (definition.enemy.attack.acquire > definition.enemy.attack.cancelBeyond) {
    throw new RangeError("Enemy acquire range cannot exceed cancel range");
  }
  if (
    definition.enemy.grappleSocketHeight !== null
    && (!Number.isFinite(definition.enemy.grappleSocketHeight)
      || definition.enemy.grappleSocketHeight < 0)
  ) {
    throw new RangeError("Enemy grapple socket height must be null or finite and nonnegative");
  }
  direction(definition.enemy.facing);
}

function socketDigest(definition: GroundedEncounterDefinition): string {
  if (definition.enemy.grappleSocketHeight === null) {
    throw new TypeError("An enemy without a grapple socket has no socket digest");
  }
  const canonical = {
    id: `${definition.enemy.id}:ward`,
    encounterId: definition.id,
    encounterDigest: definition.digest,
    enemyId: definition.enemy.id,
    ownerChunk: definition.ownerChunk,
    socketHeight: definition.enemy.grappleSocketHeight,
    maxRange: 7,
    minAimDot: 0.82,
    maximumSocketAbove: 8,
    maximumSocketBelow: 3,
    windowFirstUpdate: ENCOUNTER_TIMING.wardWindowFirstUpdate,
    windowLastUpdate: ENCOUNTER_TIMING.wardWindowLastUpdate,
  };
  return `combat-socket-v1:${hashString(JSON.stringify(canonical)).toString(16).padStart(8, "0")}`;
}

function validateGroundingPulseAuthority(
  authority: GroundingPulseAuthority,
): GroundingPulseAuthority {
  if (!authority.sourceId.trim()) throw new TypeError("Grounding pulse source ID cannot be empty");
  if (!authority.sourceDigest.trim()) {
    throw new TypeError("Grounding pulse source digest cannot be empty");
  }
  if (!Number.isFinite(authority.radius) || authority.radius <= 0) {
    throw new RangeError("Grounding pulse radius must be finite and positive");
  }
  return Object.freeze({
    sourceId: authority.sourceId,
    sourceDigest: authority.sourceDigest,
    sourcePosition: point(authority.sourcePosition),
    radius: authority.radius,
  });
}

function strikeKey(intent: PlayerStrikeIntent): string {
  return `${intent.sequenceId}:${intent.stepIndex}`;
}

export function resolveEnemyContactThreat(
  threat: CombatThreatSnapshot,
  playerPosition: CombatVec3,
  playerInvulnerable: boolean,
  playerHealth: number,
): EnemyContactResolutionIntent {
  const contact = threat.enemyContact;
  if (contact === null) throw new RangeError("Combat threat has no enemy contact to resolve");
  if (!Number.isInteger(playerHealth) || playerHealth < 0 || playerHealth > 3) {
    throw new RangeError("Player health must be an integer from zero through three");
  }
  const inVolume = intersectsDirectionalHitVolume(contact.volume, playerPosition);
  const outcome = !inVolume ? "miss" : playerInvulnerable ? "invulnerable" : "hit";
  return Object.freeze({
    kind: "enemy-contact-resolution" as const,
    fixedUpdate: threat.fixedUpdate,
    sourceId: contact.sourceId,
    sequenceId: contact.sequenceId,
    outcome,
    position: point(playerPosition),
    healthBefore: playerHealth,
    healthAfter: outcome === "hit" ? Math.max(0, playerHealth - 1) : playerHealth,
  });
}

/** Pure fixed-update authority for the one authored Slice 2B enemy. */
export class GroundedEncounterController {
  private phase: EnemyPhase = "Dormant";
  private phaseUpdate = 0;
  private position: CombatVec3;
  private facing: PlanarDirection;
  private health = 3;
  private attackSequenceId = 0;
  private contactConsumed = false;
  private hitstopRemainingUpdates = 0;
  private persistenceStatus: EncounterPersistenceStatus = "fresh";
  private quarantinedDigest: string | null = null;
  private pendingQuarantinedDigest: string | null = null;
  private lastCommittedFixedUpdate = -1;
  private readonly resolvedStrikeKeys: string[] = [];
  private readonly resolvedStrikeKeySet = new Set<string>();
  private readonly definition: GroundedEncounterDefinition;
  private readonly immutableSocketDigest: string | null;
  private readonly groundingPulseAuthority: GroundingPulseAuthority | null;
  private groundingPulseAttemptId: number | null;
  private groundingPulseSpent = false;

  constructor(
    definition: GroundedEncounterDefinition,
    persistedState: EncounterPersistentState | null = null,
    groundingPulseAuthority: GroundingPulseAuthority | null = null,
  ) {
    validateDefinition(definition);
    this.definition = definition;
    this.position = point(definition.enemy.spawn);
    this.facing = direction(definition.enemy.facing);
    this.immutableSocketDigest = definition.enemy.grappleSocketHeight === null
      ? null
      : socketDigest(definition);
    this.groundingPulseAuthority = groundingPulseAuthority === null
      ? null
      : validateGroundingPulseAuthority(groundingPulseAuthority);
    if (this.groundingPulseAuthority !== null && definition.enemy.grappleSocketHeight !== null) {
      throw new TypeError("A warded encounter cannot also accept a Grounding Beacon pulse");
    }
    this.groundingPulseAttemptId = this.groundingPulseAuthority === null ? null : 1;
    if (persistedState !== null) this.loadPersistentState(persistedState);
  }

  planThreat(input: PlanCombatThreatInput): CombatThreatSnapshot {
    const update = fixedUpdate(input.fixedUpdate);
    const playerPosition = point(input.playerPosition);
    const resident = input.resident === true;
    const enemy = this.enemySnapshot();
    const hitstopActive = this.hitstopRemainingUpdates > 0;
    const contact = resident && !hitstopActive && this.isContactUpdate()
      ? this.enemyContactThreat()
      : null;
    const combatSocket = this.combatSocket(resident);
    const groundingPulseAttempt = this.groundingPulseAttemptSnapshot();
    return Object.freeze({
      encounterId: this.definition.id,
      definitionDigest: this.definition.digest,
      fixedUpdate: update,
      resident,
      entryEligible: (
        resident
        && this.phase === "Dormant"
        && input.playerActionState === "Grounded"
        && containsHalfOpen(playerPosition, this.definition.entryVolume)
      ),
      hitstopActive,
      hitstopRemainingUpdates: this.hitstopRemainingUpdates,
      enemy,
      enemyContact: contact,
      combatSocket,
      ...(groundingPulseAttempt === null
        ? {}
        : { groundingPulseAttempt }),
      stateDigest: this.stateDigest(),
    });
  }

  commit(input: CommitEncounterInput): GroundedEncounterStep {
    this.validateThreat(input.threat);
    const update = input.threat.fixedUpdate;
    if (update <= this.lastCommittedFixedUpdate) {
      throw new RangeError("Combat threat is stale or was already committed");
    }
    const playerPosition = point(input.playerPosition);
    const intents = Object.freeze([...input.intents]);
    for (const intent of intents) {
      if (fixedUpdate(intent.fixedUpdate) !== update) {
        throw new RangeError("Every combat intent must belong to the planned fixed update");
      }
    }
    const groundingPulse = input.groundingPulse ?? null;
    if (groundingPulse !== null && fixedUpdate(groundingPulse.fixedUpdate) !== update) {
      throw new RangeError("Grounding pulse intent must belong to the planned fixed update");
    }

    const events: CombatEvent[] = [];
    this.lastCommittedFixedUpdate = update;
    this.flushPersistenceQuarantine(update, events);

    const resetIntent = intents.find((intent) => intent.kind === "player-zero-health-reset");
    if (resetIntent) {
      if (groundingPulse !== null) {
        throw new RangeError("A Grounding pulse cannot commit on an encounter reset update");
      }
      const from = this.phase;
      this.resetState("Alert");
      this.rearmGroundingPulseAttempt();
      if (from !== "Alert") {
        events.push(Object.freeze({
          ...eventBase(this.definition, update),
          kind: "enemy-phase-changed" as const,
          enemyId: this.definition.enemy.id,
          from,
          to: "Alert" as const,
        }));
      }
      events.push(Object.freeze({
        ...eventBase(this.definition, update),
        kind: "encounter-reset" as const,
        reason: "player-zero-health" as const,
      }));
      return this.step(events, input.threat.resident);
    }

    if (!input.threat.resident) {
      if (intents.length > 0 || groundingPulse !== null) {
        throw new RangeError("A nonresident encounter cannot accept combat or pulse intents");
      }
      return this.step(events, false);
    }

    if (input.threat.hitstopActive) {
      if (intents.length > 0 || groundingPulse !== null) {
        throw new RangeError("Combat or pulse intents cannot start while encounter hitstop is active");
      }
      this.hitstopRemainingUpdates = Math.max(0, this.hitstopRemainingUpdates - 1);
      return this.step(events, true);
    }

    let transitioned = false;
    if (input.threat.entryEligible && this.phase === "Dormant") {
      events.push(Object.freeze({
        ...eventBase(this.definition, update),
        kind: "encounter-aggro" as const,
        enemyId: this.definition.enemy.id,
      }));
      this.enterPhase("Alert", update, events);
      transitioned = true;
    }

    // A validated world pulse owns the pre-phase slot: it resolves before
    // contact, grapple interrupt, outgoing strikes, and enemy advancement.
    if (groundingPulse !== null) {
      this.commitGroundingPulse(input.threat, groundingPulse, update, events);
      transitioned = true;
    }

    const contactOutcome = this.commitEnemyContact(input.threat, intents, update, events);
    const outgoingSuppressed = contactOutcome === "hit";

    let interruptCommitted = false;
    if (!outgoingSuppressed) {
      const interrupts = intents.filter((intent) => intent.kind === "grapple-interrupt");
      if (interrupts.length > 1) {
        throw new RangeError("At most one grapple interrupt may commit per fixed update");
      }
      const interrupt = interrupts[0];
      const socket = input.threat.combatSocket;
      if (
        interrupt
        && socket
        && interrupt.targetId === socket.id
        && interrupt.targetDigest === socket.digest
        && this.phase === "Telegraph"
      ) {
        events.push(Object.freeze({
          ...eventBase(this.definition, update),
          kind: "grapple-interrupt" as const,
          enemyId: this.definition.enemy.id,
          attemptId: interrupt.attemptId,
          targetId: interrupt.targetId,
          targetDigest: interrupt.targetDigest,
        }));
        this.enterPhase("Staggered", update, events);
        this.hitstopRemainingUpdates = ENCOUNTER_TIMING.interruptHitstopUpdates;
        interruptCommitted = true;
        transitioned = true;
      }
    }

    const strikes = intents.filter((intent) => intent.kind === "player-strike");
    for (const strike of strikes) {
      if (outgoingSuppressed) {
        events.push(Object.freeze({
          ...eventBase(this.definition, update),
          kind: "player-strike-miss" as const,
          targetId: this.definition.enemy.id,
          sequenceId: strike.sequenceId,
          stepIndex: strike.stepIndex,
          reason: "hitstun-suppressed" as const,
        }));
        continue;
      }
      if (interruptCommitted || this.hitstopRemainingUpdates > 0) break;
      const outcome = this.commitPlayerStrike(strike, update, events);
      if (outcome === "damaged" || outcome === "defeated") transitioned = true;
      if (outcome === "damaged") break;
    }

    if (!transitioned && this.phase !== "Defeated") {
      this.advancePhase(playerPosition, update, events);
    }
    return this.step(events, true);
  }

  snapshot(resident = true): GroundedEncounterSnapshot {
    const persistence: EncounterPersistenceSnapshot = Object.freeze({
      status: this.persistenceStatus,
      defeated: this.phase === "Defeated",
      quarantinedDigest: this.quarantinedDigest,
    });
    const groundingPulseAttempt = this.groundingPulseAttemptSnapshot();
    return Object.freeze({
      encounterId: this.definition.id,
      definitionDigest: this.definition.digest,
      active: this.phase !== "Dormant" && this.phase !== "Defeated",
      enemy: this.enemySnapshot(),
      combatSocket: this.combatSocket(resident),
      ...(groundingPulseAttempt === null
        ? {}
        : { groundingPulseAttempt }),
      hitstopRemainingUpdates: this.hitstopRemainingUpdates,
      persistence,
      stateDigest: this.stateDigest(),
    });
  }

  resetForRetry(
    update: number,
    reason: "player-zero-health" | "debug" = "player-zero-health",
  ): GroundedEncounterStep {
    const validatedUpdate = fixedUpdate(update);
    if (validatedUpdate <= this.lastCommittedFixedUpdate) {
      throw new RangeError("Encounter reset fixedUpdate must advance monotonically");
    }
    this.lastCommittedFixedUpdate = validatedUpdate;
    const events: CombatEvent[] = [];
    const from = this.phase;
    this.resetState("Alert");
    this.rearmGroundingPulseAttempt();
    if (from !== "Alert") {
      events.push(Object.freeze({
        ...eventBase(this.definition, validatedUpdate),
        kind: "enemy-phase-changed" as const,
        enemyId: this.definition.enemy.id,
        from,
        to: "Alert" as const,
      }));
    }
    events.push(Object.freeze({
      ...eventBase(this.definition, validatedUpdate),
      kind: "encounter-reset" as const,
      reason,
    }));
    return this.step(events, true);
  }

  exportPersistentState(): EncounterPersistentState {
    const defeated = this.phase === "Defeated";
    return Object.freeze({
      version: 2 as const,
      encounterId: this.definition.id,
      definitionDigest: this.definition.digest,
      defeated,
      defeatPositionX: defeated ? this.position.x : null,
      defeatPositionY: defeated ? this.position.y : null,
      defeatPositionZ: defeated ? this.position.z : null,
      defeatFacingX: defeated ? this.facing.x : null,
      defeatFacingZ: defeated ? this.facing.z : null,
    });
  }

  loadPersistentState(
    state: EncounterPersistentState | null,
  ): EncounterPersistenceLoadResult {
    if (state === null) {
      this.persistenceStatus = "fresh";
      this.quarantinedDigest = null;
      this.pendingQuarantinedDigest = null;
      return Object.freeze({ status: "fresh", applied: false, quarantinedDigest: null });
    }
    if (state.version !== 2 || state.encounterId !== this.definition.id) {
      throw new RangeError("Persistent encounter state belongs to another schema or encounter");
    }
    if (state.definitionDigest !== this.definition.digest) {
      this.resetState("Dormant");
      this.persistenceStatus = "quarantined";
      this.quarantinedDigest = state.definitionDigest;
      this.pendingQuarantinedDigest = state.definitionDigest;
      return Object.freeze({
        status: "quarantined" as const,
        applied: false,
        quarantinedDigest: state.definitionDigest,
      });
    }

    if (state.defeated) {
      const terminalTransform = this.validatePersistentDefeatTransform(state);
      this.canonicalizeDefeatedState(
        terminalTransform.position,
        terminalTransform.facing,
        0,
      );
    } else {
      if (
        state.defeatPositionX !== null
        || state.defeatPositionY !== null
        || state.defeatPositionZ !== null
        || state.defeatFacingX !== null
        || state.defeatFacingZ !== null
      ) {
        throw new RangeError("Undefeated persistence cannot carry a terminal transform");
      }
      this.resetState("Dormant");
    }
    this.persistenceStatus = "matched";
    this.quarantinedDigest = null;
    this.pendingQuarantinedDigest = null;
    return Object.freeze({ status: "matched", applied: true, quarantinedDigest: null });
  }

  private enemySnapshot(): EnemyRuntimeSnapshot {
    return Object.freeze({
      id: this.definition.enemy.id,
      phase: this.phase,
      phaseUpdate: this.phaseUpdate,
      position: point(this.position),
      facing: Object.freeze({ ...this.facing }),
      health: this.health,
      maxHealth: 3 as const,
      attackSequenceId: this.attackSequenceId,
      contactConsumed: this.contactConsumed,
      defeated: this.phase === "Defeated",
    });
  }

  private combatSocket(resident: boolean): CombatSocketDefinition | null {
    const socketHeight = this.definition.enemy.grappleSocketHeight;
    if (
      !resident
      || socketHeight === null
      || this.immutableSocketDigest === null
      || this.phase !== "Telegraph"
      || this.phaseUpdate < ENCOUNTER_TIMING.wardWindowFirstUpdate
      || this.phaseUpdate > ENCOUNTER_TIMING.wardWindowLastUpdate
      || this.health <= 0
    ) {
      return null;
    }
    return Object.freeze({
      kind: "fixed-combat-socket" as const,
      id: `${this.definition.enemy.id}:ward`,
      encounterId: this.definition.id,
      encounterDigest: this.definition.digest,
      enemyId: this.definition.enemy.id,
      digest: this.immutableSocketDigest,
      socket: Object.freeze({
        x: this.position.x,
        y: this.position.y + socketHeight,
        z: this.position.z,
      }),
      ownerChunk: Object.freeze({ ...this.definition.ownerChunk }),
      maxRange: 7 as const,
      minAimDot: 0.82 as const,
      maximumSocketAbove: 8 as const,
      maximumSocketBelow: 3 as const,
      enabled: true as const,
      telegraphUpdate: this.phaseUpdate,
      windowFirstUpdate: 6 as const,
      windowLastUpdate: 35 as const,
    });
  }

  private enemyContactThreat(): EnemyContactThreat {
    return Object.freeze({
      sourceId: this.definition.enemy.id,
      sequenceId: this.attackSequenceId,
      activeUpdate: 2 as const,
      volume: createEnemyStrikeHitVolume(this.position, this.facing),
    });
  }

  private commitGroundingPulse(
    threat: CombatThreatSnapshot,
    intent: GroundingPulseIntent,
    update: number,
    events: CombatEvent[],
  ): void {
    const authority = this.groundingPulseAuthority;
    const attemptId = this.groundingPulseAttemptId;
    const plannedAttempt = threat.groundingPulseAttempt;
    if (authority === null || attemptId === null || plannedAttempt === undefined) {
      throw new RangeError("This encounter does not accept a Grounding Beacon pulse");
    }
    if (!Number.isSafeInteger(intent.attemptId) || intent.attemptId < 1) {
      throw new RangeError("Grounding pulse attempt ID must be a positive safe integer");
    }
    if (
      intent.attemptId !== attemptId
      || plannedAttempt.attemptId !== attemptId
      || plannedAttempt.spent !== this.groundingPulseSpent
    ) {
      throw new RangeError("Grounding pulse attempt does not match current encounter attempt truth");
    }
    if (this.groundingPulseSpent) {
      throw new RangeError("Grounding pulse was already spent for this encounter attempt");
    }
    if (
      intent.sourceId !== authority.sourceId
      || intent.sourceDigest !== authority.sourceDigest
      || intent.radius !== authority.radius
      || !samePoint(intent.sourcePosition, authority.sourcePosition)
    ) {
      throw new RangeError("Grounding pulse source does not match immutable Beacon authority");
    }
    if (
      intent.targetId !== this.definition.enemy.id
      || intent.targetDigest !== this.definition.digest
      || threat.enemy.id !== this.definition.enemy.id
    ) {
      throw new RangeError("Grounding pulse target does not match immutable encounter truth");
    }
    if (
      (threat.enemy.phase !== "Approach" && threat.enemy.phase !== "Telegraph")
      || threat.enemy.phase !== this.phase
      || threat.enemyContact !== null
      || threat.combatSocket !== null
    ) {
      throw new RangeError("Grounding pulse is legal only during an unwarded Approach or Telegraph");
    }
    if (distancePlanar(authority.sourcePosition, this.position) > authority.radius) {
      throw new RangeError("Grounding pulse target is outside the authored Beacon radius");
    }

    const health = this.health;
    const targetPosition = point(this.position);
    this.groundingPulseSpent = true;
    events.push(Object.freeze({
      ...eventBase(this.definition, update),
      kind: "grounding-pulse" as const,
      attemptId,
      sourceId: authority.sourceId,
      sourceDigest: authority.sourceDigest,
      sourcePosition: point(authority.sourcePosition),
      radius: authority.radius,
      targetId: this.definition.enemy.id,
      targetPosition,
      healthBefore: health,
      healthAfter: health,
    }));
    this.enterPhase("Staggered", update, events);
  }

  private isContactUpdate(): boolean {
    return (
      this.phase === "Active"
      && this.phaseUpdate === ENCOUNTER_TIMING.activeContactUpdate
      && !this.contactConsumed
    );
  }

  private commitEnemyContact(
    threat: CombatThreatSnapshot,
    intents: readonly PlayerCombatIntent[],
    update: number,
    events: CombatEvent[],
  ): EnemyContactResolutionIntent["outcome"] | null {
    const resolutions = intents.filter((intent) => intent.kind === "enemy-contact-resolution");
    if (threat.enemyContact === null) {
      if (resolutions.length > 0) {
        throw new RangeError("Enemy contact resolution has no matching planned contact");
      }
      return null;
    }
    if (resolutions.length !== 1) {
      throw new RangeError("A planned enemy contact requires exactly one PAC resolution");
    }
    const resolution = resolutions[0];
    if (resolution === undefined) {
      throw new RangeError("A planned enemy contact requires one PAC resolution");
    }
    if (
      resolution.sourceId !== threat.enemyContact.sourceId
      || resolution.sequenceId !== threat.enemyContact.sequenceId
    ) {
      throw new RangeError("Enemy contact resolution does not match the planned source/sequence");
    }
    if (
      !Number.isInteger(resolution.healthBefore)
      || !Number.isInteger(resolution.healthAfter)
      || resolution.healthBefore < 0
      || resolution.healthBefore > 3
      || resolution.healthAfter < 0
      || resolution.healthAfter > 3
      || (resolution.outcome === "hit"
        ? resolution.healthAfter !== Math.max(0, resolution.healthBefore - 1)
        : resolution.healthAfter !== resolution.healthBefore)
    ) {
      throw new RangeError("Enemy contact resolution carries an invalid health delta");
    }
    this.contactConsumed = true;
    events.push(Object.freeze({
      ...eventBase(this.definition, update),
      kind: "enemy-contact" as const,
      sourceId: resolution.sourceId,
      sequenceId: resolution.sequenceId,
      outcome: resolution.outcome,
      position: point(resolution.position),
      healthBefore: resolution.healthBefore,
      healthAfter: resolution.healthAfter,
    }));
    return resolution.outcome;
  }

  private commitPlayerStrike(
    intent: PlayerStrikeIntent,
    update: number,
    events: CombatEvent[],
  ): "ignored" | "missed" | "blocked" | "damaged" | "defeated" {
    if (!Number.isSafeInteger(intent.sequenceId) || intent.sequenceId < 0) {
      throw new RangeError("Player strike sequenceId must be a nonnegative safe integer");
    }
    const key = strikeKey(intent);
    if (this.resolvedStrikeKeySet.has(key)) return "ignored";
    this.rememberStrikeKey(key);

    const volume = createPlayerStrikeHitVolume(intent.origin, intent.lockedFacing);
    if (!intersectsDirectionalHitVolume(volume, this.position)) {
      events.push(Object.freeze({
        ...eventBase(this.definition, update),
        kind: "player-strike-miss" as const,
        targetId: this.definition.enemy.id,
        sequenceId: intent.sequenceId,
        stepIndex: intent.stepIndex,
        reason: "outside-volume" as const,
      }));
      return "missed";
    }
    if (this.phase === "Telegraph" && this.definition.enemy.grappleSocketHeight !== null) {
      events.push(Object.freeze({
        ...eventBase(this.definition, update),
        kind: "ward-block" as const,
        targetId: this.definition.enemy.id,
        sequenceId: intent.sequenceId,
        stepIndex: intent.stepIndex,
      }));
      return "blocked";
    }
    if (
      !VULNERABLE_PHASES.has(this.phase)
      && !(this.phase === "Telegraph" && this.definition.enemy.grappleSocketHeight === null)
    ) {
      events.push(Object.freeze({
        ...eventBase(this.definition, update),
        kind: "player-strike-miss" as const,
        targetId: this.definition.enemy.id,
        sequenceId: intent.sequenceId,
        stepIndex: intent.stepIndex,
        reason: "phase-immune" as const,
      }));
      return "missed";
    }

    const healthBefore = this.health;
    this.health = Math.max(0, this.health - 1);
    events.push(Object.freeze({
      ...eventBase(this.definition, update),
      kind: "enemy-damaged" as const,
      targetId: this.definition.enemy.id,
      sequenceId: intent.sequenceId,
      stepIndex: intent.stepIndex,
      position: point(this.position),
      healthBefore,
      healthAfter: this.health,
    }));
    if (this.health === 0) {
      this.enterPhase("Defeated", update, events);
      // Defeat persistence stores the actual terminal transform beside the
      // immutable encounter digest. Canonicalize non-durable attack history,
      // but never move or rotate the visible body on the killing hit. The
      // short hitstop remains runtime feedback and is intentionally excluded
      // from the terminal state's semantic digest below.
      this.canonicalizeDefeatedState(
        this.position,
        this.facing,
        ENCOUNTER_TIMING.playerHitstopUpdates,
      );
      events.push(Object.freeze({
        ...eventBase(this.definition, update),
        kind: "enemy-defeated" as const,
        enemyId: this.definition.enemy.id,
      }));
      this.persistenceStatus = "matched";
      this.quarantinedDigest = null;
      this.pendingQuarantinedDigest = null;
      return "defeated";
    }
    this.hitstopRemainingUpdates = ENCOUNTER_TIMING.playerHitstopUpdates;
    return "damaged";
  }

  private advancePhase(
    playerPosition: CombatVec3,
    update: number,
    events: CombatEvent[],
  ): void {
    switch (this.phase) {
      case "Dormant":
      case "Defeated":
        return;
      case "Alert":
        this.facePlayer(playerPosition);
        this.phaseUpdate += 1;
        if (this.phaseUpdate >= ENCOUNTER_TIMING.alertUpdates) {
          this.enterPhase("Approach", update, events);
        }
        return;
      case "Approach": {
        this.facePlayer(playerPosition);
        const distance = distancePlanar(this.position, playerPosition);
        if (distance <= this.definition.enemy.attack.acquire) {
          this.enterPhase("Telegraph", update, events);
          return;
        }
        this.moveTowardPlayer(playerPosition);
        this.phaseUpdate += 1;
        return;
      }
      case "Telegraph":
        this.phaseUpdate += 1;
        if (this.phaseUpdate >= ENCOUNTER_TIMING.telegraphUpdates) {
          if (distancePlanar(this.position, playerPosition) > this.definition.enemy.attack.cancelBeyond) {
            this.enterPhase("Approach", update, events);
          } else {
            this.attackSequenceId += 1;
            this.contactConsumed = false;
            this.enterPhase("Active", update, events);
            events.push(Object.freeze({
              ...eventBase(this.definition, update),
              kind: "enemy-attack-started" as const,
              sourceId: this.definition.enemy.id,
              sequenceId: this.attackSequenceId,
            }));
          }
        }
        return;
      case "Active":
        this.phaseUpdate += 1;
        if (this.phaseUpdate >= ENCOUNTER_TIMING.activeUpdates) {
          this.enterPhase("Recovery", update, events);
        }
        return;
      case "Recovery":
        this.phaseUpdate += 1;
        if (this.phaseUpdate >= ENCOUNTER_TIMING.recoveryUpdates) {
          this.facePlayer(playerPosition);
          this.enterPhase(
            distancePlanar(this.position, playerPosition) <= this.definition.enemy.attack.acquire
              ? "Telegraph"
              : "Approach",
            update,
            events,
          );
        }
        return;
      case "Staggered":
        this.phaseUpdate += 1;
        if (this.phaseUpdate >= ENCOUNTER_TIMING.staggeredUpdates) {
          this.facePlayer(playerPosition);
          this.enterPhase(
            distancePlanar(this.position, playerPosition) <= this.definition.enemy.attack.acquire
              ? "Telegraph"
              : "Approach",
            update,
            events,
          );
        }
        return;
    }
  }

  private facePlayer(playerPosition: CombatVec3): void {
    const dx = playerPosition.x - this.position.x;
    const dz = playerPosition.z - this.position.z;
    if (Math.hypot(dx, dz) > 1e-9) this.facing = direction({ x: dx, z: dz });
  }

  private moveTowardPlayer(playerPosition: CombatVec3): void {
    const dx = playerPosition.x - this.position.x;
    const dz = playerPosition.z - this.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance <= 1e-9) return;
    const step = Math.min(ENCOUNTER_TIMING.enemyApproachUnitsPerSecond * FIXED_SECONDS, distance);
    const min = this.definition.bodyCenterBounds.min;
    const max = this.definition.bodyCenterBounds.max;
    // Half-open maxima use the closest representable interior value.
    const maxX = max.x - Number.EPSILON * Math.max(1, Math.abs(max.x));
    const maxZ = max.z - Number.EPSILON * Math.max(1, Math.abs(max.z));
    this.position = Object.freeze({
      x: Math.min(maxX, Math.max(min.x, this.position.x + dx / distance * step)),
      y: this.definition.floorY,
      z: Math.min(maxZ, Math.max(min.z, this.position.z + dz / distance * step)),
    });
  }

  private enterPhase(to: EnemyPhase, update: number, events: CombatEvent[]): void {
    const from = this.phase;
    if (from === to) return;
    this.phase = to;
    this.phaseUpdate = 0;
    if (to !== "Active") this.contactConsumed = false;
    events.push(Object.freeze({
      ...eventBase(this.definition, update),
      kind: "enemy-phase-changed" as const,
      enemyId: this.definition.enemy.id,
      from,
      to,
    }));
  }

  private rememberStrikeKey(key: string): void {
    this.resolvedStrikeKeys.push(key);
    this.resolvedStrikeKeySet.add(key);
    if (this.resolvedStrikeKeys.length <= MAX_RESOLVED_STRIKE_KEYS) return;
    const removed = this.resolvedStrikeKeys.shift();
    if (removed !== undefined) this.resolvedStrikeKeySet.delete(removed);
  }

  private resetState(phase: Extract<EnemyPhase, "Dormant" | "Alert">): void {
    this.phase = phase;
    this.phaseUpdate = 0;
    this.position = point(this.definition.enemy.spawn);
    this.facing = direction(this.definition.enemy.facing);
    this.health = 3;
    this.attackSequenceId = 0;
    this.contactConsumed = false;
    this.hitstopRemainingUpdates = 0;
    this.resolvedStrikeKeys.splice(0);
    this.resolvedStrikeKeySet.clear();
    this.persistenceStatus = "fresh";
  }

  private groundingPulseAttemptSnapshot(): GroundingPulseAttemptSnapshot | null {
    const authority = this.groundingPulseAuthority;
    const attemptId = this.groundingPulseAttemptId;
    if (authority === null || attemptId === null) return null;
    return Object.freeze({
      sourceId: authority.sourceId,
      sourceDigest: authority.sourceDigest,
      sourcePosition: point(authority.sourcePosition),
      radius: authority.radius,
      attemptId,
      spent: this.groundingPulseSpent,
    });
  }

  private rearmGroundingPulseAttempt(): void {
    if (this.groundingPulseAuthority === null || this.groundingPulseAttemptId === null) return;
    if (this.groundingPulseAttemptId >= Number.MAX_SAFE_INTEGER) {
      throw new RangeError("Grounding pulse attempt ID exhausted the safe integer range");
    }
    this.groundingPulseAttemptId += 1;
    this.groundingPulseSpent = false;
  }

  private canonicalizeDefeatedState(
    terminalPosition: CombatVec3,
    terminalFacing: PlanarDirection,
    hitstopRemainingUpdates: number,
  ): void {
    if (
      !Number.isSafeInteger(hitstopRemainingUpdates)
      || hitstopRemainingUpdates < 0
      || hitstopRemainingUpdates > ENCOUNTER_TIMING.playerHitstopUpdates
    ) {
      throw new RangeError("Defeated hitstop must be within the authored player-hit window");
    }
    this.phase = "Defeated";
    this.phaseUpdate = 0;
    this.position = point(terminalPosition);
    this.facing = Object.freeze({
      x: finite("Defeated facing x", terminalFacing.x),
      z: finite("Defeated facing z", terminalFacing.z),
    });
    this.health = 0;
    this.attackSequenceId = 0;
    this.contactConsumed = false;
    this.hitstopRemainingUpdates = hitstopRemainingUpdates;
    this.resolvedStrikeKeys.splice(0);
    this.resolvedStrikeKeySet.clear();
  }

  private validatePersistentDefeatTransform(
    state: EncounterPersistentState,
  ): Readonly<{ position: CombatVec3; facing: PlanarDirection }> {
    const x = state.defeatPositionX;
    const y = state.defeatPositionY;
    const z = state.defeatPositionZ;
    const facingX = state.defeatFacingX;
    const facingZ = state.defeatFacingZ;
    if (
      typeof x !== "number"
      || !Number.isFinite(x)
      || typeof y !== "number"
      || !Number.isFinite(y)
      || typeof z !== "number"
      || !Number.isFinite(z)
      || typeof facingX !== "number"
      || !Number.isFinite(facingX)
      || typeof facingZ !== "number"
      || !Number.isFinite(facingZ)
    ) {
      throw new RangeError("Defeated persistence requires one finite terminal transform");
    }
    if (
      y !== this.definition.floorY
      || x < this.definition.bodyCenterBounds.min.x
      || x >= this.definition.bodyCenterBounds.max.x
      || z < this.definition.bodyCenterBounds.min.z
      || z >= this.definition.bodyCenterBounds.max.z
    ) {
      throw new RangeError("Persistent defeat position must remain on the authored court");
    }
    const magnitude = Math.hypot(facingX, facingZ);
    if (Math.abs(magnitude - 1) > 1e-9) {
      throw new RangeError("Persistent defeat facing must be normalized");
    }
    return Object.freeze({
      position: point({ x, y, z }),
      // Preserve the exact serialized components after validating their unit
      // length; renormalizing could introduce page-reload transform drift.
      facing: Object.freeze({ x: facingX, z: facingZ }),
    });
  }

  private flushPersistenceQuarantine(update: number, events: CombatEvent[]): void {
    const storedDigest = this.pendingQuarantinedDigest;
    if (storedDigest === null) return;
    this.pendingQuarantinedDigest = null;
    events.push(Object.freeze({
      ...eventBase(this.definition, update),
      kind: "persistence-quarantined" as const,
      storedDigest,
    }));
  }

  private validateThreat(threat: CombatThreatSnapshot): void {
    fixedUpdate(threat.fixedUpdate);
    const pulseAttempt = this.groundingPulseAttemptSnapshot();
    if (
      threat.encounterId !== this.definition.id
      || threat.definitionDigest !== this.definition.digest
      || threat.stateDigest !== this.stateDigest()
      || threat.hitstopRemainingUpdates !== this.hitstopRemainingUpdates
      || threat.hitstopActive !== (this.hitstopRemainingUpdates > 0)
      || JSON.stringify(threat.groundingPulseAttempt ?? null) !== JSON.stringify(pulseAttempt)
    ) {
      throw new RangeError("Combat threat is stale or belongs to another encounter definition");
    }
  }

  private stateDigest(): string {
    const groundingPulseAttempt = this.groundingPulseAttemptSnapshot();
    const durable = {
      encounterId: this.definition.id,
      definitionDigest: this.definition.digest,
      phase: this.phase,
      phaseUpdate: this.phaseUpdate,
      position: this.position,
      facing: this.facing,
      health: this.health,
      persistenceStatus: this.persistenceStatus,
      quarantinedDigest: this.quarantinedDigest,
      ...(groundingPulseAttempt === null ? {} : { groundingPulseAttempt }),
    };
    const canonical = this.phase === "Defeated"
      ? durable
      : {
          ...durable,
          attackSequenceId: this.attackSequenceId,
          contactConsumed: this.contactConsumed,
          hitstopRemainingUpdates: this.hitstopRemainingUpdates,
          resolvedStrikeKeys: this.resolvedStrikeKeys,
        };
    return `combat-state-v1:${hashString(JSON.stringify(canonical)).toString(16).padStart(8, "0")}`;
  }

  private step(events: CombatEvent[], resident: boolean): GroundedEncounterStep {
    return Object.freeze({
      snapshot: this.snapshot(resident),
      events: freezeEvents(events),
    });
  }
}
