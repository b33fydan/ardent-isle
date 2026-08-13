import type {
  EncounterPersistentState,
  GroundedEncounterDefinition,
} from '../combat/types.ts';
import { WorldStateStore } from '../world/state.ts';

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
    stored.version !== 1
    || stored.encounterId !== definition.id
    || typeof stored.definitionDigest !== 'string'
    || typeof stored.defeated !== 'boolean'
  ) {
    return null;
  }
  return Object.freeze({
    version: 1 as const,
    encounterId: stored.encounterId,
    definitionDigest: stored.definitionDigest,
    defeated: stored.defeated,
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
  });
}
