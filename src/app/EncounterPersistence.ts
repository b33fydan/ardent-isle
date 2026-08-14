import type {
  EncounterPersistentState,
  GroundedEncounterDefinition,
} from '../combat/types.ts';
import { WorldStateStore } from '../world/state.ts';

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function encounterStateKey(encounterId: string): string {
  if (!encounterId.trim()) throw new TypeError('Encounter ID cannot be empty');
  return `encounter:${encounterId}`;
}

/** Reads only the one JSON-scalar schema carried by WorldStateStore. */
export function readEncounterPersistentState(
  store: WorldStateStore,
  definition: GroundedEncounterDefinition,
): EncounterPersistentState | null {
  const stored = store.getStableEntityState(encounterStateKey(definition.id));
  if (Object.keys(stored).length === 0) return null;
  if (
    stored.version !== 2
    || stored.encounterId !== definition.id
    || typeof stored.definitionDigest !== 'string'
    || typeof stored.defeated !== 'boolean'
  ) {
    return null;
  }
  const transform = [
    stored.defeatPositionX,
    stored.defeatPositionY,
    stored.defeatPositionZ,
    stored.defeatFacingX,
    stored.defeatFacingZ,
  ];
  if (
    stored.defeated
      ? !transform.every(finiteNumber)
      : !transform.every((value) => value === null)
  ) {
    return null;
  }
  return Object.freeze({
    version: 2 as const,
    encounterId: stored.encounterId,
    definitionDigest: stored.definitionDigest,
    defeated: stored.defeated,
    defeatPositionX: stored.defeatPositionX as number | null,
    defeatPositionY: stored.defeatPositionY as number | null,
    defeatPositionZ: stored.defeatPositionZ as number | null,
    defeatFacingX: stored.defeatFacingX as number | null,
    defeatFacingZ: stored.defeatFacingZ as number | null,
  });
}

export function writeEncounterPersistentState(
  store: WorldStateStore,
  state: EncounterPersistentState,
): void {
  store.setStableEntityState(encounterStateKey(state.encounterId), {
    version: state.version,
    encounterId: state.encounterId,
    definitionDigest: state.definitionDigest,
    defeated: state.defeated,
    defeatPositionX: state.defeatPositionX,
    defeatPositionY: state.defeatPositionY,
    defeatPositionZ: state.defeatPositionZ,
    defeatFacingX: state.defeatFacingX,
    defeatFacingZ: state.defeatFacingZ,
  });
}
