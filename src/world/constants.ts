/** Horizontal world axes are integer voxel cells; Y is the up axis. */
export const CHUNK_SIZE = 12;
/**
 * The 1600x900 isometric rig can reveal roughly 37 cells beyond the player
 * once its ground-plane footprint, landmark framing pull, and look-ahead are
 * combined. A 21x21 finite footprint keeps the bounded 65-cell traversal
 * proof comfortably inside authored terrain while leaving live streaming at
 * its existing 5x5 visible / 7x7 resident budget.
 */
export const WORLD_CHUNK_RADIUS = 10;
export const WORLD_CHUNKS_PER_AXIS = WORLD_CHUNK_RADIUS * 2 + 1;
export const WORLD_CELL_SIZE = CHUNK_SIZE * WORLD_CHUNKS_PER_AXIS;

export const WORLD_MIN_CHUNK = -WORLD_CHUNK_RADIUS;
export const WORLD_MAX_CHUNK = WORLD_CHUNK_RADIUS;
export const WORLD_MIN_CELL = WORLD_MIN_CHUNK * CHUNK_SIZE;
export const WORLD_MAX_CELL_EXCLUSIVE = (WORLD_MAX_CHUNK + 1) * CHUNK_SIZE;

export const WORLD_FLOOR_Y = 0;
export const MIN_TERRAIN_HEIGHT = 2;
export const MAX_TERRAIN_HEIGHT = 9;
/** Includes the tallest authored landmark or procedural tree. */
export const MAX_VOXEL_Y = 18;
export const DEFAULT_WORLD_SEED = "ardent-isle:slice-1";
