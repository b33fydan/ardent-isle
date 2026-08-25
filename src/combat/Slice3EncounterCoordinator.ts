import {
  validateArchiveFirstNightPersistentState,
  type ArchiveFirstNightPersistentState,
} from "../app/ArchiveFirstNightPersistence.ts";
import type {
  CombatFrame,
  RestoreHealthCommand,
} from "../player/action/PlayerActionController.ts";
import {
  ARCHIVE_THRESHOLD_DEFINITION,
  FIRST_NIGHT_DEFINITION,
  containsPointInFirstNightEntry,
  getGroundingBeaconPositionForCell,
} from "../world/archiveFirstNight.ts";
import { CINDER_ROAD_ENCOUNTER } from "../world/cinderRoadEncounter.ts";
import { GroundedEncounterController } from "./GroundedEncounterController.ts";
import type {
  CombatEvent,
  CombatVec3,
  EncounterPersistentState,
  GroundedEncounterDefinition,
  GroundedEncounterSnapshot,
  GroundingPulseIntent,
  PlayerCombatIntent,
} from "./types.ts";

export const SLICE_3_ENCOUNTER_LIFECYCLES = Object.freeze([
  "cinder",
  "interlude",
  "first-night",
  "complete",
] as const);

export type Slice3EncounterLifecycle = (typeof SLICE_3_ENCOUNTER_LIFECYCLES)[number];
export type Slice3EncounterKind = "cinder" | "first-night";

export interface Slice3EncounterCoordinatorLoadInput {
  readonly cinderPersistence: EncounterPersistentState | null;
  readonly firstNightPersistence: EncounterPersistentState | null;
  /** Null is a quarantined archive record; encounter terminal evidence may load, but play may not plan. */
  readonly archiveState: ArchiveFirstNightPersistentState | null;
}

export interface Slice3EncounterPlanInput {
  readonly fixedUpdate: number;
  readonly archiveState: ArchiveFirstNightPersistentState;
  readonly playerPosition: CombatVec3;
  readonly playerActionState: string;
  readonly lockedGrappleTargetId: string | null;
  /** Null is the explicit missing/tampered/unloaded result from the inspector. */
  readonly cinderEvidence: GroundedEncounterDefinition | null;
  /** Null is the explicit missing/tampered/unloaded result from the inspector. */
  readonly firstNightEvidence: GroundedEncounterDefinition | null;
}

export interface Slice3EncounterPresentation {
  readonly kind: Slice3EncounterKind;
  readonly definition: GroundedEncounterDefinition;
  readonly snapshot: GroundedEncounterSnapshot;
  readonly terminal: boolean;
}

export interface Slice3EncounterPlan {
  readonly planId: number;
  readonly fixedUpdate: number;
  readonly lifecycle: Slice3EncounterLifecycle;
  readonly selectedKind: Slice3EncounterKind | null;
  readonly selectedDefinition: GroundedEncounterDefinition | null;
  readonly selectedSnapshot: GroundedEncounterSnapshot | null;
  readonly actionFrame: CombatFrame;
  /** Presentation may show a resident defeated body while action selection is inert. */
  readonly presentation: Slice3EncounterPresentation | null;
}

export interface Slice3EncounterCommitInput {
  readonly plan: Slice3EncounterPlan;
  readonly playerPosition: CombatVec3;
  readonly intents: readonly PlayerCombatIntent[];
  readonly groundingPulse?: GroundingPulseIntent | null;
}

export interface Slice3EncounterCommitResult {
  readonly fixedUpdate: number;
  readonly lifecycle: Slice3EncounterLifecycle;
  readonly selectedKind: Slice3EncounterKind | null;
  readonly selectedDefinition: GroundedEncounterDefinition | null;
  readonly selectedSnapshot: GroundedEncounterSnapshot | null;
  readonly events: readonly CombatEvent[];
  readonly presentation: Slice3EncounterPresentation | null;
  /** Non-null only on the commit that makes the selected encounter terminal. */
  readonly terminalPersistentState: EncounterPersistentState | null;
}

export interface Slice3EncounterCoordinatorSnapshot {
  readonly lifecycle: Slice3EncounterLifecycle;
  readonly instantiatedNonterminal: Slice3EncounterKind | null;
  readonly restoreHealthPending: boolean;
  readonly cinderTerminalPersistence: EncounterPersistentState | null;
  readonly firstNightTerminalPersistence: EncounterPersistentState | null;
}

export interface Slice3EncounterPresentationSeed {
  readonly kind: Slice3EncounterKind;
  readonly definition: GroundedEncounterDefinition;
  readonly snapshot: GroundedEncounterSnapshot;
}

interface TerminalEncounterTruth {
  readonly definition: GroundedEncounterDefinition;
  readonly persistence: EncounterPersistentState;
  readonly snapshot: GroundedEncounterSnapshot;
}

function fixedUpdate(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError("Coordinator fixedUpdate must be a nonnegative safe integer");
  }
  return value;
}

function point(value: CombatVec3): CombatVec3 {
  if (![value.x, value.y, value.z].every(Number.isFinite)) {
    throw new TypeError("Coordinator player position must be finite");
  }
  return Object.freeze({ x: value.x, y: value.y, z: value.z });
}

function exactEvidence(
  value: GroundedEncounterDefinition | null,
  expected: GroundedEncounterDefinition,
): boolean {
  return value !== null && JSON.stringify(value) === JSON.stringify(expected);
}

function validatePersistenceShape(
  state: EncounterPersistentState | null,
  expected: GroundedEncounterDefinition,
): void {
  if (state === null) return;
  if (state.version !== 2 || state.encounterId !== expected.id) {
    throw new RangeError(`Encounter persistence does not belong to ${expected.id}`);
  }
  const transform = [
    state.defeatPositionX,
    state.defeatPositionY,
    state.defeatPositionZ,
    state.defeatFacingX,
    state.defeatFacingZ,
  ];
  if (
    (state.defeated && !transform.every((value) => typeof value === "number" && Number.isFinite(value)))
    || (!state.defeated && !transform.every((value) => value === null))
  ) {
    throw new RangeError(`Encounter persistence for ${expected.id} has an invalid terminal transform`);
  }
}

function isMatchingTerminal(
  state: EncounterPersistentState | null,
  expected: GroundedEncounterDefinition,
): state is EncounterPersistentState {
  return state !== null
    && state.encounterId === expected.id
    && state.definitionDigest === expected.digest
    && state.defeated;
}

function terminalTruth(
  definition: GroundedEncounterDefinition,
  persistence: EncounterPersistentState,
): TerminalEncounterTruth {
  const controller = new GroundedEncounterController(definition, persistence);
  const snapshot = controller.snapshot(false);
  if (!snapshot.enemy.defeated) {
    throw new RangeError(`Terminal encounter truth for ${definition.id} was not defeated`);
  }
  return Object.freeze({ definition, persistence, snapshot });
}

function freezePresentation(
  kind: Slice3EncounterKind,
  definition: GroundedEncounterDefinition,
  snapshot: GroundedEncounterSnapshot,
): Slice3EncounterPresentation {
  return Object.freeze({
    kind,
    definition,
    snapshot,
    terminal: snapshot.enemy.defeated,
  });
}

/**
 * Closed authority for exactly Cinder Court and First Night. A controller can
 * be retained while its authored evidence is unavailable, but it is never
 * selected or committed from missing/tampered evidence.
 */
export class Slice3EncounterCoordinator {
  private lifecycleValue: Slice3EncounterLifecycle;
  private controller: GroundedEncounterController | null = null;
  private controllerKind: Slice3EncounterKind | null = null;
  private cinderTerminal: TerminalEncounterTruth | null = null;
  private firstNightTerminal: TerminalEncounterTruth | null = null;
  private restoreHealthPending = false;
  private planSequence = 0;
  private latestPlan: Slice3EncounterPlan | null = null;
  private lastCommittedFixedUpdate = -1;

  constructor(input: Slice3EncounterCoordinatorLoadInput) {
    validatePersistenceShape(input.cinderPersistence, CINDER_ROAD_ENCOUNTER);
    validatePersistenceShape(input.firstNightPersistence, FIRST_NIGHT_DEFINITION);

    if (isMatchingTerminal(input.cinderPersistence, CINDER_ROAD_ENCOUNTER)) {
      this.cinderTerminal = terminalTruth(CINDER_ROAD_ENCOUNTER, input.cinderPersistence);
    }
    if (isMatchingTerminal(input.firstNightPersistence, FIRST_NIGHT_DEFINITION)) {
      this.firstNightTerminal = terminalTruth(FIRST_NIGHT_DEFINITION, input.firstNightPersistence);
    }
    if (input.archiveState !== null) this.validateArchiveState(input.archiveState);

    if (this.cinderTerminal === null) {
      this.lifecycleValue = "cinder";
      this.controller = new GroundedEncounterController(
        CINDER_ROAD_ENCOUNTER,
        input.cinderPersistence,
      );
      this.controllerKind = "cinder";
    } else if (this.firstNightTerminal !== null) {
      this.lifecycleValue = "complete";
    } else if (input.archiveState?.cyclePhase === "night") {
      this.lifecycleValue = "first-night";
    } else {
      this.lifecycleValue = "interlude";
    }
  }

  snapshot(): Slice3EncounterCoordinatorSnapshot {
    return Object.freeze({
      lifecycle: this.lifecycleValue,
      instantiatedNonterminal: this.controllerKind,
      restoreHealthPending: this.restoreHealthPending,
      cinderTerminalPersistence: this.cinderTerminal?.persistence ?? null,
      firstNightTerminalPersistence: this.firstNightTerminal?.persistence ?? null,
    });
  }

  /**
   * Supplies constructor-time display/debug truth without creating another
   * encounter controller. Residency still gates whether the app presents it.
   */
  presentationSeed(): Slice3EncounterPresentationSeed {
    if (this.controller !== null && this.controllerKind !== null) {
      const definition = this.controllerKind === "cinder"
        ? CINDER_ROAD_ENCOUNTER
        : FIRST_NIGHT_DEFINITION;
      return Object.freeze({
        kind: this.controllerKind,
        definition,
        snapshot: this.controller.snapshot(false),
      });
    }
    if (this.firstNightTerminal !== null) {
      return Object.freeze({
        kind: "first-night" as const,
        definition: FIRST_NIGHT_DEFINITION,
        snapshot: this.firstNightTerminal.snapshot,
      });
    }
    if (this.cinderTerminal !== null) {
      return Object.freeze({
        kind: "cinder" as const,
        definition: CINDER_ROAD_ENCOUNTER,
        snapshot: this.cinderTerminal.snapshot,
      });
    }
    throw new Error("Coordinator has no encounter presentation seed");
  }

  plan(input: Slice3EncounterPlanInput): Slice3EncounterPlan {
    const update = fixedUpdate(input.fixedUpdate);
    if (update <= this.lastCommittedFixedUpdate) {
      throw new RangeError("Coordinator plan fixedUpdate is stale or already committed");
    }
    const playerPosition = point(input.playerPosition);
    if (
      input.lockedGrappleTargetId !== null
      && (typeof input.lockedGrappleTargetId !== "string" || !input.lockedGrappleTargetId.trim())
    ) {
      throw new TypeError("lockedGrappleTargetId must be null or a nonempty string");
    }
    this.validateArchiveState(input.archiveState);
    this.advanceLifecycleFromArchive(input.archiveState);

    if (
      this.lifecycleValue === "first-night"
      && this.controller === null
      && input.archiveState.cyclePhase === "night"
      && input.playerActionState === "Grounded"
      && input.lockedGrappleTargetId === null
      && containsPointInFirstNightEntry(playerPosition)
      && exactEvidence(input.firstNightEvidence, FIRST_NIGHT_DEFINITION)
    ) {
      const beaconPosition = getGroundingBeaconPositionForCell({
        x: input.archiveState.beaconCellX!,
        z: input.archiveState.beaconCellZ!,
      });
      this.controller = new GroundedEncounterController(FIRST_NIGHT_DEFINITION, null, {
        sourceId: ARCHIVE_THRESHOLD_DEFINITION.beacon.id,
        sourceDigest: ARCHIVE_THRESHOLD_DEFINITION.digest,
        sourcePosition: beaconPosition,
        radius: ARCHIVE_THRESHOLD_DEFINITION.beacon.pulseRadius,
      });
      this.controllerKind = "first-night";
      this.restoreHealthPending = true;
    }

    const selected = this.selectController(input);
    const planId = ++this.planSequence;
    let selectedSnapshot: GroundedEncounterSnapshot | null = null;
    let actionFrame: CombatFrame;
    let presentation: Slice3EncounterPresentation | null;
    if (selected === null) {
      actionFrame = Object.freeze({ kind: "inert" as const, fixedUpdate: update });
      presentation = this.terminalPresentation(input);
    } else {
      const threat = selected.controller.planThreat({
        fixedUpdate: update,
        playerPosition,
        playerActionState: input.playerActionState,
        resident: true,
      });
      selectedSnapshot = selected.controller.snapshot(true);
      const restoreHealth: RestoreHealthCommand | null = (
        selected.kind === "first-night" && this.restoreHealthPending
      ) ? Object.freeze({
          kind: "restore-health" as const,
          fixedUpdate: update,
          sourceId: FIRST_NIGHT_DEFINITION.id,
          sourceDigest: FIRST_NIGHT_DEFINITION.digest,
        }) : null;
      actionFrame = Object.freeze({
        kind: "encounter" as const,
        threat,
        courtResetPoint: Object.freeze({ ...selected.definition.reset }),
        ...(restoreHealth === null ? {} : { restoreHealth }),
      });
      presentation = freezePresentation(
        selected.kind,
        selected.definition,
        selectedSnapshot,
      );
    }

    const plan = Object.freeze({
      planId,
      fixedUpdate: update,
      lifecycle: this.lifecycleValue,
      selectedKind: selected?.kind ?? null,
      selectedDefinition: selected?.definition ?? null,
      selectedSnapshot,
      actionFrame,
      presentation,
    });
    this.latestPlan = plan;
    return plan;
  }

  commit(input: Slice3EncounterCommitInput): Slice3EncounterCommitResult {
    const plan = input.plan;
    if (this.latestPlan !== plan || plan.fixedUpdate <= this.lastCommittedFixedUpdate) {
      throw new RangeError("Coordinator plan is stale, superseded, or already committed");
    }
    this.latestPlan = null;
    this.lastCommittedFixedUpdate = plan.fixedUpdate;
    const intents = Object.freeze([...input.intents]);
    const groundingPulse = input.groundingPulse ?? null;

    if (plan.actionFrame.kind === "inert") {
      if (intents.length > 0 || groundingPulse !== null) {
        throw new RangeError("An inert combat frame cannot emit encounter intents");
      }
      return Object.freeze({
        fixedUpdate: plan.fixedUpdate,
        lifecycle: this.lifecycleValue,
        selectedKind: null,
        selectedDefinition: null,
        selectedSnapshot: null,
        events: Object.freeze([]),
        presentation: plan.presentation,
        terminalPersistentState: null,
      });
    }

    if (
      this.controller === null
      || this.controllerKind !== plan.selectedKind
      || plan.selectedDefinition === null
    ) {
      throw new RangeError("Selected coordinator controller changed after planning");
    }
    const step = this.controller.commit({
      threat: plan.actionFrame.threat,
      playerPosition: point(input.playerPosition),
      intents,
      // Archive truth plans the pulse before the player-action controller runs.
      // A zero-health reset emitted by that later authority wins this update and
      // rearms the next attempt; the stale pre-reset pulse is never committed.
      groundingPulse: intents.some((intent) => intent.kind === "player-zero-health-reset")
        ? null
        : groundingPulse,
    });
    if (plan.actionFrame.restoreHealth !== undefined) this.restoreHealthPending = false;

    let terminalPersistentState: EncounterPersistentState | null = null;
    if (step.snapshot.enemy.defeated) {
      terminalPersistentState = this.controller.exportPersistentState();
      const truth = terminalTruth(plan.selectedDefinition, terminalPersistentState);
      if (plan.selectedKind === "cinder") {
        this.cinderTerminal = truth;
        this.lifecycleValue = "interlude";
      } else {
        this.firstNightTerminal = truth;
        this.lifecycleValue = "complete";
      }
      this.controller = null;
      this.controllerKind = null;
      this.restoreHealthPending = false;
    }

    return Object.freeze({
      fixedUpdate: plan.fixedUpdate,
      lifecycle: this.lifecycleValue,
      selectedKind: plan.selectedKind,
      selectedDefinition: plan.selectedDefinition,
      selectedSnapshot: step.snapshot,
      events: step.events,
      presentation: freezePresentation(
        plan.selectedKind!,
        plan.selectedDefinition,
        step.snapshot,
      ),
      terminalPersistentState,
    });
  }

  private selectController(input: Slice3EncounterPlanInput): Readonly<{
    kind: Slice3EncounterKind;
    definition: GroundedEncounterDefinition;
    controller: GroundedEncounterController;
  }> | null {
    if (this.controller === null || this.controllerKind === null) return null;
    if (
      this.controllerKind === "cinder"
      && this.lifecycleValue === "cinder"
      && exactEvidence(input.cinderEvidence, CINDER_ROAD_ENCOUNTER)
    ) {
      return Object.freeze({
        kind: "cinder" as const,
        definition: CINDER_ROAD_ENCOUNTER,
        controller: this.controller,
      });
    }
    if (
      this.controllerKind === "first-night"
      && this.lifecycleValue === "first-night"
      && exactEvidence(input.firstNightEvidence, FIRST_NIGHT_DEFINITION)
    ) {
      return Object.freeze({
        kind: "first-night" as const,
        definition: FIRST_NIGHT_DEFINITION,
        controller: this.controller,
      });
    }
    return null;
  }

  private terminalPresentation(
    input: Slice3EncounterPlanInput,
  ): Slice3EncounterPresentation | null {
    if (
      this.lifecycleValue === "complete"
      && this.firstNightTerminal !== null
      && exactEvidence(input.firstNightEvidence, FIRST_NIGHT_DEFINITION)
    ) {
      return freezePresentation(
        "first-night",
        FIRST_NIGHT_DEFINITION,
        this.firstNightTerminal.snapshot,
      );
    }
    if (
      this.cinderTerminal !== null
      && exactEvidence(input.cinderEvidence, CINDER_ROAD_ENCOUNTER)
    ) {
      return freezePresentation(
        "cinder",
        CINDER_ROAD_ENCOUNTER,
        this.cinderTerminal.snapshot,
      );
    }
    return null;
  }

  private validateArchiveState(state: ArchiveFirstNightPersistentState): void {
    const issues = validateArchiveFirstNightPersistentState(state, {
      cinderDefeated: this.cinderTerminal !== null,
      firstNightDefeated: this.firstNightTerminal !== null,
    });
    if (issues.length > 0) {
      throw new TypeError(`Coordinator received invalid archive scalar state: ${issues.join(", ")}`);
    }
  }

  private advanceLifecycleFromArchive(state: ArchiveFirstNightPersistentState): void {
    if (this.lifecycleValue === "cinder" || this.lifecycleValue === "complete") return;
    if (this.lifecycleValue === "interlude" && state.cyclePhase === "night") {
      this.lifecycleValue = "first-night";
      return;
    }
    if (this.lifecycleValue === "first-night" && state.cyclePhase !== "night") {
      throw new RangeError("Coordinator lifecycle cannot regress after First Night activation");
    }
  }
}
