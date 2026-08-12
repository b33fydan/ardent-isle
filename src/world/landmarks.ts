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

  // A tall, asymmetric seamark frames the old causeway. The open center is
  // deliberately larger than the player so the destination reads before any
  // UI does. It remains a strict arrangement of unit cuboids.
  for (let y = 0; y <= 8; y += 1) {
    blocks.push(block(-4, y, -1, y < 3 ? "dark-stone" : "pale-stone"));
    blocks.push(block(-4, y, 0, y < 3 ? "dark-stone" : "pale-stone"));
  }
  for (let y = 0; y <= 7; y += 1) {
    blocks.push(block(4, y, -1, y < 3 ? "dark-stone" : "pale-stone"));
    blocks.push(block(4, y, 0, y < 3 ? "dark-stone" : "pale-stone"));
  }

  // Stepped feet keep the piers grounded and make the near silhouette broad.
  for (const x of [-5, -3, 3, 5]) {
    blocks.push(block(x, 0, -1, "dark-stone"));
    blocks.push(block(x, 0, 0, "dark-stone"));
  }
  blocks.push(block(-5, 1, 0, "dark-stone"));
  blocks.push(block(5, 1, 0, "dark-stone"));

  // The high broken lintel and its single raised tooth are the memory hook.
  for (let x = -3; x <= 3; x += 1) {
    if (x !== 1) blocks.push(block(x, 7, 0, "pale-stone"));
  }
  for (let x = -3; x <= 0; x += 1) {
    blocks.push(block(x, 8, 0, x === -3 ? "dark-stone" : "pale-stone"));
  }

  // An impossible suspended signal marks the passage without becoming combat
  // or interaction content. It is intentionally non-colliding in this slice.
  blocks.push(block(0, 6, 0, "ember", false));
  blocks.push(block(0, 5, 0, "ember", false));

  // Low processional stones point through the opening and provide parallax.
  for (const z of [3, 5]) {
    blocks.push(block(-3, 0, z, "dark-stone"));
    blocks.push(block(z === 3 ? 5 : 3, 0, z, "dark-stone"));
  }
  return Object.freeze(blocks);
}

function buildHollowBell(): readonly LandmarkBlock[] {
  const blocks: LandmarkBlock[] = [];
  const corners = [
    [-3, -3],
    [3, -3],
    [-3, 3],
    [3, 3],
  ] as const;

  // A wide four-legged reliquary contrasts with the Gate's vertical split.
  for (const [x, z] of corners) {
    for (let y = 0; y <= 6; y += 1) {
      blocks.push(block(x, y, z, y >= 5 ? "pale-stone" : "dark-stone"));
    }
  }
  for (let x = -3; x <= 3; x += 1) {
    blocks.push(block(x, 7, -3, "pale-stone"));
    blocks.push(block(x, 7, 3, "pale-stone"));
  }
  for (let z = -2; z <= 2; z += 1) {
    blocks.push(block(-3, 7, z, "pale-stone"));
    if (z !== 1) blocks.push(block(3, 7, z, "pale-stone"));
  }

  // A stepped roof-ring gives the landmark a heavy, unmistakable horizon.
  for (const x of [-2, -1, 0, 1, 2]) {
    blocks.push(block(x, 8, -2, x === 2 ? "dark-stone" : "pale-stone"));
    blocks.push(block(x, 8, 2, "pale-stone"));
  }
  for (const z of [-1, 0, 1]) {
    blocks.push(block(-2, 8, z, "pale-stone"));
    if (z !== -1) blocks.push(block(2, 8, z, "pale-stone"));
  }

  // Suspended, inverted bell: open air remains underneath and walkable.
  for (const x of [-1, 0, 1]) blocks.push(block(x, 6, 0, "dark-stone", false));
  blocks.push(block(0, 5, -1, "dark-stone", false));
  blocks.push(block(0, 5, 0, "ember", false));
  blocks.push(block(0, 5, 1, "dark-stone", false));
  blocks.push(block(0, 4, 0, "ember", false));

  // A single kneeling marker breaks the square symmetry and points onward.
  blocks.push(block(-5, 0, 1, "pale-stone"));
  blocks.push(block(-5, 1, 1, "dark-stone"));
  return Object.freeze(blocks);
}

function buildAshStair(): readonly LandmarkBlock[] {
  const blocks: LandmarkBlock[] = [];

  // A dense, one-sided stair is deliberately unlike either open major
  // monument. Its rising profile is readable in silhouette from spawn and its
  // top edge points east toward the next bend in the road.
  for (let step = 0; step < 5; step += 1) {
    const x = -3 + step;
    for (const z of [0, 1]) {
      for (let y = 0; y <= step; y += 1) {
        blocks.push(block(x, y, z, y === step ? "pale-stone" : "dark-stone"));
      }
    }
  }

  // Two cast-off treads carry the eye across the chunk seam without making a
  // second gate or closing the walkable road beside it.
  blocks.push(block(3, 0, 1, "dark-stone"));
  blocks.push(block(4, 0, 2, "pale-stone"));
  blocks.push(block(1, 5, 0, "ember", false));
  return Object.freeze(blocks);
}

function buildSaltCoil(): readonly LandmarkBlock[] {
  const blocks: LandmarkBlock[] = [];
  const coil = [
    [-3, -3], [-2, -3], [-1, -3], [0, -3], [1, -3], [2, -3], [3, -3],
    [3, -2], [3, -1], [3, 0], [3, 1], [3, 2], [3, 3],
    [2, 3], [1, 3], [0, 3], [-1, 3], [-2, 3],
    [-2, 2], [-2, 1], [-2, 0], [-2, -1],
    [-1, -1], [0, -1], [1, -1],
    [1, 0], [1, 1], [0, 1],
  ] as const;

  // The plan-view spiral is a different memory hook: it reads from the
  // isometric camera as an incomplete mineral coil, not another doorway.
  for (let index = 0; index < coil.length; index += 1) {
    const [x, z] = coil[index]!;
    blocks.push(block(x, 0, z, index % 7 === 0 ? "pale-stone" : "dark-stone"));
  }
  for (const [x, z] of [[-3, -3], [3, -3], [3, 3], [-2, 3]] as const) {
    blocks.push(block(x, 1, z, "pale-stone"));
  }
  blocks.push(block(0, 1, 0, "dark-stone"));
  blocks.push(block(0, 2, 0, "ember", false));
  return Object.freeze(blocks);
}

function buildShutteredChoir(): readonly LandmarkBlock[] {
  const blocks: LandmarkBlock[] = [];

  // Three thick, descending shutters share one screen-depth but never touch.
  // Their broad masses read as an organ-like choir rather than a bead-string
  // or another arch, while the ochre road flashes through the two gaps.
  const shutters = [
    { minX: -4, maxX: -3, minZ: 1, maxZ: 2, height: 4 },
    { minX: -1, maxX: 0, minZ: -1, maxZ: 0, height: 3 },
    { minX: 2, maxX: 3, minZ: -2, maxZ: -1, height: 2 },
  ] as const;
  for (const shutter of shutters) {
    for (let x = shutter.minX; x <= shutter.maxX; x += 1) {
      for (let z = shutter.minZ; z <= shutter.maxZ; z += 1) {
        for (let y = 0; y <= shutter.height; y += 1) {
          blocks.push(block(
            x,
            y,
            z,
            y === shutter.height ? "pale-stone" : "dark-stone",
          ));
        }
      }
    }
  }
  blocks.push(block(1, 2, 0, "ember", false));
  return Object.freeze(blocks);
}

function buildCinderCrown(): readonly LandmarkBlock[] {
  const blocks: LandmarkBlock[] = [];

  // The upper-court stop looks back through this rear-tooth edge toward the
  // fixed isometric camera. Keeping the whole column open creates one narrow,
  // supported sightline notch instead of leaving an isolated cap overhead.
  const inUpperCourtSightlineNotch = (x: number, z: number): boolean => x === -4 && z === -4;

  const inRoadCleft = (x: number, z: number): boolean => {
    const onApproach = z >= -1 && Math.abs(x - z) <= 1;
    const onExit = z <= 0 && Math.abs(x - (z * 2) / 7) <= 1;
    return onApproach || onExit;
  };

  const addMass = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    height: number,
    weatheredBody = false,
  ): void => {
    for (let x = minX; x <= maxX; x += 1) {
      for (let z = minZ; z <= maxZ; z += 1) {
        if (inRoadCleft(x, z) || inUpperCourtSightlineNotch(x, z)) continue;
        for (let y = 0; y <= height; y += 1) {
          const cap = y >= height - 1;
          const material = cap
            ? "pale-stone"
            : weatheredBody && y > 0
              ? "cinder-stone"
              : "dark-stone";
          blocks.push(block(x, y, z, material));
        }
      }
    }
  };

  // Three offset rear teeth make one broad crown on the horizon. Their depth
  // offsets keep the silhouette readable from the fixed isometric approach.
  addMass(-7, -4, -4, -2, 5, true);
  addMass(-2, 1, -6, -4, 10, true);
  addMass(3, 6, -5, -3, 7, true);

  // Splayed, descending shoulders carry the eye from the crown to the road
  // without closing the diagonal approach through the stamp.
  for (let step = 0; step < 4; step += 1) {
    const height = 3 - step;
    addMass(-7 + step, -6 + step, -1 + step, step, height);
    addMass(5 - step, 6 - step, step, 1 + step, height);
  }

  // Low foreground witnesses provide parallax and a near depth plane. They
  // remain outside the two-cell road cleft.
  addMass(-7, -6, 5, 6, 1);
  addMass(5, 7, 5, 6, 1);
  blocks.push(block(-5, 2, 5, "pale-stone"));
  blocks.push(block(5, 2, 5, "pale-stone"));

  // A broken vertical signal is the memory hook. It is presentation-only and
  // non-colliding, like the suspended signals at the two original monuments.
  // Two cells camera-right preserves the broken signal while keeping it out
  // of the same upper-court sightline as the notch.
  for (const y of [3, 5, 7, 9]) blocks.push(block(2, y, -2, "ember", false));

  const uniqueBlocks = new Map<string, LandmarkBlock>();
  for (const candidate of blocks) {
    const key = `${candidate.dx}:${candidate.dy}:${candidate.dz}`;
    if (!uniqueBlocks.has(key)) uniqueBlocks.set(key, candidate);
  }
  return Object.freeze([...uniqueBlocks.values()]);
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
    prominence: "major",
    anchor: { x: -8, z: -8 },
    footprint: { minX: -5, maxX: 5, minZ: -2, maxZ: 5 },
    blocks: buildWeepingGate(),
  }),
  freezeDefinition({
    id: "cinder-crown",
    title: "The Cinder Crown",
    prominence: "major",
    anchor: { x: -32, z: -26 },
    footprint: { minX: -7, maxX: 7, minZ: -6, maxZ: 6 },
    blocks: buildCinderCrown(),
  }),
  freezeDefinition({
    id: "ash-stair",
    title: "The Ash Stair",
    prominence: "secondary",
    anchor: { x: 8, z: 1 },
    footprint: { minX: -3, maxX: 4, minZ: -2, maxZ: 2 },
    blocks: buildAshStair(),
  }),
  freezeDefinition({
    id: "salt-coil",
    title: "The Salt Coil",
    prominence: "secondary",
    anchor: { x: 15, z: 10 },
    footprint: { minX: -3, maxX: 3, minZ: -3, maxZ: 3 },
    blocks: buildSaltCoil(),
  }),
  freezeDefinition({
    id: "hollow-bell",
    title: "The Hollow Bell",
    prominence: "major",
    anchor: { x: 28, z: 20 },
    footprint: { minX: -5, maxX: 4, minZ: -4, maxZ: 4 },
    blocks: buildHollowBell(),
  }),
  freezeDefinition({
    id: "shuttered-choir",
    title: "The Shuttered Choir",
    prominence: "secondary",
    anchor: { x: 36, z: 20 },
    footprint: { minX: -4, maxX: 3, minZ: -2, maxZ: 2 },
    blocks: buildShutteredChoir(),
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
