import { chunkKey } from "./coords.ts";
import { hashString } from "./hash.ts";
import type { CellCoord, ChunkCoord, WorldPoint3 } from "./types.ts";

export interface WardEmberCanonicalDefinition {
  readonly id: "cinder-court:ward-ember";
  readonly title: "Ward Ember";
  readonly ownerChunk: ChunkCoord;
  readonly unlockEncounter: Readonly<{
    readonly id: "cinder-court";
    readonly digest: "cinder-court-v1:a015d63f";
  }>;
  readonly supportCell: CellCoord;
  readonly position: WorldPoint3;
  readonly interactRadius: 1.25;
}

export interface WardEmberDefinition extends WardEmberCanonicalDefinition {
  readonly digest: string;
}

export interface ArchiveThresholdCanonicalDefinition {
  readonly id: "archive-threshold";
  readonly title: "The Archive Threshold";
  readonly ownerChunk: ChunkCoord;
  readonly arrival: WorldPoint3;
  readonly thresholdVolume: Readonly<{
    readonly min: WorldPoint3;
    readonly max: WorldPoint3;
  }>;
  readonly nightReset: WorldPoint3;
  readonly buildZone: Readonly<{
    readonly minCell: CellCoord;
    readonly maxCell: CellCoord;
    readonly groundY: 5;
  }>;
  readonly beacon: Readonly<{
    readonly id: "archive-threshold:grounding-beacon";
    readonly title: "Grounding Beacon";
    readonly interactRadius: 1.6;
    readonly minimumPlayerClearance: 0.7;
    readonly pulseRadius: 2.75;
  }>;
}

export interface ArchiveThresholdDefinition extends ArchiveThresholdCanonicalDefinition {
  readonly digest: string;
}

export interface FirstNightCanonicalDefinition {
  readonly id: "archive-threshold:first-night";
  readonly title: "The First Night";
  readonly ownerChunk: ChunkCoord;
  readonly entryVolume: Readonly<{
    readonly min: WorldPoint3;
    readonly max: WorldPoint3;
  }>;
  readonly floorY: 5;
  readonly bodyCenterBounds: Readonly<{
    readonly min: Readonly<{ x: number; z: number }>;
    readonly max: Readonly<{ x: number; z: number }>;
  }>;
  readonly floorCells: readonly CellCoord[];
  readonly reset: WorldPoint3;
  readonly enemy: Readonly<{
    readonly id: "archive-threshold:ash-prowler";
    readonly spawn: WorldPoint3;
    readonly facing: Readonly<{ x: number; z: number }>;
    readonly aggro: Readonly<{ readonly enter: 5.25; readonly retain: 6.25 }>;
    readonly attack: Readonly<{
      readonly acquire: 1.55;
      readonly hit: 1.25;
      readonly cancelBeyond: 1.85;
    }>;
    readonly grappleSocketHeight: null;
  }>;
}

export interface FirstNightDefinition extends FirstNightCanonicalDefinition {
  readonly digest: string;
}

export type ArchiveFirstNightDefinition =
  | WardEmberDefinition
  | ArchiveThresholdDefinition
  | FirstNightDefinition;

export interface ArchiveFirstNightChunkDefinitions {
  readonly wardEmbers: readonly WardEmberDefinition[];
  readonly archiveThresholds: readonly ArchiveThresholdDefinition[];
  readonly firstNights: readonly FirstNightDefinition[];
}

function point(x: number, y: number, z: number): WorldPoint3 {
  return Object.freeze({ x, y, z });
}

function planar(x: number, z: number): Readonly<{ x: number; z: number }> {
  return Object.freeze({ x, z });
}

function cell(x: number, z: number): CellCoord {
  return Object.freeze({ x, z });
}

/** Exact canonical JSON from the approved Slice 3A contract. */
export const WARD_EMBER_CANONICAL_DEFINITION: WardEmberCanonicalDefinition = Object.freeze({
  id: "cinder-court:ward-ember",
  title: "Ward Ember",
  ownerChunk: Object.freeze({ x: -3, z: -3 }),
  unlockEncounter: Object.freeze({
    id: "cinder-court",
    digest: "cinder-court-v1:a015d63f",
  }),
  supportCell: cell(-31, -29),
  position: point(-30.5, 8.55, -28.5),
  interactRadius: 1.25,
});

export const WARD_EMBER_DEFINITION_DIGEST = `ward-ember-v1:${hashString(
  JSON.stringify(WARD_EMBER_CANONICAL_DEFINITION),
).toString(16).padStart(8, "0")}`;

export const WARD_EMBER_DEFINITION: WardEmberDefinition = Object.freeze({
  ...WARD_EMBER_CANONICAL_DEFINITION,
  digest: WARD_EMBER_DEFINITION_DIGEST,
});

/** Exact canonical JSON from the approved Slice 3A contract. */
export const ARCHIVE_THRESHOLD_CANONICAL_DEFINITION: ArchiveThresholdCanonicalDefinition = Object.freeze({
  id: "archive-threshold",
  title: "The Archive Threshold",
  ownerChunk: Object.freeze({ x: 0, z: 0 }),
  arrival: point(0.5, 5, 0.5),
  thresholdVolume: Object.freeze({
    min: point(-1, 4.5, -1),
    max: point(3, 7, 6),
  }),
  nightReset: point(0.5, 5, 2.5),
  buildZone: Object.freeze({
    minCell: cell(0, 3),
    maxCell: cell(2, 5),
    groundY: 5,
  }),
  beacon: Object.freeze({
    id: "archive-threshold:grounding-beacon",
    title: "Grounding Beacon",
    interactRadius: 1.6,
    minimumPlayerClearance: 0.7,
    pulseRadius: 2.75,
  }),
});

export const ARCHIVE_THRESHOLD_DEFINITION_DIGEST = `archive-threshold-v1:${hashString(
  JSON.stringify(ARCHIVE_THRESHOLD_CANONICAL_DEFINITION),
).toString(16).padStart(8, "0")}`;

export const ARCHIVE_THRESHOLD_DEFINITION: ArchiveThresholdDefinition = Object.freeze({
  ...ARCHIVE_THRESHOLD_CANONICAL_DEFINITION,
  digest: ARCHIVE_THRESHOLD_DEFINITION_DIGEST,
});

const FIRST_NIGHT_FLOOR_CELLS = Object.freeze([
  cell(-1, 2), cell(0, 2), cell(1, 2), cell(2, 2),
  cell(-1, 3), cell(0, 3), cell(1, 3), cell(2, 3),
  cell(-1, 4), cell(0, 4), cell(1, 4), cell(2, 4),
  cell(-1, 5), cell(0, 5), cell(1, 5), cell(2, 5),
  cell(-1, 6), cell(0, 6), cell(1, 6), cell(2, 6),
  cell(-1, 7), cell(0, 7), cell(1, 7), cell(2, 7),
  cell(-1, 8), cell(0, 8), cell(1, 8), cell(2, 8),
  cell(-1, 9), cell(0, 9), cell(1, 9), cell(2, 9),
]);

/** Exact canonical JSON from the approved Slice 3A contract. */
export const FIRST_NIGHT_CANONICAL_DEFINITION: FirstNightCanonicalDefinition = Object.freeze({
  id: "archive-threshold:first-night",
  title: "The First Night",
  ownerChunk: Object.freeze({ x: 0, z: 0 }),
  entryVolume: Object.freeze({
    min: point(-0.5, 4.5, 2.5),
    max: point(3, 7, 6),
  }),
  floorY: 5,
  bodyCenterBounds: Object.freeze({
    min: planar(-0.66, 2.34),
    max: planar(2.66, 9.66),
  }),
  floorCells: FIRST_NIGHT_FLOOR_CELLS,
  reset: point(0.5, 5, 2.5),
  enemy: Object.freeze({
    id: "archive-threshold:ash-prowler",
    spawn: point(1.5, 5, 9.5),
    facing: planar(0, -1),
    aggro: Object.freeze({ enter: 5.25, retain: 6.25 }),
    attack: Object.freeze({ acquire: 1.55, hit: 1.25, cancelBeyond: 1.85 }),
    grappleSocketHeight: null,
  }),
});

export const FIRST_NIGHT_DEFINITION_DIGEST = `first-night-v1:${hashString(
  JSON.stringify(FIRST_NIGHT_CANONICAL_DEFINITION),
).toString(16).padStart(8, "0")}`;

export const FIRST_NIGHT_DEFINITION: FirstNightDefinition = Object.freeze({
  ...FIRST_NIGHT_CANONICAL_DEFINITION,
  digest: FIRST_NIGHT_DEFINITION_DIGEST,
});

export const ARCHIVE_FIRST_NIGHT_CANONICAL_DIGEST_RECORD = Object.freeze({
  wardEmberDigest: WARD_EMBER_DEFINITION_DIGEST,
  archiveThresholdDigest: ARCHIVE_THRESHOLD_DEFINITION_DIGEST,
  firstNightDigest: FIRST_NIGHT_DEFINITION_DIGEST,
});

export const ARCHIVE_FIRST_NIGHT_DEFINITION_DIGEST = `archive-first-night-v1:${hashString(
  JSON.stringify(ARCHIVE_FIRST_NIGHT_CANONICAL_DIGEST_RECORD),
).toString(16).padStart(8, "0")}`;

export const ARCHIVE_THRESHOLD_BUILD_CELLS: readonly CellCoord[] = Object.freeze(
  Array.from({ length: 3 }, (_, zOffset) =>
    Array.from({ length: 3 }, (_, xOffset) => cell(
      ARCHIVE_THRESHOLD_DEFINITION.buildZone.minCell.x + xOffset,
      ARCHIVE_THRESHOLD_DEFINITION.buildZone.minCell.z + zOffset,
    )),
  ).flat(),
);

const EMPTY_WARD_EMBERS = Object.freeze([]) as readonly WardEmberDefinition[];
const EMPTY_ARCHIVE_THRESHOLDS = Object.freeze([]) as readonly ArchiveThresholdDefinition[];
const EMPTY_FIRST_NIGHTS = Object.freeze([]) as readonly FirstNightDefinition[];
const WARD_EMBERS = Object.freeze([WARD_EMBER_DEFINITION]);
const ARCHIVE_THRESHOLDS = Object.freeze([ARCHIVE_THRESHOLD_DEFINITION]);
const FIRST_NIGHTS = Object.freeze([FIRST_NIGHT_DEFINITION]);

/** Coordinate-pure, renderer-free owner lookup suitable for chunk generation. */
export function getArchiveFirstNightDefinitionsForChunk(
  coord: ChunkCoord,
): ArchiveFirstNightChunkDefinitions {
  const key = chunkKey(coord);
  return Object.freeze({
    wardEmbers: key === chunkKey(WARD_EMBER_DEFINITION.ownerChunk)
      ? WARD_EMBERS
      : EMPTY_WARD_EMBERS,
    archiveThresholds: key === chunkKey(ARCHIVE_THRESHOLD_DEFINITION.ownerChunk)
      ? ARCHIVE_THRESHOLDS
      : EMPTY_ARCHIVE_THRESHOLDS,
    firstNights: key === chunkKey(FIRST_NIGHT_DEFINITION.ownerChunk)
      ? FIRST_NIGHTS
      : EMPTY_FIRST_NIGHTS,
  });
}

export function getArchiveFirstNightDefinitionOwner(
  definitionId: string,
): ChunkCoord | null {
  switch (definitionId) {
    case WARD_EMBER_DEFINITION.id:
      return WARD_EMBER_DEFINITION.ownerChunk;
    case ARCHIVE_THRESHOLD_DEFINITION.id:
      return ARCHIVE_THRESHOLD_DEFINITION.ownerChunk;
    case FIRST_NIGHT_DEFINITION.id:
      return FIRST_NIGHT_DEFINITION.ownerChunk;
    default:
      return null;
  }
}

export function isArchiveThresholdBuildCell(value: Readonly<{ x: number; z: number }>): boolean {
  const { minCell, maxCell } = ARCHIVE_THRESHOLD_DEFINITION.buildZone;
  return (
    Number.isInteger(value.x)
    && Number.isInteger(value.z)
    && value.x >= minCell.x
    && value.x <= maxCell.x
    && value.z >= minCell.z
    && value.z <= maxCell.z
  );
}

export function getGroundingBeaconPositionForCell(value: CellCoord): WorldPoint3 {
  if (!isArchiveThresholdBuildCell(value)) {
    throw new RangeError(`Grounding Beacon cell ${value.x}:${value.z} is outside the Archive Threshold build zone`);
  }
  return point(value.x + 0.5, ARCHIVE_THRESHOLD_DEFINITION.buildZone.groundY, value.z + 0.5);
}

export function containsPointInArchiveThreshold(
  value: WorldPoint3,
): boolean {
  return containsPointInHalfOpenVolume(value, ARCHIVE_THRESHOLD_DEFINITION.thresholdVolume);
}

export function containsPointInFirstNightEntry(
  value: WorldPoint3,
): boolean {
  return containsPointInHalfOpenVolume(value, FIRST_NIGHT_DEFINITION.entryVolume);
}

function containsPointInHalfOpenVolume(
  value: WorldPoint3,
  volume: Readonly<{ readonly min: WorldPoint3; readonly max: WorldPoint3 }>,
): boolean {
  return (
    Number.isFinite(value.x)
    && Number.isFinite(value.y)
    && Number.isFinite(value.z)
    && value.x >= volume.min.x
    && value.x < volume.max.x
    && value.y >= volume.min.y
    && value.y < volume.max.y
    && value.z >= volume.min.z
    && value.z < volume.max.z
  );
}
