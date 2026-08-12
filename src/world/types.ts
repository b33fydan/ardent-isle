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
}

export interface VoxelSample {
  readonly material: VoxelMaterialRole;
  readonly solid: boolean;
  readonly source: "terrain" | "feature" | "landmark";
  readonly landmarkId?: string;
}

export type VoxelSampler = (worldX: number, y: number, worldZ: number) => VoxelSample | null;
