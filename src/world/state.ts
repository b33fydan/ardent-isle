import { cellKey, parseCellKey, worldToChunk } from "./coords.ts";
import type { CellCoord, ChunkCoord } from "./types.ts";

export type WorldStateValue = string | number | boolean | null;
export type WorldStateRecord = Readonly<Record<string, WorldStateValue>>;

export interface CellStateEntry {
  readonly coord: CellCoord;
  readonly state: WorldStateRecord;
}

export interface WorldStateSnapshot {
  readonly version: 1;
  readonly cells: readonly Readonly<{
    key: string;
    state: WorldStateRecord;
  }>[];
  readonly stableEntities: readonly Readonly<{
    id: string;
    state: WorldStateRecord;
  }>[];
}

function freezeState(state: Readonly<Record<string, WorldStateValue>>): WorldStateRecord {
  const ordered: Record<string, WorldStateValue> = {};
  for (const key of Object.keys(state).sort()) {
    const value = state[key];
    if (value === undefined) continue;
    if (
      value !== null &&
      typeof value !== "string" &&
      typeof value !== "number" &&
      typeof value !== "boolean"
    ) {
      throw new TypeError(`World state value ${key} must be a JSON scalar`);
    }
    if (typeof value === "number" && !Number.isFinite(value)) {
      throw new TypeError(`World state value ${key} must be finite`);
    }
    ordered[key] = value;
  }
  return Object.freeze(ordered);
}

function validateStableId(id: string): void {
  if (!id.trim()) throw new TypeError("Stable world entity IDs cannot be empty");
}

/**
 * Persistent world facts keyed by coordinates or authored stable IDs. This
 * class deliberately has no Three.js imports or references to live scene nodes.
 */
export class WorldStateStore {
  readonly #cellStates = new Map<string, WorldStateRecord>();
  readonly #stableEntityStates = new Map<string, WorldStateRecord>();

  public setCellState(coord: CellCoord, state: Readonly<Record<string, WorldStateValue>>): void {
    this.#cellStates.set(cellKey(coord), freezeState(state));
  }

  public patchCellState(coord: CellCoord, patch: Readonly<Record<string, WorldStateValue>>): void {
    this.setCellState(coord, { ...this.getCellState(coord), ...patch });
  }

  public getCellState(coord: CellCoord): WorldStateRecord {
    return this.#cellStates.get(cellKey(coord)) ?? Object.freeze({});
  }

  public deleteCellState(coord: CellCoord): boolean {
    return this.#cellStates.delete(cellKey(coord));
  }

  public getChunkState(coord: ChunkCoord): readonly CellStateEntry[] {
    const entries: CellStateEntry[] = [];
    for (const [key, state] of this.#cellStates) {
      const cellCoord = parseCellKey(key);
      const owner = worldToChunk(cellCoord.x, cellCoord.z);
      if (owner.x === coord.x && owner.z === coord.z) {
        entries.push(Object.freeze({ coord: cellCoord, state }));
      }
    }
    entries.sort((a, b) => a.coord.z - b.coord.z || a.coord.x - b.coord.x);
    return Object.freeze(entries);
  }

  public setStableEntityState(
    id: string,
    state: Readonly<Record<string, WorldStateValue>>,
  ): void {
    validateStableId(id);
    this.#stableEntityStates.set(id, freezeState(state));
  }

  public patchStableEntityState(
    id: string,
    patch: Readonly<Record<string, WorldStateValue>>,
  ): void {
    this.setStableEntityState(id, { ...this.getStableEntityState(id), ...patch });
  }

  public getStableEntityState(id: string): WorldStateRecord {
    validateStableId(id);
    return this.#stableEntityStates.get(id) ?? Object.freeze({});
  }

  public deleteStableEntityState(id: string): boolean {
    validateStableId(id);
    return this.#stableEntityStates.delete(id);
  }

  public snapshot(): WorldStateSnapshot {
    const cells = [...this.#cellStates.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, state]) => Object.freeze({ key, state }));
    const stableEntities = [...this.#stableEntityStates.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([id, state]) => Object.freeze({ id, state }));
    return Object.freeze({
      version: 1 as const,
      cells: Object.freeze(cells),
      stableEntities: Object.freeze(stableEntities),
    });
  }

  public static fromSnapshot(snapshot: WorldStateSnapshot): WorldStateStore {
    if (snapshot.version !== 1) {
      throw new RangeError(`Unsupported world state snapshot version: ${String(snapshot.version)}`);
    }
    const store = new WorldStateStore();
    for (const entry of snapshot.cells) {
      store.#cellStates.set(cellKey(parseCellKey(entry.key)), freezeState(entry.state));
    }
    for (const entry of snapshot.stableEntities) {
      validateStableId(entry.id);
      store.#stableEntityStates.set(entry.id, freezeState(entry.state));
    }
    return store;
  }
}

