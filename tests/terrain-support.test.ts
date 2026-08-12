// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import { HeightfieldTerrainProbe } from '../src/app/TerrainProbe.ts';
import { resolveHeightfieldMove, sampleHeightfieldCollision } from '../src/collision/index.ts';
import { ProductionPlayerMotor } from '../src/player/DebugPlayerMotor.ts';
import { PlayerActionController } from '../src/player/action/index.ts';
import { DEFAULT_WORLD_SEED, sampleVoxel } from '../src/world/index.ts';

const DT = 1 / 60;
const HOLD_W = Object.freeze({ screenX: 0, screenY: 1, active: true });
const IDLE_INPUT = Object.freeze({
  move: Object.freeze({ screenX: 0, screenY: 0, active: false }),
  grappleAimWorld: Object.freeze({ x: 0, z: 1, active: false }),
  grapple: Object.freeze({ held: false, pressed: false, released: false, forcedRelease: 'none' }),
  source: 'keyboard',
  gamepadConnected: false,
});

test('production W movement stays supported across the spawn 5-to-6 voxel step', () => {
  const terrain = new HeightfieldTerrainProbe(DEFAULT_WORLD_SEED);
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawn(0.5, 0.5);

  let reachedRaisedCell = false;
  for (let update = 0; update < 60; update += 1) {
    motor.updateGrounded(HOLD_W, DT);
    const support = terrain.sampleSupport(motor.position, 0.34);
    assert.equal(support.supported, true, `update ${update + 1} at ${motor.position.toArray()}`);
    if (motor.position.y === 6) {
      reachedRaisedCell = true;
      assert.equal(support.groundY, 6);
      break;
    }
  }
  assert.equal(reachedRaisedCell, true, 'production W reaches the raised -1:-1 cell');
});

test('ground movement consumes one resolved x-y-z vector without resampling center height', () => {
  let heightQueries = 0;
  let moveQueries = 0;
  const terrain = {
    getHeight: () => {
      heightQueries += 1;
      return 5;
    },
    resolveHorizontalMove: (_from, desired) => {
      moveQueries += 1;
      return { x: desired.x, y: 7, z: desired.z };
    },
  };
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawn(0.5, 0.5);
  heightQueries = 0;

  motor.updateGrounded(HOLD_W, DT);
  assert.equal(moveQueries, 1);
  assert.equal(heightQueries, 0);
  assert.equal(motor.position.y, 7);
});

test('center contact remains grounded with a radius probe at the accepted two-voxel drop limit', () => {
  const terrain = new HeightfieldTerrainProbe(DEFAULT_WORLD_SEED);
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawnAt({ x: -19.3, y: 7, z: -13 });

  const center = sampleHeightfieldCollision(DEFAULT_WORLD_SEED, motor.position.x, motor.position.z);
  const lowerRadius = sampleHeightfieldCollision(
    DEFAULT_WORLD_SEED,
    motor.position.x + 0.34,
    motor.position.z,
  );
  assert.equal(center.groundY, 7);
  assert.equal(lowerRadius.groundY, 5);

  motor.updateGrounded(IDLE_INPUT.move, DT);
  const support = terrain.sampleSupport(motor.position, 0.34);
  assert.equal(support.clear, true);
  assert.equal(support.supported, true);
  assert.equal(support.groundY, 7);
});

test('adaptive production route holds the trailing high footprint through descent, then settles without hover', () => {
  const terrain = new HeightfieldTerrainProbe(DEFAULT_WORLD_SEED);
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawnAt({ x: -9.25, y: 7, z: -9.25 });
  const waypoints = [
    [-10.41, -9.47],
    [-11.35, -10.05],
    [-12.5, -11.5],
  ];
  let heldByTrailingRadius = false;
  let settledOnLowerFootprint = false;

  for (const [targetX, targetZ] of waypoints) {
    let reached = false;
    for (let update = 0; update < 240; update += 1) {
      const deltaX = targetX - motor.position.x;
      const deltaZ = targetZ - motor.position.z;
      const distance = Math.hypot(deltaX, deltaZ);
      let move = IDLE_INPUT.move;
      if (distance >= 0.22) {
        const worldX = deltaX / distance;
        const worldZ = deltaZ / distance;
        move = {
          screenX: (worldX - worldZ) * Math.SQRT1_2,
          screenY: -(worldX + worldZ) * Math.SQRT1_2,
          active: true,
        };
      } else if (Math.hypot(motor.velocity.x, motor.velocity.z) < 0.4) {
        reached = true;
        break;
      }

      motor.updateGrounded(move, DT);
      const support = terrain.sampleSupport(motor.position, 0.34);
      assert.equal(
        support.supported,
        true,
        `route lost support near ${motor.position.toArray()}`,
      );
      const footprintHeights = [
        sampleHeightfieldCollision(DEFAULT_WORLD_SEED, motor.position.x, motor.position.z).groundY,
        sampleHeightfieldCollision(DEFAULT_WORLD_SEED, motor.position.x + 0.34, motor.position.z).groundY,
        sampleHeightfieldCollision(DEFAULT_WORLD_SEED, motor.position.x - 0.34, motor.position.z).groundY,
        sampleHeightfieldCollision(DEFAULT_WORLD_SEED, motor.position.x, motor.position.z + 0.34).groundY,
        sampleHeightfieldCollision(DEFAULT_WORLD_SEED, motor.position.x, motor.position.z - 0.34).groundY,
      ];
      const centerGroundY = footprintHeights[0];
      const footprintGroundY = Math.max(...footprintHeights);
      assert.equal(motor.position.y, footprintGroundY);
      if (centerGroundY === 6 && footprintGroundY === 7) heldByTrailingRadius = true;
      if (footprintHeights.every((height) => height === 6)) {
        assert.equal(motor.position.y, 6, 'feet drop as soon as the high radius cell clears');
        settledOnLowerFootprint = true;
      }
    }
    assert.equal(reached, true, `adaptive movement reaches ${targetX},${targetZ}`);
  }

  assert.equal(heldByTrailingRadius, true, 'descent retained the trailing h7 support');
  assert.equal(settledOnLowerFootprint, true, 'descent settled on the complete h6 footprint');
  assert.ok(Math.hypot(motor.position.x + 12.5, motor.position.z + 11.5) < 0.2);
});

test('the Retrieval Span cut is unsupported when any radius probe reaches its four-voxel drop', () => {
  const terrain = new HeightfieldTerrainProbe(DEFAULT_WORLD_SEED);
  const position = Object.freeze({ x: -21.9, y: 6, z: -15 });
  const center = sampleHeightfieldCollision(DEFAULT_WORLD_SEED, position.x, position.z);
  const cutProbe = sampleHeightfieldCollision(DEFAULT_WORLD_SEED, position.x, position.z - 0.34);
  assert.equal(center.groundY, 6);
  assert.equal(cutProbe.groundY, 2);

  const support = terrain.sampleSupport(position, 0.34);
  assert.equal(support.groundY, 6);
  assert.equal(support.clear, true, 'the rejection is the authored drop, not a hidden blocker');
  assert.equal(support.supported, false);

  const motor = new ProductionPlayerMotor(terrain);
  motor.spawnAt({ x: -20.5, y: 6, z: -15 });
  const approachCut = Object.freeze({
    screenX: -Math.SQRT1_2,
    screenY: Math.SQRT1_2,
    active: true,
  });
  for (let update = 0; update < 60; update += 1) {
    motor.updateGrounded(approachCut, DT);
    assert.equal(terrain.sampleSupport(motor.position, 0.34).supported, true);
  }
  assert.ok(motor.position.x > -21, 'the production motor stops before its radius enters the cut');
});

test('a blocked radius probe cannot remain Grounded', () => {
  const terrain = new HeightfieldTerrainProbe(DEFAULT_WORLD_SEED);
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawnAt({ x: -20, y: 6, z: -19 });

  const blockedRadiusCell = sampleHeightfieldCollision(
    DEFAULT_WORLD_SEED,
    motor.position.x - 0.34,
    motor.position.z,
  );
  assert.equal(blockedRadiusCell.blocked, true);
  assert.equal(sampleVoxel(DEFAULT_WORLD_SEED, -21, 6, -19)?.solid, true);
  const precondition = terrain.sampleSupport(motor.position, 0.34);
  assert.equal(precondition.clear, false);
  assert.equal(precondition.supported, false);

  const controller = new PlayerActionController(motor, {
    getGrappleAnchors: () => [],
    isSolidVoxel: () => false,
    sampleSupport: (position, radius) => terrain.sampleSupport(position, radius),
    findRecoveryVolume: () => null,
  }, { x: 0.5, y: 5, z: 0.5 });
  assert.equal(controller.update(IDLE_INPUT, DT).state, 'Falling');
});

test('terrain caches retain logical collision activity counts on repeated queries', () => {
  const activity = [];
  const perf = {
    setCollisionWalkCellCount: () => {},
    record: () => {},
    recordCollisionActivity: (queries, corrected) => activity.push({ queries, corrected }),
  };
  const terrain = new HeightfieldTerrainProbe(DEFAULT_WORLD_SEED, perf);
  const position = { x: -20.5, y: 6, z: -15 };

  terrain.getHeight(position.x, position.z);
  terrain.getHeight(position.x, position.z);
  terrain.sampleSupport(position, 0.34);
  terrain.sampleSupport(position, 0.34);
  terrain.resolveHorizontalMove(position, { x: -20.45, y: 6, z: -15 }, 0.34);
  terrain.resolveHorizontalMove(position, { x: -21.9, y: 6, z: -15 }, 0.34);

  assert.deepEqual(activity, [
    { queries: 1, corrected: false },
    { queries: 1, corrected: false },
    ...Array.from({ length: 10 }, () => ({ queries: 1, corrected: false })),
    { queries: 5, corrected: false },
    { queries: 15, corrected: true },
  ]);
});

test('cache-backed production move resolution deep-equals the original resolver', () => {
  const terrain = new HeightfieldTerrainProbe(DEFAULT_WORLD_SEED);
  const cases = [
    { from: { x: -20.5, y: 6, z: -15 }, desired: { x: -20.45, y: 6, z: -15 } },
    { from: { x: 0.5, y: 5, z: 0.5 }, desired: { x: 0.42, y: 5, z: 0.42 } },
    { from: { x: -20, y: 6, z: -19 }, desired: { x: -20.25, y: 6, z: -19 } },
    { from: { x: -20.5, y: 6, z: -15 }, desired: { x: -21.9, y: 6, z: -15 } },
  ];

  for (const { from, desired } of cases) {
    const expected = resolveHorizontalUncached(from, desired, 0.34);
    const actual = terrain.resolveHorizontalMove(from, desired, 0.34);
    assert.deepEqual(
      { x: actual.x, y: actual.y, z: actual.z },
      expected,
      `cached resolution differs for ${JSON.stringify({ from, desired })}`,
    );
  }
});

function resolveHorizontalUncached(from, desired, radius) {
  const directions = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const tryMove = (worldX, worldZ) => {
    let footprintY = Number.NEGATIVE_INFINITY;
    for (const [dx, dz] of directions) {
      const resolution = resolveHeightfieldMove(
        DEFAULT_WORLD_SEED,
        from,
        { x: worldX + dx * radius, z: worldZ + dz * radius },
        { maxStepUp: 1, maxDrop: 2, clearanceVoxels: 2 },
      );
      if (!resolution.moved && resolution.reason !== 'ok') return null;
      footprintY = Math.max(footprintY, resolution.position.y);
    }
    return { x: worldX, y: footprintY, z: worldZ };
  };

  const direct = tryMove(desired.x, desired.z);
  if (direct) return direct;
  const xOnly = tryMove(desired.x, from.z);
  const zOnly = tryMove(from.x, desired.z);
  const xDistance = xOnly ? Math.abs(xOnly.x - from.x) : 0;
  const zDistance = zOnly ? Math.abs(zOnly.z - from.z) : 0;
  return (xDistance >= zDistance ? xOnly : zOnly) ?? { ...from };
}
