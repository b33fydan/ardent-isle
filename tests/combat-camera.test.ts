// @ts-nocheck
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CINDER_COURT_CAMERA,
  ENEMY_DAMAGED_CAMERA_IMPULSE_UPDATES,
  FIRST_NIGHT_CAMERA,
  hasCombatCameraOwnership,
  resolveCombatCameraAnchor,
  resolveEnemyDamagedCameraImpulse,
} from '../src/camera/CombatCameraComposition.ts';

test('inactive combat never takes camera ownership', () => {
  assert.equal(CINDER_COURT_CAMERA.yawOffsetDegrees, -8);
  assert.ok(Math.abs(CINDER_COURT_CAMERA.yawOffsetDegrees) <= 8);
  assert.equal(resolveCombatCameraAnchor({
    player: { x: -26, y: 7, z: -19 },
    active: false,
  }), null);
});

test('defeat result keeps combat framing only through the committed finishing strike', () => {
  assert.equal(hasCombatCameraOwnership({
    resident: true,
    enemyPhase: 'Defeated',
    playerActionState: 'AttackActive',
  }), true);
  assert.equal(hasCombatCameraOwnership({
    resident: true,
    enemyPhase: 'Defeated',
    playerActionState: 'AttackRecovery',
  }), true);
  assert.equal(hasCombatCameraOwnership({
    resident: true,
    enemyPhase: 'Defeated',
    playerActionState: 'Grounded',
  }), false);
  assert.equal(hasCombatCameraOwnership({
    resident: false,
    enemyPhase: 'Active',
    playerActionState: 'AttackActive',
  }), false);
});

test('First Night uses a local Threshold profile and never pulls toward Cinder Court', () => {
  assert.deepEqual(FIRST_NIGHT_CAMERA.target, { x: 0.75, y: 6.4, z: 5.5 });
  const player = { x: 0.5, y: 5, z: 4.5 };
  const anchor = resolveCombatCameraAnchor({
    player,
    active: true,
    profile: FIRST_NIGHT_CAMERA,
  });
  assert.ok(anchor.x > -0.01 && anchor.x < 2.01);
  assert.ok(anchor.z > 4.49 && anchor.z < 7.01);
  assert.ok(Math.hypot(anchor.x - player.x, anchor.y - player.y, anchor.z - player.z)
    <= FIRST_NIGHT_CAMERA.maximumPull + 1e-12);
  assert.equal(FIRST_NIGHT_CAMERA.yawOffsetDegrees, 0);
});

test('court framing uses the exact authored target and remains bounded', () => {
  const player = { x: -31.5, y: 8, z: -25.5 };
  const anchor = resolveCombatCameraAnchor({ player, active: true });
  assert.deepEqual(anchor, { x: -31.5, y: 9.6, z: -26.25 });
  assert.ok(Math.hypot(anchor.x - player.x, anchor.y - player.y, anchor.z - player.z)
    <= CINDER_COURT_CAMERA.maximumPull + 1e-12);

  const distant = { x: 100, y: -50, z: 100 };
  const distantAnchor = resolveCombatCameraAnchor({ player: distant, active: true });
  assert.ok(Math.hypot(
    distantAnchor.x - distant.x,
    distantAnchor.y - distant.y,
    distantAnchor.z - distant.z,
  ) <= CINDER_COURT_CAMERA.maximumPull + 1e-12);
});

test('combat impulse is restrained, normalized, and suppressed by reduced motion', () => {
  const player = { x: -31.5, y: 8, z: -25.5 };
  const baseline = resolveCombatCameraAnchor({ player, active: true });
  const impact = resolveCombatCameraAnchor({
    player,
    active: true,
    impactDirection: { x: 3, z: 4 },
    impactAmount: 1,
  });
  assert.equal(impact.x - baseline.x, 0.10800000000000054);
  assert.equal(impact.z - baseline.z, 0.14399999999999835);
  assert.deepEqual(resolveCombatCameraAnchor({
    player,
    active: true,
    impactDirection: { x: 3, z: 4 },
    impactAmount: 1,
    reducedMotion: true,
  }), baseline);
});

test('invalid or excessive impact amounts are deterministically clamped', () => {
  const player = { x: -31.5, y: 8, z: -25.5 };
  const baseline = resolveCombatCameraAnchor({ player, active: true });
  assert.deepEqual(resolveCombatCameraAnchor({
    player,
    active: true,
    impactDirection: { x: 1, z: 0 },
    impactAmount: Number.NaN,
  }), baseline);
  const clamped = resolveCombatCameraAnchor({
    player,
    active: true,
    impactDirection: { x: 1, z: 0 },
    impactAmount: 9,
  });
  assert.ok(Math.abs(
    (clamped.x - baseline.x) - CINDER_COURT_CAMERA.impactMagnitude,
  ) <= 1e-12);
});

test('only committed outgoing enemy damage schedules the restrained camera event', () => {
  const player = { x: -31.5, y: 8, z: -25.5 };
  assert.equal(resolveEnemyDamagedCameraImpulse([
    { kind: 'ward-block', fixedUpdate: 70 },
  ], player), null);
  const eventImpulse = resolveEnemyDamagedCameraImpulse([
    {
      kind: 'enemy-damaged',
      fixedUpdate: 71,
      position: { x: -31.5, y: 8, z: -28.5 },
    },
  ], player);
  assert.deepEqual(eventImpulse, {
    direction: { x: 0, z: -3 },
    updates: ENEMY_DAMAGED_CAMERA_IMPULSE_UPDATES,
    eventFixedUpdate: 71,
  });

  const baseline = resolveCombatCameraAnchor({ player, active: true });
  const impacted = resolveCombatCameraAnchor({
    player,
    active: true,
    impactDirection: eventImpulse.direction,
    impactAmount: eventImpulse.updates / ENEMY_DAMAGED_CAMERA_IMPULSE_UPDATES,
  });
  assert.ok(impacted.z < baseline.z);
  assert.deepEqual(resolveCombatCameraAnchor({
    player,
    active: true,
    impactDirection: eventImpulse.direction,
    impactAmount: 1,
    reducedMotion: true,
  }), baseline);
});
