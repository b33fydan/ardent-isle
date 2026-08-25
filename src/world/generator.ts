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
import {
  getGrappleAnchorsForChunk,
  getRecoveryVolumesForChunk,
  getRetrievalSpanTerrainCell,
} from "./retrievalSpan.ts";
import { getEncounterDefinitionsForChunk } from "./cinderRoadEncounter.ts";
import { getArchiveFirstNightDefinitionsForChunk } from "./archiveFirstNight.ts";
import type {
  ChunkCoord,
  ChunkData,
  LandmarkDefinition,
  LandmarkInstance,
  TerrainSurfaceRegion,
  VoxelMaterialRole,
  VoxelSample,
  WorldCell,
  WorldSeed,
} from "./types.ts";

export const PRESENTATION_ROUTE_POINTS = Object.freeze([
  Object.freeze({ x: -48, z: -38 }),
  Object.freeze({ x: -42, z: -35 }),
  Object.freeze({ x: -34, z: -33 }),
  Object.freeze({ x: -32, z: -26 }),
  Object.freeze({ x: -27, z: -21 }),
  Object.freeze({ x: -23, z: -16 }),
  Object.freeze({ x: -16, z: -14 }),
  Object.freeze({ x: -8, z: -8 }),
  Object.freeze({ x: 0, z: 0 }),
  Object.freeze({ x: 7, z: 5 }),
  Object.freeze({ x: 11, z: 7 }),
  Object.freeze({ x: 10, z: 11 }),
  Object.freeze({ x: 12, z: 14 }),
  Object.freeze({ x: 21, z: 14 }),
  Object.freeze({ x: 28, z: 20 }),
  Object.freeze({ x: 34, z: 22 }),
  Object.freeze({ x: 37, z: 23 }),
  Object.freeze({ x: 41, z: 25 }),
  Object.freeze({ x: 67, z: 42 }),
]);

function requireLandmark(id: string): LandmarkDefinition {
  const landmark = LANDMARKS.find((candidate) => candidate.id === id);
  if (!landmark) throw new Error(`${id} landmark definition is required`);
  return landmark;
}

const CINDER_CROWN = requireLandmark("cinder-crown");

const CINDER_CROWN_SOLID_BASE_COLUMNS: ReadonlySet<string> = new Set(
  CINDER_CROWN.blocks
    .filter((block) => block.dy === 0 && block.solid)
    .map((block) => `${block.dx}:${block.dz}`),
);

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
  for (let index = 0; index < PRESENTATION_ROUTE_POINTS.length - 1; index += 1) {
    const start = PRESENTATION_ROUTE_POINTS[index];
    const end = PRESENTATION_ROUTE_POINTS[index + 1];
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
  // Authored forms occupy raised, walkable shelves rather than sitting on the
  // procedural field like scattered props.
  return clamp(
    sampleRawTerrainHeight(seed, landmark.anchor.x, landmark.anchor.z) + 2,
    MIN_TERRAIN_HEIGHT,
    MAX_TERRAIN_HEIGHT,
  );
}

function distanceToLandmarkFootprint(
  worldX: number,
  worldZ: number,
  landmark: LandmarkDefinition,
): number {
  const dx = worldX - landmark.anchor.x;
  const dz = worldZ - landmark.anchor.z;
  const gapX = Math.max(landmark.footprint.minX - dx, 0, dx - landmark.footprint.maxX);
  const gapZ = Math.max(landmark.footprint.minZ - dz, 0, dz - landmark.footprint.maxZ);
  return Math.max(gapX, gapZ);
}

function isCinderCrownCourtExclusion(worldX: number, worldZ: number): boolean {
  const dx = worldX - CINDER_CROWN.anchor.x;
  const dz = worldZ - CINDER_CROWN.anchor.z;
  return isPathCell(worldX, worldZ) || CINDER_CROWN_SOLID_BASE_COLUMNS.has(`${dx}:${dz}`);
}

function sampleCinderCrownCourtHeight(seed: WorldSeed, worldX: number, worldZ: number): number {
  const baseY = landmarkBaseY(seed, CINDER_CROWN);
  const dx = worldX - CINDER_CROWN.anchor.x;
  const dz = worldZ - CINDER_CROWN.anchor.z;
  const diagonal = dx - dz;
  const inCourtWedge = dz >= -1 && dz <= 6 && diagonal >= -7 && diagonal <= -2;
  if (!inCourtWedge || isCinderCrownCourtExclusion(worldX, worldZ)) return baseY;

  const onWedgeBoundary = dz === -1 || dz === 6 || diagonal === -7 || diagonal === -2;
  const besideRaisedCauseway = ([
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const).some(([offsetX, offsetZ]) =>
    isCinderCrownCourtExclusion(worldX + offsetX, worldZ + offsetZ),
  );
  return baseY - (onWedgeBoundary || besideRaisedCauseway ? 1 : 2);
}

function sampleAuthoredHeight(seed: WorldSeed, worldX: number, worldZ: number): number {
  const landmark = landmarkAtCell(worldX, worldZ);
  if (landmark) {
    if (landmark.id === CINDER_CROWN.id) {
      return sampleCinderCrownCourtHeight(seed, worldX, worldZ);
    }
    return landmarkBaseY(seed, landmark);
  }

  const rawHeight = sampleRawTerrainHeight(seed, worldX, worldZ);
  for (const candidate of LANDMARKS) {
    const distance = distanceToLandmarkFootprint(worldX, worldZ, candidate);
    if (distance <= 2) return landmarkBaseY(seed, candidate) - 1;
    if (distance <= 4) return landmarkBaseY(seed, candidate) - 2;
    if (distance <= 6) {
      const shelf = landmarkBaseY(seed, candidate) - 3;
      return clamp(rawHeight, shelf - 1, shelf + 1);
    }
  }
  return rawHeight;
}

function sampleHeight(
  seed: WorldSeed,
  worldX: number,
  worldZ: number,
): number {
  const traversalCell = getRetrievalSpanTerrainCell(worldX, worldZ);
  // The pinned span belongs to the shipped authored world. Alternate seeds are
  // generator fixtures and retain their own landmark shelves.
  if (seed === DEFAULT_WORLD_SEED && traversalCell) return traversalCell.height;
  const authoredHeight = sampleAuthoredHeight(seed, worldX, worldZ);
  if (!isPathCell(worldX, worldZ)) return authoredHeight;

  // A path may trim a sharp voxel lip by one layer while retaining the authored
  // shelves that make the two approaches readable and traversable.
  const neighborhoodAverage = Math.round(
    (authoredHeight +
      sampleAuthoredHeight(seed, worldX - 1, worldZ) +
      sampleAuthoredHeight(seed, worldX + 1, worldZ) +
      sampleAuthoredHeight(seed, worldX, worldZ - 1) +
      sampleAuthoredHeight(seed, worldX, worldZ + 1)) /
      5,
  );
  return clamp(neighborhoodAverage, authoredHeight - 1, authoredHeight + 1);
}

function sampleSurfaceRegion(
  seed: WorldSeed,
  worldX: number,
  worldZ: number,
  landmarkId: string | null,
): TerrainSurfaceRegion {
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
  if (moisture > 0.7) return "wood";
  if (exposure > 0.74) return "heath";
  return "meadow";
}

function surfaceFor(surfaceRegion: TerrainSurfaceRegion, path: boolean): VoxelMaterialRole {
  if (path) return "path";
  switch (surfaceRegion) {
    case "heath":
      return "heath";
    case "wood":
      return "moss";
    case "shoal":
      return "sand";
    case "ruin":
      return "stone";
    case "meadow":
      return "grass";
  }
}

function retrievalSpanSurfaceFor(
  kind: NonNullable<ReturnType<typeof getRetrievalSpanTerrainCell>>["kind"],
): VoxelMaterialRole {
  // The authored facts already distinguish staging pads from the lowered cut.
  // Reusing that semantic split for top-face value makes the traversal fixture
  // readable without changing its cells, heights, path flags, or collision.
  return kind === "cut" ? "dark-stone" : "pale-stone";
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

  const traversalCell = seed === DEFAULT_WORLD_SEED
    ? getRetrievalSpanTerrainCell(worldX, worldZ)
    : null;
  const landmark = landmarkAtCell(worldX, worldZ);
  const landmarkId = landmark?.id ?? null;
  const path = isPathCell(worldX, worldZ)
    || traversalCell?.path === true;
  const surfaceRegion = sampleSurfaceRegion(seed, worldX, worldZ, landmarkId);

  let blocker: WorldCell["blocker"] = null;
  if (!path && !landmark) {
    const featureRoll = hashUnit(seed, worldX, worldZ, "feature-kind");
    if (surfaceRegion === "wood" && featureRoll > 0.955) blocker = "tree";
    else if (surfaceRegion !== "shoal" && featureRoll < 0.008) blocker = "boulder";
  }

  return Object.freeze({
    x: worldX,
    z: worldZ,
    height: sampleHeight(seed, worldX, worldZ),
    surface: traversalCell
      ? retrievalSpanSurfaceFor(traversalCell.kind)
      : surfaceFor(surfaceRegion, path),
    surfaceRegion,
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

  const archiveFirstNight = getArchiveFirstNightDefinitionsForChunk(coord);
  const archiveFirstNightDefinitions = Object.freeze([
    ...archiveFirstNight.wardEmbers,
    ...archiveFirstNight.archiveThresholds,
    ...archiveFirstNight.firstNights,
  ]);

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
    grappleAnchors: getGrappleAnchorsForChunk(coord),
    recoveryVolumes: getRecoveryVolumesForChunk(coord),
    encounters: Object.freeze([
      ...getEncounterDefinitionsForChunk(coord),
      ...archiveFirstNight.firstNights,
    ]),
    archiveFirstNightDefinitions,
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
    if (
      dx < landmark.footprint.minX ||
      dx > landmark.footprint.maxX ||
      dz < landmark.footprint.minZ ||
      dz > landmark.footprint.maxZ
    ) {
      continue;
    }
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
