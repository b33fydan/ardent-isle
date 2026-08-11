import type {
  CellCoord,
  ChunkCoord,
  LandmarkBlock,
  LandmarkDefinition,
  LandmarkInstance,
} from "./types.ts";
import { isCellOwnedByChunk, worldToChunk } from "./coords.ts";

function block(
  dx: number,
  dy: number,
  dz: number,
  material: LandmarkBlock["material"],
  solid = true,
): LandmarkBlock {
  return Object.freeze({ dx, dy, dz, material, solid });
}

function buildWeepingGate(): readonly LandmarkBlock[] {
  const blocks: LandmarkBlock[] = [];

  // Two severe, unequal piers make the silhouette legible from the isometric camera.
  for (const x of [-3, 3]) {
    for (let y = 0; y <= 5; y += 1) {
      blocks.push(block(x, y, 0, y < 2 ? "dark-stone" : "pale-stone"));
    }
  }
  for (let y = 0; y <= 2; y += 1) {
    blocks.push(block(-4, y, -1, "dark-stone"));
    blocks.push(block(-4, y, 1, "dark-stone"));
    blocks.push(block(4, y, -1, "dark-stone"));
    blocks.push(block(4, y, 1, "dark-stone"));
  }

  // A broken lintel: the deliberate missing tooth is the landmark's memory hook.
  for (let x = -3; x <= 3; x += 1) {
    if (x !== 1) blocks.push(block(x, 6, 0, "pale-stone"));
  }
  blocks.push(block(-3, 7, 0, "dark-stone"));
  blocks.push(block(0, 7, 0, "dark-stone"));
  blocks.push(block(3, 7, 0, "dark-stone"));
  blocks.push(block(0, 5, 0, "ember", false));

  // Low grave-markers point through the open center without closing the path.
  blocks.push(block(-2, 0, -2, "dark-stone"));
  blocks.push(block(2, 0, -2, "dark-stone"));
  blocks.push(block(-2, 0, 2, "dark-stone"));
  blocks.push(block(2, 0, 2, "dark-stone"));
  return Object.freeze(blocks);
}

function buildHollowBell(): readonly LandmarkBlock[] {
  const blocks: LandmarkBlock[] = [];
  const corners = [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ] as const;

  for (const [x, z] of corners) {
    for (let y = 0; y <= 4; y += 1) {
      blocks.push(block(x, y, z, y === 4 ? "pale-stone" : "dark-stone"));
    }
  }
  for (let x = -2; x <= 2; x += 1) {
    blocks.push(block(x, 5, -2, "pale-stone"));
    blocks.push(block(x, 5, 2, "pale-stone"));
  }
  for (let z = -1; z <= 1; z += 1) {
    blocks.push(block(-2, 5, z, "pale-stone"));
    if (z !== 1) blocks.push(block(2, 5, z, "pale-stone"));
  }
  // Suspended but non-colliding: the player can stand under the impossible bell.
  blocks.push(block(0, 4, 0, "dark-wood", false));
  blocks.push(block(0, 3, 0, "ember", false));
  blocks.push(block(0, 2, 0, "dark-stone", false));

  // An off-axis kneeling stone breaks the otherwise ritual symmetry.
  blocks.push(block(3, 0, -1, "pale-stone"));
  blocks.push(block(3, 1, -1, "dark-stone"));
  return Object.freeze(blocks);
}

function freezeDefinition(definition: LandmarkDefinition): LandmarkDefinition {
  return Object.freeze({
    ...definition,
    anchor: Object.freeze({ ...definition.anchor }),
    footprint: Object.freeze({ ...definition.footprint }),
    blocks: Object.freeze([...definition.blocks]),
  });
}

/**
 * Authored anchors intentionally sit near chunk seams. Ownership follows the
 * anchor while block sampling follows world coordinates, proving stamps can
 * cross a streaming boundary without duplication or clipping.
 */
export const LANDMARKS: readonly LandmarkDefinition[] = Object.freeze([
  freezeDefinition({
    id: "weeping-gate",
    title: "The Weeping Gate",
    anchor: { x: -25, z: -19 },
    footprint: { minX: -4, maxX: 4, minZ: -2, maxZ: 2 },
    blocks: buildWeepingGate(),
  }),
  freezeDefinition({
    id: "hollow-bell",
    title: "The Hollow Bell",
    anchor: { x: 35, z: 24 },
    footprint: { minX: -3, maxX: 3, minZ: -3, maxZ: 3 },
    blocks: buildHollowBell(),
  }),
]);

export function getLandmarkDefinition(id: string): LandmarkDefinition | null {
  return LANDMARKS.find((landmark) => landmark.id === id) ?? null;
}

export function landmarkAtCell(worldX: number, worldZ: number): LandmarkDefinition | null {
  for (const landmark of LANDMARKS) {
    const dx = worldX - landmark.anchor.x;
    const dz = worldZ - landmark.anchor.z;
    if (
      dx >= landmark.footprint.minX &&
      dx <= landmark.footprint.maxX &&
      dz >= landmark.footprint.minZ &&
      dz <= landmark.footprint.maxZ
    ) {
      return landmark;
    }
  }
  return null;
}

export function landmarkOwnsAnchor(landmark: LandmarkDefinition, coord: ChunkCoord): boolean {
  return isCellOwnedByChunk(coord, landmark.anchor.x, landmark.anchor.z);
}

export function createLandmarkInstance(
  definition: LandmarkDefinition,
  baseY: number,
): LandmarkInstance {
  return Object.freeze({
    id: definition.id,
    title: definition.title,
    anchor: Object.freeze({ x: definition.anchor.x, y: baseY, z: definition.anchor.z }),
    ownerChunk: worldToChunk(definition.anchor.x, definition.anchor.z),
    definition,
  });
}

export function landmarkBlockWorldCell(
  landmark: LandmarkDefinition,
  blockValue: LandmarkBlock,
): CellCoord {
  return Object.freeze({
    x: landmark.anchor.x + blockValue.dx,
    z: landmark.anchor.z + blockValue.dz,
  });
}

