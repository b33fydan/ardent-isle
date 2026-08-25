// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createEnemyStrikeHitVolume } from '../src/combat/index.ts';
import { createGrappleAnchorRecord } from '../src/grapple/index.ts';
import { ProductionPlayerMotor } from '../src/player/DebugPlayerMotor.ts';
import { PlayerActionController } from '../src/player/action/index.ts';
import { FIRST_NIGHT_DEFINITION } from '../src/world/archiveFirstNight.ts';

const DT = 1 / 60;
const IDLE_MOVE = Object.freeze({ screenX: 0, screenY: 0, active: false });
const IDLE_DIGITAL = Object.freeze({ held: false, pressed: false, released: false });

function actionInput({
  move = IDLE_MOVE,
  primary = IDLE_DIGITAL,
  dodge = IDLE_DIGITAL,
  grapple = {},
} = {}) {
  return Object.freeze({
    move,
    grappleAimWorld: Object.freeze({ x: 1, z: 0, active: true }),
    grapple: Object.freeze({
      held: grapple.held ?? false,
      pressed: grapple.pressed ?? false,
      released: grapple.released ?? false,
      forcedRelease: grapple.forcedRelease ?? 'none',
    }),
    primary: Object.freeze({ ...IDLE_DIGITAL, ...primary }),
    dodge: Object.freeze({ ...IDLE_DIGITAL, ...dodge }),
    interact: IDLE_DIGITAL,
    source: 'keyboard',
    gamepadConnected: false,
  });
}

function fixture({ anchors = true } = {}) {
  let inRecovery = false;
  let supported = true;
  let solidQueries = 0;
  const terrain = {
    getHeight: () => 0,
    resolveHorizontalMove: (_from, desired) => ({ x: desired.x, y: 0, z: desired.z }),
  };
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawn(0, 0);
  const anchor = createGrappleAnchorRecord({
    id: 'inert-frame-anchor',
    routeId: 'inert-frame-test',
    socket: { x: 4, y: 1.1, z: 0 },
    landing: { x: 4, y: 0, z: 0 },
    ownerChunk: { x: 0, z: 0 },
    maxRange: 12,
    priority: 0,
    enabled: true,
  });
  const environment = {
    getGrappleAnchors: () => anchors ? [anchor] : [],
    isSolidVoxel: (_x, y) => {
      solidQueries += 1;
      return y < 0;
    },
    sampleSupport: (position) => ({
      supported: supported && Math.abs(position.y) <= 0.12,
      groundY: 0,
      clear: true,
      inRecovery,
    }),
    findRecoveryVolume: () => inRecovery ? { restore: { x: 0, y: 0, z: 0 } } : null,
  };
  const controller = new PlayerActionController(motor, environment, { x: 0, y: 0, z: 0 });
  let fixedUpdate = 0;

  function baseThreat(overrides = {}) {
    return Object.freeze({
      encounterId: overrides.encounterId ?? FIRST_NIGHT_DEFINITION.id,
      definitionDigest: overrides.definitionDigest ?? FIRST_NIGHT_DEFINITION.digest,
      fixedUpdate,
      resident: overrides.resident ?? true,
      entryEligible: false,
      hitstopActive: false,
      hitstopRemainingUpdates: 0,
      enemy: Object.freeze({
        id: FIRST_NIGHT_DEFINITION.enemy.id,
        phase: overrides.enemyContact ? 'Active' : 'Alert',
        phaseUpdate: overrides.enemyContact ? 2 : 0,
        position: Object.freeze({ x: 0, y: 0, z: -1 }),
        facing: Object.freeze({ x: 0, z: 1 }),
        health: 3,
        maxHealth: 3,
        attackSequenceId: overrides.enemyContact?.sequenceId ?? 0,
        contactConsumed: false,
        defeated: false,
      }),
      enemyContact: overrides.enemyContact ?? null,
      combatSocket: null,
      stateDigest: `inert-frame-test:${fixedUpdate}`,
    });
  }

  return {
    controller,
    motor,
    anchor,
    setRecovery: (value) => { inRecovery = value; },
    setSupported: (value) => { supported = value; },
    getSolidQueries: () => solidQueries,
    inert(input = actionInput()) {
      const snapshot = controller.update(input, DT, { kind: 'inert', fixedUpdate });
      fixedUpdate += 1;
      return snapshot;
    },
    encounter(input = actionInput(), { restoreHealth = null, ...overrides } = {}) {
      const threat = baseThreat(overrides);
      const snapshot = controller.update(input, DT, {
        kind: 'encounter',
        threat,
        courtResetPoint: { x: 0, y: 0, z: 0 },
        restoreHealth,
      });
      fixedUpdate += 1;
      return snapshot;
    },
    currentUpdate: () => fixedUpdate,
    restoreCommand(overrides = {}) {
      return Object.freeze({
        kind: 'restore-health',
        fixedUpdate,
        sourceId: FIRST_NIGHT_DEFINITION.id,
        sourceDigest: FIRST_NIGHT_DEFINITION.digest,
        ...overrides,
      });
    },
    contact() {
      const position = {
        x: motor.position.x,
        y: motor.position.y,
        z: motor.position.z - 1,
      };
      const facing = { x: 0, z: 1 };
      return Object.freeze({
        sourceId: FIRST_NIGHT_DEFINITION.enemy.id,
        sequenceId: fixedUpdate + 1,
        activeUpdate: 2,
        volume: createEnemyStrikeHitVolume(position, facing),
      });
    },
  };
}

function pressPrimary() {
  return actionInput({ primary: { held: true, pressed: true } });
}

function pressDodge() {
  return actionInput({ dodge: { held: true, pressed: true } });
}

test('inert and encounter frames preserve identical primary/dodge timing while inert emits zero intents', () => {
  for (const [name, pressed, updates] of [
    ['primary', pressPrimary, 24],
    ['dodge', pressDodge, 24],
  ]) {
    const inert = fixture({ anchors: false });
    const encounter = fixture({ anchors: false });
    const inertStates = [];
    const encounterStates = [];
    for (let update = 0; update < updates; update += 1) {
      const input = update === 0 ? pressed() : actionInput();
      const inertSnapshot = inert.inert(input);
      const encounterSnapshot = encounter.encounter(input, { resident: false });
      inertStates.push([inertSnapshot.state, inertSnapshot.combatPhaseUpdate]);
      encounterStates.push([encounterSnapshot.state, encounterSnapshot.combatPhaseUpdate]);
      assert.deepEqual(inertSnapshot.combatIntents, [], `${name} inert update ${update} emitted encounter intent`);
      assert.equal(inertSnapshot.combatSelection.definition, null);
    }
    assert.deepEqual(inertStates, encounterStates, `${name} timing drifted without a selected encounter`);
  }
});

test('inert frames never read encounter truth or evaluate a combat socket', () => {
  const run = fixture({ anchors: false });
  const frame = {
    kind: 'inert',
    fixedUpdate: 0,
    get threat() { throw new Error('inert frame read encounter threat'); },
    get courtResetPoint() { throw new Error('inert frame read encounter reset'); },
  };
  const snapshot = run.controller.update(actionInput(), DT, frame);
  assert.equal(snapshot.state, 'Grounded');
  assert.equal(snapshot.combatSelection.definition, null);
  assert.deepEqual(snapshot.combatIntents, []);
  assert.equal(run.getSolidQueries(), 0, 'empty traversal selection requires no occupancy query');
});

test('inert frames preserve fixed-anchor grapple and ordinary recovery timing with zero encounter intents', () => {
  const grapple = fixture();
  let snapshot = grapple.inert(actionInput({ grapple: { held: true, pressed: true } }));
  assert.equal(snapshot.state, 'Seeking');
  for (let update = 0; update < 60 && snapshot.state !== 'Pulling'; update += 1) {
    snapshot = grapple.inert(actionInput({ grapple: { held: true } }));
    assert.deepEqual(snapshot.combatIntents, []);
    assert.equal(snapshot.combatSelection.definition, null);
  }
  assert.equal(snapshot.state, 'Pulling');
  assert.equal(snapshot.lockedTargetKind, 'fixed-anchor');

  const recovery = fixture({ anchors: false });
  recovery.setRecovery(true);
  snapshot = recovery.inert(pressPrimary());
  assert.equal(snapshot.state, 'Recovering');
  recovery.setRecovery(false);
  for (let update = 0; update < 26; update += 1) {
    snapshot = recovery.inert();
    assert.equal(snapshot.state, 'Recovering');
    assert.deepEqual(snapshot.combatIntents, []);
  }
  snapshot = recovery.inert();
  assert.equal(snapshot.state, 'Grounded', 'ordinary recovery remains exactly 27 fixed updates');
  assert.deepEqual(snapshot.combatIntents, []);
});

test('restore-health is consumed once only at the beginning of a Grounded update', () => {
  const run = fixture({ anchors: false });
  let snapshot = run.encounter(actionInput(), { enemyContact: run.contact() });
  assert.equal(snapshot.health, 2);
  assert.equal(snapshot.state, 'Hitstun');

  const rejectedWhileHitstunned = run.encounter(actionInput(), {
    restoreHealth: run.restoreCommand(),
  });
  assert.equal(rejectedWhileHitstunned.health, 2);
  assert.equal(rejectedWhileHitstunned.healthRestored, null);

  for (let update = 0; update < 30 && snapshot.state !== 'Grounded'; update += 1) {
    snapshot = run.encounter();
  }
  assert.equal(snapshot.state, 'Grounded');

  const restored = run.encounter(actionInput(), { restoreHealth: run.restoreCommand() });
  assert.equal(restored.health, 3);
  assert.deepEqual(restored.healthRestored, {
    kind: 'health-restored',
    fixedUpdate: run.currentUpdate() - 1,
    sourceId: FIRST_NIGHT_DEFINITION.id,
    sourceDigest: FIRST_NIGHT_DEFINITION.digest,
    healthBefore: 2,
    healthAfter: 3,
  });
  assert.equal(Object.isFrozen(restored.healthRestored), true);

  const duplicate = run.encounter(actionInput(), { restoreHealth: run.restoreCommand() });
  assert.equal(duplicate.health, 3);
  assert.equal(duplicate.healthRestored, null, 'a second valid command cannot restore or emit again');
});

test('restore-health resolves before enemy contact and changes health only', () => {
  const damaged = fixture({ anchors: false });
  let snapshot = damaged.encounter(actionInput(), { enemyContact: damaged.contact() });
  for (let update = 0; update < 30 && snapshot.state !== 'Grounded'; update += 1) snapshot = damaged.encounter();
  assert.equal(snapshot.health, 2);
  assert.equal(snapshot.state, 'Grounded');

  const restore = damaged.restoreCommand();
  const hitAfterRestore = damaged.encounter(actionInput(), {
    restoreHealth: restore,
    enemyContact: damaged.contact(),
  });
  assert.equal(hitAfterRestore.healthRestored?.healthBefore, 2);
  assert.equal(hitAfterRestore.healthRestored?.healthAfter, 3);
  assert.equal(hitAfterRestore.health, 2, 'contact sees the restored three health before applying one damage');

  const control = fixture({ anchors: false });
  const restored = fixture({ anchors: false });
  const controlSnapshot = control.encounter();
  const restoredSnapshot = restored.encounter(actionInput(), {
    restoreHealth: restored.restoreCommand(),
  });
  assert.equal(restoredSnapshot.health, 3);
  assert.equal(restoredSnapshot.state, controlSnapshot.state);
  assert.deepEqual(restoredSnapshot.position, controlSnapshot.position);
  assert.deepEqual(restoredSnapshot.velocity, controlSnapshot.velocity);
  assert.deepEqual(restoredSnapshot.facing, controlSnapshot.facing);
});

test('restore-health validates frame update and exact First Night source identity', () => {
  const cases = [
    [{ fixedUpdate: 99 }, /fixedUpdate must match/],
    [{ sourceId: 'cinder-court' }, /sourceId/],
    [{ sourceDigest: 'first-night-v1:wrong' }, /sourceDigest/],
  ];
  for (const [overrides, expected] of cases) {
    const run = fixture({ anchors: false });
    assert.throws(() => run.encounter(actionInput(), {
      restoreHealth: run.restoreCommand(overrides),
    }), expected);
  }

  const wrongSelectedEncounter = fixture({ anchors: false });
  assert.throws(() => wrongSelectedEncounter.encounter(actionInput(), {
    restoreHealth: wrongSelectedEncounter.restoreCommand(),
    encounterId: 'cinder-court',
    definitionDigest: 'cinder-court-v1:a015d63f',
  }), /selected encounter frame/);
});

test('inert and encounter frames share one strictly monotonic fixed-update authority', () => {
  const run = fixture({ anchors: false });
  run.inert();
  const threat = {
    encounterId: FIRST_NIGHT_DEFINITION.id,
    definitionDigest: FIRST_NIGHT_DEFINITION.digest,
    fixedUpdate: 0,
    resident: true,
  };
  assert.throws(() => run.controller.update(actionInput(), DT, {
    kind: 'encounter',
    threat,
    courtResetPoint: { x: 0, y: 0, z: 0 },
  }), /advance monotonically/);
});
