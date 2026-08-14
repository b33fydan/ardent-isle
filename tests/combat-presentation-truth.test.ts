// @ts-nocheck -- Node 22 strips test types; fixtures intentionally stay minimal.
import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveCombatPresentationFrame } from '../src/app/CombatPresentationTruth.ts';

const SOCKET = Object.freeze({
  kind: 'fixed-combat-socket',
  id: 'cinder-court:watcher:ward',
  digest: 'combat-socket-v1:ward',
  encounterId: 'cinder-court',
  encounterDigest: 'cinder-court-v1:a015d63f',
  enemyId: 'cinder-court:watcher',
  socket: Object.freeze({ x: -31.5, y: 9.35, z: -28.5 }),
  telegraphUpdate: 6,
  enabled: true,
  maxRange: 7,
  minimumAimDot: 0.82,
});

const VOLUME = Object.freeze({
  origin: Object.freeze({ x: -31.5, y: 8, z: -28.5 }),
  facing: Object.freeze({ x: 0, z: 1 }),
  forwardReach: 1.25,
  halfWidth: 0.6,
  minY: 8.1,
  maxY: 9.6,
});

function enemy(phase, phaseUpdate) {
  return Object.freeze({
    id: 'cinder-court:watcher',
    phase,
    phaseUpdate,
    position: Object.freeze({ x: -31.5, y: 8, z: -28.5 }),
    facing: Object.freeze({ x: 0, z: 1 }),
    health: 3,
    maxHealth: 3,
    attackSequenceId: phase === 'Active' ? 4 : 3,
    contactConsumed: false,
    defeated: false,
  });
}

function threat(phase, phaseUpdate, combatSocket, enemyContact = null) {
  return Object.freeze({
    encounterId: 'cinder-court',
    definitionDigest: 'cinder-court-v1:a015d63f',
    fixedUpdate: 100 + phaseUpdate,
    resident: true,
    entryEligible: false,
    hitstopActive: false,
    hitstopRemainingUpdates: 0,
    enemy: enemy(phase, phaseUpdate),
    enemyContact,
    combatSocket,
    stateDigest: `threat:${phase}:${phaseUpdate}`,
  });
}

function committed(phase, phaseUpdate, combatSocket) {
  return Object.freeze({
    encounterId: 'cinder-court',
    definitionDigest: 'cinder-court-v1:a015d63f',
    active: phase !== 'Dormant' && phase !== 'Defeated',
    enemy: enemy(phase, phaseUpdate),
    combatSocket,
    hitstopRemainingUpdates: 0,
    persistence: Object.freeze({ status: 'fresh', defeated: false, quarantinedDigest: null }),
    stateDigest: `committed:${phase}:${phaseUpdate}`,
  });
}

test('Telegraph 5 to 6 and 35 to 36 use one pre-commit ward boundary', () => {
  const beforeOpen = resolveCombatPresentationFrame(
    threat('Telegraph', 5, null),
    committed('Telegraph', 6, { ...SOCKET, telegraphUpdate: 6 }),
    [],
  );
  assert.equal(beforeOpen.enemy.phaseUpdate, 5);
  assert.deepEqual(beforeOpen.wardWindow, {
    firstUpdate: 6,
    lastUpdate: 35,
    currentUpdate: 5,
    open: false,
  });
  assert.equal(beforeOpen.combatSocket, null);

  const open = resolveCombatPresentationFrame(
    threat('Telegraph', 6, { ...SOCKET, telegraphUpdate: 6 }),
    committed('Telegraph', 7, { ...SOCKET, telegraphUpdate: 7 }),
    [],
  );
  assert.equal(open.enemy.phaseUpdate, 6);
  assert.equal(open.wardWindow?.open, true);
  assert.equal(open.combatSocket?.telegraphUpdate, 6);

  const lastOpen = resolveCombatPresentationFrame(
    threat('Telegraph', 35, { ...SOCKET, telegraphUpdate: 35 }),
    committed('Telegraph', 36, null),
    [],
  );
  assert.equal(lastOpen.enemy.phaseUpdate, 35);
  assert.equal(lastOpen.wardWindow?.open, true);
  assert.equal(lastOpen.combatSocket?.telegraphUpdate, 35);

  const closed = resolveCombatPresentationFrame(
    threat('Telegraph', 36, null),
    committed('Telegraph', 37, null),
    [],
  );
  assert.equal(closed.enemy.phaseUpdate, 36);
  assert.equal(closed.wardWindow?.open, false);
  assert.equal(closed.combatSocket, null);
});

test('Active contact update remains observable after its one result is committed', () => {
  const contact = Object.freeze({
    sourceId: 'cinder-court:watcher',
    sequenceId: 4,
    activeUpdate: 2,
    volume: VOLUME,
  });
  const frame = resolveCombatPresentationFrame(
    threat('Active', 2, null, contact),
    committed('Active', 3, null),
    [{ kind: 'enemy-contact', outcome: 'miss' }],
  );
  assert.equal(frame.enemy.phase, 'Active');
  assert.equal(frame.enemy.phaseUpdate, 2);
  assert.deepEqual(frame.enemyAttackHitVolume, VOLUME);
});

test('a committed interrupt atomically presents Staggered with its ward stripped', () => {
  const frame = resolveCombatPresentationFrame(
    threat('Telegraph', 12, { ...SOCKET, telegraphUpdate: 12 }),
    committed('Staggered', 0, null),
    [{ kind: 'grapple-interrupt' }],
  );
  assert.equal(frame.enemy.phase, 'Staggered');
  assert.equal(frame.enemy.phaseUpdate, 0);
  assert.equal(frame.combatSocket, null);
  assert.equal(frame.wardWindow, null);
});
