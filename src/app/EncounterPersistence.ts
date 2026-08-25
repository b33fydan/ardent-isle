import type {
  EncounterPersistentState,
  GroundedEncounterDefinition,
} from '../combat/types.ts';
import { WorldStateStore } from '../world/state.ts';

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function hasValidDefeatedTransform(
  record: Readonly<Record<string, unknown>>,
  definition: GroundedEncounterDefinition,
): boolean {
  const x = record.defeatPositionX;
  const y = record.defeatPositionY;
  const z = record.defeatPositionZ;
  const facingX = record.defeatFacingX;
  const facingZ = record.defeatFacingZ;
  if (
    !finiteNumber(x)
    || !finiteNumber(y)
    || !finiteNumber(z)
    || !finiteNumber(facingX)
    || !finiteNumber(facingZ)
  ) return false;
  return y === definition.floorY
    && x >= definition.bodyCenterBounds.min.x
    && x < definition.bodyCenterBounds.max.x
    && z >= definition.bodyCenterBounds.min.z
    && z < definition.bodyCenterBounds.max.z
    && Math.abs(Math.hypot(facingX, facingZ) - 1) <= 1e-9;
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
  if (stored.defeated
    ? !hasValidDefeatedTransform(stored, definition)
    : !transform.every((value) => value === null)) {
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
