import {
  CHUNK_SIZE,
  DEFAULT_WORLD_SEED,
  MAX_TERRAIN_HEIGHT,
  MIN_TERRAIN_HEIGHT,
  WORLD_MAX_CELL_EXCLUSIVE,
  WORLD_MIN_CELL,
} from "./constants.ts";
import {
  chunkKey,
  chunkOrigin,
  isCellInWorld,
  isChunkInWorld,
  worldToChunk,
} from "./coords.ts";
import { hashUnit, valueNoise2D } from "./hash.ts";
import {
  LANDMARKS,
  createLandmarkInstance,
  landmarkAtCell,
  landmarkOwnsAnchor,
} from "./landmarks.ts";
import type {
  ChunkCoord,
  ChunkData,
  LandmarkDefinition,
  LandmarkInstance,
  TerrainBiome,
  VoxelMaterialRole,
  VoxelSample,
  WorldCell,
  WorldSeed,
} from "./types.ts";

const PATH_POINTS = Object.freeze([
  Object.freeze({ x: -72, z: 38 }),
  Object.freeze({ x: -25, z: -19 }),
  Object.freeze({ x: 0, z: 0 }),
  Object.freeze({ x: 35, z: 24 }),
  Object.freeze({ x: 74, z: -42 }),
]);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function distanceSquaredToSegment(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abX = bx - ax;
  const abZ = bz - az;
  const lengthSquared = abX * abX + abZ * abZ;
  const t = lengthSquared === 0 ? 0 : clamp(((x - ax) * abX + (z - az) * abZ) / lengthSquared, 0, 1);
  const closestX = ax + abX * t;
  const closestZ = az + abZ * t;
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz;
}

export function isPathCell(worldX: number, worldZ: number): boolean {
  for (let index = 0; index < PATH_POINTS.length - 1; index += 1) {
    const start = PATH_POINTS[index];
    const end = PATH_POINTS[index + 1];
    if (!start || !end) continue;
    if (distanceSquaredToSegment(worldX, worldZ, start.x, start.z, end.x, end.z) <= 1.2) {
      return true;
    }
  }
  return false;
}

/** Unstamped height; exported so tests and authored systems can verify a base. */
export function sampleRawTerrainHeight(seed: WorldSeed, worldX: number, worldZ: number): number {
  const broad = valueNoise2D(seed, worldX, worldZ, 34, "broad-height");
  const folds = valueNoise2D(seed, worldX, worldZ, 13, "fold-height");
  const detail = valueNoise2D(seed, worldX, worldZ, 5, "detail-height");

  // Sink the remote perimeter into a low shoal so the authored middle reads as an island.
  const edgeDistance = Math.min(
    worldX - WORLD_MIN_CELL,
    WORLD_MAX_CELL_EXCLUSIVE - 1 - worldX,
    worldZ - WORLD_MIN_CELL,
    WORLD_MAX_CELL_EXCLUSIVE - 1 - worldZ,
  );
  const edgeSink = clamp((14 - edgeDistance) / 14, 0, 1) * 3;
  const composed = 3.2 + broad * 3.4 + (folds - 0.5) * 3 + (detail - 0.5) * 1.2 - edgeSink;
  return clamp(Math.round(composed), MIN_TERRAIN_HEIGHT, MAX_TERRAIN_HEIGHT);
}

export function landmarkBaseY(seed: WorldSeed, landmark: LandmarkDefinition): number {
  return sampleRawTerrainHeight(seed, landmark.anchor.x, landmark.anchor.z);
}

function sampleHeight(seed: WorldSeed, worldX: number, worldZ: number): number {
  const landmark = landmarkAtCell(worldX, worldZ);
  if (landmark) return landmarkBaseY(seed, landmark);

  const rawHeight = sampleRawTerrainHeight(seed, worldX, worldZ);
  if (!isPathCell(worldX, worldZ)) return rawHeight;

  // A path may trim a sharp voxel lip by one layer, but never changes the stable base input.
  const neighborhoodAverage = Math.round(
    (rawHeight +
      sampleRawTerrainHeight(seed, worldX - 1, worldZ) +
      sampleRawTerrainHeight(seed, worldX + 1, worldZ) +
      sampleRawTerrainHeight(seed, worldX, worldZ - 1) +
      sampleRawTerrainHeight(seed, worldX, worldZ + 1)) /
      5,
  );
  return clamp(neighborhoodAverage, rawHeight - 1, rawHeight + 1);
}

function sampleBiome(seed: WorldSeed, worldX: number, worldZ: number, landmarkId: string | null): TerrainBiome {
  if (landmarkId) return "ruin";
  const edgeDistance = Math.min(
    worldX - WORLD_MIN_CELL,
    WORLD_MAX_CELL_EXCLUSIVE - 1 - worldX,
    worldZ - WORLD_MIN_CELL,
    WORLD_MAX_CELL_EXCLUSIVE - 1 - worldZ,
  );
  if (edgeDistance < 11) return "shoal";
  const moisture = valueNoise2D(seed, worldX, worldZ, 27, "biome-moisture");
  const exposure = valueNoise2D(seed, worldX, worldZ, 41, "biome-exposure");
  if (moisture > 0.62) return "wood";
  if (exposure > 0.64) return "heath";
  return "meadow";
}

function surfaceFor(biome: TerrainBiome, path: boolean): VoxelMaterialRole {
  if (path) return "path";
  switch (biome) {
    case "heath":
      return "heath";
    case "wood":
      return "moss";
    case "shoal":
      return "sand";
    case "ruin":
      return "moss";
    case "meadow":
      return "grass";
  }
}

export function sampleWorldCell(
  seed: WorldSeed = DEFAULT_WORLD_SEED,
  worldX: number,
  worldZ: number,
): WorldCell | null {
  if (!Number.isInteger(worldX) || !Number.isInteger(worldZ)) {
    throw new TypeError("World cells require integer X/Z coordinates");
  }
  if (!isCellInWorld(worldX, worldZ)) return null;

  const landmark = landmarkAtCell(worldX, worldZ);
  const landmarkId = landmark?.id ?? null;
  const path = isPathCell(worldX, worldZ);
  const biome = sampleBiome(seed, worldX, worldZ, landmarkId);

  let blocker: WorldCell["blocker"] = null;
  if (!path && !landmark) {
    const featureRoll = hashUnit(seed, worldX, worldZ, "feature-kind");
    if (biome === "wood" && featureRoll > 0.88) blocker = "tree";
    else if (biome !== "shoal" && featureRoll < 0.025) blocker = "boulder";
  }

  return Object.freeze({
    x: worldX,
    z: worldZ,
    height: sampleHeight(seed, worldX, worldZ),
    surface: surfaceFor(biome, path),
    biome,
    path,
    blocker,
    landmarkId,
  });
}

export function getLandmarksForChunk(
  seed: WorldSeed,
  coord: ChunkCoord,
): readonly LandmarkInstance[] {
  if (!isChunkInWorld(coord)) return Object.freeze([]);
  return Object.freeze(
    LANDMARKS.filter((landmark) => landmarkOwnsAnchor(landmark, coord)).map((landmark) =>
      createLandmarkInstance(landmark, landmarkBaseY(seed, landmark)),
    ),
  );
}

export function generateChunk(
  seed: WorldSeed = DEFAULT_WORLD_SEED,
  coord: ChunkCoord,
  halo = 1,
): ChunkData {
  if (!isChunkInWorld(coord)) {
    throw new RangeError(`Chunk ${chunkKey(coord)} is outside the finite world`);
  }
  if (!Number.isInteger(halo) || halo < 0 || halo > CHUNK_SIZE) {
    throw new RangeError(`Chunk halo must be an integer from 0 to ${CHUNK_SIZE}`);
  }

  const origin = chunkOrigin(coord);
  const sampleOrigin = Object.freeze({ x: origin.x - halo, z: origin.z - halo });
  const sampleSize = CHUNK_SIZE + halo * 2;
  const cells: (WorldCell | null)[] = [];
  for (let localZ = 0; localZ < sampleSize; localZ += 1) {
    for (let localX = 0; localX < sampleSize; localX += 1) {
      cells.push(sampleWorldCell(seed, sampleOrigin.x + localX, sampleOrigin.z + localZ));
    }
  }

  return Object.freeze({
    seed,
    coord: Object.freeze({ ...coord }),
    key: chunkKey(coord),
    size: CHUNK_SIZE,
    halo,
    origin,
    sampleOrigin,
    sampleSize,
    cells: Object.freeze(cells),
    landmarks: getLandmarksForChunk(seed, coord),
  });
}

function sampleLandmarkVoxel(
  seed: WorldSeed,
  worldX: number,
  y: number,
  worldZ: number,
): VoxelSample | null {
  for (const landmark of LANDMARKS) {
    const dx = worldX - landmark.anchor.x;
    const dz = worldZ - landmark.anchor.z;
    const baseY = landmarkBaseY(seed, landmark);
    const found = landmark.blocks.find(
      (candidate) => candidate.dx === dx && candidate.dz === dz && baseY + candidate.dy === y,
    );
    if (found) {
      return Object.freeze({
        material: found.material,
        solid: found.solid,
        source: "landmark" as const,
        landmarkId: landmark.id,
      });
    }
  }
  return null;
}

function sampleFeatureVoxel(
  seed: WorldSeed,
  worldX: number,
  y: number,
  worldZ: number,
): VoxelSample | null {
  for (let anchorZ = worldZ - 1; anchorZ <= worldZ + 1; anchorZ += 1) {
    for (let anchorX = worldX - 1; anchorX <= worldX + 1; anchorX += 1) {
      const anchorCell = sampleWorldCell(seed, anchorX, anchorZ);
      if (!anchorCell?.blocker) continue;

      if (anchorCell.blocker === "boulder") {
        if (anchorX === worldX && anchorZ === worldZ && y === anchorCell.height) {
          return Object.freeze({ material: "stone", solid: true, source: "feature" as const });
        }
        continue;
      }

      const dx = worldX - anchorX;
      const dz = worldZ - anchorZ;
      if (dx === 0 && dz === 0 && y >= anchorCell.height && y <= anchorCell.height + 2) {
        return Object.freeze({ material: "dark-wood", solid: true, source: "feature" as const });
      }
      const canopyBase = anchorCell.height + 3;
      const inLowerCrown = y === canopyBase && Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
      const inUpperCrown = y === canopyBase + 1 && Math.abs(dx) + Math.abs(dz) <= 1;
      if (inLowerCrown || inUpperCrown) {
        return Object.freeze({ material: "leaf", solid: true, source: "feature" as const });
      }
    }
  }
  return null;
}

export function sampleVoxel(
  seed: WorldSeed = DEFAULT_WORLD_SEED,
  worldX: number,
  y: number,
  worldZ: number,
): VoxelSample | null {
  if (!Number.isInteger(worldX) || !Number.isInteger(y) || !Number.isInteger(worldZ)) {
    throw new TypeError("Voxel samples require integer X/Y/Z coordinates");
  }
  if (!isCellInWorld(worldX, worldZ)) return null;
  if (y < 0) {
    return Object.freeze({ material: "bedrock", solid: true, source: "terrain" as const });
  }

  const landmarkVoxel = sampleLandmarkVoxel(seed, worldX, y, worldZ);
  if (landmarkVoxel) return landmarkVoxel;

  const cell = sampleWorldCell(seed, worldX, worldZ);
  if (!cell) return null;
  if (y < cell.height) {
    let material: VoxelMaterialRole = "stone";
    if (y === cell.height - 1) material = cell.surface;
    else if (y >= cell.height - 3) material = "earth";
    return Object.freeze({ material, solid: true, source: "terrain" as const });
  }

  return sampleFeatureVoxel(seed, worldX, y, worldZ);
}

export function createVoxelSampler(seed: WorldSeed = DEFAULT_WORLD_SEED) {
  return (worldX: number, y: number, worldZ: number): VoxelSample | null =>
    sampleVoxel(seed, worldX, y, worldZ);
}

export function owningChunkForCell(worldX: number, worldZ: number): ChunkCoord | null {
  if (!isCellInWorld(worldX, worldZ)) return null;
  return worldToChunk(worldX, worldZ);
}

