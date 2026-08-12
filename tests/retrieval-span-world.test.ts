// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import { HeightfieldTerrainProbe } from "../src/app/TerrainProbe.ts";
import { resolveHeightfieldMove, sampleHeightfieldCollision } from "../src/collision/index.ts";
import { ProductionPlayerMotor } from "../src/player/DebugPlayerMotor.ts";
import {
  DEFAULT_WORLD_SEED,
  RETRIEVAL_SPAN,
  RETRIEVAL_SPAN_ROUTE_DIGEST,
  chunkKey,
  expectedOwnerForGrappleSocket,
  generateChunk,
  getRetrievalSpanTerrainCell,
  sampleVoxel,
  sampleWorldCell,
  worldToChunk,
} from "../src/world/index.ts";

const CUT_CELLS = [
  [-27, -18], [-26, -18], [-25, -18], [-24, -18],
  [-26, -17], [-25, -17], [-24, -17], [-23, -17], [-22, -17],
  [-23, -16], [-22, -16],
] as const;

const WALK_AROUND = [
  [-20, -15], [-21, -15], [-21, -16], [-21, -17], [-21, -18],
  [-22, -18], [-23, -18], [-23, -19], [-24, -19], [-25, -19], [-26, -19],
] as const;

const GATE_TO_RETRIEVAL_ROUTE_CELLS = [
  [0, 0], [-1, -1], [-2, -2], [-3, -3], [-4, -4],
  [-5, -5], [-6, -6], [-7, -7], [-8, -8], [-9, -9],
  [-10, -9], [-11, -10], [-12, -11], [-13, -12], [-14, -12],
  [-15, -13], [-16, -14], [-17, -14], [-18, -15], [-19, -15],
  [-20, -15],
] as const;

const FIXED_SECONDS = 1 / 60;
const W = Object.freeze({ screenX: 0, screenY: 1, active: true });
const D = Object.freeze({ screenX: 1, screenY: 0, active: true });
const IDLE = Object.freeze({ screenX: 0, screenY: 0, active: false });

test("Retrieval Span v1 facts and strict-cuboid presentation metadata are pinned", () => {
  assert.equal(RETRIEVAL_SPAN_ROUTE_DIGEST, "retrieval-span-v1:6b157a89");
  assert.equal(RETRIEVAL_SPAN.digest, RETRIEVAL_SPAN_ROUTE_DIGEST);
  assert.equal(RETRIEVAL_SPAN.terrainCells.length, 19);
  assert.equal(RETRIEVAL_SPAN.terrainCells.filter((cell) => cell.kind === "cut").length, 11);
  assert.equal(RETRIEVAL_SPAN.pads.length, 2);
  assert.equal(RETRIEVAL_SPAN.anchors.length, 2);
  assert.equal(RETRIEVAL_SPAN.recoveryVolumes.length, 2);
  assert.deepEqual(RETRIEVAL_SPAN.occlusionWitness, {
    id: "retrieval-span:occlusion-witness",
    stance: { x: -25.5, y: 8, z: -20.5 },
    aimWorld: { x: -1.5, z: 0.5 },
    targetAnchorId: "retrieval-span:far",
    blockerCell: { x: -27, y: 10, z: -21 },
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(RETRIEVAL_SPAN.occlusionWitness)),
    RETRIEVAL_SPAN.occlusionWitness,
  );

  assert.deepEqual(
    RETRIEVAL_SPAN.pads.map(({ id, landing, supportCells }) => ({ id, landing, supportCells })),
    [
      {
        id: "retrieval-span:near-pad",
        landing: { x: -20, y: 6, z: -15 },
        supportCells: [
          { x: -21, z: -16 }, { x: -20, z: -16 },
          { x: -21, z: -15 }, { x: -20, z: -15 },
        ],
      },
      {
        id: "retrieval-span:far-pad",
        landing: { x: -26, y: 7, z: -19 },
        supportCells: [
          { x: -27, z: -20 }, { x: -26, z: -20 },
          { x: -27, z: -19 }, { x: -26, z: -19 },
        ],
      },
    ],
  );

  assert.deepEqual(
    RETRIEVAL_SPAN.anchors.map(({ id, socket, landing, ownerChunk, maxRange, priority }) => ({
      id, socket, landing, ownerChunk, maxRange, priority,
    })),
    [
      {
        id: "retrieval-span:far",
        socket: { x: -27, y: 11, z: -20 },
        landing: { x: -26, y: 7, z: -19 },
        ownerChunk: { x: -3, z: -2 },
        maxRange: 12,
        priority: 0,
      },
      {
        id: "retrieval-span:return",
        socket: { x: -19, y: 9, z: -14 },
        landing: { x: -20, y: 6, z: -15 },
        ownerChunk: { x: -2, z: -2 },
        maxRange: 12,
        priority: 1,
      },
    ],
  );

  const brackets = RETRIEVAL_SPAN.anchors.flatMap((anchor) => anchor.bracketCuboids);
  assert.equal(brackets.length, 8);
  assert.ok(brackets.every((cuboid) => cuboid.solid === false));
  assert.ok(brackets.every((cuboid) => cuboid.size.x > 0 && cuboid.size.y > 0 && cuboid.size.z > 0));
  assert.ok(brackets.every((cuboid) => !("rotation" in cuboid)));
  assert.deepEqual(new Set(brackets.map((cuboid) => cuboid.material)), new Set(["pale-stone", "ember"]));
});

test("the existing marked Crown bend is the zero-topology occlusion witness", () => {
  const witness = RETRIEVAL_SPAN.occlusionWitness;
  const stanceCell = sampleWorldCell(
    DEFAULT_WORLD_SEED,
    Math.floor(witness.stance.x),
    Math.floor(witness.stance.z),
  );
  assert.deepEqual(stanceCell, {
    x: -26,
    z: -21,
    height: 8,
    surface: "path",
    surfaceRegion: "ruin",
    path: true,
    blocker: null,
    landmarkId: "cinder-crown",
  });
  assert.equal(RETRIEVAL_SPAN.terrainCells.length, 19);
  assert.equal(getRetrievalSpanTerrainCell(-26, -21), null);
  assert.deepEqual(sampleVoxel(DEFAULT_WORLD_SEED, -27, 10, -21), {
    material: "pale-stone",
    solid: true,
    source: "landmark",
    landmarkId: "cinder-crown",
  });

  const terrain = new HeightfieldTerrainProbe(DEFAULT_WORLD_SEED);
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawnAt(RETRIEVAL_SPAN.pads[1].landing);
  for (const [input, updateCount] of [[W, 5], [D, 17], [IDLE, 2]] as const) {
    for (let update = 0; update < updateCount; update += 1) {
      motor.updateGrounded(input, FIXED_SECONDS);
      assert.equal(terrain.sampleSupport(motor.position, 0.34).supported, true);
    }
  }
  assert.ok(Math.hypot(
    motor.position.x - witness.stance.x,
    motor.position.z - witness.stance.z,
  ) < 0.02);
  assert.equal(motor.position.y, witness.stance.y);
});

test("anchor and recovery facts have one stable owner across load order and revisit", () => {
  const coords = [{ x: -2, z: -2 }, { x: -3, z: -2 }, { x: 0, z: 0 }] as const;
  const descriptor = (coord) => {
    const generated = generateChunk(DEFAULT_WORLD_SEED, coord);
    return JSON.stringify({
      anchors: generated.grappleAnchors,
      recoveryVolumes: generated.recoveryVolumes,
    });
  };
  const forward = new Map(coords.map((coord) => [chunkKey(coord), descriptor(coord)]));
  const reverse = new Map([...coords].reverse().map((coord) => [chunkKey(coord), descriptor(coord)]));
  assert.deepEqual(reverse, forward);
  assert.equal(descriptor(coords[0]), descriptor(coords[0]), "revisit must reproduce exact descriptors");

  const chunks = coords.map((coord) => generateChunk(DEFAULT_WORLD_SEED, coord));
  const anchors = chunks.flatMap((chunk) => chunk.grappleAnchors);
  const volumes = chunks.flatMap((chunk) => chunk.recoveryVolumes);
  assert.deepEqual(anchors.map((anchor) => anchor.id).sort(), [
    "retrieval-span:far",
    "retrieval-span:return",
  ]);
  assert.equal(new Set(anchors.map((anchor) => anchor.id)).size, anchors.length);
  assert.equal(new Set(volumes.map((volume) => volume.id)).size, volumes.length);
  assert.deepEqual(
    chunks.map((chunk) => [chunk.key, chunk.grappleAnchors.length, chunk.recoveryVolumes.length]),
    [["-2:-2", 1, 1], ["-3:-2", 1, 1], ["0:0", 0, 0]],
  );

  for (const anchor of anchors) {
    assert.deepEqual(anchor.ownerChunk, expectedOwnerForGrappleSocket(anchor.socket));
    assert.equal(anchor.routeDigest, RETRIEVAL_SPAN_ROUTE_DIGEST);
  }
  assert.deepEqual(worldToChunk(-20, -15), { x: -2, z: -2 });
  assert.deepEqual(worldToChunk(-26, -19), { x: -3, z: -2 });
});

test("the marked diagonal cut is visible low terrain and blocks the radius-0.34 ground line", () => {
  assert.deepEqual(
    RETRIEVAL_SPAN.terrainCells
      .filter((cell) => cell.kind === "cut")
      .map(({ x, z }) => [x, z]),
    CUT_CELLS,
  );

  for (const [x, z] of CUT_CELLS) {
    const cell = sampleWorldCell(DEFAULT_WORLD_SEED, x, z);
    assert.ok(cell);
    assert.equal(cell.height, 2);
    assert.equal(cell.path, true);
    assert.equal(cell.surface, "dark-stone");
    assert.equal(cell.blocker, null);
    assert.deepEqual(sampleVoxel(DEFAULT_WORLD_SEED, x, 1, z), {
      material: "dark-stone",
      solid: true,
      source: "terrain",
    });
    assert.equal(sampleVoxel(DEFAULT_WORLD_SEED, x, 2, z), null, "the cut is low terrain, not a void");
  }

  const desired = { x: -21.8, z: -16.2 } as const;
  const rejected = resolveHeightfieldMove(
    DEFAULT_WORLD_SEED,
    { x: -21, y: 6, z: -15.5 },
    desired,
    { maxStepUp: 1, maxDrop: 2, clearanceVoxels: 2 },
  );
  assert.equal(rejected.reason, "drop-too-far");
  assert.equal(rejected.sample.groundY, 2);

  for (const [dx, dz] of [[0, 0], [0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]] as const) {
    const probe = sampleHeightfieldCollision(DEFAULT_WORLD_SEED, desired.x + dx, desired.z + dz);
    assert.equal(probe.groundY, 2, "all center/radius probes enter the authored cut");
    assert.equal(probe.blocked, false);
  }
});

test("staging-pad and cut value roles derive from pinned facts without changing route truth", () => {
  assert.equal(RETRIEVAL_SPAN_ROUTE_DIGEST, "retrieval-span-v1:6b157a89");
  for (const authored of RETRIEVAL_SPAN.terrainCells) {
    const cell = sampleWorldCell(DEFAULT_WORLD_SEED, authored.x, authored.z);
    assert.ok(cell);
    assert.equal(cell.height, authored.height);
    assert.equal(cell.path, true);
    assert.equal(
      cell.surface,
      authored.kind === "cut" ? "dark-stone" : "pale-stone",
    );
    assert.deepEqual(sampleVoxel(
      DEFAULT_WORLD_SEED,
      authored.x,
      authored.height - 1,
      authored.z,
    ), {
      material: authored.kind === "cut" ? "dark-stone" : "pale-stone",
      solid: true,
      source: "terrain",
    });
  }
});

test("the pinned walk-around preserves ordinary grounded adjacency", () => {
  let previous = null;
  for (const [x, z] of WALK_AROUND) {
    const current = sampleHeightfieldCollision(DEFAULT_WORLD_SEED, x + 0.5, z + 0.5);
    assert.equal(current.insideWorld, true);
    assert.equal(current.blocked, false, `walk-around cell ${x}:${z} stays open`);
    if (previous) {
      assert.equal(Math.abs(x - previous.x) + Math.abs(z - previous.z), 1, "four-neighbor route");
      assert.ok(current.groundY - previous.groundY <= 1, "ordinary maximum step-up");
      assert.ok(previous.groundY - current.groundY <= 2, "ordinary maximum drop");
    }
    previous = { x, z, groundY: current.groundY };
  }
});

test("production WASD follows the marked Gate road to the near pad without unsupported ground", () => {
  const terrain = new HeightfieldTerrainProbe(DEFAULT_WORLD_SEED);
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawn(0.5, 0.5);

  for (let index = 0; index < GATE_TO_RETRIEVAL_ROUTE_CELLS.length; index += 1) {
    const [x, z] = GATE_TO_RETRIEVAL_ROUTE_CELLS[index];
    const cell = sampleWorldCell(DEFAULT_WORLD_SEED, x, z);
    assert.ok(cell);
    assert.equal(cell.path, true, `marked approach cell ${x}:${z}`);
    assert.equal(cell.blocker, null, `approach cell ${x}:${z} remains open`);
    const previous = GATE_TO_RETRIEVAL_ROUTE_CELLS[index - 1];
    if (previous) {
      const previousCell = sampleWorldCell(DEFAULT_WORLD_SEED, previous[0], previous[1]);
      assert.ok(previousCell);
      assert.ok(cell.height - previousCell.height <= 1, `step up at ${x}:${z}`);
      assert.ok(previousCell.height - cell.height <= 2, `step down at ${x}:${z}`);
    }
  }

  const segments = [
    [-9.15, -9.15],
    [-10.15, -9.45],
    [-13.15, -12.15],
    [-14.15, -12.25],
    [-16.15, -14.15],
    [-17.15, -14.45],
    [-18.15, -15.15],
    [-19.7, -15.5],
  ] as const;
  const visitedChunks = new Set([chunkKey(worldToChunk(
    Math.floor(motor.position.x),
    Math.floor(motor.position.z),
  ))]);

  for (const [segmentIndex, target] of segments.entries()) {
    let reached = false;
    for (let update = 0; update < 360; update += 1) {
      const deltaX = target[0] - motor.position.x;
      const deltaZ = target[1] - motor.position.z;
      const distance = Math.hypot(deltaX, deltaZ);
      const worldX = distance > 0 ? deltaX / distance : 0;
      const worldZ = distance > 0 ? deltaZ / distance : 0;
      motor.updateGrounded(Object.freeze({
        screenX: (worldX - worldZ) * Math.SQRT1_2,
        screenY: -(worldX + worldZ) * Math.SQRT1_2,
        active: distance >= 0.22,
      }), FIXED_SECONDS);
      const support = terrain.sampleSupport(motor.position, 0.34);
      assert.equal(
        support.supported,
        true,
        `segment ${segmentIndex + 1}, update ${update + 1} lost support at ${motor.position.toArray()}`,
      );
      assert.equal(support.inRecovery, false, "ordinary approach never enters the Span recovery volumes");
      visitedChunks.add(chunkKey(worldToChunk(
        Math.floor(motor.position.x),
        Math.floor(motor.position.z),
      )));
      if (Math.hypot(
        motor.position.x - target[0],
        motor.position.z - target[1],
      ) < 0.25) {
        reached = true;
        break;
      }
    }
    assert.equal(reached, true, `production direction segment ${segmentIndex + 1} reaches its bend`);
    for (let update = 0; update < 11; update += 1) {
      motor.updateGrounded(IDLE, FIXED_SECONDS);
      assert.equal(terrain.sampleSupport(motor.position, 0.34).supported, true);
    }
  }

  assert.deepEqual([...visitedChunks].sort(), ["-1:-1", "-2:-1", "-2:-2", "0:0"]);
  assert.ok(motor.position.x <= -19.7 && motor.position.x > -21);
  assert.ok(motor.position.z >= -16 && motor.position.z < -15);
  assert.equal(motor.position.y, 6);
  assert.equal(sampleWorldCell(
    DEFAULT_WORLD_SEED,
    Math.floor(motor.position.x),
    Math.floor(motor.position.z),
  )?.path, true);
});
