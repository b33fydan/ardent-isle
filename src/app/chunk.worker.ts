import { buildChunkGeometry, generateChunk, getChunkGeometryStats } from '../world/index.ts';
import type {
  ArchiveFirstNightDefinition,
  ChunkCoord,
  GrappleAnchorDefinition,
  WorldSeed,
} from '../world/index.ts';
import type { GroundedEncounterDefinition } from '../combat/types.ts';

interface ChunkBuildRequest {
  id: number;
  seed: WorldSeed;
  coord: ChunkCoord;
}

export interface ChunkBuildPayload {
  id: number;
  key: string;
  coord: ChunkCoord;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  digest: string;
  buildMs: number;
  stats: Record<string, number>;
  ownedLandmarks: Array<{
    id: string;
    ownerChunk: ChunkCoord;
    worldAnchor: { x: number; y: number; z: number };
  }>;
  ownedGrappleAnchors: GrappleAnchorDefinition[];
  ownedEncounterDefinitions: Array<{
    definition: GroundedEncounterDefinition;
    metadataDigest: string;
  }>;
  ownedArchiveFirstNightDefinitions: Array<{
    definition: ArchiveFirstNightDefinition;
    metadataDigest: string;
  }>;
  workerTimingProvenance?: {
    milliseconds: number;
    provenance: 'inherited-inflight' | 'started-during-receipt';
    receiptId: string | null;
  };
}

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

workerScope.onmessage = (event: MessageEvent<ChunkBuildRequest>) => {
  const startedAt = performance.now();
  const { id, seed, coord } = event.data;
  const chunk = generateChunk(seed, coord, 1);
  const geometry = buildChunkGeometry(chunk);
  const positions = new Float32Array(geometry.getAttribute('position').array);
  const normals = new Float32Array(geometry.getAttribute('normal').array);
  const colors = new Float32Array(geometry.getAttribute('color').array);
  const sourceIndices = geometry.index?.array;
  const indices = sourceIndices ? Uint32Array.from(sourceIndices) : new Uint32Array();
  const stats = getChunkGeometryStats(geometry) ?? {
    solidVoxelCount: 0,
    exposedFaceCount: 0,
    triangleCount: 0,
    vertexCount: 0,
  };
  const digest = digestArrays(positions, colors, indices);
  geometry.dispose();

  const payload: ChunkBuildPayload = {
    id,
    key: chunk.key,
    coord,
    positions,
    normals,
    colors,
    indices,
    digest,
    buildMs: performance.now() - startedAt,
    stats: { ...stats },
    ownedLandmarks: chunk.landmarks.map((landmark) => ({
      id: landmark.id,
      ownerChunk: { ...landmark.ownerChunk },
      worldAnchor: { ...landmark.anchor },
    })),
    ownedGrappleAnchors: chunk.grappleAnchors.map((anchor) => structuredClone(anchor)),
    ownedEncounterDefinitions: chunk.encounters.map((definition) => ({
      definition: structuredClone(definition),
      metadataDigest: definition.digest,
    })),
    ownedArchiveFirstNightDefinitions: chunk.archiveFirstNightDefinitions.map((definition) => ({
      definition: structuredClone(definition),
      metadataDigest: definition.digest,
    })),
  };
  workerScope.postMessage(payload, [
    positions.buffer,
    normals.buffer,
    colors.buffer,
    indices.buffer,
  ]);
};

function digestArrays(...arrays: Array<Float32Array | Uint32Array>): string {
  let hash = 0x811c9dc5;
  for (const array of arrays) {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    for (let index = 0; index < bytes.length; index += 1) {
      hash ^= bytes[index] ?? 0;
      hash = Math.imul(hash, 0x01000193);
    }
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
