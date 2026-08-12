import { chunkKey, worldToChunk } from "./coords.ts";
import { hashString } from "./hash.ts";
import type {
  AuthoredTraversalCell,
  CellCoord,
  ChunkCoord,
  GrappleAnchorDefinition,
  GrappleBracketCuboidDefinition,
  OcclusionWitnessDefinition,
  RecoveryVolumeDefinition,
  RetrievalSpanDefinition,
  TraversalPadDefinition,
  WorldPoint3,
} from "./types.ts";

type AnchorWithoutDigest = Omit<GrappleAnchorDefinition, "routeDigest">;
type RecoveryVolumeWithoutDigest = Omit<RecoveryVolumeDefinition, "routeDigest">;

interface CanonicalRetrievalSpan {
  readonly id: string;
  readonly title: string;
  readonly pads: readonly TraversalPadDefinition[];
  readonly anchors: readonly AnchorWithoutDigest[];
  readonly recoveryVolumes: readonly RecoveryVolumeWithoutDigest[];
  readonly occlusionWitness: OcclusionWitnessDefinition;
  readonly terrainCells: readonly AuthoredTraversalCell[];
}

function point(x: number, y: number, z: number): WorldPoint3 {
  return Object.freeze({ x, y, z });
}

function cell(x: number, z: number): CellCoord {
  return Object.freeze({ x, z });
}

function chunk(x: number, z: number): ChunkCoord {
  return Object.freeze({ x, z });
}

function cuboid(
  centerOffset: WorldPoint3,
  size: WorldPoint3,
  material: GrappleBracketCuboidDefinition["material"],
): GrappleBracketCuboidDefinition {
  return Object.freeze({ centerOffset, size, material, solid: false as const });
}

function buildForkBracket(): readonly GrappleBracketCuboidDefinition[] {
  return Object.freeze([
    cuboid(point(-0.72, -0.9, 0), point(0.28, 1.8, 0.28), "pale-stone"),
    cuboid(point(0.72, -0.9, 0), point(0.28, 1.8, 0.28), "pale-stone"),
    cuboid(point(0, -1.66, 0), point(1.72, 0.28, 0.28), "pale-stone"),
    cuboid(point(0, -0.25, 0), point(0.34, 0.34, 0.34), "ember"),
  ]);
}

function pad(
  id: string,
  landing: WorldPoint3,
  supportCells: readonly CellCoord[],
): TraversalPadDefinition {
  return Object.freeze({ id, landing, supportCells: Object.freeze([...supportCells]) });
}

function anchor(
  id: string,
  socket: WorldPoint3,
  landing: WorldPoint3,
  ownerChunk: ChunkCoord,
  priority: number,
): AnchorWithoutDigest {
  return Object.freeze({
    id,
    routeId: "retrieval-span",
    socket,
    landing,
    ownerChunk,
    maxRange: 12,
    priority,
    enabled: true,
    bracketCuboids: buildForkBracket(),
  });
}

function recoveryVolume(
  id: string,
  ownerChunk: ChunkCoord,
  min: WorldPoint3,
  max: WorldPoint3,
  restore: WorldPoint3,
): RecoveryVolumeWithoutDigest {
  return Object.freeze({
    id,
    routeId: "retrieval-span",
    ownerChunk,
    min,
    max,
    restore,
  });
}

function terrainCell(
  x: number,
  z: number,
  height: number,
  kind: AuthoredTraversalCell["kind"],
): AuthoredTraversalCell {
  return Object.freeze({ x, z, height, path: true as const, kind });
}

const CANONICAL_RETRIEVAL_SPAN: CanonicalRetrievalSpan = Object.freeze({
  id: "retrieval-span",
  title: "The Retrieval Span",
  pads: Object.freeze([
    pad("retrieval-span:near-pad", point(-20, 6, -15), [
      cell(-21, -16),
      cell(-20, -16),
      cell(-21, -15),
      cell(-20, -15),
    ]),
    pad("retrieval-span:far-pad", point(-26, 7, -19), [
      cell(-27, -20),
      cell(-26, -20),
      cell(-27, -19),
      cell(-26, -19),
    ]),
  ]),
  anchors: Object.freeze([
    anchor(
      "retrieval-span:far",
      point(-27, 11, -20),
      point(-26, 7, -19),
      chunk(-3, -2),
      0,
    ),
    anchor(
      "retrieval-span:return",
      point(-19, 9, -14),
      point(-20, 6, -15),
      chunk(-2, -2),
      1,
    ),
  ]),
  recoveryVolumes: Object.freeze([
    recoveryVolume(
      "retrieval-span:near-rift",
      chunk(-2, -2),
      point(-24, 1.5, -18),
      point(-21, 5.75, -15),
      point(-20, 6, -15),
    ),
    recoveryVolume(
      "retrieval-span:far-rift",
      chunk(-3, -2),
      point(-27, 1.5, -19),
      point(-24, 6.75, -16),
      point(-26, 7, -19),
    ),
  ]),
  occlusionWitness: Object.freeze({
    id: "retrieval-span:occlusion-witness",
    stance: point(-25.5, 8, -20.5),
    aimWorld: Object.freeze({ x: -1.5, z: 0.5 }),
    targetAnchorId: "retrieval-span:far",
    blockerCell: point(-27, 10, -21),
  }),
  // Sorted by Z, then X. The low cells retain a visible ochre path floor.
  terrainCells: Object.freeze([
    terrainCell(-27, -20, 7, "far-pad"),
    terrainCell(-26, -20, 7, "far-pad"),
    terrainCell(-27, -19, 7, "far-pad"),
    terrainCell(-26, -19, 7, "far-pad"),
    terrainCell(-27, -18, 2, "cut"),
    terrainCell(-26, -18, 2, "cut"),
    terrainCell(-25, -18, 2, "cut"),
    terrainCell(-24, -18, 2, "cut"),
    terrainCell(-26, -17, 2, "cut"),
    terrainCell(-25, -17, 2, "cut"),
    terrainCell(-24, -17, 2, "cut"),
    terrainCell(-23, -17, 2, "cut"),
    terrainCell(-22, -17, 2, "cut"),
    terrainCell(-23, -16, 2, "cut"),
    terrainCell(-22, -16, 2, "cut"),
    terrainCell(-21, -16, 6, "near-pad"),
    terrainCell(-20, -16, 6, "near-pad"),
    terrainCell(-21, -15, 6, "near-pad"),
    terrainCell(-20, -15, 6, "near-pad"),
  ]),
});

/** Digest of the canonical facts above; the derived digest fields are excluded. */
export const RETRIEVAL_SPAN_ROUTE_DIGEST = `retrieval-span-v1:${hashString(
  JSON.stringify(CANONICAL_RETRIEVAL_SPAN),
).toString(16).padStart(8, "0")}`;

const anchors = Object.freeze(
  CANONICAL_RETRIEVAL_SPAN.anchors.map((value) =>
    Object.freeze({ ...value, routeDigest: RETRIEVAL_SPAN_ROUTE_DIGEST }),
  ),
);
const recoveryVolumes = Object.freeze(
  CANONICAL_RETRIEVAL_SPAN.recoveryVolumes.map((value) =>
    Object.freeze({ ...value, routeDigest: RETRIEVAL_SPAN_ROUTE_DIGEST }),
  ),
);

export const RETRIEVAL_SPAN: RetrievalSpanDefinition = Object.freeze({
  id: CANONICAL_RETRIEVAL_SPAN.id,
  title: CANONICAL_RETRIEVAL_SPAN.title,
  digest: RETRIEVAL_SPAN_ROUTE_DIGEST,
  pads: CANONICAL_RETRIEVAL_SPAN.pads,
  anchors,
  recoveryVolumes,
  occlusionWitness: CANONICAL_RETRIEVAL_SPAN.occlusionWitness,
  terrainCells: CANONICAL_RETRIEVAL_SPAN.terrainCells,
});

const TERRAIN_BY_CELL = new Map(
  RETRIEVAL_SPAN.terrainCells.map((value) => [`${value.x}:${value.z}`, value] as const),
);

export function getRetrievalSpanTerrainCell(
  worldX: number,
  worldZ: number,
): AuthoredTraversalCell | null {
  if (!Number.isInteger(worldX) || !Number.isInteger(worldZ)) return null;
  return TERRAIN_BY_CELL.get(`${worldX}:${worldZ}`) ?? null;
}

export function getGrappleAnchorsForChunk(
  coord: ChunkCoord,
): readonly GrappleAnchorDefinition[] {
  const key = chunkKey(coord);
  return Object.freeze(RETRIEVAL_SPAN.anchors.filter((value) => chunkKey(value.ownerChunk) === key));
}

export function getRecoveryVolumesForChunk(
  coord: ChunkCoord,
): readonly RecoveryVolumeDefinition[] {
  const key = chunkKey(coord);
  return Object.freeze(
    RETRIEVAL_SPAN.recoveryVolumes.filter((value) => chunkKey(value.ownerChunk) === key),
  );
}

export function containsPointInRecoveryVolume(
  volume: RecoveryVolumeDefinition,
  value: WorldPoint3,
): boolean {
  return (
    Number.isFinite(value.x) &&
    Number.isFinite(value.y) &&
    Number.isFinite(value.z) &&
    value.x >= volume.min.x && value.x < volume.max.x &&
    value.y >= volume.min.y && value.y < volume.max.y &&
    value.z >= volume.min.z && value.z < volume.max.z
  );
}

export function findRetrievalSpanRecoveryVolume(
  value: WorldPoint3,
): RecoveryVolumeDefinition | null {
  return RETRIEVAL_SPAN.recoveryVolumes.find((volume) =>
    containsPointInRecoveryVolume(volume, value),
  ) ?? null;
}

/** Runtime assertion helper for tests and descriptor consumers. */
export function expectedOwnerForGrappleSocket(socket: WorldPoint3): ChunkCoord {
  return worldToChunk(Math.floor(socket.x), Math.floor(socket.z));
}
