import type { GroundedEncounterDefinition } from "../combat/types.ts";
import type { ArchiveFirstNightDefinition } from "./archiveFirstNight.ts";

export const VOXEL_MATERIAL_ROLES = [
  "bedrock",
  "earth",
  "grass",
  "heath",
  "moss",
  "sand",
  "path",
  "stone",
  "pale-stone",
  "dark-stone",
  "cinder-stone",
  "dark-wood",
  "leaf",
  "ember",
] as const;

export type VoxelMaterialRole = (typeof VOXEL_MATERIAL_ROLES)[number];
export type TerrainSurfaceRegion = "meadow" | "heath" | "wood" | "shoal" | "ruin";
export type BlockerKind = "tree" | "boulder" | "landmark";
export type LandmarkProminence = "major" | "secondary";
export type WorldSeed = number | string;

export interface ChunkCoord {
  readonly x: number;
  readonly z: number;
}

export interface CellCoord {
  readonly x: number;
  readonly z: number;
}

export interface LocalCoord {
  readonly x: number;
  readonly z: number;
}

export interface WorldPoint3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface WorldCell extends CellCoord {
  /** Count of solid terrain voxels. The walkable terrain plane is at this Y. */
  readonly height: number;
  readonly surface: VoxelMaterialRole;
  readonly surfaceRegion: TerrainSurfaceRegion;
  readonly path: boolean;
  readonly blocker: Exclude<BlockerKind, "landmark"> | null;
  readonly landmarkId: string | null;
}

export interface LandmarkBlock {
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
  readonly material: VoxelMaterialRole;
  readonly solid: boolean;
}

export interface LandmarkDefinition {
  readonly id: string;
  readonly title: string;
  /** Major landmarks may influence camera/HUD framing; secondary ones author the route. */
  readonly prominence: LandmarkProminence;
  readonly anchor: CellCoord;
  /** Inclusive X/Z offsets whose terrain is authored by the stamp. */
  readonly footprint: Readonly<{
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  }>;
  readonly blocks: readonly LandmarkBlock[];
}

export interface LandmarkInstance {
  readonly id: string;
  readonly title: string;
  readonly anchor: Readonly<{ x: number; y: number; z: number }>;
  readonly ownerChunk: ChunkCoord;
  readonly definition: LandmarkDefinition;
}

/** Presentation-only strict cuboid, expressed relative to an anchor socket. */
export interface GrappleBracketCuboidDefinition {
  readonly centerOffset: WorldPoint3;
  readonly size: WorldPoint3;
  readonly material: Extract<VoxelMaterialRole, "pale-stone" | "ember">;
  readonly solid: false;
}

/** Stable fixed-anchor fact. It deliberately contains no renderer object. */
export interface GrappleAnchorDefinition {
  readonly id: string;
  readonly routeId: string;
  readonly socket: WorldPoint3;
  readonly landing: WorldPoint3;
  readonly ownerChunk: ChunkCoord;
  readonly maxRange: number;
  readonly priority: number;
  readonly enabled: boolean;
  readonly bracketCuboids: readonly GrappleBracketCuboidDefinition[];
  readonly routeDigest: string;
}

export interface RecoveryVolumeDefinition {
  readonly id: string;
  readonly routeId: string;
  readonly ownerChunk: ChunkCoord;
  /** Inclusive minimum and half-open maximum make seam ownership unambiguous. */
  readonly min: WorldPoint3;
  readonly max: WorldPoint3;
  readonly restore: WorldPoint3;
  readonly routeDigest: string;
}

export interface TraversalPadDefinition {
  readonly id: string;
  readonly landing: WorldPoint3;
  /** The center and four radius probes resolve only within these cells. */
  readonly supportCells: readonly CellCoord[];
}

/** Authored, renderer-free proof that a visible world mass rejects one grapple line. */
export interface OcclusionWitnessDefinition {
  readonly id: string;
  readonly stance: WorldPoint3;
  readonly aimWorld: Readonly<{ x: number; z: number }>;
  readonly targetAnchorId: string;
  readonly blockerCell: WorldPoint3;
}

export type AuthoredTraversalCellKind = "near-pad" | "far-pad" | "cut";

export interface AuthoredTraversalCell extends CellCoord {
  readonly height: number;
  readonly path: true;
  readonly kind: AuthoredTraversalCellKind;
}

export interface RetrievalSpanDefinition {
  readonly id: string;
  readonly title: string;
  readonly digest: string;
  readonly pads: readonly TraversalPadDefinition[];
  readonly anchors: readonly GrappleAnchorDefinition[];
  readonly recoveryVolumes: readonly RecoveryVolumeDefinition[];
  readonly occlusionWitness: OcclusionWitnessDefinition;
  readonly terrainCells: readonly AuthoredTraversalCell[];
}

export interface ChunkData {
  readonly seed: WorldSeed;
  readonly coord: ChunkCoord;
  readonly key: string;
  readonly size: number;
  readonly halo: number;
  readonly origin: CellCoord;
  readonly sampleOrigin: CellCoord;
  readonly sampleSize: number;
  /** Row-major by Z, then X. Outer-world halo samples are null. */
  readonly cells: readonly (WorldCell | null)[];
  /** Only landmark anchors owned by this chunk; stamps may cross chunk borders. */
  readonly landmarks: readonly LandmarkInstance[];
  /** Only grapple sockets owned by this chunk; presentation may sample across a seam. */
  readonly grappleAnchors: readonly GrappleAnchorDefinition[];
  /** Recovery facts are likewise uniquely owned and independent of live scene nodes. */
  readonly recoveryVolumes: readonly RecoveryVolumeDefinition[];
  /** Combat encounter facts are uniquely chunk-owned, frozen, and renderer-free. */
  readonly encounters: readonly GroundedEncounterDefinition[];
  /** Slice 3A pickup, Threshold, and First Night facts, each owned exactly once. */
  readonly archiveFirstNightDefinitions: readonly ArchiveFirstNightDefinition[];
}

export interface VoxelSample {
  readonly material: VoxelMaterialRole;
  readonly solid: boolean;
  readonly source: "terrain" | "feature" | "landmark";
  readonly landmarkId?: string;
}

export type VoxelSampler = (worldX: number, y: number, worldZ: number) => VoxelSample | null;
