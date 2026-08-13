// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  ENEMY_STRIKE_VOLUME,
  PLAYER_STRIKE_VOLUME,
  containsPointInDirectionalHitVolume,
  createEnemyStrikeHitVolume,
  createPlayerStrikeHitVolume,
  intersectsDirectionalHitVolume,
} from "../src/combat/index.ts";

test("player and enemy directional hit facts pin reach, width, and Y bands", () => {
  assert.deepEqual(PLAYER_STRIKE_VOLUME, {
    forwardReach: 1.1,
    halfWidth: 0.52,
    minY: 0.1,
    maxY: 1.55,
  });
  assert.deepEqual(ENEMY_STRIKE_VOLUME, {
    forwardReach: 1.25,
    halfWidth: 0.6,
    minY: 0.1,
    maxY: 1.6,
  });
});

test("locked-facing volumes include exact edges and reject behind/lateral/Y overflow", () => {
  const volume = createPlayerStrikeHitVolume(
    { x: 2, y: 8, z: 3 },
    { x: 0, z: 4 },
  );
  assert.deepEqual(volume.facing, { x: 0, z: 1 });
  assert.equal(containsPointInDirectionalHitVolume(volume, { x: 2.52, y: 8.1, z: 4.1 }), true);
  assert.equal(containsPointInDirectionalHitVolume(volume, { x: 1.48, y: 9.55, z: 4.1 }), true);
  assert.equal(containsPointInDirectionalHitVolume(volume, { x: 2, y: 8.1, z: 2.999 }), false);
  assert.equal(containsPointInDirectionalHitVolume(volume, { x: 2.521, y: 8.1, z: 4 }), false);
  assert.equal(containsPointInDirectionalHitVolume(volume, { x: 2, y: 8.099, z: 4 }), false);
  assert.equal(containsPointInDirectionalHitVolume(volume, { x: 2, y: 9.551, z: 4 }), false);
});

test("grounded body overlap is renderer-independent and locked facing does not rotate", () => {
  const volume = createEnemyStrikeHitVolume({ x: 0, y: 8, z: 0 }, { x: 2, z: 0 });
  assert.equal(intersectsDirectionalHitVolume(volume, { x: 1.25, y: 8, z: 0.6 }), true);
  assert.equal(intersectsDirectionalHitVolume(volume, { x: 1.251, y: 8, z: 0 }), false);
  assert.equal(intersectsDirectionalHitVolume(volume, { x: 1, y: 9.61, z: 0 }), false);
  assert.equal(intersectsDirectionalHitVolume(volume, { x: -0.1, y: 8, z: 0 }), false);
  assert.throws(
    () => createEnemyStrikeHitVolume({ x: 0, y: 0, z: 0 }, { x: 0, z: 0 }),
    /non-zero/,
  );
});
