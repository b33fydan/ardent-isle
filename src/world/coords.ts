import {
  CHUNK_SIZE,
  WORLD_MAX_CELL_EXCLUSIVE,
  WORLD_MAX_CHUNK,
  WORLD_MIN_CELL,
  WORLD_MIN_CHUNK,
} from "./constants.ts";
import type { CellCoord, ChunkCoord, ChunkData, LocalCoord, WorldCell } from "./types.ts";

function assertInteger(label: string, value: number): void {
  if (!Number.isInteger(value)) {
    throw new TypeError(`${label} must be an integer, received ${value}`);
  }
}

export function chunkKey(coord: ChunkCoord): string {
  assertInteger("chunk x", coord.x);
  assertInteger("chunk z", coord.z);
  return `${coord.x}:${coord.z}`;
}

export function parseChunkKey(key: string): ChunkCoord {
  const match = /^(-?\d+):(-?\d+)$/.exec(key);
  if (!match) {
    throw new TypeError(`Invalid chunk key: ${key}`);
  }
  return Object.freeze({ x: Number(match[1]), z: Number(match[2]) });
}

export function cellKey(coord: CellCoord): string {
  assertInteger("cell x", coord.x);
  assertInteger("cell z", coord.z);
  return `${coord.x}:${coord.z}`;
}

export function parseCellKey(key: string): CellCoord {
  return parseChunkKey(key);
}

export function worldToChunk(worldX: number, worldZ: number): ChunkCoord {
  assertInteger("world x", worldX);
  assertInteger("world z", worldZ);
  return Object.freeze({
    x: Math.floor(worldX / CHUNK_SIZE),
    z: Math.floor(worldZ / CHUNK_SIZE),
  });
}

export function worldToLocal(worldX: number, worldZ: number): LocalCoord {
  const chunk = worldToChunk(worldX, worldZ);
  return Object.freeze({
    x: worldX - chunk.x * CHUNK_SIZE,
    z: worldZ - chunk.z * CHUNK_SIZE,
  });
}

export function chunkOrigin(coord: ChunkCoord): CellCoord {
  return Object.freeze({ x: coord.x * CHUNK_SIZE, z: coord.z * CHUNK_SIZE });
}

export function chunkBounds(coord: ChunkCoord): Readonly<{
  minX: number;
  maxXExclusive: number;
  minZ: number;
  maxZExclusive: number;
}> {
  const origin = chunkOrigin(coord);
  return Object.freeze({
    minX: origin.x,
    maxXExclusive: origin.x + CHUNK_SIZE,
    minZ: origin.z,
    maxZExclusive: origin.z + CHUNK_SIZE,
  });
}

export function isChunkInWorld(coord: ChunkCoord): boolean {
  return (
    Number.isInteger(coord.x) &&
    Number.isInteger(coord.z) &&
    coord.x >= WORLD_MIN_CHUNK &&
    coord.x <= WORLD_MAX_CHUNK &&
    coord.z >= WORLD_MIN_CHUNK &&
    coord.z <= WORLD_MAX_CHUNK
  );
}

export function isCellInWorld(worldX: number, worldZ: number): boolean {
  return (
    Number.isInteger(worldX) &&
    Number.isInteger(worldZ) &&
    worldX >= WORLD_MIN_CELL &&
    worldX < WORLD_MAX_CELL_EXCLUSIVE &&
    worldZ >= WORLD_MIN_CELL &&
    worldZ < WORLD_MAX_CELL_EXCLUSIVE
  );
}

export function isCellOwnedByChunk(coord: ChunkCoord, worldX: number, worldZ: number): boolean {
  const owner = worldToChunk(worldX, worldZ);
  return owner.x === coord.x && owner.z === coord.z;
}

export function enumerateWorldChunks(): readonly ChunkCoord[] {
  const chunks: ChunkCoord[] = [];
  for (let z = WORLD_MIN_CHUNK; z <= WORLD_MAX_CHUNK; z += 1) {
    for (let x = WORLD_MIN_CHUNK; x <= WORLD_MAX_CHUNK; x += 1) {
      chunks.push(Object.freeze({ x, z }));
    }
  }
  return Object.freeze(chunks);
}

export function chunkDistance(a: ChunkCoord, b: ChunkCoord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
}

export function getChunkCell(chunk: ChunkData, worldX: number, worldZ: number): WorldCell | null {
  const localX = worldX - chunk.sampleOrigin.x;
  const localZ = worldZ - chunk.sampleOrigin.z;
  if (localX < 0 || localZ < 0 || localX >= chunk.sampleSize || localZ >= chunk.sampleSize) {
    return null;
  }
  return chunk.cells[localZ * chunk.sampleSize + localX] ?? null;
}

export function getInteriorCells(chunk: ChunkData): readonly WorldCell[] {
  const cells: WorldCell[] = [];
  for (let localZ = 0; localZ < CHUNK_SIZE; localZ += 1) {
    for (let localX = 0; localX < CHUNK_SIZE; localX += 1) {
      const cell = getChunkCell(chunk, chunk.origin.x + localX, chunk.origin.z + localZ);
      if (cell) cells.push(cell);
    }
  }
  return Object.freeze(cells);
}

