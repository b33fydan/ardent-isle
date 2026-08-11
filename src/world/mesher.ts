import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { MAX_VOXEL_Y, WORLD_FLOOR_Y } from "./constants.ts";
import { createVoxelSampler } from "./generator.ts";
import type {
  ChunkData,
  VoxelMaterialRole,
  VoxelSampler,
} from "./types.ts";

export const MATERIAL_BASE_COLORS: Readonly<Record<VoxelMaterialRole, number>> = Object.freeze({
  bedrock: 0x242936,
  earth: 0x6f4d37,
  grass: 0x76965a,
  heath: 0x826f79,
  moss: 0x4f7655,
  sand: 0xb8a77a,
  path: 0x9a7c5b,
  stone: 0x667078,
  "pale-stone": 0xa8a898,
  "dark-stone": 0x424955,
  "dark-wood": 0x47352e,
  leaf: 0x456d4a,
  ember: 0xd66a3d,
});

interface FaceDefinition {
  readonly normal: readonly [number, number, number];
  readonly neighbor: readonly [number, number, number];
  readonly tint: number;
  readonly corners: readonly (readonly [number, number, number])[];
}

function face(
  normal: FaceDefinition["normal"],
  neighbor: FaceDefinition["neighbor"],
  tint: number,
  corners: FaceDefinition["corners"],
): FaceDefinition {
  return Object.freeze({ normal, neighbor, tint, corners });
}

const FACES: readonly FaceDefinition[] = Object.freeze([
  // Warm key catches top and south-facing planes; cool/darker planes preserve voxel depth.
  face([1, 0, 0], [1, 0, 0], 0.79, [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]),
  face([-1, 0, 0], [-1, 0, 0], 0.66, [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]),
  face([0, 1, 0], [0, 1, 0], 1.08, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]),
  face([0, -1, 0], [0, -1, 0], 0.48, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]),
  face([0, 0, 1], [0, 0, 1], 0.91, [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]),
  face([0, 0, -1], [0, 0, -1], 0.72, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]),
]);

export interface ChunkGeometryStats {
  readonly solidVoxelCount: number;
  readonly exposedFaceCount: number;
  readonly triangleCount: number;
  readonly vertexCount: number;
}

/**
 * Emits one non-interleaved BufferGeometry for the chunk. Coordinates are local
 * to the chunk origin, so consumers position one Mesh at `chunk.origin`.
 */
export function buildChunkGeometry(
  chunk: ChunkData,
  sampler: VoxelSampler = createVoxelSampler(chunk.seed),
): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let solidVoxelCount = 0;
  let exposedFaceCount = 0;

  for (let localZ = 0; localZ < chunk.size; localZ += 1) {
    for (let localX = 0; localX < chunk.size; localX += 1) {
      const worldX = chunk.origin.x + localX;
      const worldZ = chunk.origin.z + localZ;
      for (let y = WORLD_FLOOR_Y; y <= MAX_VOXEL_Y; y += 1) {
        const voxel = sampler(worldX, y, worldZ);
        if (!voxel) continue;
        solidVoxelCount += 1;

        for (const face of FACES) {
          const [neighborX, neighborY, neighborZ] = face.neighbor;
          if (sampler(worldX + neighborX, y + neighborY, worldZ + neighborZ)) continue;

          const vertexOffset = positions.length / 3;
          const color = new Color(MATERIAL_BASE_COLORS[voxel.material]).multiplyScalar(face.tint);
          for (const corner of face.corners) {
            positions.push(localX + corner[0], y + corner[1], localZ + corner[2]);
            normals.push(face.normal[0], face.normal[1], face.normal[2]);
            colors.push(color.r, color.g, color.b);
          }
          indices.push(
            vertexOffset,
            vertexOffset + 1,
            vertexOffset + 2,
            vertexOffset,
            vertexOffset + 2,
            vertexOffset + 3,
          );
          exposedFaceCount += 1;
        }
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const stats: ChunkGeometryStats = Object.freeze({
    solidVoxelCount,
    exposedFaceCount,
    triangleCount: indices.length / 3,
    vertexCount: positions.length / 3,
  });
  geometry.userData = {
    ...geometry.userData,
    chunkKey: chunk.key,
    chunkOrigin: Object.freeze({ ...chunk.origin }),
    stats,
  };
  return geometry;
}

export function getChunkGeometryStats(geometry: BufferGeometry): ChunkGeometryStats | null {
  const stats = geometry.userData.stats as ChunkGeometryStats | undefined;
  return stats ?? null;
}
