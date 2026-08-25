import {
  readEncounterPersistentState,
} from "./EncounterPersistence.ts";
import { CINDER_ROAD_ENCOUNTER } from "../world/cinderRoadEncounter.ts";
import {
  ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST,
  FIRST_NIGHT_DEFINITION,
  isArchiveThresholdBuildCell,
} from "../world/archiveFirstNight.ts";
import {
  WorldStateStore,
  type WorldStateRecord,
} from "../world/state.ts";

export const ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID = "archive-loop:archive-first-night";

export const ARCHIVE_RESOURCE_STATES = Object.freeze([
  "locked",
  "available",
  "carried",
  "spent",
] as const);

export const ARCHIVE_CYCLE_PHASES = Object.freeze([
  "day",
  "dusk-return",
  "dusk-arming",
  "night",
  "first-dawn",
] as const);

export const ARCHIVE_NIGHT_OUTCOMES = Object.freeze([
  "pending",
  "defeated",
] as const);

export type ArchiveResourceState = (typeof ARCHIVE_RESOURCE_STATES)[number];
export type ArchiveCyclePhase = (typeof ARCHIVE_CYCLE_PHASES)[number];
export type ArchiveNightOutcome = (typeof ARCHIVE_NIGHT_OUTCOMES)[number];

export interface ArchiveFirstNightPersistentState {
  readonly version: 1;
  readonly definitionDigest: typeof ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST;
  readonly resourceState: ArchiveResourceState;
  readonly beaconPlaced: boolean;
  readonly beaconCellX: number | null;
  readonly beaconCellZ: number | null;
  readonly cyclePhase: ArchiveCyclePhase;
  readonly phaseUpdate: number;
  readonly nightOutcome: ArchiveNightOutcome;
}

export interface ArchiveFirstNightEncounterPersistenceTruth {
  readonly cinderDefeated: boolean;
  readonly firstNightDefeated: boolean;
}

export interface ArchiveFirstNightPersistenceError {
  readonly code: "schema-invalid" | "definition-digest-mismatch" | "invariant-invalid";
  readonly issues: readonly string[];
  readonly storedDefinitionDigest: string | null;
}

export type ArchiveFirstNightReadResult =
  | Readonly<{
    status: "missing";
    state: null;
    error: null;
    encounterTruth: ArchiveFirstNightEncounterPersistenceTruth;
  }>
  | Readonly<{
    status: "matched";
    state: ArchiveFirstNightPersistentState;
    error: null;
    encounterTruth: ArchiveFirstNightEncounterPersistenceTruth;
  }>
  | Readonly<{
    status: "quarantined";
    state: null;
    error: ArchiveFirstNightPersistenceError;
    encounterTruth: ArchiveFirstNightEncounterPersistenceTruth;
  }>;

export type ArchiveFirstNightLoadResult =
  | Exclude<ArchiveFirstNightReadResult, Readonly<{ status: "missing" }>>
  | Readonly<{
    status: "migrated";
    state: ArchiveFirstNightPersistentState;
    error: null;
    encounterTruth: ArchiveFirstNightEncounterPersistenceTruth;
  }>;

const RECORD_KEYS = Object.freeze([
  "version",
  "definitionDigest",
  "resourceState",
  "beaconPlaced",
  "beaconCellX",
  "beaconCellZ",
  "cyclePhase",
  "phaseUpdate",
  "nightOutcome",
] as const);

function isOneOf<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}

function freezeState(
  state: Omit<ArchiveFirstNightPersistentState, "definitionDigest"> & {
    readonly definitionDigest: typeof ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST;
  },
): ArchiveFirstNightPersistentState {
  return Object.freeze({
    version: 1 as const,
    definitionDigest: ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST,
    resourceState: state.resourceState,
    beaconPlaced: state.beaconPlaced,
    beaconCellX: state.beaconCellX,
    beaconCellZ: state.beaconCellZ,
    cyclePhase: state.cyclePhase,
    phaseUpdate: state.phaseUpdate,
    nightOutcome: state.nightOutcome,
  });
}

function storedDigest(record: WorldStateRecord): string | null {
  return typeof record.definitionDigest === "string" ? record.definitionDigest : null;
}

function makeError(
  code: ArchiveFirstNightPersistenceError["code"],
  issues: readonly string[],
  record: WorldStateRecord,
): ArchiveFirstNightPersistenceError {
  return Object.freeze({
    code,
    issues: Object.freeze([...issues]),
    storedDefinitionDigest: storedDigest(record),
  });
}

function parseRecord(record: WorldStateRecord): Readonly<{
  state: ArchiveFirstNightPersistentState | null;
  issues: readonly string[];
}> {
  const keys = Object.keys(record);
  const issues: string[] = [];
  for (const key of RECORD_KEYS) {
    if (!(key in record)) issues.push(`missing:${key}`);
  }
  for (const key of keys) {
    if (!(RECORD_KEYS as readonly string[]).includes(key)) issues.push(`unexpected:${key}`);
  }
  if (record.version !== 1) issues.push("version");
  if (typeof record.definitionDigest !== "string") issues.push("definitionDigest");
  if (!isOneOf(record.resourceState, ARCHIVE_RESOURCE_STATES)) issues.push("resourceState");
  if (typeof record.beaconPlaced !== "boolean") issues.push("beaconPlaced");
  if (!(record.beaconCellX === null || Number.isInteger(record.beaconCellX))) issues.push("beaconCellX");
  if (!(record.beaconCellZ === null || Number.isInteger(record.beaconCellZ))) issues.push("beaconCellZ");
  if (!isOneOf(record.cyclePhase, ARCHIVE_CYCLE_PHASES)) issues.push("cyclePhase");
  if (!Number.isInteger(record.phaseUpdate)) issues.push("phaseUpdate");
  if (!isOneOf(record.nightOutcome, ARCHIVE_NIGHT_OUTCOMES)) issues.push("nightOutcome");
  if (issues.length > 0) {
    return Object.freeze({ state: null, issues: Object.freeze(issues) });
  }
  return Object.freeze({
    state: Object.freeze({
      version: 1 as const,
      definitionDigest: record.definitionDigest as typeof ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST,
      resourceState: record.resourceState as ArchiveResourceState,
      beaconPlaced: record.beaconPlaced as boolean,
      beaconCellX: record.beaconCellX as number | null,
      beaconCellZ: record.beaconCellZ as number | null,
      cyclePhase: record.cyclePhase as ArchiveCyclePhase,
      phaseUpdate: record.phaseUpdate as number,
      nightOutcome: record.nightOutcome as ArchiveNightOutcome,
    }),
    issues: Object.freeze([]),
  });
}

function hasMatchingDefeatedFirstNightRecord(store: WorldStateStore): boolean {
  const stored = readEncounterPersistentState(store, FIRST_NIGHT_DEFINITION);
  return stored?.definitionDigest === FIRST_NIGHT_DEFINITION.digest
    && stored.defeated;
}

export function getArchiveFirstNightEncounterPersistenceTruth(
  store: WorldStateStore,
): ArchiveFirstNightEncounterPersistenceTruth {
  const cinder = readEncounterPersistentState(store, CINDER_ROAD_ENCOUNTER);
  return Object.freeze({
    cinderDefeated: cinder?.definitionDigest === CINDER_ROAD_ENCOUNTER.digest
      && cinder.defeated,
    firstNightDefeated: hasMatchingDefeatedFirstNightRecord(store),
  });
}

export function validateArchiveFirstNightPersistentState(
  state: ArchiveFirstNightPersistentState,
  truth: ArchiveFirstNightEncounterPersistenceTruth,
): readonly string[] {
  const issues: string[] = [];
  if (state.definitionDigest !== ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST) {
    issues.push("definitionDigest");
  }

  const validBeaconCell = state.beaconCellX !== null
    && state.beaconCellZ !== null
    && isArchiveThresholdBuildCell({ x: state.beaconCellX, z: state.beaconCellZ });
  const spentPlacement = state.resourceState === "spent"
    && state.beaconPlaced
    && validBeaconCell;
  if ((state.resourceState === "spent") !== (state.beaconPlaced && validBeaconCell)) {
    issues.push("resource-beacon-equivalence");
  }
  if (state.resourceState !== "spent" && (
    state.beaconPlaced
    || state.beaconCellX !== null
    || state.beaconCellZ !== null
  )) {
    issues.push("unspent-beacon-nullability");
  }

  const expectsCinderDefeat = state.resourceState !== "locked";
  if (truth.cinderDefeated !== expectsCinderDefeat) issues.push("cinder-defeat-equivalence");

  const isDay = state.cyclePhase === "day";
  const isDuskReturn = state.cyclePhase === "dusk-return";
  const isDuskArmingOrNight = state.cyclePhase === "dusk-arming" || state.cyclePhase === "night";
  const isFirstDawn = state.cyclePhase === "first-dawn";
  const dayTruth = (state.resourceState === "locked" || state.resourceState === "available")
    && !state.beaconPlaced
    && state.nightOutcome === "pending";
  const returnTruth = state.resourceState === "carried"
    && !state.beaconPlaced
    && state.nightOutcome === "pending";
  const activeNightTruth = spentPlacement && state.nightOutcome === "pending";
  const dawnTruth = spentPlacement
    && state.nightOutcome === "defeated"
    && truth.firstNightDefeated;
  if (isDay !== dayTruth) issues.push("day-equivalence");
  if (isDuskReturn !== returnTruth) issues.push("dusk-return-equivalence");
  if (isDuskArmingOrNight !== activeNightTruth) issues.push("night-cycle-equivalence");
  if (isFirstDawn !== dawnTruth) issues.push("first-dawn-equivalence");
  if ((state.nightOutcome === "defeated") !== truth.firstNightDefeated) {
    issues.push("night-defeat-equivalence");
  }

  const phaseUpdateValid = Number.isInteger(state.phaseUpdate) && (() => {
    switch (state.cyclePhase) {
      case "day":
      case "night":
        return state.phaseUpdate === 0;
      case "dusk-return":
      case "first-dawn":
        return state.phaseUpdate >= 0 && state.phaseUpdate <= 240;
      case "dusk-arming":
        return state.phaseUpdate >= 0 && state.phaseUpdate <= 479;
    }
  })();
  if (!phaseUpdateValid) issues.push("phaseUpdate");
  return Object.freeze(issues);
}

export function serializeArchiveFirstNightPersistentState(
  state: ArchiveFirstNightPersistentState,
): WorldStateRecord {
  return Object.freeze({
    version: state.version,
    definitionDigest: state.definitionDigest,
    resourceState: state.resourceState,
    beaconPlaced: state.beaconPlaced,
    beaconCellX: state.beaconCellX,
    beaconCellZ: state.beaconCellZ,
    cyclePhase: state.cyclePhase,
    phaseUpdate: state.phaseUpdate,
    nightOutcome: state.nightOutcome,
  });
}

export function createInitialArchiveFirstNightPersistentState(
  cinderDefeated: boolean,
): ArchiveFirstNightPersistentState {
  return freezeState({
    version: 1,
    definitionDigest: ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST,
    resourceState: cinderDefeated ? "available" : "locked",
    beaconPlaced: false,
    beaconCellX: null,
    beaconCellZ: null,
    cyclePhase: "day",
    phaseUpdate: 0,
    nightOutcome: "pending",
  });
}

export function readArchiveFirstNightPersistentState(
  store: WorldStateStore,
): ArchiveFirstNightReadResult {
  const truth = getArchiveFirstNightEncounterPersistenceTruth(store);
  const stored = store.getStableEntityState(ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID);
  if (Object.keys(stored).length === 0) {
    return Object.freeze({ status: "missing", state: null, error: null, encounterTruth: truth });
  }
  const parsed = parseRecord(stored);
  if (parsed.state === null) {
    return Object.freeze({
      status: "quarantined",
      state: null,
      error: makeError("schema-invalid", parsed.issues, stored),
      encounterTruth: truth,
    });
  }
  if (parsed.state.definitionDigest !== ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST) {
    return Object.freeze({
      status: "quarantined",
      state: null,
      error: makeError("definition-digest-mismatch", ["definitionDigest"], stored),
      encounterTruth: truth,
    });
  }
  const issues = validateArchiveFirstNightPersistentState(parsed.state, truth);
  if (issues.length > 0) {
    return Object.freeze({
      status: "quarantined",
      state: null,
      error: makeError("invariant-invalid", issues, stored),
      encounterTruth: truth,
    });
  }
  return Object.freeze({ status: "matched", state: parsed.state, error: null, encounterTruth: truth });
}

/**
 * One-way compatibility migration. Only absence creates state; a malformed or
 * stale existing record remains untouched and visible as quarantined.
 */
export function loadArchiveFirstNightPersistentState(
  store: WorldStateStore,
): ArchiveFirstNightLoadResult {
  const read = readArchiveFirstNightPersistentState(store);
  if (read.status !== "missing") return read;
  const state = createInitialArchiveFirstNightPersistentState(read.encounterTruth.cinderDefeated);
  store.setStableEntityState(
    ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID,
    serializeArchiveFirstNightPersistentState(state),
  );
  return Object.freeze({
    status: "migrated",
    state,
    error: null,
    encounterTruth: read.encounterTruth,
  });
}

/** Validates the complete cross-record invariant before making one scalar write. */
export function writeArchiveFirstNightPersistentState(
  store: WorldStateStore,
  state: ArchiveFirstNightPersistentState,
): void {
  const issues = validateArchiveFirstNightPersistentState(
    state,
    getArchiveFirstNightEncounterPersistenceTruth(store),
  );
  if (issues.length > 0) {
    throw new TypeError(`Invalid Archive First Night persistence: ${issues.join(", ")}`);
  }
  store.setStableEntityState(
    ARCHIVE_FIRST_NIGHT_STABLE_ENTITY_ID,
    serializeArchiveFirstNightPersistentState(state),
  );
}
